//! Web apps (#44): a web page on the LAN, opened by a browser on the browser host and shown
//! in the pane as a picture, like a remote desktop.
//!
//! Remote drives the browser through its remote-control protocol (the DevTools protocol over
//! a WebSocket). Every session gets its own private browser window (a browser context): no
//! cookies, logins or history are shared with other sessions, and the window is thrown away
//! when the session ends. The browser sends a JPEG picture whenever the page changes; it goes
//! to the browser as packet `[0x06, jpeg...]`. Mouse and keys arrive in the same packets as
//! for VNC and are turned into the browser's input events.
//!
//! A session only shows the site of its connection: page loads to any other site are blocked,
//! downloads are off, and pages a site opens in a new window are shown in the same pane.

use super::hub::HubSocket as WebSocket;
use axum::extract::ws::Message;
use base64::Engine;
use futures_util::{SinkExt, StreamExt};
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::{mpsc, oneshot};
use tokio_tungstenite::tungstenite::Message as CdpMessage;
use tracing::{info, warn};

/// Runs in every page: a headless browser draws dropdown lists outside the page picture, so
/// a click on a dropdown is handed to Remote, which shows the choices itself.
const SELECT_HOOK: &str = r#"(() => {
  if (window.__remoteSelectHook) return;
  window.__remoteSelectHook = true;
  let seq = 0;
  document.addEventListener('mousedown', (e) => {
    const s = e.target && e.target.closest ? e.target.closest('select') : null;
    if (!s || s.disabled || s.multiple || s.size > 1 || typeof window.remoteSelect !== 'function') return;
    e.preventDefault();
    s.focus();
    const id = String(++seq);
    s.dataset.remoteSelect = id;
    const r = s.getBoundingClientRect();
    const options = [...s.options].map((o) => ({
      label: o.label || o.text, disabled: o.disabled, selected: o.selected,
      group: o.parentElement && o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : '',
    }));
    window.remoteSelect(JSON.stringify({ id, x: r.left, y: r.bottom, w: r.width, options }));
  }, true);
})();"#;

/// Packet type of a picture from the browser.
pub const PACKET_JPEG: u8 = 0x06;
/// The browser's remote-control port when none is given.
const DEFAULT_PORT: u16 = 9222;
/// How long one command to the browser may take.
const CALL_TIMEOUT: Duration = Duration::from_secs(20);
/// Picture quality (JPEG, 0 to 100).
const QUALITY: u32 = 80;
const MIN_W: u32 = 320;
const MIN_H: u32 = 240;
const MAX_W: u32 = 3840;
const MAX_H: u32 = 2160;

pub struct WebParams {
    pub url: url::Url,
    pub browser_host: String,
    /// The page's certificate is not trusted by the authorities, but the connection's owner
    /// trusted it (Remote checked the fingerprint before the session started).
    pub ignore_cert: bool,
    /// The connection is view-only: mouse, keys, pasting and dropdown picks are ignored here,
    /// not only in the browser tab.
    pub view_only: bool,
    /// Copying from the page to the user's computer is allowed.
    pub clipboard_out: bool,
    /// Pasting from the user's computer into the page is allowed.
    pub clipboard_in: bool,
    /// Light or dark pages (the connection's "Colours" setting).
    pub colors: Colors,
}

/// The connection's "Colours" setting.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Colors {
    /// Dark when the user's Remote theme is dark, light otherwise (changes along).
    Follow,
    Light,
    /// The page's own dark mode, where it has one.
    Dark,
    /// Dark even for pages without a dark mode: the browser darkens them itself.
    ForceDark,
}

impl Colors {
    pub fn from_setting(v: Option<&str>) -> Self {
        match v {
            Some("light") => Colors::Light,
            Some("dark") => Colors::Dark,
            Some("force_dark") => Colors::ForceDark,
            _ => Colors::Follow,
        }
    }
}

/// How the session starts: the pane's size and whether the user's Remote theme is dark.
pub struct WebStart {
    pub width: u32,
    pub height: u32,
    pub dark: bool,
}

// ---------------------------------------------------------------- the browser host

/// Host and port from what the admin typed: "browser", "browser:9222", "http://10.0.0.9:9222".
pub fn parse_browser_host(text: &str) -> Result<(String, u16), String> {
    let t = text.trim();
    if t.is_empty() {
        return Err("Enter the browser host's address, for example browser:9222".into());
    }
    let t = t.split("://").nth(1).filter(|_| t.contains("://")).unwrap_or(t);
    let u = url::Url::parse(&format!("http://{t}")).map_err(|_| "The browser host's address does not look right".to_string())?;
    let host = u.host_str().filter(|h| !h.is_empty()).ok_or("The browser host's address has no host name")?;
    let host = host.trim_start_matches('[').trim_end_matches(']').to_string();
    Ok((host, u.port().unwrap_or(DEFAULT_PORT)))
}

