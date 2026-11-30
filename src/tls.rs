//! Built-in HTTPS (#41): off (default), a self-signed certificate Remote makes and renews
//! itself, or certificate files the operator provides. Plain http on the same port is sent
//! on to https. The certificate is checked daily: a self-signed one is renewed before it
//! expires, and files are read again (so a renewed certificate is picked up).

use crate::config::TlsConfig;
use parking_lot::RwLock;
use rustls::crypto::CryptoProvider;
use rustls::pki_types::pem::PemObject;
use rustls::pki_types::{CertificateDer, PrivateKeyDer};
use rustls::server::{ClientHello, ResolvesServerCert};
use rustls::sign::CertifiedKey;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::{Arc, OnceLock};
use std::time::{Duration, SystemTime};
use tracing::{info, warn};

/// Apple devices refuse certificates valid for longer than this.
const SELF_SIGNED_DAYS: u64 = 825;
/// Renew a self-signed certificate this long before it expires.
const RENEW_BEFORE_DAYS: u64 = 30;

/// What the admin sees in Admin > Server.
#[derive(Debug, Clone, Serialize, Default)]
pub struct TlsInfo {
    pub mode: String,
    pub fingerprint: String,
    pub expires: String,
    pub names: Vec<String>,
    pub cert_file: String,
}

static INFO: OnceLock<RwLock<TlsInfo>> = OnceLock::new();

pub fn info() -> TlsInfo {
    INFO.get().map(|i| i.read().clone()).unwrap_or_else(|| TlsInfo { mode: "off".into(), ..Default::default() })
}

fn set_info(i: TlsInfo) {
    match INFO.get() {
        Some(lock) => *lock.write() = i,
        None => {
            let _ = INFO.set(RwLock::new(i));
        }
    }
}

/// Hands out the current certificate; swapped when it is renewed.
#[derive(Debug)]
struct Resolver(RwLock<Arc<CertifiedKey>>);

impl ResolvesServerCert for Resolver {
    fn resolve(&self, _hello: ClientHello<'_>) -> Option<Arc<CertifiedKey>> {
        Some(self.0.read().clone())
    }
}

pub struct Tls {
    pub config: Arc<rustls::ServerConfig>,
    resolver: Arc<Resolver>,
    settings: TlsConfig,
    data_dir: PathBuf,
    bind_address: String,
}

pub fn fingerprint(der: &[u8]) -> String {
    Sha256::digest(der).iter().map(|b| format!("{b:02X}")).collect::<Vec<_>>().join(":")
}

fn provider() -> Arc<CryptoProvider> {
    Arc::new(rustls::crypto::ring::default_provider())
}

/// Set up HTTPS as configured, or None when it is off.
pub fn prepare(settings: &TlsConfig, data_dir: &Path, bind_address: &str) -> Result<Option<Tls>, String> {
    let mode = settings.mode.trim().to_lowercase();
    if mode.is_empty() || mode == "off" {
        set_info(TlsInfo { mode: "off".into(), ..Default::default() });
        return Ok(None);
    }
    let (key, i) = load(settings, data_dir, bind_address)?;
    let resolver = Arc::new(Resolver(RwLock::new(Arc::new(key))));
    let mut config = rustls::ServerConfig::builder_with_provider(provider())
        .with_safe_default_protocol_versions()
        .map_err(|e| e.to_string())?
        .with_no_client_auth()
        .with_cert_resolver(resolver.clone());
    // HTTP/1.1 only: WebSockets (every session) upgrade from it.
    config.alpn_protocols = vec![b"http/1.1".to_vec()];
    info!("HTTPS: {} certificate, SHA-256 fingerprint {}, valid until {}", i.mode, i.fingerprint, i.expires);
    set_info(i);
    Ok(Some(Tls {
        config: Arc::new(config),
        resolver,
        settings: settings.clone(),
        data_dir: data_dir.to_path_buf(),
        bind_address: bind_address.to_string(),
    }))
}

impl Tls {
    /// Check once a day: renew a self-signed certificate, read certificate files again.
    pub fn spawn_refresh(self: &Arc<Self>) {
        let me = self.clone();
        tokio::spawn(async move {
            let mut tick = tokio::time::interval(Duration::from_secs(24 * 3600));
            tick.tick().await;
            loop {
                tick.tick().await;
                let (s, d, b) = (me.settings.clone(), me.data_dir.clone(), me.bind_address.clone());
                match tokio::task::spawn_blocking(move || load(&s, &d, &b)).await {
                    Ok(Ok((key, i))) => {
                        if i.fingerprint != info().fingerprint {
                            info!("HTTPS: now using the certificate with fingerprint {}", i.fingerprint);
                        }
                        *me.resolver.0.write() = Arc::new(key);
                        set_info(i);
                    }
                    Ok(Err(e)) => warn!("HTTPS: could not refresh the certificate: {e}"),
                    Err(e) => warn!("HTTPS: could not refresh the certificate: {e}"),
                }
            }
        });
    }
}

