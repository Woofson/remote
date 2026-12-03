//! Export and import of connections, for moving them between installations (for example
//! from a test installation to production). Admins only.
//!
//! The file is JSON. Owners and assignments travel as user and group names, a VM link as
//! its server's name, pool members as references to other connections in the same file,
//! and uploaded icons inside the file. Saved passwords and keys are locked with each
//! installation's own secret, so they only travel when the admin chooses a passphrase:
//! they are then encrypted in the file with a key made from that passphrase (Argon2id +
//! AES-256-GCM).

use super::*;
use base64::Engine;
use std::collections::HashMap;

const FORMAT: &str = "remote-connections";
const VERSION: u64 = 1;
/// Largest import file (uploaded icons are inside it).
pub const MAX_IMPORT: usize = 64 * 1024 * 1024;
const PROTOCOLS: &[&str] = &["rdp", "vnc", "ssh", "telnet", "local_pty", "pool", "web"];
const MIN_PASSPHRASE: usize = 10;
/// Encrypted with the passphrase key, to tell a wrong passphrase apart from a damaged file.
const CHECK_TEXT: &str = "remote-connections";

type ApiError = (StatusCode, Json<Value>);

fn bad(code: StatusCode, msg: impl Into<String>) -> ApiError {
    (code, Json(json!({ "error": msg.into() })))
}

fn internal(e: impl ToString) -> ApiError {
    bad(StatusCode::INTERNAL_SERVER_ERROR, e.to_string())
}

/// The key made from a passphrase, as the text `encrypt_secret` expects.
fn passphrase_key(passphrase: &str, salt: &[u8]) -> Result<String, String> {
    let mut key = [0u8; 32];
    argon2::Argon2::default()
        .hash_password_into(passphrase.as_bytes(), salt, &mut key)
        .map_err(|e| e.to_string())?;
    Ok(hex::encode(key))
}

fn all_connection_ids(state: &AppState) -> Vec<String> {
    state.db.list_connection_ids().unwrap_or_default()
}

#[derive(Deserialize)]
pub struct ExportPayload {
    /// Connections to export; all when left out.
    pub ids: Option<Vec<String>>,
    /// Include saved passwords and keys, locked with this passphrase.
    pub passphrase: Option<String>,
}

