//! Launcher (#10): the Home page shows the connections a user may use as tiles. Admins set
//! one shared order and can hide connections from it; each user pins favourites on their
//! own account (user preferences). What a user sees still follows connection permissions.
//!
//! The look of the Home page (background, tile alignment and size) is set the same way: the
//! admins' choice for everyone, and the user's own (`launcher_custom.look`) when they may
//! customise. Uploaded background pictures live in `<data_dir>/home-backgrounds`.

use super::*;
use sha2::{Digest, Sha256};

pub const LAUNCHER_KEY: &str = "launcher";
const MAX_IDS: usize = 5000;
/// Largest background upload. The browser shrinks pictures first, so this is generous.
pub const MAX_BACKGROUND: usize = 6 * 1024 * 1024;
const MAX_URL: usize = 2048;
/// Longest greeting on the Home page.
const MAX_GREETING: usize = 80;
/// Uploads not (yet) used anywhere are kept this long, so a picture chosen while arranging
/// survives until Save.
const UNUSED_GRACE: std::time::Duration = std::time::Duration::from_secs(3600);
/// Prefix of an uploaded background in a look's `image`.
const UPLOAD_PREFIX: &str = "upload:";

fn ids(v: Option<&Value>) -> Vec<String> {
    v.and_then(|a| a.as_array())
        .map(|a| a.iter().filter_map(|x| x.as_str()).filter(|s| !s.is_empty() && s.len() <= 100).map(str::to_string).take(MAX_IDS).collect())
        .unwrap_or_default()
}

/// A picture address the browser may load as a background: http(s), nothing that could
/// break out of a CSS `url("…")`.
fn valid_url(u: &str) -> bool {
    (u.starts_with("https://") || u.starts_with("http://"))
        && u.len() <= MAX_URL
        && !u.chars().any(|c| c.is_whitespace() || c.is_control() || matches!(c, '"' | '\'' | '(' | ')' | '\\' | '<' | '>'))
}

/// Longest group name on the Home page (#43).
const MAX_GROUP_NAME: usize = 40;
const MAX_GROUPS: usize = 40;
/// The built-in groups; tiles land in them by type unless put somewhere else.
const BUILTIN_GROUPS: [&str; 3] = ["desktops", "apps", "terminals"];

fn valid_group_key(k: &str) -> bool {
    BUILTIN_GROUPS.contains(&k)
        || k.strip_prefix("g-").is_some_and(|r| !r.is_empty() && r.len() <= 16 && r.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit()))
}

/// Home page groups (#43), in order: `[{key, name?, icon?}]`. Built-in groups may get a
/// name and icon; own groups (`g-…`) need a name. Unknown keys, duplicates and unsafe
/// icons are dropped. `Null` when there is nothing to keep (the default groups apply).
pub fn clean_groups(v: Option<&Value>) -> Value {
    let Some(list) = v.and_then(|x| x.as_array()) else { return Value::Null };
    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::new();
    for g in list.iter().take(MAX_GROUPS) {
        let Some(key) = g.get("key").and_then(|x| x.as_str()).filter(|k| valid_group_key(k)) else { continue };
        if !seen.insert(key.to_string()) {
            continue;
        }
        let mut item = serde_json::Map::new();
        item.insert("key".into(), json!(key));
        let name: String = g.get("name").and_then(|x| x.as_str()).unwrap_or("").chars().filter(|c| !c.is_control()).take(MAX_GROUP_NAME).collect();
        let name = name.trim();
        if !name.is_empty() {
            item.insert("name".into(), json!(name));
        } else if key.starts_with("g-") {
            item.insert("name".into(), json!("Group"));
        }
        if let Some(icon) = g.get("icon").and_then(|x| x.as_str()).filter(|i| crate::icons::valid_icon_ref(i)) {
            item.insert("icon".into(), json!(icon));
        }
        out.push(Value::Object(item));
    }
    if out.is_empty() { Value::Null } else { Value::Array(out) }
}

/// Which tile goes in which group (#43): `{connection id: group key}`, only for groups
/// that exist in `groups` (or built-in ones).
pub fn clean_assign(v: Option<&Value>, groups: &Value) -> Value {
    let Some(map) = v.and_then(|x| x.as_object()) else { return Value::Null };
    let known: std::collections::HashSet<&str> = groups
        .as_array()
        .map(|a| a.iter().filter_map(|g| g.get("key").and_then(|k| k.as_str())).collect())
        .unwrap_or_default();
    let mut out = serde_json::Map::new();
    for (id, key) in map.iter().take(MAX_IDS) {
        let Some(key) = key.as_str() else { continue };
        if id.is_empty() || id.len() > 100 || !(BUILTIN_GROUPS.contains(&key) || known.contains(key)) {
            continue;
        }
        out.insert(id.clone(), json!(key));
    }
    if out.is_empty() { Value::Null } else { Value::Object(out) }
}