/// Find the browser: the WebSocket address to drive it and its version.
///
/// The browser only answers requests addressed to an IP address (or localhost), so the name
/// is looked up here and the IP address is used.
pub async fn browser_endpoint(text: &str) -> Result<(String, String), String> {
    let (host, port) = parse_browser_host(text)?;
    let addrs: Vec<std::net::SocketAddr> = tokio::net::lookup_host((host.as_str(), port))
        .await
        .map(|a| a.collect())
        .unwrap_or_default();
    if addrs.is_empty() {
        return Err(format!("The browser host \"{host}\" cannot be found"));
    }
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(6))
        .build()
        .map_err(|e| e.to_string())?;
    // A name can stand for several addresses (IPv6 and IPv4): the first that answers is used.
    let mut answer = None;
    for addr in addrs {
        if let Ok(r) = client.get(format!("http://{addr}/json/version")).send().await {
            answer = Some((addr, r));
            break;
        }
    }
    let (addr, response) = answer.ok_or_else(|| format!("No browser answers at {host}:{port}"))?;
    let info: Value = response
        .json()
        .await
        .map_err(|_| format!("{host}:{port} answers, but not like a browser's remote-control port"))?;
    let ws = info
        .get("webSocketDebuggerUrl")
        .and_then(Value::as_str)
        .ok_or_else(|| format!("{host}:{port} answers, but not like a browser's remote-control port"))?;
    // Keep the path; reach it at the address looked up here (the browser may call itself
    // 127.0.0.1 or localhost).
    let path = ws.splitn(4, '/').nth(3).unwrap_or("");
    let version = info.get("Browser").and_then(Value::as_str).unwrap_or("unknown version").to_string();
    Ok((format!("ws://{addr}/{path}"), version))
}

// ---------------------------------------------------------------- talking to the browser

/// One connection to the browser: commands with answers, and a stream of events.
struct Cdp {
    out: mpsc::UnboundedSender<CdpMessage>,
    next: AtomicU64,
    pending: Mutex<HashMap<u64, oneshot::Sender<Result<Value, String>>>>,
}

impl Cdp {
    fn command(&self, id: u64, session: Option<&str>, method: &str, params: Value) -> Result<(), String> {
        let mut m = json!({ "id": id, "method": method, "params": params });
        if let Some(s) = session {
            m["sessionId"] = Value::String(s.to_string());
        }
        self.out.send(CdpMessage::text(m.to_string())).map_err(|_| "The connection to the browser was closed".to_string())
    }

    /// Send a command and wait for its answer.
    async fn call(&self, session: Option<&str>, method: &str, params: Value) -> Result<Value, String> {
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = oneshot::channel();
        self.pending.lock().insert(id, tx);
        if let Err(e) = self.command(id, session, method, params) {
            self.pending.lock().remove(&id);
            return Err(e);
        }
        match tokio::time::timeout(CALL_TIMEOUT, rx).await {
            Ok(Ok(r)) => r,
            Ok(Err(_)) => Err("The connection to the browser was closed".into()),
            Err(_) => {
                self.pending.lock().remove(&id);
                Err(format!("The browser did not answer in time ({method})"))
            }
        }
    }

    /// Send a command without waiting for its answer.
    fn fire(&self, session: Option<&str>, method: &str, params: Value) {
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        let _ = self.command(id, session, method, params);
    }
}

/// Connect to the browser; events arrive on the returned receiver until the connection ends.
async fn connect(ws_url: &str) -> Result<(Arc<Cdp>, mpsc::UnboundedReceiver<Value>), String> {
    let (ws, _) = tokio_tungstenite::connect_async(ws_url).await.map_err(|e| format!("The browser host refused the connection: {e}"))?;
    let (mut sink, mut stream) = ws.split();
    let (out_tx, mut out_rx) = mpsc::unbounded_channel::<CdpMessage>();
    let (ev_tx, ev_rx) = mpsc::unbounded_channel::<Value>();
    let cdp = Arc::new(Cdp { out: out_tx, next: AtomicU64::new(1), pending: Mutex::new(HashMap::new()) });
    tokio::spawn(async move {
        while let Some(m) = out_rx.recv().await {
            if sink.send(m).await.is_err() {
                break;
            }
        }
        let _ = sink.close().await;
    });
    let reader = cdp.clone();
    tokio::spawn(async move {
        while let Some(Ok(m)) = stream.next().await {
            let text = match m {
                CdpMessage::Text(t) => t.to_string(),
                CdpMessage::Binary(b) => String::from_utf8_lossy(&b).into_owned(),
                CdpMessage::Close(_) => break,
                _ => continue,
            };
            let Ok(v) = serde_json::from_str::<Value>(&text) else { continue };
            if let Some(id) = v.get("id").and_then(Value::as_u64) {
                if let Some(tx) = reader.pending.lock().remove(&id) {
                    let r = match v.get("error") {
                        Some(e) => Err(e.get("message").and_then(Value::as_str).unwrap_or("browser error").to_string()),
                        None => Ok(v.get("result").cloned().unwrap_or(Value::Null)),
                    };
                    let _ = tx.send(r);
                }
            } else if ev_tx.send(v).is_err() {
                break;
            }
        }
        // Waiting commands learn that the connection is gone.
        reader.pending.lock().clear();
    });
    Ok((cdp, ev_rx))
}

// ---------------------------------------------------------------- keys

