//! Session relay ("hub", #32): sits between a running session and the browsers watching it.
//!
//! Every session gets one. The protocol code (RDP, VNC, SSH, Telnet, local shell) talks to a
//! [`HubSocket`] exactly as it used to talk to the browser's WebSocket. The hub passes
//! everything to the owner's browser and, when the owner shares the session, copies the
//! picture or terminal output to the guests watching through a share link. Input from guests
//! is only passed on when their link allows control, and never resizes the session.

use axum::extract::ws::{CloseFrame, Message, WebSocket};
use futures_util::{Sink, SinkExt, Stream, StreamExt};
use parking_lot::RwLock;
use serde_json::{json, Value};
use std::collections::{HashMap, VecDeque};
use std::pin::Pin;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::task::{Context, Poll};
use std::time::{Duration, Instant};
use tokio::sync::{mpsc, Notify};
use tokio_util::sync::PollSender;
use tracing::info;

use super::picture;

/// Messages queued for one guest before it counts as lagging (and gets a fresh picture later).
const GUEST_QUEUE: usize = 512;
/// Recent terminal output replayed to a guest who joins (bytes).
const TERM_REPLAY_BYTES: usize = 256 * 1024;
/// At most this many open share links per session.
const MAX_LINKS: usize = 10;
/// At most this many guests per session.
const MAX_GUESTS: usize = 20;

// ---------------------------------------------------------------------------------------------
// The protocol side
// ---------------------------------------------------------------------------------------------

/// What the protocol code talks to instead of the browser's WebSocket.
pub struct HubSocket {
    rx: mpsc::Receiver<Message>,
    tx: PollSender<Message>,
}

impl HubSocket {
    pub async fn send(&mut self, msg: Message) -> Result<(), axum::Error> {
        SinkExt::send(self, msg).await
    }

    pub async fn recv(&mut self) -> Option<Result<Message, axum::Error>> {
        self.rx.recv().await.map(Ok)
    }
}

impl Stream for HubSocket {
    type Item = Result<Message, axum::Error>;

    fn poll_next(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        self.get_mut().rx.poll_recv(cx).map(|m| m.map(Ok))
    }
}

impl Sink<Message> for HubSocket {
    type Error = axum::Error;