/// Only known values survive; anything else falls back to the default (left out).
pub fn clean_look(v: Option<&Value>) -> Value {
    let Some(v) = v.filter(|v| v.is_object()) else { return Value::Null };
    let pick = |key: &str, allowed: &[&str]| v.get(key).and_then(|x| x.as_str()).filter(|s| allowed.contains(s)).map(str::to_string);
    let mut out = serde_json::Map::new();
    if let Some(bg) = pick("bg", &["plain", "glow", "image"]) {
        out.insert("bg".into(), json!(bg));
    }
    if let Some(image) = v.get("image").and_then(|x| x.as_str()) {
        let ok = match image.strip_prefix(UPLOAD_PREFIX) {
            Some(file) => branding::valid_file_name(file),
            None => valid_url(image),
        };
        if ok {
            out.insert("image".into(), json!(image));
        }
    }
    if let Some(align) = pick("align", &["left", "center", "right"]) {
        out.insert("align".into(), json!(align));
    }
    if let Some(size) = pick("size", &["small", "normal", "large"]) {
        out.insert("size".into(), json!(size));
    }
    // Greeting above the tiles: plain text, one line; "" means no greeting.
    if let Some(greeting) = v.get("greeting").and_then(|x| x.as_str()) {
        let clean: String = greeting.chars().filter(|c| !c.is_control()).take(MAX_GREETING).collect();
        out.insert("greeting".into(), json!(clean.trim()));
    }
    if out.is_empty() { Value::Null } else { Value::Object(out) }
}

fn load(state: &AppState) -> Value {
    let v: Value = state
        .db
        .get_setting(LAUNCHER_KEY)
        .ok()
        .flatten()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(Value::Null);
    let groups = clean_groups(v.get("groups"));
    let assign = clean_assign(v.get("assign"), &groups);
    json!({ "order": ids(v.get("order")), "hidden": ids(v.get("hidden")), "look": clean_look(v.get("look")), "groups": groups, "assign": assign })
}

/// Everyone: the shared order, the hidden connections and the look.
pub async fn api_get_launcher(State(state): State<AppState>, headers: HeaderMap) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    extract_claims(&state, &headers)?;
    Ok(Json(load(&state)))
}

/// Admins: save the order, the hidden connections and the look.
pub async fn api_set_launcher(State(state): State<AppState>, headers: HeaderMap, Json(p): Json<Value>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let groups = clean_groups(p.get("groups"));
    let assign = clean_assign(p.get("assign"), &groups);
    let v = json!({ "order": ids(p.get("order")), "hidden": ids(p.get("hidden")), "look": clean_look(p.get("look")), "groups": groups, "assign": assign });
    state
        .db
        .set_setting(LAUNCHER_KEY, &v.to_string())
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e.to_string() }))))?;
    state.db.log_audit(
        Some(&claims.sub),
        &claims.username,
        "LAUNCHER_CHANGED",
        None,
        None,
        Some(&format!("Home page arranged: {} hidden", v["hidden"].as_array().map_or(0, |a| a.len()))),
        None,
    );
    sweep_backgrounds(&state);
    Ok(Json(v))
}

fn backgrounds_dir(state: &AppState) -> std::path::PathBuf {
    std::path::Path::new(&state.config.read().server.data_dir).join("home-backgrounds")
}

/// Admins and users who may customise their Home page: store a background picture.
pub async fn api_upload_background(State(state): State<AppState>, headers: HeaderMap, mut multipart: Multipart) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let err = |code: StatusCode, msg: &str| (code, Json(json!({ "error": msg })));
    let claims = extract_claims(&state, &headers)?;
    if claims.role != "admin" && !state.db.can_customize(&claims.sub) {
        return Err(err(StatusCode::FORBIDDEN, "Your administrator does not let you change your Home page"));
    }
    let field = multipart
        .next_field()
        .await
        .map_err(|e| err(StatusCode::BAD_REQUEST, &e.to_string()))?
        .ok_or_else(|| err(StatusCode::BAD_REQUEST, "No file"))?;
    let bytes = field.bytes().await.map_err(|e| err(StatusCode::BAD_REQUEST, &e.to_string()))?;
    if bytes.len() > MAX_BACKGROUND {
        return Err(err(StatusCode::PAYLOAD_TOO_LARGE, "The picture is too large (6 MB at most)"));
    }
    let ext = branding::sniff_image(&bytes).ok_or_else(|| err(StatusCode::BAD_REQUEST, "Only PNG, JPEG or WebP pictures are accepted"))?;
    let name = format!("{}.{ext}", hex::encode(Sha256::digest(&bytes)));
    let dir = backgrounds_dir(&state);
    let internal = |e: std::io::Error| err(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string());
    std::fs::create_dir_all(&dir).map_err(internal)?;
    std::fs::write(dir.join(&name), &bytes).map_err(internal)?;
    Ok(Json(json!({ "image": format!("{UPLOAD_PREFIX}{name}") })))
}

