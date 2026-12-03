//! Virtual machines (#9, step 1): Proxmox servers in Admin > Virtual machines, a connection
//! linked to one VM, its power state on the connection cards, and Start / Shut down /
//! Reboot / Force stop for admins (each in the activity log).
//!
//! Remote talks to the Proxmox API with an API token (stored encrypted). A server with a
//! self-made certificate is trusted by the certificate's SHA-256 fingerprint, which the
//! admin confirms once ("trust this certificate"); the token is never sent before the
//! certificate checks out.

use super::*;
use crate::db::VmServer;
use parking_lot::Mutex;
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::crypto::CryptoProvider;
use rustls::pki_types::{CertificateDer, ServerName, UnixTime};
use rustls::{DigitallySignedStruct, SignatureScheme};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::LazyLock;
use std::time::{Duration, Instant};

const TIMEOUT: Duration = Duration::from_secs(10);
/// How long a server's VM list is reused for the cards.
const STATE_CACHE: Duration = Duration::from_secs(5);

type ApiResult<T> = Result<T, (StatusCode, Json<Value>)>;

fn err(code: StatusCode, msg: &str) -> (StatusCode, Json<Value>) {
    (code, Json(json!({ "error": msg })))
}

fn db_err(e: impl std::fmt::Display) -> (StatusCode, Json<Value>) {
    err(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string())
}

// ---------------------------------------------------------------- the link on a connection

/// The VM a connection is linked to (`settings_json["vm"]`).
#[derive(Debug, Clone, PartialEq)]
pub struct VmLink {
    pub server: String,
    pub vmid: u32,
}

pub fn vm_link(settings_json: &str) -> Option<VmLink> {
    let v: Value = serde_json::from_str(settings_json).ok()?;
    let vm = v.get("vm")?;
    let server = vm.get("server")?.as_str()?.to_string();
    let vmid = u32::try_from(vm.get("vmid")?.as_u64()?).ok()?;
    (!server.is_empty() && vmid > 0).then_some(VmLink { server, vmid })
}

/// Only admins link connections to VMs: for anyone else the saved link stays as it was
/// (`old` = the settings before the save; None for a new connection).
pub fn keep_vm_link(new_settings: &str, old_settings: Option<&str>) -> String {
    let Ok(mut new) = serde_json::from_str::<Value>(new_settings) else {
        return new_settings.to_string();
    };
    let old_vm = old_settings
        .and_then(|o| serde_json::from_str::<Value>(o).ok())
        .and_then(|o| o.get("vm").cloned());
    if let Some(obj) = new.as_object_mut() {
        match old_vm {
            Some(vm) => {
                obj.insert("vm".into(), vm);
            }
            None => {
                obj.remove("vm");
            }
        }
    }
    new.to_string()
}

/// An admin's link must name a known server.
pub fn validate_vm_link(state: &AppState, settings_json: &str) -> Result<(), String> {
    let has_key = serde_json::from_str::<Value>(settings_json)
        .ok()
        .is_some_and(|v| v.get("vm").is_some_and(|vm| !vm.is_null()));
    if !has_key {
        return Ok(());
    }
    let link = vm_link(settings_json).ok_or("Choose the virtual machine again")?;
    match state.db.get_vm_server(&link.server) {
        Ok(Some(_)) => Ok(()),
        _ => Err("The chosen Proxmox server no longer exists".into()),
    }
}

// ---------------------------------------------------------------- certificates

/// Accepts exactly one certificate (by SHA-256), and remembers the one the server showed.
/// With no fingerprint it accepts nothing: used to read an unknown server's certificate
/// before anything secret is sent.
#[derive(Debug)]
struct Pinned {
    fingerprint: Option<Vec<u8>>,
    seen: Arc<Mutex<Option<String>>>,
    provider: Arc<CryptoProvider>,
}

pub fn fingerprint_text(der: &[u8]) -> String {
    Sha256::digest(der).iter().map(|b| format!("{b:02X}")).collect::<Vec<_>>().join(":")
}

fn parse_fingerprint(s: &str) -> Option<Vec<u8>> {
    let hex_text: String = s.chars().filter(|c| c.is_ascii_hexdigit()).collect();
    let bytes = hex::decode(hex_text).ok()?;
    (bytes.len() == 32).then_some(bytes)
}

impl ServerCertVerifier for Pinned {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _server_name: &ServerName<'_>,
        _ocsp: &[u8],
        _now: UnixTime,
    ) -> Result<ServerCertVerified, rustls::Error> {
        let got = Sha256::digest(end_entity.as_ref());
        *self.seen.lock() = Some(fingerprint_text(end_entity.as_ref()));
        match &self.fingerprint {
            Some(fp) if fp.as_slice() == got.as_slice() => Ok(ServerCertVerified::assertion()),
            Some(_) => Err(rustls::Error::General("certificate fingerprint changed".into())),
            None => Err(rustls::Error::General("certificate not trusted yet".into())),
        }
    }

    fn verify_tls12_signature(&self, message: &[u8], cert: &CertificateDer<'_>, dss: &DigitallySignedStruct) -> Result<HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls12_signature(message, cert, dss, &self.provider.signature_verification_algorithms)
    }

    fn verify_tls13_signature(&self, message: &[u8], cert: &CertificateDer<'_>, dss: &DigitallySignedStruct) -> Result<HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls13_signature(message, cert, dss, &self.provider.signature_verification_algorithms)
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.provider.signature_verification_algorithms.supported_schemes()
    }
}