    fn poll_ready(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Result<(), Self::Error>> {
        self.get_mut().tx.poll_reserve(cx).map_err(axum::Error::new)
    }

    fn start_send(self: Pin<&mut Self>, item: Message) -> Result<(), Self::Error> {
        self.get_mut().tx.send_item(item).map_err(axum::Error::new)
    }

    fn poll_flush(self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<Result<(), Self::Error>> {
        Poll::Ready(Ok(()))
    }

    fn poll_close(self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<Result<(), Self::Error>> {
        self.get_mut().tx.close();
        Poll::Ready(Ok(()))
    }
}

// ---------------------------------------------------------------------------------------------
// Share links
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ShareMode {
    View,
    Control,
}

impl ShareMode {
    pub fn as_str(self) -> &'static str {
        match self {
            ShareMode::View => "view",
            ShareMode::Control => "control",
        }
    }
}

/// A link that lets someone join a session. Lives only as long as the session.
#[derive(Clone)]
pub struct ShareLink {
    pub id: String,
    pub token: String,
    pub session_id: String,
    pub mode: ShareMode,
    /// Unix seconds; `None` means until the session ends.
    pub expires_at: Option<i64>,
    pub owner_name: String,
    pub conn_name: String,
    pub conn_icon: Option<String>,
    pub protocol: String,
    cmd: mpsc::Sender<HubCmd>,
}

impl ShareLink {
    fn expired(&self, now: i64) -> bool {
        self.expires_at.is_some_and(|t| now >= t)
    }

    /// What a guest may see before joining.
    pub fn public_view(&self) -> Value {
        json!({
            "owner": self.owner_name,
            "connection": self.conn_name,
            "icon": self.conn_icon,
            "protocol": self.protocol,
            "mode": self.mode.as_str(),
            "expires_at": self.expires_at,
        })
    }

    /// Hand a guest's WebSocket to the session. Fails when the session has ended.
    pub async fn attach(&self, guest: Guest) -> Result<(), ()> {
        self.cmd.send(HubCmd::Attach(guest, self.id.clone(), self.mode)).await.map_err(|_| ())
    }
}

/// All open share links, by token.
#[derive(Default)]
pub struct ShareRegistry {
    links: RwLock<HashMap<String, ShareLink>>,
}

impl ShareRegistry {
    /// A link that is still valid (expired ones are forgotten on the way).
    pub fn lookup(&self, token: &str) -> Option<ShareLink> {
        let now = now_secs();
        let mut links = self.links.write();
        links.retain(|_, l| !l.expired(now));
        links.get(token).cloned()
    }

    fn insert(&self, link: ShareLink) {
        self.links.write().insert(link.token.clone(), link);
    }

    fn remove(&self, token: &str) {
        self.links.write().remove(token);
    }

    fn remove_session(&self, session_id: &str) {
        self.links.write().retain(|_, l| l.session_id != session_id);
    }
}

/// Someone joining through a share link.
pub struct Guest {
    pub user_id: String,
    pub name: String,
    pub ws: WebSocket,
    /// The viewer's browser can play video from Windows (#52).
    pub video: bool,
}

enum HubCmd {
    Attach(Guest, String, ShareMode),
}

/// Something worth recording in the activity log.
pub enum ShareEvent {
    Created { mode: ShareMode, minutes: Option<i64> },
    Revoked,
    Joined { guest_id: String, guest_name: String, mode: ShareMode },
    Left { guest_id: String, guest_name: String },
    Removed { guest_name: String },
}

// ---------------------------------------------------------------------------------------------
// The hub
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SessionKind {
    /// RDP and VNC: a picture.
    Graphics,
    /// SSH, Telnet, local shell: a text stream.
    Terminal,
}

/// How a desktop's picture travels to the owner's browser (#40).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PictureMode {
    /// Local network: every update, uncompressed, as the session sends it.
    Lan,
    /// Internet: compressed, and only the newest picture once the browser has drawn the last.
    Internet,
}

impl PictureMode {
    /// From a connection's settings (`"network": "lan" | "internet"`); internet unless set.
    pub fn from_settings(settings_json: &str) -> Self {
        let v: Value = serde_json::from_str(settings_json).unwrap_or(Value::Null);
        match v.get("network").and_then(|n| n.as_str()) {
            Some("lan") => PictureMode::Lan,
            _ => PictureMode::Internet,
        }
    }
}

pub struct HubConfig {
    pub owner_name: String,
    pub conn_name: String,
    pub conn_icon: Option<String>,
    pub protocol: String,
    pub kind: SessionKind,
    pub picture_mode: PictureMode,
    pub cols: u16,
    pub rows: u16,
    /// Guests with control may paste into the session (the connection allows browser to remote).
    pub guest_clipboard: bool,
    /// The connection is view-only (#46): only messages that look (size, redraw, scrolling a
    /// web app) reach the session, whatever the browser sends; keys, mouse, pasting and
    /// terminal input are dropped here. Guests get no control either.
    pub view_only: bool,
    /// Sharing allowed at all, and with control: asked each time, so admin changes apply
    /// to sessions that are already open.
    pub share_rights: Box<dyn Fn() -> (bool, bool) + Send + Sync>,
    /// Called for share events (activity log).
    pub on_event: Box<dyn Fn(ShareEvent) + Send + Sync>,
    /// Records the session (#31): terminal output and size changes, never input.
    pub recorder: Option<crate::recording::Recorder>,
}

/// Put a hub between the owner's WebSocket and the session. The protocol code gets the
/// returned socket.
pub fn start(owner_ws: WebSocket, cfg: HubConfig, registry: Arc<ShareRegistry>) -> HubSocket {
    let (proto_in_tx, proto_in_rx) = mpsc::channel::<Message>(256);
    let (proto_out_tx, proto_out_rx) = mpsc::channel::<Message>(64);
    tokio::spawn(run(owner_ws, cfg, registry, proto_in_tx, proto_out_rx));
    HubSocket { rx: proto_in_rx, tx: PollSender::new(proto_out_tx) }
}

struct GuestConn {
    user_id: String,
    name: String,
    mode: ShareMode,
    link_id: String,
    tx: mpsc::Sender<Message>,
    visible: bool,
    lagging: bool,
    video: bool,
}

struct Hub {
    session_id: String,
    cfg: HubConfig,
    registry: Arc<ShareRegistry>,
    proto_in: mpsc::Sender<Message>,
    owner_tx: mpsc::Sender<Message>,
    /// Ahead of everything queued in `owner_tx`: a desktop's "ended" notice and close.
    owner_urgent: mpsc::Sender<Message>,
    cmd_tx: mpsc::Sender<HubCmd>,
    guests: HashMap<u64, GuestConn>,
    next_guest: u64,
    links: Vec<ShareLink>,
    owner_visible: bool,
    sent_visible: bool,
    last_init: Option<Message>,
    term_buf: VecDeque<Message>,
    term_buf_bytes: usize,
    cols: u16,
    rows: u16,
    recorder: Option<crate::recording::Recorder>,
    /// Internet mode (#40): pictures on their way to the owner's browser.
    picture_flow: Option<Arc<PictureFlow>>,
    /// Video from Windows (#52) last allowed: off while a viewer cannot play it.
    video_allowed: bool,
}

async fn run(
    owner_ws: WebSocket,
    mut cfg: HubConfig,
    registry: Arc<ShareRegistry>,
    proto_in: mpsc::Sender<Message>,
    mut proto_out: mpsc::Receiver<Message>,
) {
    let (owner_sink, mut owner_stream) = owner_ws.split();
    let (owner_tx, owner_rx) = mpsc::channel::<Message>(256);
    let (owner_urgent, urgent_rx) = mpsc::channel::<Message>(8);
    let picture_flow = (cfg.kind == SessionKind::Graphics && cfg.picture_mode == PictureMode::Internet)
        .then(|| Arc::new(PictureFlow::default()));
    if let Some(flow) = picture_flow.clone() {
        tokio::spawn(write_owner_internet(owner_sink, owner_rx, urgent_rx, flow));
    } else {
        tokio::spawn(write_owner_lan(owner_sink, owner_rx, urgent_rx));
    }

    let (cmd_tx, mut cmd_rx) = mpsc::channel::<HubCmd>(16);
    let (guest_in_tx, mut guest_in_rx) = mpsc::channel::<(u64, Option<Message>)>(256);

    let recorder = cfg.recorder.take();
    let mut hub = Hub {
        session_id: new_token(12),
        recorder,
        picture_flow,
        cols: cfg.cols,
        rows: cfg.rows,
        cfg,
        registry,
        proto_in,
        owner_tx,
        owner_urgent,
        cmd_tx,
        guests: HashMap::new(),
        next_guest: 1,
        links: Vec::new(),
        owner_visible: true,
        sent_visible: true,
        video_allowed: true,
        last_init: None,
        term_buf: VecDeque::new(),
        term_buf_bytes: 0,
    };

    let (can_share, can_share_control) = (hub.cfg.share_rights)();
    let _ = hub
        .owner_tx
        .send(Message::Text(
            json!({
                "type": "session",
                "id": hub.session_id,
                "can_share": can_share,
                "can_share_control": can_share_control,
                "recording": hub.recorder.is_some(),
            })
            .to_string(),
        ))
        .await;

    let mut expiry_tick = tokio::time::interval(std::time::Duration::from_secs(20));
    // Recordings with video (#52): a fresh start now and then, in a quiet moment.
    let mut fresh_tick = tokio::time::interval(std::time::Duration::from_secs(2));
    loop {
        tokio::select! {
            out = proto_out.recv() => match out {
                Some(m) => {
                    if hub.from_session(m).await {
                        break;
                    }
                }
                None => break,
            },
            inp = owner_stream.next() => match inp {
                Some(Ok(Message::Close(_))) | Some(Err(_)) | None => {
                    // The owner left: the session ends (the protocol sees its input close).
                    break;
                }
                Some(Ok(m)) => hub.from_owner(m).await,
            },
            Some((gid, m)) = guest_in_rx.recv() => hub.from_guest(gid, m).await,
            Some(cmd) = cmd_rx.recv() => match cmd {
                HubCmd::Attach(guest, link_id, mode) => hub.attach(guest, link_id, mode, guest_in_tx.clone()).await,
            },
            _ = expiry_tick.tick() => hub.prune_links().await,
            _ = fresh_tick.tick(), if hub.recorder.is_some() => {
                if hub.recorder.as_mut().is_some_and(|rec| rec.wants_fresh_start()) {
                    let _ = hub.proto_in.send(Message::Text(json!({ "type": "refresh" }).to_string())).await;
                }
            }
        }
        hub.resync_lagging().await;
        hub.update_video().await;
    }

    hub.finish();
}

impl Hub {
    // ---- output from the session ----