/// The browser's name for a key from its PC scancode: (code, key, Windows key code).
/// `key` is empty for keys that type a character (the character is sent instead).
fn dom_key(scancode: u8, extended: bool) -> Option<(&'static str, &'static str, u32)> {
    Some(match (scancode, extended) {
        (0x01, _) => ("Escape", "Escape", 27),
        (0x0e, _) => ("Backspace", "Backspace", 8),
        (0x0f, _) => ("Tab", "Tab", 9),
        (0x1c, false) => ("Enter", "Enter", 13),
        (0x1c, true) => ("NumpadEnter", "Enter", 13),
        (0x1d, false) => ("ControlLeft", "Control", 17),
        (0x1d, true) => ("ControlRight", "Control", 17),
        (0x2a, _) => ("ShiftLeft", "Shift", 16),
        (0x36, _) => ("ShiftRight", "Shift", 16),
        (0x38, false) => ("AltLeft", "Alt", 18),
        (0x38, true) => ("AltRight", "AltGraph", 18),
        (0x5b, true) => ("MetaLeft", "Meta", 91),
        (0x5c, true) => ("MetaRight", "Meta", 92),
        (0x5d, true) => ("ContextMenu", "ContextMenu", 93),
        (0x39, _) => ("Space", "", 32),
        (0x3a, _) => ("CapsLock", "CapsLock", 20),
        (sc @ 0x3b..=0x44, _) => (F_CODES[(sc - 0x3b) as usize], F_CODES[(sc - 0x3b) as usize], 112 + (sc - 0x3b) as u32),
        (0x57, _) => ("F11", "F11", 122),
        (0x58, _) => ("F12", "F12", 123),
        (0x52, true) => ("Insert", "Insert", 45),
        (0x53, true) => ("Delete", "Delete", 46),
        (0x47, true) => ("Home", "Home", 36),
        (0x4f, true) => ("End", "End", 35),
        (0x49, true) => ("PageUp", "PageUp", 33),
        (0x51, true) => ("PageDown", "PageDown", 34),
        (0x48, true) => ("ArrowUp", "ArrowUp", 38),
        (0x50, true) => ("ArrowDown", "ArrowDown", 40),
        (0x4b, true) => ("ArrowLeft", "ArrowLeft", 37),
        (0x4d, true) => ("ArrowRight", "ArrowRight", 39),
        (sc @ 0x10..=0x19, false) => (LETTER_CODES[(sc - 0x10) as usize], "", b"QWERTYUIOP"[(sc - 0x10) as usize] as u32),
        (sc @ 0x1e..=0x26, false) => (LETTER_CODES[10 + (sc - 0x1e) as usize], "", b"ASDFGHJKL"[(sc - 0x1e) as usize] as u32),
        (sc @ 0x2c..=0x32, false) => (LETTER_CODES[19 + (sc - 0x2c) as usize], "", b"ZXCVBNM"[(sc - 0x2c) as usize] as u32),
        (sc @ 0x02..=0x0b, false) => (DIGIT_CODES[(sc - 0x02) as usize], "", b"1234567890"[(sc - 0x02) as usize] as u32),
        (0x0c, _) => ("Minus", "", 189),
        (0x0d, _) => ("Equal", "", 187),
        (0x1a, _) => ("BracketLeft", "", 219),
        (0x1b, _) => ("BracketRight", "", 221),
        (0x27, _) => ("Semicolon", "", 186),
        (0x28, _) => ("Quote", "", 222),
        (0x29, _) => ("Backquote", "", 192),
        (0x2b, _) => ("Backslash", "", 220),
        (0x33, _) => ("Comma", "", 188),
        (0x34, _) => ("Period", "", 190),
        (0x35, false) => ("Slash", "", 191),
        (0x56, _) => ("IntlBackslash", "", 226),
        _ => return None,
    })
}

const F_CODES: [&str; 10] = ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10"];
const LETTER_CODES: [&str; 26] = [
    "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK",
    "KeyL", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM",
];
const DIGIT_CODES: [&str; 10] = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0"];

/// Modifier keys held down.
#[derive(Default)]
struct Mods {
    ctrl_l: bool,
    ctrl_r: bool,
    shift_l: bool,
    shift_r: bool,
    alt: bool,
    altgr: bool,
    meta: bool,
}

impl Mods {
    /// The browser's modifier bits: Alt 1, Ctrl 2, Meta 4, Shift 8.
    fn bits(&self) -> u32 {
        (self.alt as u32) | (((self.ctrl_l || self.ctrl_r) as u32) << 1) | ((self.meta as u32) << 2) | (((self.shift_l || self.shift_r) as u32) << 3)
    }

    /// A key pressed now is a shortcut (Ctrl+C), not typing. AltGr (which some systems send
    /// as Ctrl+Alt) still types its character.
    fn shortcut(&self) -> bool {
        !self.altgr && (self.ctrl_l || self.ctrl_r || self.alt || self.meta)
    }

    /// Update for a modifier key; false when the key is not a modifier.
    fn update(&mut self, code: &str, down: bool) -> bool {
        let slot = match code {
            "ControlLeft" => &mut self.ctrl_l,
            "ControlRight" => &mut self.ctrl_r,
            "ShiftLeft" => &mut self.shift_l,
            "ShiftRight" => &mut self.shift_r,
            "AltLeft" => &mut self.alt,
            "AltRight" => &mut self.altgr,
            "MetaLeft" | "MetaRight" => &mut self.meta,
            _ => return false,
        };
        *slot = down;
        true
    }
}

// ---------------------------------------------------------------- mouse

/// Mouse state, to turn VNC-style button masks into presses, releases and moves.
#[derive(Default)]
struct Mouse {
    mask: u8,
    x: u16,
    y: u16,
    last_click: Option<(Instant, u16, u16)>,
    clicks: u32,
}