/// An HTTP client for one server: normal certificate checks, or only the pinned certificate.
fn http_client(fingerprint: Option<&str>) -> Result<(reqwest::Client, Arc<Mutex<Option<String>>>), String> {
    let seen = Arc::new(Mutex::new(None));
    let builder = reqwest::Client::builder().timeout(TIMEOUT).connect_timeout(TIMEOUT);
    let builder = match fingerprint {
        None => builder,
        Some(fp) => {
            let pinned = parse_fingerprint(fp).ok_or("The saved certificate fingerprint is not valid")?;
            builder.use_preconfigured_tls(pinned_tls(Some(pinned), seen.clone())?)
        }
    };
    Ok((builder.build().map_err(|e| e.to_string())?, seen))
}

pub(super) fn pinned_tls(fingerprint: Option<Vec<u8>>, seen: Arc<Mutex<Option<String>>>) -> Result<rustls::ClientConfig, String> {
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let verifier = Pinned { fingerprint, seen, provider: provider.clone() };
    Ok(rustls::ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .map_err(|e| e.to_string())?
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(verifier))
        .with_no_client_auth())
}

/// The certificate an unknown server shows. Nothing is sent but the TLS handshake.
async fn peek_certificate(base: &str) -> Option<String> {
    let seen = Arc::new(Mutex::new(None));
    let tls = pinned_tls(None, seen.clone()).ok()?;
    let client = reqwest::Client::builder().timeout(TIMEOUT).use_preconfigured_tls(tls).build().ok()?;
    let _ = client.get(format!("{base}/api2/json/version")).send().await;
    let fp = seen.lock().clone();
    fp
}

// ---------------------------------------------------------------- the Proxmox API

/// Normalise what the admin typed: https, port 8006 when none is given, no path.
pub fn normalize_url(input: &str) -> Result<String, String> {
    let t = input.trim().trim_end_matches('/');
    if t.is_empty() {
        return Err("Enter the Proxmox server's address".into());
    }
    let with_scheme = if t.contains("://") { t.to_string() } else { format!("https://{t}") };
    let u = url::Url::parse(&with_scheme).map_err(|_| "The address does not look right".to_string())?;
    if u.scheme() != "https" {
        return Err("Proxmox is reached over https".into());
    }
    let host = u.host_str().ok_or("The address has no host name")?;
    let host = if host.contains(':') && !host.starts_with('[') { format!("[{host}]") } else { host.to_string() };
    // The parser drops an explicit :443 (the https default), so look for it in what was typed.
    let authority = with_scheme.split("://").nth(1).unwrap_or("").split(['/', '?', '#']).next().unwrap_or("");
    let port = u.port().unwrap_or(if authority.ends_with(":443") { 443 } else { 8006 });
    Ok(format!("https://{}:{}", host, port))
}

#[derive(Debug)]
pub enum PveError {
    /// The certificate is not trusted (fingerprint of what the server showed, when known).
    Certificate(Option<String>),
    /// The pinned certificate was replaced.
    CertificateChanged(Option<String>),
    Unreachable(String),
    /// The token was refused.
    Auth,
    /// The token may not do this.
    Forbidden(String),
    Other(String),
}

impl PveError {
    pub fn describe(&self) -> String {
        match self {
            PveError::Certificate(_) => "The server's certificate is not trusted. If this is your own Proxmox server with its own certificate, compare the fingerprint below with the one shown in Proxmox (the node > System > Certificates) and trust it.".into(),
            PveError::CertificateChanged(_) => "The server's certificate is not the one that was trusted. If the certificate was renewed on purpose, test again and trust the new one.".into(),
            PveError::Unreachable(m) => format!("Could not reach the server: {m}"),
            PveError::Auth => "Proxmox refused the API token: check the token ID and secret.".into(),
            PveError::Forbidden(m) => format!("The API token is not allowed to do this: {m}"),
            PveError::Other(m) => m.clone(),
        }
    }

    pub fn fingerprint(&self) -> Option<&str> {
        match self {
            PveError::Certificate(f) | PveError::CertificateChanged(f) => f.as_deref(),
            _ => None,
        }
    }
}

fn error_chain(e: &dyn std::error::Error) -> String {
    let mut text = e.to_string();
    let mut cur = e.source();
    while let Some(s) = cur {
        text.push_str(": ");
        text.push_str(&s.to_string());
        cur = s.source();
    }
    text
}

pub struct Pve {
    base: String,
    auth: String,
    fingerprint: Option<String>,
    client: reqwest::Client,
    seen: Arc<Mutex<Option<String>>>,
}

impl Pve {
    pub fn new(url: &str, token_id: &str, token_secret: &str, fingerprint: Option<&str>) -> Result<Self, PveError> {
        let base = normalize_url(url).map_err(PveError::Other)?;
        let (client, seen) = http_client(fingerprint).map_err(PveError::Other)?;
        Ok(Self {
            base,
            auth: format!("PVEAPIToken={}={}", token_id.trim(), token_secret.trim()),
            fingerprint: fingerprint.map(str::to_string),
            client,
            seen,
        })
    }