    /// Returns true when the session has closed.
    async fn from_session(&mut self, m: Message) -> bool {
        let mut owner_only = false;
        let mut closing = false;
        match &m {
            Message::Text(t) => match control_type(t).as_deref() {
                Some("init") => {
                    self.last_init = Some(m.clone());
                    if let (Some(rec), Some(v)) = (self.recorder.as_mut(), parse_control(t)) {
                        let dim = |k: &str| v.get(k).and_then(|x| x.as_u64()).unwrap_or(0).min(u16::MAX as u64) as u16;
                        rec.screen_size(dim("width"), dim("height"));
                    }
                }
                // Clipboard contents, password prompts and print jobs (#36) belong to the owner.
                Some("clipboard_sync") | Some("auth_required") | Some("print_job") | Some("mic") => owner_only = true,
                Some(_) => {}
                None => self.remember_terminal_output(&m),
            },
            Message::Binary(b) => {
                if self.cfg.kind == SessionKind::Terminal {
                    self.remember_terminal_output(&m);
                } else if let Some(rec) = self.recorder.as_mut() {
                    rec.picture(b);
                    if rec.take_resync() {
                        let _ = self.proto_in.send(Message::Text(json!({ "type": "refresh" }).to_string())).await;
                    }
                }
            }
            Message::Close(_) => closing = true,
            _ => {}
        }
        // A recorded desktop keeps drawing while nobody looks (#31); those who cannot see it
        // are not sent the pictures, and get a fresh one when they look again.
        let hidden_skip = self.records_pictures() && matches!(&m, Message::Binary(b) if matches!(b.first(), Some(0x01..=0x03)));
        if !owner_only {
            self.to_guests_filtered(&m, hidden_skip);
        }
        if hidden_skip && !self.owner_visible {
            return false;
        }
        if closing {
            for g in self.guests.values() {
                let _ = g.tx.try_send(close_msg("The shared session has ended"));
            }
        }
        // A desktop ended on purpose (Start > Disconnect): the notice and the close go out
        // at once, past pictures still waiting, so the browser does not take it for a
        // dropped connection and reconnect. Terminals keep order so their last output shows.
        let urgent = self.cfg.kind == SessionKind::Graphics
            && (closing || matches!(&m, Message::Text(t) if control_type(t).as_deref() == Some("ended")));
        if urgent {
            let _ = self.owner_urgent.send(m).await;
        } else {
            let _ = self.owner_tx.send(m).await;
        }
        closing
    }