pub async fn api_export_connections(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(p): Json<ExportPayload>,
) -> Result<Response, ApiError> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let master = state.config.read().server.jwt_secret.clone();

    let passphrase = p.passphrase.filter(|s| !s.is_empty());
    if passphrase.as_ref().is_some_and(|s| s.chars().count() < MIN_PASSPHRASE) {
        return Err(bad(StatusCode::BAD_REQUEST, format!("The passphrase needs at least {MIN_PASSPHRASE} characters")));
    }
    let mut secrets_header = Value::Null;
    let file_key = match &passphrase {
        Some(pass) => {
            let mut salt = [0u8; 16];
            getrandom::getrandom(&mut salt).map_err(internal)?;
            let key = passphrase_key(pass, &salt).map_err(internal)?;
            secrets_header = json!({
                "kdf": "argon2id",
                "salt": hex::encode(salt),
                "check": encrypt_secret(CHECK_TEXT, &key).map_err(internal)?,
            });
            Some(key)
        }
        None => None,
    };

    let ids = p.ids.unwrap_or_else(|| all_connection_ids(&state));
    let servers: HashMap<String, String> = state.db.list_vm_servers().unwrap_or_default().into_iter().map(|s| (s.id, s.name)).collect();
    let mut items = Vec::new();
    let mut unreadable = 0usize;
    for id in &ids {
        let Some(c) = state.db.get_connection_raw(id).map_err(internal)? else { continue };
        let mut settings: Value = serde_json::from_str(&c.settings_json).unwrap_or_else(|_| json!({}));
        let mut vm_server = Value::Null;
        if let Some(vm) = settings.get_mut("vm").and_then(|v| v.as_object_mut()) {
            if let Some(server) = vm.remove("server").and_then(|s| s.as_str().map(str::to_string)) {
                vm_server = servers.get(&server).map_or(Value::Null, |n| json!(n));
            }
        }
        let owner = c.created_by.as_deref().and_then(|o| state.db.get_user_by_id(o).ok().flatten()).map(|u| u.username);
        let grants: Vec<Value> = state
            .db
            .list_connection_permissions(id)
            .unwrap_or_default()
            .into_iter()
            .filter_map(|g| {
                let kind = if g.group_id.is_some() { "group" } else { "user" };
                Some(json!({
                    "kind": kind,
                    "name": g.name?,
                    "can_connect": g.can_connect,
                    "can_edit": g.can_edit,
                    "can_clipboard": g.can_clipboard,
                    "can_transfer": g.can_transfer,
                    "can_power": g.can_power,
                }))
            })
            .collect();
        let icon_png = c
            .icon
            .as_deref()
            .and_then(|i| i.strip_prefix("upload:"))
            .and_then(|hash| state.icons.read_upload(hash).ok())
            .map(|b| base64::engine::general_purpose::STANDARD.encode(b));
        let mut lock = |enc: &Option<String>| -> Result<Value, ApiError> {
            let (Some(key), Some(enc)) = (&file_key, enc.as_deref().filter(|e| !e.is_empty())) else { return Ok(Value::Null) };
            match decrypt_secret(enc, &master) {
                Ok(plain) => Ok(json!(encrypt_secret(&plain, key).map_err(internal)?)),
                Err(_) => {
                    unreadable += 1;
                    Ok(Value::Null)
                }
            }
        };
        let password = lock(&c.password_enc)?;
        let private_key = lock(&c.private_key_enc)?;
        items.push(json!({
            "ref": c.id,
            "name": c.name,
            "protocol": c.protocol,
            "host": c.host,
            "port": c.port,
            "username": c.username,
            "settings": settings,
            "icon": c.icon,
            "icon_png": icon_png,
            "tags": c.tags,
            "is_global": c.is_global,
            "allow_clipboard": c.allow_clipboard,
            "allow_transfer": c.allow_transfer,
            "view_only": c.view_only,
            "record_sessions": state.db.connection_records_sessions(id).unwrap_or(false),
            "owner": owner,
            "grants": grants,
            "vm_server": vm_server,
            "password": password,
            "private_key": private_key,
        }));
    }

    let file = json!({
        "format": FORMAT,
        "version": VERSION,
        "exported_at": chrono::Utc::now().to_rfc3339(),
        "remote_version": env!("CARGO_PKG_VERSION"),
        "secrets": secrets_header,
        "connections": items,
    });
    state.db.log_audit(
        Some(&claims.sub),
        &claims.username,
        "CONNECTIONS_EXPORTED",
        None,
        None,
        Some(&format!(
            "{} connection{} exported, {}",
            items_len(&file),
            if items_len(&file) == 1 { "" } else { "s" },
            if file_key.is_some() { "with passwords (passphrase)" } else { "without passwords" }
        )),
        None,
    );
    let name = format!("remote-connections-{}.json", chrono::Local::now().format("%Y-%m-%d"));
    Ok(Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::CONTENT_DISPOSITION, format!("attachment; filename=\"{name}\""))
        .header(header::CACHE_CONTROL, "no-store")
        .header("X-Unreadable-Secrets", unreadable.to_string())
        .body(Body::from(serde_json::to_vec_pretty(&file).map_err(internal)?))
        .unwrap())
}

fn items_len(file: &Value) -> usize {
    file["connections"].as_array().map_or(0, |a| a.len())
}

#[derive(Deserialize)]
pub struct ImportChoice {
    /// Position of the connection in the file.
    pub index: usize,
    /// "new" (no match here), "copy", "replace" or "skip".
    pub action: String,
}

#[derive(Deserialize)]
pub struct ImportPayload {
    pub file: Value,
    pub passphrase: Option<String>,
    /// What to do with each connection; those not listed are not imported.
    pub items: Vec<ImportChoice>,
}

/// Connections that count as "the same" across installations.
fn same_key(name: &str, protocol: &str, host: &str) -> (String, String, String) {
    (name.trim().to_lowercase(), protocol.to_string(), host.trim().to_lowercase())
}

/// Admins: which connections in a file already exist here (same name, type and address).
pub async fn api_import_check(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(file): Json<Value>,
) -> Result<Json<Value>, ApiError> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let items = check_file(&file)?;
    let existing = existing_keys(&state);
    let out: Vec<Value> = items
        .iter()
        .enumerate()
        .map(|(i, c)| {
            let s = |k: &str| c.get(k).and_then(|v| v.as_str()).unwrap_or("").to_string();
            let found = existing.get(&same_key(&s("name"), &s("protocol"), &s("host")));
            json!({
                "index": i,
                "name": s("name"),
                "protocol": s("protocol"),
                "host": s("host"),
                "port": c.get("port").and_then(|v| v.as_u64()),
                "exists": found.is_some(),
                "has_secret": !c["password"].is_null() || !c["private_key"].is_null(),
            })
        })
        .collect();
    Ok(Json(json!({ "connections": out, "has_secrets": !file["secrets"].is_null() })))
}