    pub fn for_server(s: &VmServer, secret: &str) -> Result<Self, PveError> {
        let token = s
            .token_secret_enc
            .as_deref()
            .ok_or_else(|| PveError::Other("No API token secret is saved for this server".into()))
            .and_then(|enc| decrypt_secret(enc, secret).map_err(|_| PveError::Other("The saved API token secret cannot be read; enter it again".into())))?;
        Self::new(&s.url, &s.token_id, &token, s.fingerprint.as_deref())
    }

    async fn send(&self, req: reqwest::RequestBuilder) -> Result<Value, PveError> {
        let resp = match req.header("Authorization", &self.auth).send().await {
            Ok(r) => r,
            Err(e) => {
                let text = error_chain(&e);
                let lower = text.to_lowercase();
                if self.fingerprint.is_some() && lower.contains("fingerprint changed") {
                    return Err(PveError::CertificateChanged(self.seen.lock().clone()));
                }
                if lower.contains("certificate") || lower.contains("unknownissuer") {
                    return Err(PveError::Certificate(peek_certificate(&self.base).await));
                }
                if e.is_timeout() {
                    return Err(PveError::Unreachable("no answer in time".into()));
                }
                return Err(PveError::Unreachable(text));
            }
        };
        let status = resp.status();
        let body: Value = resp.json().await.unwrap_or(Value::Null);
        let message = body.get("message").and_then(|m| m.as_str()).unwrap_or("").trim().to_string();
        match status.as_u16() {
            200..=299 => Ok(body.get("data").cloned().unwrap_or(Value::Null)),
            401 => Err(PveError::Auth),
            403 => Err(PveError::Forbidden(if message.is_empty() { "permission denied".into() } else { message })),
            _ => Err(PveError::Other(if message.is_empty() { format!("Proxmox answered {status}") } else { message })),
        }
    }

    async fn get(&self, path: &str) -> Result<Value, PveError> {
        self.send(self.client.get(format!("{}/api2/json{}", self.base, path))).await
    }

    async fn post(&self, path: &str) -> Result<Value, PveError> {
        self.send(self.client.post(format!("{}/api2/json{}", self.base, path))).await
    }

    pub async fn version(&self) -> Result<String, PveError> {
        let v = self.get("/version").await?;
        Ok(v.get("version").and_then(|x| x.as_str()).unwrap_or("?").to_string())
    }

    /// All VMs and containers the token may see.
    pub async fn list(&self) -> Result<Vec<VmInfo>, PveError> {
        let data = self.get("/cluster/resources?type=vm").await?;
        let mut out: Vec<VmInfo> = data
            .as_array()
            .map(|a| a.iter().filter_map(VmInfo::from_resource).collect())
            .unwrap_or_default();
        out.sort_by_key(|v| v.vmid);
        Ok(out)
    }

    /// Power state including "paused" (which the overview reports as running).
    pub async fn refine_state(&self, vm: &mut VmInfo) {
        if vm.state != "running" {
            return;
        }
        if let Ok(cur) = self.get(&format!("/nodes/{}/{}/{}/status/current", vm.node, vm.kind, vm.vmid)).await {
            if cur.get("qmpstatus").and_then(|q| q.as_str()) == Some("paused") {
                vm.state = "paused".into();
            }
        }
    }

    /// What the token may do on /vms.
    pub async fn vm_permissions(&self) -> Result<(bool, bool), PveError> {
        let data = self.get("/access/permissions?path=/vms").await?;
        let p = data.get("/vms").cloned().unwrap_or(Value::Null);
        let has = |k: &str| p.get(k).and_then(|v| v.as_u64()).unwrap_or(0) == 1;
        Ok((has("VM.Audit"), has("VM.PowerMgmt")))
    }