    fn remember_terminal_output(&mut self, m: &Message) {
        if self.cfg.kind != SessionKind::Terminal {
            return;
        }
        let len = match m {
            Message::Text(t) => t.len(),
            Message::Binary(b) => b.len(),
            _ => return,
        };
        if let Some(rec) = self.recorder.as_mut() {
            match m {
                Message::Text(t) => rec.output(t.as_bytes()),
                Message::Binary(b) => rec.output(b),
                _ => {}
            }
        }
        self.term_buf.push_back(m.clone());
        self.term_buf_bytes += len;
        while self.term_buf_bytes > TERM_REPLAY_BYTES {
            match self.term_buf.pop_front() {
                Some(Message::Text(t)) => self.term_buf_bytes -= t.len(),
                Some(Message::Binary(b)) => self.term_buf_bytes -= b.len(),
                Some(_) => {}
                None => break,
            }
        }
    }

    /// Recording a desktop: the picture keeps coming even when nobody can see it.
    fn records_pictures(&self) -> bool {
        self.recorder.as_ref().is_some_and(|r| r.is_graphics())
    }

    fn to_guests(&mut self, m: &Message) {
        self.to_guests_filtered(m, false);
    }

    /// `skip_hidden`: leave out guests who cannot see the session right now.
    fn to_guests_filtered(&mut self, m: &Message, skip_hidden: bool) {
        for g in self.guests.values_mut() {
            if g.lagging || (skip_hidden && !g.visible) {
                continue;
            }
            if g.tx.try_send(m.clone()).is_err() {
                // Too slow to follow: skip ahead and give it a fresh picture once it catches up.
                g.lagging = true;
            }
        }
    }

    /// Video from Windows (#52) is passed to the browsers as it is: while someone watching
    /// cannot play it, the session asks Windows for pictures only, for everyone.
    async fn update_video(&mut self) {
        if self.cfg.protocol != "rdp" {
            return;
        }
        let allowed = self.guests.values().all(|g| g.video);
        if allowed != self.video_allowed {
            self.video_allowed = allowed;
            let _ = self.proto_in.send(Message::Text(json!({ "type": "video_allowed", "on": allowed }).to_string())).await;
        }
    }

    /// Guests that fell behind get a fresh start once their queue has emptied.
    async fn resync_lagging(&mut self) {
        let ready: Vec<u64> = self
            .guests
            .iter()
            .filter(|(_, g)| g.lagging && g.tx.capacity() == GUEST_QUEUE)
            .map(|(id, _)| *id)
            .collect();
        for id in ready {
            if let Some(g) = self.guests.get_mut(&id) {
                g.lagging = false;
            }
            self.send_start_state(id, true).await;
        }
    }

    // ---- input from the owner ----

    async fn from_owner(&mut self, m: Message) {
        if let Message::Binary(b) = &m {
            if b.first() == Some(&picture::PACKET_ACK) {
                if let Some(flow) = &self.picture_flow {
                    flow.drawn();
                }
                return;
            }
        }
        if let Message::Text(t) = &m {
            if let Some(v) = parse_control(t) {
                match v.get("type").and_then(|x| x.as_str()) {
                    Some("visibility") => {
                        let was = self.owner_visible;
                        self.owner_visible = v.get("visible").and_then(|x| x.as_bool()).unwrap_or(true);
                        if self.owner_visible && !was && self.records_pictures() {
                            let _ = self.proto_in.send(Message::Text(json!({ "type": "refresh" }).to_string())).await;
                        }
                        self.update_visibility().await;
                        return;
                    }
                    Some("resize") => {
                        if let (Some(c), Some(r)) = (v.get("cols").and_then(|x| x.as_u64()), v.get("rows").and_then(|x| x.as_u64())) {
                            self.cols = c.min(u16::MAX as u64) as u16;
                            self.rows = r.min(u16::MAX as u64) as u16;
                            if self.cfg.kind == SessionKind::Terminal {
                                let size = self.term_size_msg();
                                self.to_guests(&size);
                                if let Some(rec) = self.recorder.as_mut() {
                                    rec.resize(self.cols, self.rows);
                                }
                            }
                        }
                    }
                    Some("share_create") => {
                        self.create_link(&v).await;
                        return;
                    }
                    Some("share_revoke") => {
                        if let Some(id) = v.get("link").and_then(|x| x.as_str()) {
                            self.revoke_link(id);
                            self.push_share_state().await;
                        }
                        return;
                    }
                    Some("share_kick") => {
                        if let Some(id) = v.get("viewer").and_then(|x| x.as_u64()) {
                            if let Some(g) = self.guests.remove(&id) {
                                let _ = g.tx.try_send(close_msg("The owner removed you from this session"));
                                (self.cfg.on_event)(ShareEvent::Removed { guest_name: g.name });
                                self.update_visibility().await;
                                self.push_share_state().await;
                            }
                        }
                        return;
                    }
                    _ => {}
                }
            }
        }
        if matches!(m, Message::Ping(_) | Message::Pong(_)) {
            return;
        }
        if self.cfg.view_only && !view_only_allows(&m) {
            return;
        }
        let _ = self.proto_in.send(m).await;
    }

