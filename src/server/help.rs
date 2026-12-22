//! Help center (#48): the guides in `docs/` are built into Remote and shown in the app, so
//! the built-in help always matches the installed version (and GitHub). Only the guides
//! listed here are served; people who are not admins or operators get the user guides.

use super::*;
use rust_embed::RustEmbed;

#[derive(RustEmbed)]
#[folder = "docs/"]
struct Docs;

/// (file name without .md, title, for admins and operators only)
const GUIDES: &[(&str, &str, bool)] = &[
    ("using-remote", "Using Remote", false),
    ("troubleshooting", "Troubleshooting", false),
    ("video", "Video and graphics cards", false),
    ("getting-started", "Setting up Remote", true),
    ("docker", "Docker", true),
    ("install-lxc", "Proxmox and Linux install", true),
    ("best-practices", "Running Remote well", true),
    ("https", "HTTPS", true),
    ("reverse-proxy", "Reverse proxy", true),
    ("virtual-machines", "Virtual machines", true),
    ("single-apps", "Single apps", true),
    ("web-apps", "Web apps", true),
];

fn staff(claims: &Claims) -> bool {
    claims.role == "admin" || claims.role == "operator"
}

/// The guides this person can read.
pub async fn api_help_list(State(state): State<AppState>, headers: HeaderMap) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let claims = extract_claims(&state, &headers)?;
    let list: Vec<Value> = GUIDES
        .iter()
        .filter(|(_, _, admin)| !admin || staff(&claims))
        .filter(|(slug, _, _)| Docs::get(&format!("{slug}.md")).is_some())
        .map(|(slug, title, admin)| json!({ "slug": slug, "title": title, "admin": admin }))
        .collect();
    Ok(Json(json!({ "guides": list })))
}

/// One guide, as Markdown text.
pub async fn api_help_guide(
    State(state): State<AppState>,
    headers: HeaderMap,
    AxumPath(slug): AxumPath<String>,
) -> Result<axum::response::Response, (StatusCode, Json<Value>)> {
    let claims = extract_claims(&state, &headers)?;
    let not_found = || (StatusCode::NOT_FOUND, Json(json!({ "error": "There is no such guide" })));
    let (_, _, admin) = GUIDES.iter().find(|(s, _, _)| *s == slug).ok_or_else(not_found)?;
    if *admin && !staff(&claims) {
        return Err((StatusCode::FORBIDDEN, Json(json!({ "error": "This guide is for administrators" }))));
    }
    let file = Docs::get(&format!("{slug}.md")).ok_or_else(not_found)?;
    Ok((
        [(header::CONTENT_TYPE, "text/markdown; charset=utf-8"), (header::CACHE_CONTROL, "no-cache")],
        file.data.into_owned(),
    )
        .into_response())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_listed_guide_is_built_in() {
        for (slug, _, _) in GUIDES {
            assert!(Docs::get(&format!("{slug}.md")).is_some(), "docs/{slug}.md is missing");
        }
    }
}