    pub async fn power(&self, vm: &VmInfo, call: &str) -> Result<(), PveError> {
        self.post(&format!("/nodes/{}/{}/{}/status/{}", vm.node, vm.kind, vm.vmid, call)).await.map(|_| ())
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct VmInfo {
    pub vmid: u32,
    pub name: String,
    pub node: String,
    /// "qemu" (virtual machine) or "lxc" (container).
    pub kind: String,
    /// "running", "stopped", "paused" or what Proxmox reports.
    pub state: String,
    pub template: bool,
}

impl VmInfo {
    fn from_resource(r: &Value) -> Option<Self> {
        Some(Self {
            vmid: u32::try_from(r.get("vmid")?.as_u64()?).ok()?,
            name: r.get("name").and_then(|n| n.as_str()).unwrap_or("").to_string(),
            node: r.get("node")?.as_str()?.to_string(),
            kind: r.get("type")?.as_str()?.to_string(),
            state: r.get("status").and_then(|s| s.as_str()).unwrap_or("unknown").to_string(),
            template: r.get("template").and_then(|t| t.as_u64()).unwrap_or(0) == 1,
        })
    }
}

// ---------------------------------------------------------------- state for the cards

static STATES: LazyLock<Mutex<HashMap<String, (Instant, Result<Vec<VmInfo>, String>)>>> = LazyLock::new(Default::default);

fn forget_states(server_id: &str) {
    STATES.lock().remove(server_id);
}

/// The VMs of one server, reused for a few seconds so many open browsers ask Proxmox once.
async fn server_states(state: &AppState, server: &VmServer, wanted: &[u32]) -> Result<Vec<VmInfo>, String> {
    if let Some((at, cached)) = STATES.lock().get(&server.id) {
        if at.elapsed() < STATE_CACHE {
            return cached.clone();
        }
    }
    let secret = state.config.read().server.jwt_secret.clone();
    let result = async {
        let pve = Pve::for_server(server, &secret).map_err(|e| e.describe())?;
        let mut list = pve.list().await.map_err(|e| e.describe())?;
        let refine = list.iter_mut().filter(|v| wanted.contains(&v.vmid)).map(|v| pve.refine_state(v));
        futures_util::future::join_all(refine).await;
        Ok(list)
    }
    .await;
    STATES.lock().insert(server.id.clone(), (Instant::now(), result.clone()));
    result
}

/// Everyone: power state of the VMs behind the connections they can see.
pub async fn api_vm_states(State(state): State<AppState>, headers: HeaderMap) -> ApiResult<Json<Value>> {
    let claims = extract_claims(&state, &headers)?;
    let user = state.db.get_user_by_id(&claims.sub).map_err(db_err)?.ok_or_else(|| err(StatusCode::UNAUTHORIZED, "User not found"))?;
    let conns = state.db.list_connections_for_user(&user).map_err(db_err)?;
    let mut by_server: HashMap<String, Vec<(String, u32)>> = HashMap::new();
    for c in &conns {
        if let Some(link) = vm_link(&c.settings_json) {
            by_server.entry(link.server).or_default().push((c.id.clone(), link.vmid));
        }
    }
    let mut out = serde_json::Map::new();
    for (server_id, items) in by_server {
        let Ok(Some(server)) = state.db.get_vm_server(&server_id) else {
            for (cid, _) in items {
                out.insert(cid, json!({ "state": "unknown", "error": "The Proxmox server was removed" }));
            }
            continue;
        };
        let wanted: Vec<u32> = items.iter().map(|(_, v)| *v).collect();
        match server_states(&state, &server, &wanted).await {
            Ok(list) => {
                for (cid, vmid) in items {
                    let v = match list.iter().find(|v| v.vmid == vmid) {
                        Some(vm) => json!({ "state": vm.state, "vm": vm.name, "vmid": vmid }),
                        None => json!({ "state": "unknown", "error": format!("VM {vmid} was not found on {}", server.name) }),
                    };
                    out.insert(cid, v);
                }
            }
            Err(e) => {
                for (cid, _) in items {
                    out.insert(cid, json!({ "state": "unknown", "error": e }));
                }
            }
        }
    }
    Ok(Json(Value::Object(out)))
}

// ---------------------------------------------------------------- start on connect (step 2)

/// Default time to wait for a started VM to answer (Windows can take a while).
pub const DEFAULT_START_WAIT: u64 = 180;

/// Start (or resume) the linked VM when someone connects (`vm.start_on_connect`, on unless
/// switched off), waiting up to `vm.wait` seconds.
pub fn start_on_connect(settings_json: &str) -> Option<(VmLink, u64)> {
    let link = vm_link(settings_json)?;
    let v: Value = serde_json::from_str(settings_json).ok()?;
    let vm = v.get("vm")?;
    if vm.get("start_on_connect").and_then(|b| b.as_bool()) == Some(false) {
        return None;
    }
    let wait = vm.get("wait").and_then(|w| w.as_u64()).unwrap_or(DEFAULT_START_WAIT).clamp(30, 900);
    Some((link, wait))
}

/// Before connecting: make sure the VM runs and its port answers. Returns false (after telling
/// the browser why) when the session cannot go ahead. When Proxmox cannot be asked, the
/// connection is simply tried.
pub async fn start_before_connect(
    state: &AppState,
    socket: &mut crate::protocols::hub::HubSocket,
    host: &str,
    port: u16,
    name: &str,
    link: &VmLink,
    wait_secs: u64,
    audit: impl Fn(String),
) -> bool {
    use crate::protocols::wol::reachable;
    use axum::extract::ws::Message;
    let say = |m: Value| Message::Text(m.to_string());
    let Ok(Some(server)) = state.db.get_vm_server(&link.server) else {
        return true;
    };
    let secret = state.config.read().server.jwt_secret.clone();
    let pve = match Pve::for_server(&server, &secret) {
        Ok(p) => p,
        Err(e) => {
            tracing::warn!("VM start on connect: {}", e.describe());
            return true;
        }
    };
    let mut vm = match pve.list().await.map(|l| l.into_iter().find(|v| v.vmid == link.vmid)) {
        Ok(Some(vm)) => vm,
        Ok(None) => {
            tracing::warn!("VM start on connect: VM {} not found on {}", link.vmid, server.name);
            return true;
        }
        Err(e) => {
            tracing::warn!("VM start on connect: {}", e.describe());
            return true;
        }
    };
    pve.refine_state(&mut vm).await;
    let label = if vm.name.is_empty() { format!("VM {}", vm.vmid) } else { vm.name.clone() };
    let resume = match vm.state.as_str() {
        "running" => {
            if reachable(host, port, Duration::from_millis(1500)).await {
                return true;
            }
            None // already starting: just wait for it
        }
        "stopped" => Some(false),
        "paused" => Some(true),
        _ => return true,
    };
    if let Some(resume) = resume {
        if let Err(e) = pve.power(&vm, if resume { "resume" } else { "start" }).await {
            let _ = socket
                .send(say(json!({ "type": "error", "message": format!("Could not start {}: {}", name, e.describe()) })))
                .await;
            return false;
        }
        forget_states(&server.id);
        note_started(link);
        audit(format!("{} (on connect): VM {} ({}) on {}", if resume { "resume" } else { "start" }, vm.vmid, vm.name, server.name));
    }
    let _ = socket
        .send(say(json!({ "type": "waking", "via": "vm", "resume": resume == Some(true), "vm": label, "seconds": wait_secs })))
        .await;
    let start = Instant::now();
    while start.elapsed() < Duration::from_secs(wait_secs) {
        tokio::time::sleep(Duration::from_secs(3)).await;
        if reachable(host, port, Duration::from_secs(2)).await {
            // The port opens before the login screen is quite ready.
            let settle = if resume == Some(true) { 1 } else { 5 };
            tokio::time::sleep(Duration::from_secs(settle)).await;
            return true;
        }
    }
    let _ = socket
        .send(say(json!({ "type": "error", "message": format!("{} did not start within {} seconds", name, wait_secs) })))
        .await;
    false
}

// ---------------------------------------------------------------- idle policy (step 4)

/// What happens to a linked VM when nobody has used it through Remote for a while.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum IdleAction {
    Shutdown,
    Pause,
}

pub const DEFAULT_IDLE_MINUTES: u64 = 30;
/// A shutdown the guest ignores is asked again this often, at most this many times.
const IDLE_RETRY: Duration = Duration::from_secs(600);
const IDLE_TRIES: u32 = 3;

/// `vm.idle` ("shutdown" / "pause"; anything else = leave it running) after `vm.idle_minutes`.
pub fn idle_policy(settings_json: &str) -> Option<(VmLink, IdleAction, u64)> {
    let link = vm_link(settings_json)?;
    let v: Value = serde_json::from_str(settings_json).ok()?;
    let vm = v.get("vm")?;
    let action = match vm.get("idle").and_then(|a| a.as_str()) {
        Some("shutdown") => IdleAction::Shutdown,
        Some("pause") => IdleAction::Pause,
        _ => return None,
    };
    let minutes = vm.get("idle_minutes").and_then(|m| m.as_u64()).unwrap_or(DEFAULT_IDLE_MINUTES).clamp(5, 1440);
    Some((link, action, minutes))
}

type VmKey = (String, u32);

/// When Remote last switched a VM on (power button or connecting): the idle time counts from then.
static STARTED: LazyLock<Mutex<HashMap<VmKey, Instant>>> = LazyLock::new(Default::default);

fn note_started(link: &VmLink) {
    STARTED.lock().insert((link.server.clone(), link.vmid), Instant::now());
}

struct Acted {
    at: Instant,
    tries: u32,
    /// The idle period this was for (a new session or start begins a new one).
    since: Instant,
}

static ACTED: LazyLock<Mutex<HashMap<VmKey, Acted>>> = LazyLock::new(Default::default);

/// Check idle VMs once a minute.
pub fn spawn_idle_watch(state: AppState) {
    tokio::spawn(async move {
        let boot = Instant::now();
        let mut tick = tokio::time::interval(Duration::from_secs(60));
        loop {
            tick.tick().await;
            idle_round(&state, boot).await;
        }
    });
}

async fn idle_round(state: &AppState, boot: Instant) {
    struct Vm {
        link: VmLink,
        conns: Vec<(String, String)>,
        policy: Option<(IdleAction, u64)>,
    }
    let Ok(rows) = state.db.list_vm_linked_connections() else { return };
    let mut vms: HashMap<VmKey, Vm> = HashMap::new();
    for (id, name, settings) in rows {
        let Some(link) = vm_link(&settings) else { continue };
        let entry = vms
            .entry((link.server.clone(), link.vmid))
            .or_insert_with(|| Vm { link: link.clone(), conns: Vec::new(), policy: None });
        entry.conns.push((id, name));
        // Several connections to one VM: the longest wait wins.
        if let Some((_, action, minutes)) = idle_policy(&settings) {
            if entry.policy.is_none_or(|(_, m)| minutes > m) {
                entry.policy = Some((action, minutes));
            }
        }
    }
    for (key, vm) in vms {
        let Some((action, minutes)) = vm.policy else { continue };
        if vm.conns.iter().any(|(id, _)| state.active.count(id) > 0) {
            ACTED.lock().remove(&key);
            continue;
        }
        let mut since = boot;
        for (id, _) in &vm.conns {
            if let Some(t) = state.active.last_end(id) {
                since = since.max(t);
            }
        }
        if let Some(t) = STARTED.lock().get(&key) {
            since = since.max(*t);
        }
        if since.elapsed() < Duration::from_secs(minutes * 60) {
            continue;
        }
        let tries = match ACTED.lock().get(&key) {
            Some(a) if a.since == since && (a.tries >= IDLE_TRIES || a.at.elapsed() < IDLE_RETRY) => continue,
            Some(a) if a.since == since => a.tries,
            _ => 0,
        };
        let Ok(Some(server)) = state.db.get_vm_server(&vm.link.server) else { continue };
        let secret = state.config.read().server.jwt_secret.clone();
        let Ok(pve) = Pve::for_server(&server, &secret) else { continue };
        let found = match pve.list().await {
            Ok(list) => list.into_iter().find(|v| v.vmid == vm.link.vmid),
            Err(e) => {
                tracing::warn!("Idle VMs: {}: {}", server.name, e.describe());
                continue;
            }
        };
        let Some(mut info) = found else { continue };
        pve.refine_state(&mut info).await;
        let (call, label) = match (info.state.as_str(), action) {
            ("running", IdleAction::Shutdown) => ("shutdown", "shut down"),
            ("running", IdleAction::Pause) => ("suspend", "pause"),
            _ => {
                // Already off or paused: nothing to do in this idle period.
                ACTED.lock().insert(key, Acted { at: Instant::now(), tries: IDLE_TRIES, since });
                continue;
            }
        };
        let result = pve.power(&info, call).await;
        forget_states(&server.id);
        let (cid, cname) = &vm.conns[0];
        let details = match &result {
            Ok(()) => format!("{label} after {minutes} minutes without Remote sessions: VM {} ({}) on {}", info.vmid, info.name, server.name),
            Err(e) => format!("could not {label} idle VM {} ({}) on {}: {}", info.vmid, info.name, server.name, e.describe()),
        };
        state.db.log_audit(None, "Remote", "VM_POWER", Some(cid), Some(cname), Some(&details), None);
        ACTED.lock().insert(key, Acted { at: Instant::now(), tries: tries + 1, since });
    }
}

// ---------------------------------------------------------------- power

/// Start, shut down, reboot or force stop the VM behind a connection: admins, and users
/// whose assignment has "Power" ticked.
#[derive(Deserialize)]
pub struct PowerPayload {
    pub action: String,
}

pub async fn api_vm_power(
    State(state): State<AppState>,
    headers: HeaderMap,
    ip: proxy::ClientIp,
    AxumPath(connection_id): AxumPath<String>,
    Json(p): Json<PowerPayload>,
) -> ApiResult<Json<Value>> {
    let claims = extract_claims(&state, &headers)?;
    // Admins, and users whose assignment allows it (step 3).
    let authz = authorize_connection(&state, &claims, &connection_id, "Power")?;
    if !authz.perms.can_power {
        state.db.log_audit(
            Some(&authz.user.id),
            &authz.user.username,
            "ACCESS_DENIED",
            Some(&authz.conn.id),
            Some(&authz.conn.name),
            Some(&format!("virtual machine power ({}) not allowed", p.action)),
            ip.as_opt(),
        );
        return Err(err(StatusCode::FORBIDDEN, "You may not start or stop this virtual machine"));
    }
    let conn = authz.conn;
    let link = vm_link(&conn.settings_json).ok_or_else(|| err(StatusCode::BAD_REQUEST, "This connection is not linked to a virtual machine"))?;
    let server = state.db.get_vm_server(&link.server).map_err(db_err)?.ok_or_else(|| err(StatusCode::BAD_REQUEST, "The Proxmox server of this VM was removed"))?;
    let secret = state.config.read().server.jwt_secret.clone();
    let fail = |e: PveError| err(StatusCode::BAD_GATEWAY, &e.describe());
    let pve = Pve::for_server(&server, &secret).map_err(fail)?;
    let mut vm = pve
        .list()
        .await
        .map_err(fail)?
        .into_iter()
        .find(|v| v.vmid == link.vmid)
        .ok_or_else(|| err(StatusCode::BAD_GATEWAY, &format!("VM {} was not found on {}", link.vmid, server.name)))?;
    pve.refine_state(&mut vm).await;

    let (call, done, label) = match (p.action.as_str(), vm.state.as_str()) {
        ("start", "running") => return Ok(Json(json!({ "message": format!("{} is already running", vm.name) }))),
        ("start", "paused") => ("resume", "Resuming", "resume"),
        ("start", _) => ("start", "Starting", "start"),
        ("shutdown" | "reboot" | "stop", "stopped") => return Ok(Json(json!({ "message": format!("{} is already off", vm.name) }))),
        ("shutdown", _) => ("shutdown", "Shutting down", "shut down"),
        ("reboot", _) => ("reboot", "Restarting", "reboot"),
        ("stop", _) => ("stop", "Force stopping", "force stop"),
        _ => return Err(err(StatusCode::BAD_REQUEST, "Unknown power action")),
    };
    pve.power(&vm, call).await.map_err(fail)?;
    forget_states(&server.id);
    if matches!(call, "start" | "resume") {
        note_started(&link);
    }
    state.db.log_audit(
        Some(&authz.user.id),
        &authz.user.username,
        "VM_POWER",
        Some(&conn.id),
        Some(&conn.name),
        Some(&format!("{label}: VM {} ({}) on {}", vm.vmid, vm.name, server.name)),
        ip.as_opt(),
    );
    Ok(Json(json!({ "message": format!("{done} {}…", if vm.name.is_empty() { format!("VM {}", vm.vmid) } else { vm.name.clone() }) })))
}

// ---------------------------------------------------------------- Admin > Virtual machines

fn public_server(s: &VmServer) -> Value {
    json!({
        "id": s.id,
        "name": s.name,
        "kind": s.kind,
        "url": s.url,
        "token_id": s.token_id,
        "has_secret": s.token_secret_enc.is_some(),
        "fingerprint": s.fingerprint,
    })
}

pub async fn api_list_vm_servers(State(state): State<AppState>, headers: HeaderMap) -> ApiResult<Json<Value>> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let list = state.db.list_vm_servers().map_err(db_err)?;
    Ok(Json(Value::Array(list.iter().map(public_server).collect())))
}