fn check_file(file: &Value) -> Result<&Vec<Value>, ApiError> {
    if file.get("format").and_then(|f| f.as_str()) != Some(FORMAT) {
        return Err(bad(StatusCode::BAD_REQUEST, "This is not a Remote connections file"));
    }
    if file.get("version").and_then(|v| v.as_u64()).unwrap_or(0) > VERSION {
        return Err(bad(StatusCode::BAD_REQUEST, "This file was made by a newer Remote; update this installation first"));
    }
    file.get("connections")
        .and_then(|c| c.as_array())
        .ok_or_else(|| bad(StatusCode::BAD_REQUEST, "The file holds no connections"))
}

fn existing_keys(state: &AppState) -> HashMap<(String, String, String), String> {
    let mut out = HashMap::new();
    for id in all_connection_ids(state) {
        if let Ok(Some(c)) = state.db.get_connection_raw(&id) {
            out.entry(same_key(&c.name, &c.protocol, &c.host)).or_insert(c.id);
        }
    }
    out
}

pub async fn api_import_connections(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(p): Json<ImportPayload>,
) -> Result<Json<Value>, ApiError> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let master = state.config.read().server.jwt_secret.clone();
    let items = check_file(&p.file)?;

    // Passwords: unlocked with the passphrase, or left out when none is given.
    let passphrase = p.passphrase.filter(|s| !s.is_empty());
    let file_key = match (&p.file["secrets"], &passphrase) {
        (Value::Null, _) | (_, None) => None,
        (secrets, Some(pass)) => {
            let salt = secrets["salt"]
                .as_str()
                .and_then(|s| hex::decode(s).ok())
                .ok_or_else(|| bad(StatusCode::BAD_REQUEST, "The file is damaged (passphrase details)"))?;
            let key = passphrase_key(pass, &salt).map_err(internal)?;
            let ok = secrets["check"].as_str().and_then(|c| decrypt_secret(c, &key).ok()).is_some_and(|t| t == CHECK_TEXT);
            if !ok {
                return Err(bad(StatusCode::BAD_REQUEST, "Wrong passphrase"));
            }
            Some(key)
        }
    };

    let mut choices: HashMap<usize, String> = HashMap::new();
    for c in p.items {
        if c.index < items.len() && ["new", "copy", "replace", "skip"].contains(&c.action.as_str()) {
            choices.insert(c.index, c.action);
        }
    }

    let existing = existing_keys(&state);
    let servers: HashMap<String, String> = state.db.list_vm_servers().unwrap_or_default().into_iter().map(|s| (s.name.to_lowercase(), s.id)).collect();
    let groups: HashMap<String, String> = state.db.list_groups().unwrap_or_default().into_iter().map(|g| (g.name.to_lowercase(), g.id)).collect();

    // Where each connection of the file ends up here, for pool members.
    let mut id_map: HashMap<String, String> = HashMap::new();
    for (i, c) in items.iter().enumerate() {
        let s = |k: &str| c.get(k).and_then(|v| v.as_str()).unwrap_or("").to_string();
        if let (Some(r), Some(found)) = (c.get("ref").and_then(|v| v.as_str()), existing.get(&same_key(&s("name"), &s("protocol"), &s("host")))) {
            if choices.get(&i).is_none_or(|a| a == "skip" || a == "replace") {
                id_map.insert(r.to_string(), found.clone());
            }
        }
    }

    let mut report = ImportReport::default();
    // Pools last, so their members are already here.
    let order: Vec<usize> = (0..items.len())
        .filter(|i| items[*i]["protocol"] != "pool")
        .chain((0..items.len()).filter(|i| items[*i]["protocol"] == "pool"))
        .collect();
    for i in order {
        let Some(action) = choices.get(&i) else { continue };
        if action == "skip" {
            report.skipped += 1;
            continue;
        }
        let c = &items[i];
        let name = c.get("name").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
        match import_one(&state, &claims, &master, file_key.as_deref(), c, action, &existing, &servers, &groups, &mut id_map, &mut report) {
            Ok(()) => {}
            Err(e) => report.failed.push(format!("{}: {e}", if name.is_empty() { format!("#{}", i + 1) } else { name })),
        }
    }

    state.db.log_audit(
        Some(&claims.sub),
        &claims.username,
        "CONNECTIONS_IMPORTED",
        None,
        None,
        Some(&format!(
            "{} added, {} replaced, {} skipped, {} failed{}",
            report.added,
            report.replaced,
            report.skipped,
            report.failed.len(),
            if file_key.is_some() { ", with passwords" } else { "" }
        )),
        None,
    );
    Ok(Json(json!({
        "added": report.added,
        "replaced": report.replaced,
        "skipped": report.skipped,
        "failed": report.failed,
        "missing_users": sorted(report.missing_users),
        "missing_groups": sorted(report.missing_groups),
        "missing_vm_servers": sorted(report.missing_vm_servers),
        "dropped_members": report.dropped_members,
        "passwords": report.passwords,
        "passwords_left_out": report.passwords_left_out,
    })))
}