/// VNC button bits (left 1, middle 2, right 4) and the browser's names and bits.
const BUTTONS: [(u8, &str, u32); 3] = [(1, "left", 1), (2, "middle", 4), (4, "right", 2)];

fn browser_buttons(mask: u8) -> u32 {
    BUTTONS.iter().filter(|(bit, _, _)| mask & bit != 0).map(|(_, _, b)| b).sum()
}

// ---------------------------------------------------------------- the session

/// What the session tells the browser tab outside the picture stream.
fn notice(text: &str) -> Message {
    Message::Text(json!({ "type": "web_notice", "message": text }).to_string())
}

fn error_msg(text: &str) -> Message {
    Message::Text(json!({ "type": "error", "message": text }).to_string())
}

/// "10.0.0.5:8006" for messages.
fn site_label(url: &url::Url) -> String {
    match url.port() {
        Some(port) => format!("{}:{}", url.host_str().unwrap_or(""), port),
        None => url.host_str().unwrap_or("").to_string(),
    }
}

/// Same scheme, host and port as the connection's page.
fn same_site(allowed: &url::Origin, target: &str) -> bool {
    if target.starts_with("about:blank") {
        return true;
    }
    url::Url::parse(target).map(|u| &u.origin() == allowed).unwrap_or(false)
}

struct Page {
    cdp: Arc<Cdp>,
    session: String,
    context: String,
    target: String,
}

impl Page {
    fn fire(&self, method: &str, params: Value) {
        self.cdp.fire(Some(&self.session), method, params);
    }

    async fn call(&self, method: &str, params: Value) -> Result<Value, String> {
        self.cdp.call(Some(&self.session), method, params).await
    }

    fn start_pictures(&self, w: u32, h: u32) {
        self.fire("Page.startScreencast", json!({ "format": "jpeg", "quality": QUALITY, "maxWidth": w, "maxHeight": h, "everyNthFrame": 1 }));
    }

    fn stop_pictures(&self) {
        self.fire("Page.stopScreencast", json!({}));
    }

    /// Tell the page whether the user prefers dark (pages with a dark mode follow it), and
    /// switch the browser's own darkening on for "force dark".
    fn set_colors(&self, colors: Colors, remote_dark: bool) {
        let dark = match colors {
            Colors::Follow => remote_dark,
            Colors::Light => false,
            Colors::Dark | Colors::ForceDark => true,
        };
        self.fire(
            "Emulation.setEmulatedMedia",
            json!({ "features": [{ "name": "prefers-color-scheme", "value": if dark { "dark" } else { "light" } }] }),
        );
        if colors == Colors::ForceDark {
            self.fire("Emulation.setAutoDarkModeOverride", json!({ "enabled": true }));
        } else {
            // No value clears the override.
            self.fire("Emulation.setAutoDarkModeOverride", json!({}));
        }
    }

    fn set_size(&self, w: u32, h: u32) {
        self.fire("Emulation.setDeviceMetricsOverride", json!({ "width": w, "height": h, "deviceScaleFactor": 1, "mobile": false }));
    }
}

/// Open a private browser window, set it up, and start loading the page.
async fn open_page(cdp: Arc<Cdp>, p: &WebParams, w: u32, h: u32, remote_dark: bool) -> Result<Page, String> {
    let ctx = cdp.call(None, "Target.createBrowserContext", json!({ "disposeOnDetach": true })).await?;
    let context = ctx.get("browserContextId").and_then(Value::as_str).ok_or("The browser did not open a private window")?.to_string();
    cdp.fire(None, "Browser.setDownloadBehavior", json!({ "behavior": "deny", "browserContextId": context }));
    let t = cdp
        .call(None, "Target.createTarget", json!({ "url": "about:blank", "browserContextId": context, "width": w, "height": h }))
        .await?;
    let target = t.get("targetId").and_then(Value::as_str).ok_or("The browser did not open a page")?.to_string();
    let a = cdp.call(None, "Target.attachToTarget", json!({ "targetId": target, "flatten": true })).await?;
    let session = a.get("sessionId").and_then(Value::as_str).ok_or("The browser did not hand over the page")?.to_string();
    // New windows the page opens show up as targets of this private window.
    cdp.call(None, "Target.setDiscoverTargets", json!({ "discover": true })).await?;
    let page = Page { cdp, session, context, target };
    page.call("Page.enable", json!({})).await?;
    page.call("Runtime.enable", json!({})).await?;
    page.call("Runtime.addBinding", json!({ "name": "remoteSelect" })).await?;
    page.call("Page.addScriptToEvaluateOnNewDocument", json!({ "source": SELECT_HOOK })).await?;
    page.set_size(w, h);
    // Before the page loads, so it does not flash light first.
    page.set_colors(p.colors, remote_dark);
    // Headless browsers have no focused window: without this, text fields show no cursor.
    page.fire("Emulation.setFocusEmulationEnabled", json!({ "enabled": true }));
    if p.ignore_cert {
        page.call("Security.setIgnoreCertificateErrors", json!({ "ignore": true })).await?;
    }
    // Every page load (also frames and redirects) is checked against the connection's site.
    page.call("Fetch.enable", json!({ "patterns": [{ "urlPattern": "*", "resourceType": "Document", "requestStage": "Request" }] }))
        .await?;
    page.fire("Page.navigate", json!({ "url": p.url.as_str() }));
    Ok(page)
}