#[derive(Deserialize)]
pub struct VmServerPayload {
    pub name: String,
    pub url: String,
    pub token_id: String,
    /// New secret; omitted, null or "" keeps the saved one.
    pub token_secret: Option<String>,
    /// Trusted certificate fingerprint; null or "" = normal certificate checks.
    pub fingerprint: Option<String>,
}

/// Check the form and build the record (the saved secret is kept unless a new one is given).
fn server_from(p: VmServerPayload, old: Option<VmServer>, secret: &str) -> ApiResult<VmServer> {
    let bad = |m: &str| err(StatusCode::BAD_REQUEST, m);
    let url = normalize_url(&p.url).map_err(|e| bad(&e))?;
    let token_id = p.token_id.trim().to_string();
    if !token_id.contains('@') || !token_id.contains('!') {
        return Err(bad("The token ID looks like user@realm!name, for example remote@pve!remote"));
    }
    let fingerprint = match p.fingerprint.as_deref().map(str::trim).filter(|f| !f.is_empty()) {
        Some(f) => {
            let bytes = parse_fingerprint(f).ok_or_else(|| bad("The certificate fingerprint is not a SHA-256 fingerprint"))?;
            Some(bytes.iter().map(|b| format!("{b:02X}")).collect::<Vec<_>>().join(":"))
        }
        None => None,
    };
    let token_secret_enc = match p.token_secret.as_deref().map(str::trim).filter(|t| !t.is_empty()) {
        Some(t) => Some(encrypt_secret(t, secret).map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, &e))?),
        None => old.as_ref().and_then(|o| o.token_secret_enc.clone()),
    };
    let now = chrono::Utc::now().to_rfc3339();
    let name = p.name.trim();
    Ok(VmServer {
        id: old.as_ref().map(|o| o.id.clone()).unwrap_or_else(|| Uuid::new_v4().to_string()),
        name: if name.is_empty() { url.trim_start_matches("https://").to_string() } else { name.to_string() },
        kind: "proxmox".into(),
        url,
        token_id,
        token_secret_enc,
        fingerprint,
        created_at: old.as_ref().map(|o| o.created_at.clone()).unwrap_or_else(|| now.clone()),
        updated_at: now,
    })
}