fn sorted(set: std::collections::BTreeSet<String>) -> Vec<String> {
    set.into_iter().collect()
}

#[derive(Default)]
struct ImportReport {
    added: usize,
    replaced: usize,
    skipped: usize,
    failed: Vec<String>,
    missing_users: std::collections::BTreeSet<String>,
    missing_groups: std::collections::BTreeSet<String>,
    missing_vm_servers: std::collections::BTreeSet<String>,
    dropped_members: usize,
    passwords: usize,
    passwords_left_out: usize,
}

#[allow(clippy::too_many_arguments)]
fn import_one(
    state: &AppState,
    claims: &Claims,
    master: &str,
    file_key: Option<&str>,
    c: &Value,
    action: &str,
    existing: &HashMap<(String, String, String), String>,
    servers: &HashMap<String, String>,
    groups: &HashMap<String, String>,
    id_map: &mut HashMap<String, String>,
    report: &mut ImportReport,
) -> Result<(), String> {
    let text = |k: &str| c.get(k).and_then(|v| v.as_str()).map(str::to_string);
    let name = text("name").map(|n| n.trim().to_string()).filter(|n| !n.is_empty()).ok_or("no name")?;
    let protocol = text("protocol").filter(|p| PROTOCOLS.contains(&p.as_str())).ok_or("unknown connection type")?;
    let host = text("host").unwrap_or_default();
    let port = c.get("port").and_then(|v| v.as_u64()).filter(|p| *p <= 65535).ok_or("invalid port")? as u16;
    if name.chars().count() > 200 || host.len() > 255 {
        return Err("name or address too long".into());
    }
    let mut settings = c.get("settings").cloned().filter(|s| s.is_object()).unwrap_or_else(|| json!({}));

    // VM link: by the server's name.
    if settings.get("vm").is_some_and(|v| !v.is_null()) {
        let server = text("vm_server").and_then(|n| servers.get(&n.to_lowercase()).cloned().or_else(|| {
            report.missing_vm_servers.insert(n);
            None
        }));
        match server {
            Some(id) => settings["vm"]["server"] = json!(id),
            None => {
                settings.as_object_mut().unwrap().remove("vm");
            }
        }
    }
    // Pool members: connections of the same file, wherever they ended up here.
    if protocol == "pool" {
        if let Some(members) = settings.pointer_mut("/pool/members").and_then(|m| m.as_array_mut()) {
            let before = members.len();
            let mapped: Vec<Value> = members.iter().filter_map(|m| m.as_str().and_then(|r| id_map.get(r)).map(|id| json!(id))).collect();
            report.dropped_members += before - mapped.len();
            *members = mapped;
        }
        pools::validate_pool(state, &settings.to_string())?;
    }

    // Icon: uploaded ones are inside the file.
    let icon = match c.get("icon_png").and_then(|v| v.as_str()) {
        Some(b64) => base64::engine::general_purpose::STANDARD
            .decode(b64)
            .ok()
            .and_then(|bytes| state.icons.save_upload(&bytes).ok()),
        None => text("icon").filter(|i| crate::icons::valid_icon_ref(i) && !i.starts_with("upload:")),
    };

    // Passwords and keys: from the passphrase lock to this installation's lock.
    let mut unlock = |k: &str| -> Result<Option<String>, String> {
        let Some(enc) = text(k).filter(|e| !e.is_empty()) else { return Ok(None) };
        let Some(key) = file_key else {
            report.passwords_left_out += 1;
            return Ok(None);
        };
        let plain = decrypt_secret(&enc, key).map_err(|_| "a saved password in the file is damaged".to_string())?;
        report.passwords += 1;
        Ok(Some(encrypt_secret(&plain, master)?))
    };
    let password_enc = unlock("password")?;
    let private_key_enc = unlock("private_key")?;

    let owner = text("owner").and_then(|u| match state.db.get_user_by_username(&u).ok().flatten() {
        Some(user) => Some(user.id),
        None => {
            report.missing_users.insert(u);
            None
        }
    });

    let found = existing.get(&same_key(&name, &protocol, &host)).cloned();
    let replace_id = if action == "replace" { found } else { None };
    let now = chrono::Utc::now().to_rfc3339();
    let old = replace_id.as_deref().and_then(|id| state.db.get_connection_raw(id).ok().flatten());
    let record = ConnectionRecord {
        id: replace_id.clone().unwrap_or_else(|| Uuid::new_v4().to_string()),
        name: if action == "copy" { format!("{name} (copy)").chars().take(200).collect() } else { name.clone() },
        protocol,
        host,
        port,
        username: text("username").filter(|u| !u.is_empty()),
        password_enc,
        private_key_enc,
        settings_json: settings.to_string(),
        icon,
        tags: text("tags").filter(|t| !t.is_empty()),
        is_global: c.get("is_global").and_then(|v| v.as_bool()).unwrap_or(false),
        allow_clipboard: text("allow_clipboard")
            .filter(|v| ["bidirectional", "host_to_remote", "remote_to_host", "disabled"].contains(&v.as_str()))
            .unwrap_or_else(|| "bidirectional".into()),
        allow_transfer: text("allow_transfer")
            .filter(|v| ["full", "upload_only", "download_only", "disabled"].contains(&v.as_str()))
            .unwrap_or_else(|| "full".into()),
        view_only: c.get("view_only").and_then(|v| v.as_bool()).unwrap_or(false),
        created_by: Some(owner.or_else(|| old.as_ref().and_then(|o| o.created_by.clone())).unwrap_or_else(|| claims.sub.clone())),
        created_at: old.as_ref().map_or_else(|| now.clone(), |o| o.created_at.clone()),
        updated_at: now,
    };
    state.db.save_connection(&record).map_err(|e| e.to_string())?;
    let _ = state.db.set_connection_recording(&record.id, c.get("record_sessions").and_then(|v| v.as_bool()).unwrap_or(false));

    // Assignments: by user and group name.
    let flag = |g: &Value, k: &str, default: bool| g.get(k).and_then(|v| v.as_bool()).unwrap_or(default);
    let mut grants = Vec::new();
    for g in c.get("grants").and_then(|v| v.as_array()).into_iter().flatten() {
        let Some(gname) = g.get("name").and_then(|v| v.as_str()) else { continue };
        let perms = ConnectionUserPerms {
            can_connect: flag(g, "can_connect", true),
            can_edit: flag(g, "can_edit", false),
            can_clipboard: flag(g, "can_clipboard", true),
            can_transfer: flag(g, "can_transfer", true),
            can_power: flag(g, "can_power", false),
        };
        if g.get("kind").and_then(|v| v.as_str()) == Some("group") {
            match groups.get(&gname.to_lowercase()) {
                Some(id) => grants.push((None, Some(id.clone()), perms)),
                None => {
                    report.missing_groups.insert(gname.to_string());
                }
            }
        } else {
            match state.db.get_user_by_username(gname).ok().flatten() {
                Some(u) => grants.push((Some(u.id), None, perms)),
                None => {
                    report.missing_users.insert(gname.to_string());
                }
            }
        }
    }
    state.db.replace_connection_permissions(&record.id, &grants).map_err(|e| e.to_string())?;

    if let Some(r) = text("ref") {
        id_map.insert(r, record.id.clone());
    }
    if replace_id.is_some() {
        report.replaced += 1;
    } else {
        report.added += 1;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_passphrase_key_locks_and_unlocks() {
        let salt = [7u8; 16];
        let key = passphrase_key("correct horse battery", &salt).unwrap();
        let locked = encrypt_secret("hunter2", &key).unwrap();
        assert_eq!(decrypt_secret(&locked, &key).unwrap(), "hunter2");
        let wrong = passphrase_key("wrong horse battery", &salt).unwrap();
        assert!(decrypt_secret(&locked, &wrong).is_err());
    }

    #[test]
    fn only_remote_files_are_accepted() {
        assert!(check_file(&json!({ "format": "other", "connections": [] })).is_err());
        assert!(check_file(&json!({ "format": FORMAT, "version": 99, "connections": [] })).is_err());
        assert!(check_file(&json!({ "format": FORMAT, "version": 1 })).is_err());
        assert_eq!(check_file(&json!({ "format": FORMAT, "version": 1, "connections": [{}] })).unwrap().len(), 1);
    }
}