pub async fn handle_web_session(socket: WebSocket, p: WebParams, start: WebStart) {
    let (mut sink, mut stream) = socket.split();
    let site = site_label(&p.url);

    let (ws_url, _) = match browser_endpoint(&p.browser_host).await {
        Ok(v) => v,
        Err(e) => {
            warn!("Web app {}: browser host: {}", site, e);
            let _ = sink.send(error_msg(&format!("{e}. Ask an administrator to check Admin > Web apps."))).await;
            return;
        }
    };
    let (cdp, mut events) = match connect(&ws_url).await {
        Ok(v) => v,
        Err(e) => {
            warn!("Web app {}: {}", site, e);
            let _ = sink.send(error_msg(&format!("{e}. Ask an administrator to check Admin > Web apps."))).await;
            return;
        }
    };
    let (mut w, mut h) = (start.width.clamp(MIN_W, MAX_W), start.height.clamp(MIN_H, MAX_H));
    let page = match open_page(cdp.clone(), &p, w, h, start.dark).await {
        Ok(page) => page,
        Err(e) => {
            warn!("Web app {}: {}", site, e);
            let _ = sink.send(error_msg(&format!("The browser could not open {site}: {e}"))).await;
            return;
        }
    };
    info!("Web app session to {} started", site);
    let _ = sink.send(Message::Text(json!({ "type": "init", "protocol": "web", "width": w, "height": h }).to_string())).await;
    page.start_pictures(w, h);

    let allowed = p.url.origin();
    let mut mods = Mods::default();
    let mut mouse = Mouse::default();
    let mut visible = true;
    // New windows the page opened (by target id), until their address is known.
    let mut popups: Vec<String> = Vec::new();
    // Messages produced by background work (copied text) on their way to the browser tab.
    let (side_tx, mut side_rx) = mpsc::unbounded_channel::<Message>();
    let (keepalive_tx, mut keepalive_rx) = mpsc::channel::<Message>(4);
    super::spawn_keepalive(&keepalive_tx);
    let mut end_note: Option<String> = None;

    loop {
        tokio::select! {
            ev = events.recv() => {
                let Some(ev) = ev else {
                    end_note = Some("The browser host closed the connection".into());
                    break;
                };
                let method = ev.get("method").and_then(Value::as_str).unwrap_or("");
                let params = ev.get("params").cloned().unwrap_or(Value::Null);
                let from_page = ev.get("sessionId").and_then(Value::as_str) == Some(page.session.as_str());
                match method {
                    "Page.screencastFrame" if from_page => {
                        let ack = params.get("sessionId").cloned().unwrap_or(Value::Null);
                        if let Some(data) = params.get("data").and_then(Value::as_str) {
                            if let Ok(jpeg) = base64::engine::general_purpose::STANDARD.decode(data) {
                                let mut pkt = Vec::with_capacity(1 + jpeg.len());
                                pkt.push(PACKET_JPEG);
                                pkt.extend_from_slice(&jpeg);
                                // Waits while the network is busy, so the browser sends the
                                // next picture only once this one is on its way.
                                if sink.send(Message::Binary(pkt)).await.is_err() {
                                    break;
                                }
                            }
                        }
                        page.fire("Page.screencastFrameAck", json!({ "sessionId": ack }));
                    }
                    "Fetch.requestPaused" if from_page => {
                        let id = params.get("requestId").cloned().unwrap_or(Value::Null);
                        let target = params.pointer("/request/url").and_then(Value::as_str).unwrap_or("");
                        if same_site(&allowed, target) {
                            page.fire("Fetch.continueRequest", json!({ "requestId": id }));
                        } else {
                            // "No content": the browser stays on the page it shows instead of an error page.
                            page.fire("Fetch.fulfillRequest", json!({ "requestId": id, "responseCode": 204, "responseHeaders": [], "body": "" }));
                            let other = url::Url::parse(target).ok().and_then(|u| u.host_str().map(str::to_string)).unwrap_or_else(|| target.to_string());
                            let _ = sink.send(notice(&format!("Blocked: this web app only opens pages on {site}, not {other}."))).await;
                        }
                    }
                    "Page.javascriptDialogOpening" if from_page => {
                        let msg = json!({
                            "type": "web_dialog",
                            "kind": params.get("type").and_then(Value::as_str).unwrap_or("alert"),
                            "message": params.get("message").and_then(Value::as_str).unwrap_or(""),
                            "default": params.get("defaultPrompt").and_then(Value::as_str).unwrap_or(""),
                        });
                        let _ = sink.send(Message::Text(msg.to_string())).await;
                    }
                    "Target.targetCreated" | "Target.targetInfoChanged" => {
                        let info = params.get("targetInfo").cloned().unwrap_or(Value::Null);
                        let ours = info.get("browserContextId").and_then(Value::as_str) == Some(page.context.as_str());
                        let id = info.get("targetId").and_then(Value::as_str).unwrap_or("").to_string();
                        if !ours || id == page.target || info.get("type").and_then(Value::as_str) != Some("page") {
                            continue;
                        }
                        if method == "Target.targetCreated" {
                            popups.push(id.clone());
                        }
                        if !popups.contains(&id) {
                            continue;
                        }
                        let url = info.get("url").and_then(Value::as_str).unwrap_or("");
                        if url.is_empty() || url == "about:blank" {
                            continue;
                        }
                        // A new window: shown in this pane instead (Back returns).
                        popups.retain(|p| p != &id);
                        cdp.fire(None, "Target.closeTarget", json!({ "targetId": id }));
                        if same_site(&allowed, url) {
                            page.fire("Page.navigate", json!({ "url": url }));
                            let _ = sink.send(notice("The page opened a new window; it is shown here. Back (in the pane's menu) returns.")).await;
                        } else {
                            let _ = sink.send(notice(&format!("Blocked: this web app only opens pages on {site}."))).await;
                        }
                    }
                    "Target.targetDestroyed" if params.get("targetId").and_then(Value::as_str) == Some(page.target.as_str()) => {
                        end_note = Some("The page was closed in the browser".into());
                        break;
                    }
                    "Target.detachedFromTarget" if params.get("sessionId").and_then(Value::as_str) == Some(page.session.as_str()) => {
                        end_note = Some("The browser let go of the page".into());
                        break;
                    }
                    "Inspector.targetCrashed" if from_page => {
                        end_note = Some("The page crashed in the browser".into());
                        break;
                    }
                    // A dropdown was clicked: Remote shows its choices.
                    "Runtime.bindingCalled" if from_page && params.get("name").and_then(Value::as_str) == Some("remoteSelect") => {
                        let Some(mut pick) = params.get("payload").and_then(Value::as_str).and_then(|t| serde_json::from_str::<Value>(t).ok()) else { continue };
                        pick["type"] = json!("web_select");
                        pick["ctx"] = params.get("executionContextId").cloned().unwrap_or(Value::Null);
                        let _ = sink.send(Message::Text(pick.to_string())).await;
                    }
                    "Page.frameNavigated" if from_page => {
                        let frame = params.get("frame").cloned().unwrap_or(Value::Null);
                        if frame.get("parentId").is_none() {
                            let url = frame.get("url").and_then(Value::as_str).unwrap_or("");
                            let _ = sink.send(Message::Text(json!({ "type": "web_location", "url": url }).to_string())).await;
                        }
                    }
                    _ => {}
                }
            }
            m = stream.next() => {
                let Some(Ok(m)) = m else { break };
                match m {
                    // View-only: nothing the user does reaches the page (scrolling and Back do).
                    Message::Binary(b) if p.view_only && matches!(b.first(), Some(0x02) | Some(0x04)) => {}
                    Message::Binary(b) if b.first() == Some(&0x02) && b.len() >= 6 => {
                        let mask = b[1];
                        let x = u16::from_be_bytes([b[2], b[3]]);
                        let y = u16::from_be_bytes([b[4], b[5]]);
                        pointer(&page, &mut mouse, &mods, mask, x, y);
                    }
                    Message::Binary(b) if b.first() == Some(&0x04) && b.len() >= 6 => {
                        let down = b[1] != 0;
                        let unicode = u16::from_be_bytes([b[4], b[5]]);
                        if let Some(copy) = key(&page, &mut mods, down, b[2], b[3] != 0, unicode) {
                            if p.clipboard_out && copy {
                                copy_selection(&page, side_tx.clone());
                            }
                        }
                    }
                    Message::Text(t) => {
                        let Ok(v) = serde_json::from_str::<Value>(&t) else { continue };
                        match v.get("type").and_then(Value::as_str).unwrap_or("") {
                            "resize" => {
                                let nw = v.get("width").and_then(Value::as_u64).unwrap_or(w as u64).clamp(MIN_W as u64, MAX_W as u64) as u32;
                                let nh = v.get("height").and_then(Value::as_u64).unwrap_or(h as u64).clamp(MIN_H as u64, MAX_H as u64) as u32;
                                if (nw, nh) != (w, h) {
                                    (w, h) = (nw, nh);
                                    page.set_size(w, h);
                                    let _ = sink.send(Message::Text(json!({ "type": "init", "protocol": "web", "width": w, "height": h }).to_string())).await;
                                    if visible {
                                        page.stop_pictures();
                                        page.start_pictures(w, h);
                                    }
                                }
                            }
                            "visibility" => {
                                let now = v.get("visible").and_then(Value::as_bool).unwrap_or(true);
                                if now != visible {
                                    visible = now;
                                    if visible { page.start_pictures(w, h) } else { page.stop_pictures() }
                                }
                            }
                            // A full picture again (a guest joined, or the tab was shown).
                            "refresh" if visible => {
                                page.stop_pictures();
                                page.start_pictures(w, h);
                            }
                            "clipboard_push" if p.clipboard_in => {
                                if let Some(text) = v.get("text").and_then(Value::as_str) {
                                    page.fire("Input.insertText", json!({ "text": text }));
                                }
                            }
                            "web_dialog_reply" => {
                                let accept = v.get("accept").and_then(Value::as_bool).unwrap_or(false);
                                let mut params = json!({ "accept": accept });
                                if let Some(text) = v.get("text").and_then(Value::as_str) {
                                    params["promptText"] = Value::String(text.to_string());
                                }
                                page.fire("Page.handleJavaScriptDialog", params);
                            }
                            // Smooth scrolling (trackpads): the real distance, not wheel steps.
                            "wheel" => {
                                let num = |k: &str| v.get(k).and_then(Value::as_f64).unwrap_or(0.0);
                                page.fire(
                                    "Input.dispatchMouseEvent",
                                    json!({ "type": "mouseWheel", "x": num("x"), "y": num("y"), "deltaX": num("dx"), "deltaY": num("dy"), "modifiers": mods.bits() }),
                                );
                            }
                            "web_select_pick" if !p.view_only => {
                                let id = v.get("id").and_then(Value::as_str).filter(|i| !i.is_empty() && i.chars().all(|c| c.is_ascii_digit()));
                                let (Some(id), Some(index), Some(ctx)) = (id, v.get("index").and_then(Value::as_u64), v.get("ctx").and_then(Value::as_i64)) else { continue };
                                let expr = format!(
                                    "(() => {{ const s = document.querySelector('select[data-remote-select=\"{id}\"]'); if (!s) return; \
                                     s.selectedIndex = {index}; s.dispatchEvent(new Event('input', {{ bubbles: true }})); \
                                     s.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()"
                                );
                                page.fire("Runtime.evaluate", json!({ "expression": expr, "contextId": ctx }));
                            }
                            // The user switched Remote's theme: "Follow Remote" follows along.
                            "web_theme" if p.colors == Colors::Follow => {
                                page.set_colors(p.colors, v.get("dark").and_then(Value::as_bool).unwrap_or(false));
                            }
                            "web_nav" => navigate(&page, &p.url, v.get("action").and_then(Value::as_str).unwrap_or("")).await,
                            _ => {}
                        }
                    }
                    Message::Close(_) => break,
                    _ => {}
                }
            }
            Some(m) = side_rx.recv() => {
                if sink.send(m).await.is_err() {
                    break;
                }
            }
            Some(m) = keepalive_rx.recv() => {
                if sink.send(m).await.is_err() {
                    break;
                }
            }
        }
    }

    if let Some(note) = end_note {
        let _ = sink.send(Message::Text(json!({ "type": "ended", "reason": note }).to_string())).await;
        let _ = sink.send(error_msg(&note)).await;
    }
    // Throw the private window away (it also goes when the connection to the browser ends).
    let _ = tokio::time::timeout(Duration::from_secs(3), cdp.call(None, "Target.disposeBrowserContext", json!({ "browserContextId": page.context }))).await;
    info!("Web app session to {} closed", site);
}

