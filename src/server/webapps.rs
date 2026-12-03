//! Web apps (#44): web pages on the LAN (admin pages, dashboards) opened through a browser on
//! a browser host and shown in a pane as a picture, like a remote desktop. This file holds
//! the admin settings (on/off, browser host), the browser host test, the certificate check
//! for the connection editor and the checks of a web connection's address. The session
//! itself is in `protocols::web`.

use super::*;
use parking_lot::Mutex;
use serde::Serialize;
use std::time::Duration;

type ApiResult<T> = Result<T, (StatusCode, Json<Value>)>;

fn err(code: StatusCode, msg: &str) -> (StatusCode, Json<Value>) {
    (code, Json(json!({ "error": msg })))
}

fn db_err(e: impl std::fmt::Display) -> (StatusCode, Json<Value>) {
    err(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string())
}

const SETTINGS_KEY: &str = "web_apps";
const CHECK_TIMEOUT: Duration = Duration::from_secs(8);

/// Admin settings, stored in the database. Off until an admin switches web apps on.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct WebAppsSettings {
    pub enabled: bool,
    /// Where the browser's remote-control port answers, e.g. "browser:9222".
    pub browser_host: String,
}

impl WebAppsSettings {
    pub fn load(db: &crate::db::Database) -> Self {
        db.get_setting(SETTINGS_KEY).ok().flatten().and_then(|v| serde_json::from_str(&v).ok()).unwrap_or_default()
    }
}

/// The address of a web connection: http or https with a host; https when no scheme is typed.
pub fn normalize_web_url(input: &str) -> Result<url::Url, String> {
    let t = input.trim();
    if t.is_empty() {
        return Err("Enter the web page's address, for example https://10.0.0.5:8006".into());
    }
    let with_scheme = if t.contains("://") { t.to_string() } else { format!("https://{t}") };
    let u = url::Url::parse(&with_scheme).map_err(|_| "The web address does not look right".to_string())?;
    if !matches!(u.scheme(), "http" | "https") {
        return Err("A web app's address starts with https:// or http://".into());
    }
    if u.host_str().is_none_or(str::is_empty) {
        return Err("The web address has no host name".into());
    }
    if !u.username().is_empty() || u.password().is_some() {
        return Err("Leave the login out of the web address".into());
    }
    Ok(u)
}

/// The web address saved on a connection (settings "web_url").
pub fn web_url_of(settings_json: &str) -> Option<String> {
    serde_json::from_str::<Value>(settings_json).ok()?.get("web_url")?.as_str().map(str::to_string)
}

/// The certificate fingerprint the owner chose to trust (settings "web_cert").
pub fn trusted_cert_of(settings_json: &str) -> Option<String> {
    serde_json::from_str::<Value>(settings_json)
        .ok()?
        .get("web_cert")?
        .as_str()
        .map(str::to_string)
        .filter(|s| !s.trim().is_empty())
}

/// What a web page's certificate is like, as seen from the Remote server.
pub enum CertCheck {
    /// Plain http: nothing to check.
    NotHttps,
    /// Trusted by the usual certificate authorities.
    Trusted,
    /// Not trusted by the authorities (usually self-signed); its fingerprint.
    Untrusted(String),
}

/// Look at the certificate of `url`. Only the TLS handshake and one plain request are made.
pub async fn check_certificate(url: &url::Url) -> Result<CertCheck, String> {
    if url.scheme() != "https" {
        return Ok(CertCheck::NotHttps);
    }
    let normal = reqwest::Client::builder().timeout(CHECK_TIMEOUT).connect_timeout(CHECK_TIMEOUT).build().map_err(|e| e.to_string())?;
    match normal.head(url.as_str()).send().await {
        Ok(_) => return Ok(CertCheck::Trusted),
        Err(e) if e.is_timeout() => return Err(format!("{} did not answer in time", host_label(url))),
        Err(_) => {}
    }
    let seen = Arc::new(Mutex::new(None));
    let tls = vms::pinned_tls(None, seen.clone())?;
    let client = reqwest::Client::builder()
        .timeout(CHECK_TIMEOUT)
        .connect_timeout(CHECK_TIMEOUT)
        .use_preconfigured_tls(tls)
        .build()
        .map_err(|e| e.to_string())?;
    let _ = client.head(url.as_str()).send().await;
    let fp = seen.lock().clone();
    fp.map(CertCheck::Untrusted).ok_or_else(|| format!("Remote cannot reach {}", host_label(url)))
}