fn audit_server(state: &AppState, claims: &Claims, action: &str, s: &VmServer) {
    state.db.log_audit(
        Some(&claims.sub),
        &claims.username,
        action,
        None,
        None,
        Some(&format!(
            "Proxmox server {} ({}), token {}{}",
            s.name,
            s.url,
            s.token_id,
            if s.fingerprint.is_some() { ", certificate trusted by fingerprint" } else { "" }
        )),
        None,
    );
}

pub async fn api_create_vm_server(State(state): State<AppState>, headers: HeaderMap, Json(p): Json<VmServerPayload>) -> ApiResult<Json<Value>> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let secret = state.config.read().server.jwt_secret.clone();
    let s = server_from(p, None, &secret)?;
    if s.token_secret_enc.is_none() {
        return Err(err(StatusCode::BAD_REQUEST, "Enter the API token secret"));
    }
    state.db.save_vm_server(&s).map_err(db_err)?;
    audit_server(&state, &claims, "VM_SERVER_ADDED", &s);
    Ok(Json(public_server(&s)))
}

pub async fn api_update_vm_server(
    State(state): State<AppState>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
    Json(p): Json<VmServerPayload>,
) -> ApiResult<Json<Value>> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let old = state.db.get_vm_server(&id).map_err(db_err)?.ok_or_else(|| err(StatusCode::NOT_FOUND, "Proxmox server not found"))?;
    let secret = state.config.read().server.jwt_secret.clone();
    let s = server_from(p, Some(old), &secret)?;
    state.db.save_vm_server(&s).map_err(db_err)?;
    forget_states(&s.id);
    audit_server(&state, &claims, "VM_SERVER_CHANGED", &s);
    Ok(Json(public_server(&s)))
}