/// Back, Forward, Reload and the connection's start page.
async fn navigate(page: &Page, home: &url::Url, action: &str) {
    match action {
        "reload" => page.fire("Page.reload", json!({})),
        "home" => page.fire("Page.navigate", json!({ "url": home.as_str() })),
        "back" | "forward" => {
            let Ok(h) = page.call("Page.getNavigationHistory", json!({})).await else { return };
            let current = h.get("currentIndex").and_then(Value::as_i64).unwrap_or(0);
            let entries = h.get("entries").and_then(Value::as_array).cloned().unwrap_or_default();
            let want = if action == "back" { current - 1 } else { current + 1 };
            if want < 0 {
                return;
            }
            if let Some(id) = entries.get(want as usize).and_then(|e| e.get("id")).cloned() {
                page.fire("Page.navigateToHistoryEntry", json!({ "entryId": id }));
            }
        }
        _ => {}
    }
}

/// One VNC-style pointer packet: presses and releases for changed buttons, a move otherwise,
/// and the wheel (bits 8 up, 16 down, 32 left, 64 right) when its bit turns on.
fn pointer(page: &Page, m: &mut Mouse, mods: &Mods, mask: u8, x: u16, y: u16) {
    let before = m.mask;
    let moved = (x, y) != (m.x, m.y);
    (m.x, m.y) = (x, y);
    m.mask = mask;
    let modifiers = mods.bits();
    let wheel_on = mask & !before;
    for (bit, dx, dy) in [(8u8, 0, -120), (16, 0, 120), (32, -120, 0), (64, 120, 0)] {
        if wheel_on & bit != 0 {
            page.fire("Input.dispatchMouseEvent", json!({ "type": "mouseWheel", "x": x, "y": y, "deltaX": dx, "deltaY": dy, "modifiers": modifiers }));
        }
    }
    let mut changed = false;
    for (bit, name, _) in BUTTONS {
        let (was, now) = (before & bit != 0, mask & bit != 0);
        if was == now {
            continue;
        }
        changed = true;
        if now {
            // Two presses close together in time and place are a double click.
            m.clicks = match m.last_click {
                Some((t, lx, ly)) if t.elapsed() < Duration::from_millis(500) && lx.abs_diff(x) < 5 && ly.abs_diff(y) < 5 => (m.clicks % 3) + 1,
                _ => 1,
            };
            m.last_click = Some((Instant::now(), x, y));
        }
        page.fire(
            "Input.dispatchMouseEvent",
            json!({
                "type": if now { "mousePressed" } else { "mouseReleased" },
                "x": x, "y": y, "button": name, "buttons": browser_buttons(mask),
                "clickCount": m.clicks.max(1), "modifiers": modifiers,
            }),
        );
    }
    if moved && !changed {
        let held = BUTTONS.iter().find(|(bit, _, _)| mask & bit != 0).map(|(_, n, _)| *n).unwrap_or("none");
        page.fire("Input.dispatchMouseEvent", json!({ "type": "mouseMoved", "x": x, "y": y, "button": held, "buttons": browser_buttons(mask), "modifiers": modifiers }));
    }
}