pub fn host_label(url: &url::Url) -> String {
    match url.port() {
        Some(p) => format!("{}:{}", url.host_str().unwrap_or(""), p),
        None => url.host_str().unwrap_or("").to_string(),
    }
}

/// Same fingerprint, ignoring case and separators.
pub fn same_fingerprint(a: &str, b: &str) -> bool {
    let clean = |s: &str| s.chars().filter(|c| c.is_ascii_hexdigit()).collect::<String>().to_ascii_uppercase();
    let (a, b) = (clean(a), clean(b));
    !a.is_empty() && a == b
}

/// A web connection being saved: its address must be valid; host and port are taken from it
/// (shown in lists, used for Wake-on-LAN and virtual machine checks).
pub(super) fn check_web_payload(p: &mut SaveConnectionPayload) -> Result<(), String> {
    if p.protocol != "web" {
        return Ok(());
    }
    let mut settings: Value = serde_json::from_str(p.settings_json.as_deref().unwrap_or("{}")).unwrap_or_else(|_| json!({}));
    let raw = settings.get("web_url").and_then(Value::as_str).unwrap_or("").to_string();
    let url = normalize_web_url(&raw)?;
    p.host = url.host_str().unwrap_or("").trim_start_matches('[').trim_end_matches(']').to_string();
    p.port = url.port_or_known_default().unwrap_or(443);
    settings["web_url"] = Value::String(url.to_string());
    p.settings_json = Some(settings.to_string());
    Ok(())
}

// ---------------------------------------------------------------- starting a session

/// What a web session needs from its connection.
pub(super) struct WebConn {
    pub settings_json: String,
    pub allow_clipboard: String,
    pub view_only: bool,
}

/// Check everything a web session needs (switched on, address, certificate), then run it.
pub(super) async fn run_session(
    mut socket: crate::protocols::hub::HubSocket,
    state: &AppState,
    conn: WebConn,
    perms: &crate::db::ConnectionUserPerms,
    must_record: bool,
    start: crate::protocols::web::WebStart,
) {
    match prepare(state, &conn, perms, must_record).await {
        Ok(params) => crate::protocols::web::handle_web_session(socket, params, start).await,
        Err(text) => {
            let msg = axum::extract::ws::Message::Text(json!({ "type": "error", "message": text }).to_string());
            let _ = socket.send(msg).await;
        }
    }
}

async fn prepare(
    state: &AppState,
    conn: &WebConn,
    perms: &crate::db::ConnectionUserPerms,
    must_record: bool,
) -> Result<crate::protocols::web::WebParams, String> {
    let (settings_json, allow_clipboard, view_only) = (conn.settings_json.as_str(), conn.allow_clipboard.as_str(), conn.view_only);
    if must_record {
        return Err("This web app must be recorded, but web apps cannot be recorded yet. Ask an administrator.".into());
    }
    let s = WebAppsSettings::load(&state.db);
    if !s.enabled || s.browser_host.trim().is_empty() {
        return Err("Web apps are switched off. An administrator can switch them on in Admin > Web apps.".into());
    }
    let url = normalize_web_url(&web_url_of(settings_json).ok_or("This web app has no address")?)?;
    let label = host_label(&url);
    let ignore_cert = match check_certificate(&url).await? {
        CertCheck::NotHttps | CertCheck::Trusted => false,
        CertCheck::Untrusted(fp) => match trusted_cert_of(settings_json) {
            Some(t) if same_fingerprint(&t, &fp) => true,
            Some(_) => {
                return Err(format!(
                    "The certificate of {label} has changed since it was trusted (it is now {fp}). If that is expected, trust the new one in the connection's settings."
                ))
            }
            None => {
                return Err(format!(
                    "The certificate of {label} is not trusted (fingerprint {fp}). Open the connection's settings and choose Trust this certificate."
                ))
            }
        },
    };
    Ok(crate::protocols::web::WebParams {
        url,
        browser_host: s.browser_host,
        ignore_cert,
        view_only,
        clipboard_out: perms.can_clipboard && matches!(allow_clipboard, "bidirectional" | "remote_to_host"),
        colors: crate::protocols::web::Colors::from_setting(
            serde_json::from_str::<Value>(settings_json).ok().as_ref().and_then(|v| v.get("web_colors")).and_then(Value::as_str),
        ),
        clipboard_in: !view_only && perms.can_clipboard && matches!(allow_clipboard, "bidirectional" | "host_to_remote"),
    })
}