fn load(settings: &TlsConfig, data_dir: &Path, bind_address: &str) -> Result<(CertifiedKey, TlsInfo), String> {
    match settings.mode.trim().to_lowercase().as_str() {
        "self-signed" | "selfsigned" | "self_signed" => self_signed(settings, data_dir, bind_address),
        "files" => from_files(Path::new(settings.cert_file.trim()), Path::new(settings.key_file.trim()), "files"),
        other => Err(format!("Unknown [tls] mode \"{other}\": use \"off\", \"self-signed\" or \"files\"")),
    }
}

fn from_files(cert_path: &Path, key_path: &Path, mode: &str) -> Result<(CertifiedKey, TlsInfo), String> {
    if cert_path.as_os_str().is_empty() || key_path.as_os_str().is_empty() {
        return Err("[tls] mode \"files\" needs cert_file and key_file".into());
    }
    let certs: Vec<CertificateDer<'static>> = CertificateDer::pem_file_iter(cert_path)
        .map_err(|e| format!("Cannot read {}: {e}", cert_path.display()))?
        .collect::<Result<_, _>>()
        .map_err(|e| format!("Cannot read {}: {e}", cert_path.display()))?;
    let first = certs.first().ok_or_else(|| format!("No certificate in {}", cert_path.display()))?.clone();
    let key = PrivateKeyDer::from_pem_file(key_path).map_err(|e| format!("Cannot read the key {}: {e}", key_path.display()))?;
    let signing = provider().key_provider.load_private_key(key).map_err(|e| format!("Unusable key {}: {e}", key_path.display()))?;
    let (expires, names) = describe(first.as_ref());
    let info = TlsInfo {
        mode: mode.into(),
        fingerprint: fingerprint(first.as_ref()),
        expires: expires.map(format_time).unwrap_or_default(),
        names,
        cert_file: cert_path.display().to_string(),
    };
    Ok((CertifiedKey::new(certs, signing), info))
}

/// Expiry time and DNS / IP names of a certificate.
fn describe(der: &[u8]) -> (Option<SystemTime>, Vec<String>) {
    use x509_cert::der::Decode as _;
    use x509_cert::ext::pkix::name::GeneralName;
    use x509_cert::ext::pkix::SubjectAltName;
    let Ok(cert) = x509_cert::Certificate::from_der(der) else { return (None, Vec::new()) };
    let expires = cert.tbs_certificate.validity.not_after.to_system_time();
    let mut names = Vec::new();
    if let Ok(Some((_, san))) = cert.tbs_certificate.get::<SubjectAltName>() {
        for n in san.0 {
            match n {
                GeneralName::DnsName(d) => names.push(d.to_string()),
                GeneralName::IpAddress(ip) => {
                    let b = ip.as_bytes();
                    if let Ok(a) = <[u8; 4]>::try_from(b) {
                        names.push(std::net::Ipv4Addr::from(a).to_string());
                    } else if let Ok(a) = <[u8; 16]>::try_from(b) {
                        names.push(std::net::Ipv6Addr::from(a).to_string());
                    }
                }
                _ => {}
            }
        }
    }
    (Some(expires), names)
}

fn format_time(t: SystemTime) -> String {
    chrono::DateTime::<chrono::Utc>::from(t).format("%Y-%m-%d").to_string()
}

/// The names the self-signed certificate is made for: localhost, this computer's name and
/// main address, the address Remote listens on, and the names from config.toml.
pub fn wanted_names(settings: &TlsConfig, bind_address: &str) -> Vec<String> {
    let mut names: Vec<String> = vec!["localhost".into(), "127.0.0.1".into(), "::1".into()];
    if let Some(h) = hostname() {
        names.push(h);
    }
    // Every network address of this computer (LAN, VPN, ...).
    for ip in local_addresses() {
        names.push(ip.to_string());
    }
    if let Ok(a) = bind_address.parse::<std::net::SocketAddr>() {
        if !a.ip().is_unspecified() {
            names.push(a.ip().to_string());
        }
    }
    for n in &settings.names {
        let n = n.trim().trim_end_matches('.');
        if !n.is_empty() {
            names.push(n.to_lowercase());
        }
    }
    let mut seen = std::collections::HashSet::new();
    names.retain(|n| seen.insert(n.to_lowercase()));
    names
}