    // ---- input from guests ----

    async fn from_guest(&mut self, gid: u64, m: Option<Message>) {
        let Some(m) = m.filter(|m| !matches!(m, Message::Close(_))) else {
            if let Some(g) = self.guests.remove(&gid) {
                (self.cfg.on_event)(ShareEvent::Left { guest_id: g.user_id, guest_name: g.name });
                self.update_visibility().await;
                self.push_share_state().await;
            }
            return;
        };
        let Some(g) = self.guests.get_mut(&gid) else { return };
        // A view-only connection gives no guest control, whatever the link said.
        let control = g.mode == ShareMode::Control && !self.cfg.view_only;
        match &m {
            Message::Text(t) => {
                if let Some(v) = parse_control(t) {
                    match v.get("type").and_then(|x| x.as_str()) {
                        Some("visibility") => {
                            let was = g.visible;
                            g.visible = v.get("visible").and_then(|x| x.as_bool()).unwrap_or(true);
                            if g.visible && !was && self.records_pictures() {
                                let _ = self.proto_in.send(Message::Text(json!({ "type": "refresh" }).to_string())).await;
                            }
                            self.update_visibility().await;
                            return;
                        }
                        // Only the owner sizes the session, answers password prompts and shares,
                        // and starts other apps in it (#50: those are checked against the owner's access).
                        Some("resize") | Some("auth") | Some("auth_cancel") | Some("app_launch") => return,
                        Some(t) if t.starts_with("share_") => return,
                        // Only Remote itself switches video (#52), by who is watching.
                        Some("video_allowed") => return,
                        Some("clipboard_push") if !(control && self.cfg.guest_clipboard) => return,
                        Some("refresh") => {}
                        _ if !control => return,
                        _ => {}
                    }
                } else if !control {
                    return;
                }
            }
            Message::Binary(_) if !control => return,
            // The microphone (#37) is the owner's: a guest's sound never reaches the session.
            Message::Binary(b) if b.first() == Some(&0x11) => return,
            // Only the owner's browser paces the picture (#40) and the video (#52).
            Message::Binary(b) if b.first() == Some(&picture::PACKET_ACK) => return,
            Message::Binary(b) if b.first() == Some(&crate::protocols::rdp_client::graphics::PACKET_VIDEO_DECODED) => return,
            Message::Binary(_) => {}
            _ => return,
        }
        let _ = self.proto_in.send(m).await;
    }

    /// Screen updates pause only when nobody can see the session (#7).
    async fn update_visibility(&mut self) {
        if self.cfg.kind != SessionKind::Graphics {
            return;
        }
        let visible = self.owner_visible || self.guests.values().any(|g| g.visible) || self.records_pictures();
        if visible != self.sent_visible {
            self.sent_visible = visible;
            let _ = self.proto_in.send(Message::Text(json!({ "type": "visibility", "visible": visible }).to_string())).await;
        }
    }

    // ---- guests joining ----