/// A stored background, by its unguessable name (like uploaded icons).
pub async fn api_background_file(State(state): State<AppState>, AxumPath(name): AxumPath<String>) -> Result<Response, StatusCode> {
    if !branding::valid_file_name(&name) {
        return Err(StatusCode::NOT_FOUND);
    }
    let bytes = std::fs::read(backgrounds_dir(&state).join(&name)).map_err(|_| StatusCode::NOT_FOUND)?;
    let mime = match name.rsplit('.').next() {
        Some("png") => "image/png",
        Some("jpg") => "image/jpeg",
        _ => "image/webp",
    };
    Ok(Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, mime)
        .header(header::CACHE_CONTROL, "public, max-age=31536000, immutable")
        .header("X-Content-Type-Options", "nosniff")
        .body(Body::from(bytes))
        .unwrap())
}

/// Uploaded backgrounds named in a look.
fn uploads_in(look: Option<&Value>, out: &mut std::collections::HashSet<String>) {
    if let Some(file) = look.and_then(|l| l.get("image")).and_then(|i| i.as_str()).and_then(|i| i.strip_prefix(UPLOAD_PREFIX)) {
        out.insert(file.to_string());
    }
}

/// Delete uploaded backgrounds that neither the admins' look nor anyone's own look uses
/// (after a grace period for pictures chosen but not saved yet).
pub fn sweep_backgrounds(state: &AppState) {
    let dir = backgrounds_dir(state);
    let Ok(entries) = std::fs::read_dir(&dir) else { return };
    let mut used = std::collections::HashSet::new();
    uploads_in(load(state).get("look"), &mut used);
    for prefs in state.db.all_user_preferences().unwrap_or_default() {
        let v: Value = serde_json::from_str(&prefs).unwrap_or(Value::Null);
        uploads_in(v.get("launcher_custom").and_then(|c| c.get("look")), &mut used);
    }
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !branding::valid_file_name(&name) || used.contains(&name) {
            continue;
        }
        let old = entry.metadata().and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|age| age > UNUSED_GRACE);
        if old {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn home_groups_keep_only_safe_values() {
        let groups = clean_groups(Some(&json!([
            {"key": "g-ops", "name": "  Operations\u{7} ", "icon": "selfhst:proxmox"},
            {"key": "desktops", "name": "Windows", "icon": "https://evil.example/x.png"},
            {"key": "g-ops", "name": "duplicate"},
            {"key": "../etc", "name": "bad key"},
            {"key": "g-empty"}
        ])));
        let list = groups.as_array().unwrap();
        assert_eq!(list.len(), 3);
        assert_eq!(list[0], json!({"key": "g-ops", "name": "Operations", "icon": "selfhst:proxmox"}));
        assert_eq!(list[1], json!({"key": "desktops", "name": "Windows"}), "unsafe icon dropped");
        assert_eq!(list[2]["name"], "Group", "own groups always have a name");
        let assign = clean_assign(Some(&json!({"a": "g-ops", "b": "terminals", "c": "g-gone", "d": 5})), &groups);
        assert_eq!(assign, json!({"a": "g-ops", "b": "terminals"}));
        assert!(clean_groups(Some(&json!("x"))).is_null());
    }

    #[test]
    fn looks_keep_only_known_values() {
        let file = format!("upload:{}.webp", "a".repeat(64));
        let v = json!({ "bg": "image", "image": file, "align": "center", "size": "large", "extra": 1 });
        assert_eq!(clean_look(Some(&v)), json!({ "bg": "image", "image": file, "align": "center", "size": "large" }));
        let v = json!({ "bg": "disco", "image": "javascript:alert(1)", "align": "middle", "size": 3 });
        assert_eq!(clean_look(Some(&v)), Value::Null);
        assert_eq!(clean_look(Some(&json!({ "image": "https://example.com/a b.jpg" }))), Value::Null);
        assert_eq!(clean_look(Some(&json!({ "image": "https://example.com/x.jpg\")" }))), Value::Null);
        assert_eq!(clean_look(Some(&json!({ "image": "upload:../../etc/passwd" }))), Value::Null);
        let ok = json!({ "bg": "glow", "image": "https://example.com/p.jpg?w=1&h=2" });
        assert_eq!(clean_look(Some(&ok)), ok);
        assert_eq!(clean_look(None), Value::Null);
        let g = json!({ "greeting": "  Hi {name}\n<b>x</b>  " });
        assert_eq!(clean_look(Some(&g)), json!({ "greeting": "Hi {name}<b>x</b>" }));
        assert_eq!(clean_look(Some(&json!({ "greeting": "" }))), json!({ "greeting": "" }));
        assert_eq!(clean_look(Some(&json!({ "greeting": "x".repeat(200) })))["greeting"].as_str().unwrap().len(), MAX_GREETING);
    }
}
