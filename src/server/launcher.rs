//! Launcher (#10): the Home page shows the connections a user may use as tiles. Admins set
//! one shared order and can hide connections from it; each user pins favourites on their
//! own account (user preferences). What a user sees still follows connection permissions.

use super::*;

pub const LAUNCHER_KEY: &str = "launcher";
const MAX_IDS: usize = 5000;

fn ids(v: Option<&Value>) -> Vec<String> {
    v.and_then(|a| a.as_array())
        .map(|a| a.iter().filter_map(|x| x.as_str()).filter(|s| !s.is_empty() && s.len() <= 100).map(str::to_string).take(MAX_IDS).collect())
        .unwrap_or_default()
}

fn load(state: &AppState) -> Value {
    let v: Value = state
        .db
        .get_setting(LAUNCHER_KEY)
        .ok()
        .flatten()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(Value::Null);
    json!({ "order": ids(v.get("order")), "hidden": ids(v.get("hidden")) })
}

/// Everyone: the shared order and the hidden connections.
pub async fn api_get_launcher(State(state): State<AppState>, headers: HeaderMap) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    extract_claims(&state, &headers)?;
    Ok(Json(load(&state)))
}

/// Admins: save the order and the hidden connections.
pub async fn api_set_launcher(State(state): State<AppState>, headers: HeaderMap, Json(p): Json<Value>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let v = json!({ "order": ids(p.get("order")), "hidden": ids(p.get("hidden")) });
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
    Ok(Json(v))
}