/// The computer's own addresses, without loopback and link-local ones.
fn local_addresses() -> Vec<std::net::IpAddr> {
    let mut out = Vec::new();
    #[cfg(unix)]
    unsafe {
        let mut list: *mut libc::ifaddrs = std::ptr::null_mut();
        if libc::getifaddrs(&mut list) == 0 {
            let mut cur = list;
            while !cur.is_null() {
                let addr = (*cur).ifa_addr;
                if !addr.is_null() {
                    match (*addr).sa_family as i32 {
                        libc::AF_INET => {
                            let a = &*(addr as *const libc::sockaddr_in);
                            out.push(std::net::IpAddr::V4(std::net::Ipv4Addr::from(u32::from_be(a.sin_addr.s_addr))));
                        }
                        libc::AF_INET6 => {
                            let a = &*(addr as *const libc::sockaddr_in6);
                            out.push(std::net::IpAddr::V6(std::net::Ipv6Addr::from(a.sin6_addr.s6_addr)));
                        }
                        _ => {}
                    }
                }
                cur = (*cur).ifa_next;
            }
            libc::freeifaddrs(list);
        }
    }
    // Elsewhere (and as a fallback): the address used to reach other machines (nothing is sent).
    if out.is_empty() {
        if let Ok(sock) = std::net::UdpSocket::bind("0.0.0.0:0") {
            if sock.connect("192.0.2.1:9").is_ok() {
                if let Ok(a) = sock.local_addr() {
                    out.push(a.ip());
                }
            }
        }
    }
    out.retain(|ip| match ip {
        std::net::IpAddr::V4(v) => !v.is_loopback() && !v.is_link_local() && !v.is_unspecified(),
        std::net::IpAddr::V6(v) => !v.is_loopback() && !v.is_unspecified() && (v.segments()[0] & 0xffc0) != 0xfe80,
    });
    out
}

fn hostname() -> Option<String> {
    let from_env = std::env::var("COMPUTERNAME").or_else(|_| std::env::var("HOSTNAME")).ok();
    let name = from_env.or_else(|| std::fs::read_to_string("/etc/hostname").ok())?;
    let name = name.trim().to_lowercase();
    (!name.is_empty() && name != "localhost").then_some(name)
}

fn self_signed(settings: &TlsConfig, data_dir: &Path, bind_address: &str) -> Result<(CertifiedKey, TlsInfo), String> {
    let dir = data_dir.join("tls");
    let (cert_path, key_path) = (dir.join("self-signed.crt"), dir.join("self-signed.key"));
    let names = wanted_names(settings, bind_address);
    // Keep the certificate as long as it covers the names and does not expire soon, so
    // browsers do not warn again.
    if let Ok((key, mut info)) = from_files(&cert_path, &key_path, "self-signed") {
        let covers = names.iter().all(|n| info.names.iter().any(|m| m.eq_ignore_ascii_case(n)));
        let pem = std::fs::read(&cert_path).unwrap_or_default();
        let der = CertificateDer::from_pem_slice(&pem).ok();
        let fresh = der
            .and_then(|d| describe(d.as_ref()).0)
            .is_some_and(|exp| exp > SystemTime::now() + Duration::from_secs(RENEW_BEFORE_DAYS * 86400));
        if covers && fresh {
            info.cert_file = cert_path.display().to_string();
            return Ok((key, info));
        }
        info!("HTTPS: making a new self-signed certificate ({})", if covers { "the old one expires soon" } else { "names changed" });
    }
    let (cert_pem, key_pem) = generate(&names)?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("Cannot create {}: {e}", dir.display()))?;
    write_private(&key_path, key_pem.as_bytes())?;
    std::fs::write(&cert_path, cert_pem.as_bytes()).map_err(|e| format!("Cannot write {}: {e}", cert_path.display()))?;
    from_files(&cert_path, &key_path, "self-signed")
}

fn generate(names: &[String]) -> Result<(String, String), String> {
    use rcgen::{CertificateParams, DistinguishedName, DnType, KeyPair, SanType};
    let mut params = CertificateParams::default();
    let mut dn = DistinguishedName::new();
    dn.push(DnType::CommonName, names.iter().find(|n| n.parse::<std::net::IpAddr>().is_err() && *n != "localhost").cloned().unwrap_or_else(|| "Remote".into()));
    dn.push(DnType::OrganizationName, "Remote (self-signed)");
    params.distinguished_name = dn;
    params.subject_alt_names = names
        .iter()
        .filter_map(|n| match n.parse::<std::net::IpAddr>() {
            Ok(ip) => Some(SanType::IpAddress(ip)),
            Err(_) => n.clone().try_into().ok().map(SanType::DnsName),
        })
        .collect();
    let now = time::OffsetDateTime::now_utc();
    params.not_before = now - time::Duration::days(1);
    params.not_after = now + time::Duration::days(SELF_SIGNED_DAYS as i64 - 1);
    let key = KeyPair::generate().map_err(|e| e.to_string())?;
    let cert = params.self_signed(&key).map_err(|e| e.to_string())?;
    Ok((cert.pem(), key.serialize_pem()))
}