pub async fn api_delete_vm_server(State(state): State<AppState>, headers: HeaderMap, AxumPath(id): AxumPath<String>) -> ApiResult<Json<Value>> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let old = state.db.get_vm_server(&id).map_err(db_err)?.ok_or_else(|| err(StatusCode::NOT_FOUND, "Proxmox server not found"))?;
    state.db.delete_vm_server(&id).map_err(db_err)?;
    forget_states(&id);
    audit_server(&state, &claims, "VM_SERVER_REMOVED", &old);
    Ok(Json(json!({ "message": "Removed" })))
}

#[derive(Deserialize)]
pub struct VmServerTestPayload {
    /// The saved server, when testing an edit (its secret is used if none is typed).
    pub id: Option<String>,
    pub server: VmServerPayload,
}

/// Admin: try the form as it is. Reports each step; an untrusted certificate comes back with
/// its fingerprint so the admin can choose to trust it.
pub async fn api_test_vm_server(State(state): State<AppState>, headers: HeaderMap, Json(p): Json<VmServerTestPayload>) -> ApiResult<Json<Value>> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let secret = state.config.read().server.jwt_secret.clone();
    let old = match &p.id {
        Some(id) => state.db.get_vm_server(id).map_err(db_err)?,
        None => None,
    };
    let s = server_from(p.server, old, &secret)?;
    let mut steps: Vec<Value> = Vec::new();
    let step = |steps: &mut Vec<Value>, ok: bool, text: String| steps.push(json!({ "ok": ok, "text": text }));
    let fail = |mut steps: Vec<Value>, e: PveError| {
        steps.push(json!({ "ok": false, "text": e.describe() }));
        Json(json!({ "ok": false, "steps": steps, "fingerprint": e.fingerprint() }))
    };
    if s.token_secret_enc.is_none() {
        step(&mut steps, false, "Enter the API token secret".into());
        return Ok(Json(json!({ "ok": false, "steps": steps })));
    }
    let pve = match Pve::for_server(&s, &secret) {
        Ok(p) => p,
        Err(e) => return Ok(fail(steps, e)),
    };
    match pve.version().await {
        Ok(v) => step(&mut steps, true, format!("Connected to Proxmox VE {v} at {}{}", s.url, if s.fingerprint.is_some() { " (trusted certificate)" } else { "" })),
        Err(e) => return Ok(fail(steps, e)),
    }
    match pve.vm_permissions().await {
        Ok((audit, power)) => {
            step(&mut steps, audit, if audit { "The token may see virtual machines (VM.Audit)".into() } else { "The token may not see virtual machines: give it VM.Audit on /vms".to_string() });
            step(&mut steps, power, if power { "The token may start and stop virtual machines (VM.PowerMgmt)".into() } else { "The token may not start or stop virtual machines: give it VM.PowerMgmt on /vms".to_string() });
        }
        Err(e) => return Ok(fail(steps, e)),
    }
    match pve.list().await {
        Ok(list) => {
            let vms = list.iter().filter(|v| !v.template).count();
            step(&mut steps, vms > 0, format!("{vms} virtual machine{} found", if vms == 1 { "" } else { "s" }));
        }
        Err(e) => return Ok(fail(steps, e)),
    }
    let ok = steps.iter().all(|s| s["ok"] == true);
    Ok(Json(json!({ "ok": ok, "steps": steps })))
}