/// One key packet. Returns Some(true) after Ctrl+C or Ctrl+X (copy the selection).
fn key(page: &Page, mods: &mut Mods, down: bool, scancode: u8, extended: bool, unicode: u16) -> Option<bool> {
    let ch = char::from_u32(unicode as u32).filter(|c| unicode >= 32 && *c != '\u{7f}');
    let Some((code, name, vk)) = dom_key(scancode, extended) else {
        // No known key (an on-screen keyboard, an unusual layout): type the character.
        if down {
            if let Some(c) = ch {
                page.fire("Input.insertText", json!({ "text": c.to_string() }));
            }
        }
        return None;
    };
    if mods.update(code, down) {
        page.fire(
            "Input.dispatchKeyEvent",
            json!({ "type": if down { "rawKeyDown" } else { "keyUp" }, "key": name, "code": code, "windowsVirtualKeyCode": vk, "modifiers": mods.bits() }),
        );
        return None;
    }
    let modifiers = mods.bits();
    if !down {
        let key_name = if name.is_empty() { ch.map(|c| c.to_string()).unwrap_or_default() } else { name.to_string() };
        page.fire("Input.dispatchKeyEvent", json!({ "type": "keyUp", "key": key_name, "code": code, "windowsVirtualKeyCode": vk, "modifiers": modifiers }));
        return None;
    }
    let shortcut = mods.shortcut();
    match (ch, shortcut) {
        // Typing a character.
        (Some(c), false) => {
            let text = c.to_string();
            page.fire(
                "Input.dispatchKeyEvent",
                json!({ "type": "keyDown", "key": text, "code": code, "text": text, "unmodifiedText": text, "windowsVirtualKeyCode": vk, "modifiers": modifiers & 8 }),
            );
            None
        }
        _ => {
            let key_name = if name.is_empty() { ch.map(|c| c.to_lowercase().to_string()).unwrap_or_default() } else { name.to_string() };
            let mut ev = json!({ "type": "rawKeyDown", "key": key_name, "code": code, "windowsVirtualKeyCode": vk, "modifiers": modifiers });
            // Enter submits forms only when it also "types" a line break.
            if code == "Enter" || code == "NumpadEnter" {
                ev["type"] = json!("keyDown");
                ev["text"] = json!("\r");
            }
            page.fire("Input.dispatchKeyEvent", ev);
            Some(shortcut && (code == "KeyC" || code == "KeyX"))
        }
    }
}