fn write_private(path: &Path, data: &[u8]) -> Result<(), String> {
    use std::io::Write;
    let _ = std::fs::remove_file(path);
    let mut options = std::fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut f = options.open(path).map_err(|e| format!("Cannot write {}: {e}", path.display()))?;
    f.write_all(data).map_err(|e| format!("Cannot write {}: {e}", path.display()))
}

// ---------------------------------------------------------------- serving

/// Serve the app over HTTPS; a plain http request on the same port is redirected to https.
pub async fn serve_service<S>(listener: tokio::net::TcpListener, tls: Arc<Tls>, app: S) -> std::io::Result<()>
where
    S: tower::Service<axum::extract::Request, Response = axum::response::Response, Error = std::convert::Infallible> + Clone + Send + 'static,
    S::Future: Send + 'static,
{
    use hyper_util::rt::TokioIo;
    let acceptor = tokio_rustls::TlsAcceptor::from(tls.config.clone());
    loop {
        let (stream, peer) = match listener.accept().await {
            Ok(x) => x,
            Err(e) => {
                warn!("HTTPS: accept failed: {e}");
                tokio::time::sleep(Duration::from_millis(100)).await;
                continue;
            }
        };
        let acceptor = acceptor.clone();
        let app = app.clone();
        tokio::spawn(async move {
            // A TLS connection starts with a handshake record (0x16); anything else is plain http.
            let mut first = [0u8; 1];
            match tokio::time::timeout(Duration::from_secs(10), stream.peek(&mut first)).await {
                Ok(Ok(1)) => {}
                _ => return,
            }
            let service = hyper::service::service_fn(move |req: hyper::Request<hyper::body::Incoming>| {
                let mut app = app.clone();
                async move {
                    let mut req = req.map(axum::body::Body::new);
                    req.extensions_mut().insert(axum::extract::ConnectInfo(peer));
                    tower::Service::call(&mut app, req).await
                }
            });
            if first[0] == 0x16 {
                let Ok(tls_stream) = acceptor.accept(stream).await else { return };
                let _ = hyper::server::conn::http1::Builder::new()
                    .serve_connection(TokioIo::new(tls_stream), service)
                    .with_upgrades()
                    .await;
            } else {
                let redirect = hyper::service::service_fn(|req: hyper::Request<hyper::body::Incoming>| async move {
                    Ok::<_, std::convert::Infallible>(redirect_to_https(&req))
                });
                let _ = hyper::server::conn::http1::Builder::new().serve_connection(TokioIo::new(stream), redirect).await;
            }
        });
    }
}

fn redirect_to_https<B>(req: &hyper::Request<B>) -> hyper::Response<http_body_util::Full<bytes::Bytes>> {
    let host = req.headers().get(hyper::header::HOST).and_then(|h| h.to_str().ok()).unwrap_or("");
    let path = req.uri().path_and_query().map(|p| p.as_str()).unwrap_or("/");
    if host.is_empty() || host.contains(['/', ' ', '\\']) {
        return hyper::Response::builder()
            .status(400)
            .body(http_body_util::Full::new(bytes::Bytes::from_static(b"This Remote server only answers over https.\n")))
            .unwrap_or_default();
    }
    let location = format!("https://{host}{path}");
    hyper::Response::builder()
        .status(301)
        .header(hyper::header::LOCATION, location.clone())
        .header(hyper::header::CONTENT_TYPE, "text/plain; charset=utf-8")
        .body(http_body_util::Full::new(bytes::Bytes::from(format!("This Remote server uses https: {location}\n"))))
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn self_signed_certificate_is_made_and_kept() {
        let dir = tempfile::tempdir().unwrap();
        let settings = TlsConfig { mode: "self-signed".into(), names: vec!["remote.example.lan".into()], ..Default::default() };
        let (_, a) = self_signed(&settings, dir.path(), "0.0.0.0:8088").unwrap();
        assert!(a.names.iter().any(|n| n == "remote.example.lan"));
        assert!(a.names.iter().any(|n| n == "127.0.0.1"));
        assert!(!a.expires.is_empty());
        // Second start: the same certificate (browsers do not warn again).
        let (_, b) = self_signed(&settings, dir.path(), "0.0.0.0:8088").unwrap();
        assert_eq!(a.fingerprint, b.fingerprint);
        // A new name: a new certificate.
        let more = TlsConfig { names: vec!["remote.example.lan".into(), "other.lan".into()], ..settings };
        let (_, c) = self_signed(&more, dir.path(), "0.0.0.0:8088").unwrap();
        assert_ne!(a.fingerprint, c.fingerprint);
    }
}
