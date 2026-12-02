//! Assignments seen from the other side: everything one user or group is given (and
//! changing that in one go), and giving or removing access for many connections at once.
//! Admins only. The per-connection list in the editor stays in `mod.rs`.

use super::*;
use std::collections::HashSet;

type ApiError = (StatusCode, Json<Value>);

fn bad(msg: impl Into<String>) -> ApiError {
    (StatusCode::BAD_REQUEST, Json(json!({ "error": msg.into() })))
}

fn internal(e: impl ToString) -> ApiError {
    (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e.to_string() })))
}

/// A user or a group, checked to exist. Returns (user_id, group_id, label for the log).
fn principal(state: &AppState, user_id: Option<String>, group_id: Option<String>) -> Result<(Option<String>, Option<String>, String), ApiError> {
    match (user_id.filter(|v| !v.is_empty()), group_id.filter(|v| !v.is_empty())) {
        (Some(u), None) => {
            let user = state.db.get_user_by_id(&u).map_err(internal)?.ok_or_else(|| bad(format!("Unknown user {u}")))?;
            Ok((Some(u), None, format!("user {}", user.username)))
        }
        (None, Some(g)) => {
            let group = state
                .db
                .list_groups()
                .map_err(internal)?
                .into_iter()
                .find(|x| x.id == g)
                .ok_or_else(|| bad(format!("Unknown group {g}")))?;
            Ok((None, Some(g), format!("group {}", group.name)))
        }
        _ => Err(bad("Choose exactly one user or one group")),
    }
}

fn known_connections(state: &AppState) -> Result<HashSet<String>, ApiError> {
    Ok(state.db.list_connection_ids().map_err(internal)?.into_iter().collect())
}

#[derive(Deserialize)]
pub struct PrincipalQuery {
    pub user_id: Option<String>,
    pub group_id: Option<String>,
}

/// GET: the connections one user or group is given directly.
pub async fn api_get_access(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(q): Query<PrincipalQuery>,
) -> Result<Json<Value>, ApiError> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let (user_id, group_id, _) = principal(&state, q.user_id, q.group_id)?;
    let grants = state
        .db
        .list_principal_permissions(user_id.as_deref(), group_id.as_deref())
        .map_err(internal)?;
    Ok(Json(json!({ "grants": grants })))
}

#[derive(Deserialize)]
pub struct AccessGrant {
    pub connection_id: String,
    #[serde(default = "default_true")]
    pub can_connect: bool,
    #[serde(default)]
    pub can_edit: bool,
    #[serde(default = "default_true")]
    pub can_clipboard: bool,
    #[serde(default = "default_true")]
    pub can_transfer: bool,
    #[serde(default)]
    pub can_power: bool,
}

impl AccessGrant {
    fn perms(&self) -> ConnectionUserPerms {
        ConnectionUserPerms {
            can_connect: self.can_connect,
            can_edit: self.can_edit,
            can_clipboard: self.can_clipboard,
            can_transfer: self.can_transfer,
            can_power: self.can_power,
        }
    }
}

#[derive(Deserialize)]
pub struct SetAccessPayload {
    pub user_id: Option<String>,
    pub group_id: Option<String>,
    pub grants: Vec<AccessGrant>,
}

/// PUT: replace everything one user or group is given. Connections left out lose it.
pub async fn api_set_access(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<SetAccessPayload>,
) -> Result<Json<Value>, ApiError> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let (user_id, group_id, label) = principal(&state, payload.user_id, payload.group_id)?;
    let known = known_connections(&state)?;
    let mut seen = HashSet::new();
    let mut grants = Vec::new();
    for g in &payload.grants {
        if !known.contains(&g.connection_id) {
            return Err(bad("A chosen connection no longer exists; reload and try again"));
        }
        if seen.insert(g.connection_id.clone()) {
            grants.push((g.connection_id.clone(), g.perms()));
        }
    }
    state
        .db
        .replace_principal_permissions(user_id.as_deref(), group_id.as_deref(), &grants)
        .map_err(internal)?;
    state.db.log_audit(
        Some(&claims.sub),
        &claims.username,
        "PERMISSIONS_CHANGED",
        None,
        None,
        Some(&format!("Access for {label}: {} connection(s)", grants.len())),
        None,
    );
    Ok(Json(json!({ "message": "Access saved", "count": grants.len() })))
}

#[derive(Deserialize)]
pub struct Target {
    pub user_id: Option<String>,
    pub group_id: Option<String>,
}

#[derive(Deserialize)]
pub struct BulkPayload {
    pub connection_ids: Vec<String>,
    pub targets: Vec<Target>,
    /// "give" or "remove".
    pub action: String,
    #[serde(default = "default_true")]
    pub can_connect: bool,
    #[serde(default)]
    pub can_edit: bool,
    #[serde(default = "default_true")]
    pub can_clipboard: bool,
    #[serde(default = "default_true")]
    pub can_transfer: bool,
    #[serde(default)]
    pub can_power: bool,
}

/// POST: give (or remove) access for many connections and many users/groups at once.
/// Giving replaces what a user or group already had on those connections; other
/// assignments on them are kept.
pub async fn api_bulk_access(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(p): Json<BulkPayload>,
) -> Result<Json<Value>, ApiError> {
    let claims = extract_claims(&state, &headers)?;
    require_admin(&claims)?;
    let give = match p.action.as_str() {
        "give" => true,
        "remove" => false,
        _ => return Err(bad("Unknown action")),
    };
    let known = known_connections(&state)?;
    let mut ids: Vec<String> = Vec::new();
    for id in &p.connection_ids {
        if !known.contains(id) {
            return Err(bad("A chosen connection no longer exists; reload and try again"));
        }
        if !ids.contains(id) {
            ids.push(id.clone());
        }
    }
    if ids.is_empty() {
        return Err(bad("Choose at least one connection"));
    }
    let mut targets = Vec::new();
    let mut labels = Vec::new();
    for t in p.targets {
        let (u, g, label) = principal(&state, t.user_id, t.group_id)?;
        if !targets.contains(&(u.clone(), g.clone())) {
            targets.push((u, g));
            labels.push(label);
        }
    }
    if targets.is_empty() {
        return Err(bad("Choose at least one user or group"));
    }
    let perms = ConnectionUserPerms {
        can_connect: p.can_connect,
        can_edit: p.can_edit,
        can_clipboard: p.can_clipboard,
        can_transfer: p.can_transfer,
        can_power: p.can_power,
    };
    let changed = state
        .db
        .bulk_permissions(&ids, &targets, give.then_some(&perms))
        .map_err(internal)?;
    state.db.log_audit(
        Some(&claims.sub),
        &claims.username,
        "PERMISSIONS_CHANGED",
        None,
        None,
        Some(&format!(
            "{} {} {} connection(s): {}",
            if give { "Gave" } else { "Removed" },
            if give { "access to" } else { "access from" },
            ids.len(),
            labels.join(", ")
        )),
        None,
    );
    Ok(Json(json!({ "changed": changed, "connections": ids.len(), "targets": targets.len() })))
}