/// Admin: the VMs of a saved server, for the connection editor.
pub async fn api_vm_server_vms(State(state): State<AppState>, headers: HeaderMap, AxumPath(id): AxumPath<String>) -> ApiResult<Json<Value>> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let server = state.db.get_vm_server(&id).map_err(db_err)?.ok_or_else(|| err(StatusCode::NOT_FOUND, "Proxmox server not found"))?;
    let secret = state.config.read().server.jwt_secret.clone();
    let pve = Pve::for_server(&server, &secret).map_err(|e| err(StatusCode::BAD_GATEWAY, &e.describe()))?;
    let list = pve.list().await.map_err(|e| err(StatusCode::BAD_GATEWAY, &e.describe()))?;
    Ok(Json(json!(list.into_iter().filter(|v| !v.template).collect::<Vec<_>>())))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn links_and_addresses() {
        assert_eq!(vm_link(r#"{"vm":{"server":"s1","vmid":100}}"#), Some(VmLink { server: "s1".into(), vmid: 100 }));
        assert_eq!(vm_link(r#"{"vm":null}"#), None);
        assert_eq!(vm_link(r#"{"vm":{"server":"","vmid":100}}"#), None);

        // Non-admins cannot add, change or remove a link.
        let kept = keep_vm_link(r#"{"a":1,"vm":{"server":"evil","vmid":1}}"#, Some(r#"{"vm":{"server":"s1","vmid":100}}"#));
        assert_eq!(vm_link(&kept), Some(VmLink { server: "s1".into(), vmid: 100 }));
        let kept = keep_vm_link(r#"{"a":1}"#, Some(r#"{"vm":{"server":"s1","vmid":100}}"#));
        assert_eq!(vm_link(&kept).map(|l| l.vmid), Some(100));
        let kept = keep_vm_link(r#"{"vm":{"server":"evil","vmid":1}}"#, None);
        assert_eq!(vm_link(&kept), None);

        assert_eq!(normalize_url("10.0.0.5").unwrap(), "https://10.0.0.5:8006");
        assert_eq!(normalize_url("https://pve.lan:443/").unwrap(), "https://pve.lan:443");
        assert_eq!(normalize_url("pve.lan:8006/#v1").unwrap(), "https://pve.lan:8006");
        assert!(normalize_url("http://pve.lan").is_err());

        let (l, wait) = start_on_connect(r#"{"vm":{"server":"s1","vmid":100}}"#).unwrap();
        assert_eq!((l.vmid, wait), (100, DEFAULT_START_WAIT), "on by default");
        assert!(start_on_connect(r#"{"vm":{"server":"s1","vmid":100,"start_on_connect":false}}"#).is_none());
        assert_eq!(start_on_connect(r#"{"vm":{"server":"s1","vmid":100,"wait":5}}"#).map(|x| x.1), Some(30));

        let (_, a, m) = idle_policy(r#"{"vm":{"server":"s1","vmid":100,"idle":"pause"}}"#).unwrap();
        assert_eq!((a, m), (IdleAction::Pause, DEFAULT_IDLE_MINUTES));
        assert_eq!(idle_policy(r#"{"vm":{"server":"s1","vmid":100,"idle":"shutdown","idle_minutes":1}}"#).map(|p| p.2), Some(5));
        assert!(idle_policy(r#"{"vm":{"server":"s1","vmid":100,"idle":"nothing"}}"#).is_none());
        assert!(idle_policy(r#"{"vm":{"server":"s1","vmid":100}}"#).is_none(), "off unless chosen");

        let fp = fingerprint_text(b"hello");
        assert_eq!(parse_fingerprint(&fp).map(|b| b.len()), Some(32));
        assert!(parse_fingerprint("AB:CD").is_none());
    }
}