    async fn attach(&mut self, guest: Guest, link_id: String, mode: ShareMode, guest_in: mpsc::Sender<(u64, Option<Message>)>) {
        let Guest { user_id, name, ws, video } = guest;
        let (mut sink, mut stream) = ws.split();
        if self.guests.len() >= MAX_GUESTS || !self.links.iter().any(|l| l.id == link_id) {
            let _ = sink.send(close_msg("This share link is no longer valid")).await;
            return;
        }
        let gid = self.next_guest;
        self.next_guest += 1;

        let (tx, mut rx) = mpsc::channel::<Message>(GUEST_QUEUE);
        tokio::spawn(async move {
            while let Some(m) = rx.recv().await {
                let closing = matches!(m, Message::Close(_));
                if sink.send(m).await.is_err() || closing {
                    break;
                }
            }
            let _ = sink.close().await;
        });
        tokio::spawn(async move {
            while let Some(m) = stream.next().await {
                match m {
                    Ok(m) => {
                        if guest_in.send((gid, Some(m))).await.is_err() {
                            return;
                        }
                    }
                    Err(_) => break,
                }
            }
            let _ = guest_in.send((gid, None)).await;
        });

        (self.cfg.on_event)(ShareEvent::Joined { guest_id: user_id.clone(), guest_name: name.clone(), mode });
        self.guests.insert(gid, GuestConn { user_id, name, mode, link_id, tx, visible: true, lagging: false, video });
        self.send_start_state(gid, false).await;
        self.update_visibility().await;
        self.push_share_state().await;
    }

    /// What a guest needs to see the session as it is now.
    async fn send_start_state(&mut self, gid: u64, resync: bool) {
        let Some(g) = self.guests.get(&gid) else { return };
        let tx = g.tx.clone();
        if !resync {
            let _ = tx.try_send(Message::Text(
                json!({
                    "type": "shared",
                    "owner": self.cfg.owner_name,
                    "mode": g.mode.as_str(),
                    "protocol": self.cfg.protocol,
                    "recording": self.recorder.is_some(),
                })
                .to_string(),
            ));
        }
        match self.cfg.kind {
            SessionKind::Graphics => {
                if let Some(init) = &self.last_init {
                    let _ = tx.try_send(init.clone());
                }
                // A full redraw reaches everyone, including the new guest.
                let _ = self.proto_in.send(Message::Text(json!({ "type": "refresh" }).to_string())).await;
            }
            SessionKind::Terminal => {
                if resync {
                    let _ = tx.try_send(Message::Text(json!({ "type": "term_reset" }).to_string()));
                }
                let _ = tx.try_send(self.term_size_msg());
                for m in &self.term_buf {
                    if tx.try_send(m.clone()).is_err() {
                        break;
                    }
                }
                // Nudge full-screen programs (tmux, editors) into redrawing.
                let (cols, rows) = (self.cols, self.rows);
                if rows > 2 {
                    let proto = self.proto_in.clone();
                    tokio::spawn(async move {
                        let resize = |r: u16| Message::Text(json!({ "type": "resize", "cols": cols, "rows": r }).to_string());
                        let _ = proto.send(resize(rows - 1)).await;
                        tokio::time::sleep(std::time::Duration::from_millis(120)).await;
                        let _ = proto.send(resize(rows)).await;
                    });
                }
            }
        }
    }

    fn term_size_msg(&self) -> Message {
        Message::Text(json!({ "type": "term_size", "cols": self.cols, "rows": self.rows }).to_string())
    }

    // ---- links ----

    async fn create_link(&mut self, v: &Value) {
        let control = v.get("mode").and_then(|x| x.as_str()) == Some("control");
        let (can_share, can_share_control) = (self.cfg.share_rights)();
        let refuse = if !can_share {
            Some("Sharing is turned off by the administrator")
        } else if control && !can_share_control {
            Some("Only watch-only links are allowed by the administrator")
        } else if self.links.len() >= MAX_LINKS {
            Some("Too many share links for this session")
        } else {
            None
        };
        if let Some(msg) = refuse {
            let _ = self.owner_tx.send(Message::Text(json!({ "type": "share_error", "message": msg }).to_string())).await;
            return;
        }
        let mode = if control { ShareMode::Control } else { ShareMode::View };
        let minutes = v.get("minutes").and_then(|x| x.as_i64()).filter(|m| *m > 0).map(|m| m.min(7 * 24 * 60));
        let link = ShareLink {
            id: new_token(6),
            token: new_token(24),
            session_id: self.session_id.clone(),
            mode,
            expires_at: minutes.map(|m| now_secs() + m * 60),
            owner_name: self.cfg.owner_name.clone(),
            conn_name: self.cfg.conn_name.clone(),
            conn_icon: self.cfg.conn_icon.clone(),
            protocol: self.cfg.protocol.clone(),
            cmd: self.cmd_tx.clone(),
        };
        self.registry.insert(link.clone());
        self.links.push(link);
        (self.cfg.on_event)(ShareEvent::Created { mode, minutes });
        self.push_share_state().await;
    }

    /// Cancel a link: nobody can join with it any more, and its guests are disconnected.
    fn revoke_link(&mut self, id: &str) {
        let Some(pos) = self.links.iter().position(|l| l.id == id) else { return };
        let link = self.links.remove(pos);
        self.registry.remove(&link.token);
        let gone: Vec<u64> = self.guests.iter().filter(|(_, g)| g.link_id == link.id).map(|(k, _)| *k).collect();
        for gid in gone {
            if let Some(g) = self.guests.remove(&gid) {
                let _ = g.tx.try_send(close_msg("The share link was cancelled"));
            }
        }
        (self.cfg.on_event)(ShareEvent::Revoked);
    }