/// After Ctrl+C: read what is selected on the page and send it to the user's clipboard.
fn copy_selection(page: &Page, tx: mpsc::UnboundedSender<Message>) {
    let cdp = page.cdp.clone();
    let session = page.session.clone();
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(60)).await;
        let expr = "(() => { const a = document.activeElement; \
            if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && typeof a.selectionStart === 'number') \
            return a.value.substring(a.selectionStart, a.selectionEnd); \
            return String(window.getSelection() || ''); })()";
        let Ok(r) = cdp.call(Some(&session), "Runtime.evaluate", json!({ "expression": expr, "returnByValue": true })).await else { return };
        let text = r.pointer("/result/value").and_then(Value::as_str).unwrap_or("");
        if !text.is_empty() {
            let _ = tx.send(Message::Text(json!({ "type": "clipboard_sync", "text": text }).to_string()));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn browser_host_addresses() {
        assert_eq!(parse_browser_host("browser").unwrap(), ("browser".into(), 9222));
        assert_eq!(parse_browser_host("10.0.0.9:9333").unwrap(), ("10.0.0.9".into(), 9333));
        assert_eq!(parse_browser_host("http://browser:9222/").unwrap(), ("browser".into(), 9222));
        assert_eq!(parse_browser_host("[fd00::5]:9222").unwrap(), ("fd00::5".into(), 9222));
        assert!(parse_browser_host("").is_err());
    }

    #[test]
    fn site_rule() {
        let home = url::Url::parse("https://10.0.0.5:8006/").unwrap().origin();
        assert!(same_site(&home, "https://10.0.0.5:8006/api2/json"));
        assert!(same_site(&home, "about:blank"));
        assert!(!same_site(&home, "https://10.0.0.5:8007/"));
        assert!(!same_site(&home, "http://10.0.0.5:8006/"));
        assert!(!same_site(&home, "https://example.com/"));
    }

    #[test]
    fn keys_and_buttons() {
        assert_eq!(dom_key(0x1e, false), Some(("KeyA", "", 65)));
        assert_eq!(dom_key(0x32, false), Some(("KeyM", "", 77)));
        assert_eq!(dom_key(0x0b, false), Some(("Digit0", "", 48)));
        assert_eq!(dom_key(0x44, false), Some(("F10", "F10", 121)));
        assert_eq!(dom_key(0x4b, true).unwrap().0, "ArrowLeft");
        assert_eq!(browser_buttons(1 | 4), 1 | 2);
        let mut m = Mods::default();
        assert!(m.update("ControlLeft", true));
        assert!(m.shortcut());
        assert!(m.update("AltRight", true));
        assert!(!m.shortcut(), "AltGr still types");
    }
}