// ---------------------------------------------------------------- API

/// Everyone: whether web apps are switched on (the Web connection type is shown then).
pub async fn api_web_apps_status(State(state): State<AppState>, headers: HeaderMap) -> ApiResult<Json<Value>> {
    extract_claims(&state, &headers)?;
    let s = WebAppsSettings::load(&state.db);
    Ok(Json(json!({ "enabled": s.enabled && !s.browser_host.trim().is_empty() })))
}

pub async fn api_get_web_apps(State(state): State<AppState>, headers: HeaderMap) -> ApiResult<Json<Value>> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    Ok(Json(serde_json::to_value(WebAppsSettings::load(&state.db)).map_err(db_err)?))
}

pub async fn api_set_web_apps(State(state): State<AppState>, headers: HeaderMap, Json(p): Json<WebAppsSettings>) -> ApiResult<Json<Value>> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let host = p.browser_host.trim().trim_end_matches('/').to_string();
    if !host.is_empty() {
        crate::protocols::web::parse_browser_host(&host).map_err(|e| err(StatusCode::BAD_REQUEST, &e))?;
    }
    if p.enabled && host.is_empty() {
        return Err(err(StatusCode::BAD_REQUEST, "To switch web apps on, enter the browser host's address"));
    }
    let s = WebAppsSettings { enabled: p.enabled, browser_host: host };
    state.db.set_setting(SETTINGS_KEY, &serde_json::to_string(&s).map_err(db_err)?).map_err(db_err)?;
    state.db.log_audit(
        Some(&claims.sub),
        &claims.username,
        "WEB_APPS_SETTINGS_CHANGED",
        None,
        None,
        Some(&format!("web apps {}, browser host {}", if s.enabled { "on" } else { "off" }, if s.browser_host.is_empty() { "-" } else { &s.browser_host })),
        None,
    );
    Ok(Json(serde_json::to_value(&s).map_err(db_err)?))
}

#[derive(Deserialize)]
pub struct BrowserTestPayload {
    pub browser_host: String,
}

/// Admin: does a browser answer at this address? Returns its version.
pub async fn api_test_web_apps(State(state): State<AppState>, headers: HeaderMap, Json(p): Json<BrowserTestPayload>) -> ApiResult<Json<Value>> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let (_, version) = crate::protocols::web::browser_endpoint(p.browser_host.trim()).await.map_err(|e| err(StatusCode::BAD_GATEWAY, &e))?;
    Ok(Json(json!({ "message": format!("The browser answers: {version}") })))
}

#[derive(Deserialize)]
pub struct CertPayload {
    pub url: String,
}

/// Admins and operators (who make connections): what certificate does this web page show?
pub async fn api_web_cert(State(state): State<AppState>, headers: HeaderMap, Json(p): Json<CertPayload>) -> ApiResult<Json<Value>> {
    let claims = extract_claims(&state, &headers)?;
    if claims.role != "admin" && claims.role != "operator" {
        return Err(err(StatusCode::FORBIDDEN, "Operator or Admin role required"));
    }
    let url = normalize_web_url(&p.url).map_err(|e| err(StatusCode::BAD_REQUEST, &e))?;
    let v = match check_certificate(&url).await.map_err(|e| err(StatusCode::BAD_GATEWAY, &e))? {
        CertCheck::NotHttps => json!({ "kind": "http" }),
        CertCheck::Trusted => json!({ "kind": "trusted" }),
        CertCheck::Untrusted(fp) => json!({ "kind": "untrusted", "fingerprint": fp }),
    };
    Ok(Json(v))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn web_addresses() {
        assert_eq!(normalize_web_url("10.0.0.5:8006").unwrap().as_str(), "https://10.0.0.5:8006/");
        assert_eq!(normalize_web_url("http://homebox.lan:7745/items").unwrap().as_str(), "http://homebox.lan:7745/items");
        assert!(normalize_web_url("").is_err());
        assert!(normalize_web_url("ftp://x").is_err());
        assert!(normalize_web_url("https://user:pw@host").is_err());
        assert!(same_fingerprint("ab:CD:01", "ABCD01"));
        assert!(!same_fingerprint("", ""));
    }
}