    /// Expired links can no longer be used to join (guests already in stay).
    async fn prune_links(&mut self) {
        let now = now_secs();
        let before = self.links.len();
        let registry = self.registry.clone();
        self.links.retain(|l| {
            let keep = !l.expired(now);
            if !keep {
                registry.remove(&l.token);
            }
            keep
        });
        if self.links.len() != before {
            self.push_share_state().await;
        }
    }

    async fn push_share_state(&mut self) {
        let links: Vec<Value> = self
            .links
            .iter()
            .map(|l| json!({ "id": l.id, "token": l.token, "mode": l.mode.as_str(), "expires_at": l.expires_at }))
            .collect();
        let mut viewers: Vec<(u64, &GuestConn)> = self.guests.iter().map(|(k, g)| (*k, g)).collect();
        viewers.sort_by_key(|(k, _)| *k);
        let viewers: Vec<Value> = viewers
            .iter()
            .map(|(id, g)| json!({ "id": id, "name": g.name, "mode": g.mode.as_str() }))
            .collect();
        let _ = self
            .owner_tx
            .send(Message::Text(json!({ "type": "share_state", "links": links, "viewers": viewers }).to_string()))
            .await;
    }

    fn finish(&mut self) {
        if let Some(mut rec) = self.recorder.take() {
            rec.finish();
        }
        self.registry.remove_session(&self.session_id);
        for (_, g) in self.guests.drain() {
            let _ = g.tx.try_send(close_msg("The shared session has ended"));
        }
        if !self.links.is_empty() {
            info!("Session relay: shared session ended, {} link(s) closed", self.links.len());
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Sending to the owner's browser
// ---------------------------------------------------------------------------------------------

/// Internet mode: updates on their way to the browser and not yet drawn.
#[derive(Default)]
struct PictureFlow {
    in_flight: AtomicUsize,
    drawn: Notify,
}

impl PictureFlow {
    /// The browser drew one update.
    fn drawn(&self) {
        let _ = self.in_flight.fetch_update(Ordering::Relaxed, Ordering::Relaxed, |n| n.checked_sub(1));
        self.drawn.notify_one();
    }
}

/// Updates allowed on their way at once: two hides the round trip without letting the
/// picture fall behind.
const IN_FLIGHT: usize = 2;
/// A browser that has not answered for this long is not waited for any more (a lost answer
/// must never freeze the picture).
const DRAWN_GIVE_UP: Duration = Duration::from_secs(10);

/// Local network: everything in order; urgent messages (a desktop's "ended" and close) first,
/// pictures still queued after a close are dropped.
async fn write_owner_lan<S>(mut sink: S, mut rx: mpsc::Receiver<Message>, mut urgent_rx: mpsc::Receiver<Message>)
where
    S: Sink<Message> + Unpin,
{
    loop {
        let m = tokio::select! {
            biased;
            Some(m) = urgent_rx.recv() => m,
            m = rx.recv() => match m {
                Some(m) => m,
                None => break,
            },
        };
        let closing = matches!(m, Message::Close(_));
        if sink.send(m).await.is_err() || closing {
            break;
        }
    }
    let _ = sink.close().await;
}

/// Internet mode (#40): plain pictures go into a copy of the screen instead of straight out;
/// the changed parts leave compressed whenever the browser is ready for more. Everything
/// else (sound, notices, size changes) goes out at once, in order.
async fn write_owner_internet<S>(
    mut sink: S,
    mut rx: mpsc::Receiver<Message>,
    mut urgent_rx: mpsc::Receiver<Message>,
    flow: Arc<PictureFlow>,
) where
    S: Sink<Message> + Unpin,
{
    let mut screen = picture::Screen::default();
    let mut waiting_since = Instant::now();
    'outer: loop {
        let pending = screen.has_changes();
        if pending && flow.in_flight.load(Ordering::Relaxed) < IN_FLIGHT {
            let pieces = screen.take_changes();
            let Ok(pkt) = tokio::task::spawn_blocking(move || picture::encode_update(pieces)).await else {
                break;
            };
            flow.in_flight.fetch_add(1, Ordering::Relaxed);
            waiting_since = Instant::now();
            if sink.send(Message::Binary(pkt)).await.is_err() {
                break;
            }
            continue;
        }
        tokio::select! {
            biased;
            Some(m) = urgent_rx.recv() => {
                if pass_internet(&mut sink, &mut screen, m).await {
                    break;
                }
            }
            m = rx.recv() => match m {
                Some(m) => {
                    if pass_internet(&mut sink, &mut screen, m).await {
                        break;
                    }
                }
                None => break,
            },
            _ = flow.drawn.notified(), if pending => waiting_since = Instant::now(),
            _ = tokio::time::sleep_until((waiting_since + DRAWN_GIVE_UP).into()), if pending => {
                flow.in_flight.store(0, Ordering::Relaxed);
                waiting_since = Instant::now();
            }
        }
        // Take in everything else already waiting, so quick changes merge into one update.
        while let Ok(m) = rx.try_recv() {
            if pass_internet(&mut sink, &mut screen, m).await {
                break 'outer;
            }
        }
    }
    let _ = sink.close().await;
}

/// One message on its way to the browser in internet mode. Returns true once the connection
/// is closed.
async fn pass_internet<S>(sink: &mut S, screen: &mut picture::Screen, m: Message) -> bool
where
    S: Sink<Message> + Unpin,
{
    match &m {
        Message::Binary(b) if picture::is_plain_picture(b) => {
            screen.apply(b);
            return false;
        }
        Message::Text(t) => {
            if let Some(v) = parse_control(t).filter(|v| v.get("type").and_then(|x| x.as_str()) == Some("init")) {
                let dim = |k: &str| v.get(k).and_then(|x| x.as_u64()).unwrap_or(0).min(u16::MAX as u64) as u16;
                // Changes not yet sent belong to the old size; the session redraws after this.
                screen.resize(dim("width"), dim("height"));
            }
        }
        _ => {}
    }
    let closing = matches!(m, Message::Close(_));
    sink.send(m).await.is_err() || closing
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

/// The `type` of a JSON control message, or `None` for terminal output / input.
fn control_type(t: &str) -> Option<String> {
    parse_control(t).and_then(|v| v.get("type").and_then(|x| x.as_str()).map(str::to_string))
}

/// What a view-only session still lets through (#46): messages that change how the session is
/// seen, never what happens in it. Everything binary (keys, mouse, microphone) and plain
/// text (terminal typing) is dropped.
fn view_only_allows(m: &Message) -> bool {
    let Message::Text(t) = m else { return false };
    let Some(v) = parse_control(t) else { return false };
    matches!(
        v.get("type").and_then(|x| x.as_str()).unwrap_or(""),
        // Size and redraw; staying connected; the SSH login prompt; app windows shown again or
        // brought forward from the app bar (#50); scrolling, Back/Forward, page dialogs and
        // light/dark in a web app.
        "resize" | "refresh" | "visibility" | "ping" | "auth" | "auth_cancel" | "app_restore" | "app_window" | "wheel" | "web_nav" | "web_dialog_reply" | "web_theme"
    )
}

fn parse_control(t: &str) -> Option<Value> {
    if !t.starts_with('{') {
        return None;
    }
    serde_json::from_str::<Value>(t).ok().filter(|v| v.get("type").is_some_and(|x| x.is_string()))
}

fn close_msg(reason: &'static str) -> Message {
    Message::Close(Some(CloseFrame { code: 4000, reason: reason.into() }))
}

fn now_secs() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

/// Random URL-safe token of `bytes` random bytes.
fn new_token(bytes: usize) -> String {
    use base64::Engine as _;
    let mut buf = vec![0u8; bytes];
    getrandom::getrandom(&mut buf).expect("random source");
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(buf)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn control_messages_are_told_apart_from_terminal_text() {
        assert_eq!(control_type(r#"{"type":"init","width":1}"#).as_deref(), Some("init"));
        assert_eq!(control_type("ls -la\r\n"), None);
        assert_eq!(control_type(r#"{"no_type":1}"#), None);
        assert_eq!(control_type("{ not json"), None);
    }

    #[test]
    fn view_only_lets_only_looking_through() {
        let text = |t: &str| Message::Text(t.to_string());
        assert!(view_only_allows(&text(r#"{"type":"resize","cols":80,"rows":24}"#)));
        assert!(view_only_allows(&text(r#"{"type":"refresh"}"#)));
        assert!(view_only_allows(&text(r#"{"type":"auth","password":"x"}"#)));
        assert!(view_only_allows(&text(r#"{"type":"wheel","dy":100}"#)));
        // Typing, pasting and picking are input.
        assert!(!view_only_allows(&text("rm -rf /\r")));
        assert!(!view_only_allows(&text(r#"{"type":"clipboard_push","text":"x"}"#)));
        assert!(!view_only_allows(&text(r#"{"type":"web_select_pick","id":"1","index":0}"#)));
        assert!(!view_only_allows(&text(r#"{"type":"something_new"}"#)));
        // Mouse, keys and microphone.
        assert!(!view_only_allows(&Message::Binary(vec![0x02, 1, 0, 10, 0, 10])));
        assert!(!view_only_allows(&Message::Binary(vec![0x04, 1, 0x1e, 0, 0, 97])));
        assert!(!view_only_allows(&Message::Binary(vec![0x11, 0, 0])));
    }

    #[test]
    fn tokens_are_url_safe_and_unique() {
        let a = new_token(24);
        let b = new_token(24);
        assert_ne!(a, b);
        assert_eq!(a.len(), 32);
        assert!(a.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'));
    }
}
