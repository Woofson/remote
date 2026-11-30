//! Virtual machine hosts (#9): Proxmox servers that Remote asks for VM power state and
//! tells to start or stop VMs. The API token secret is stored encrypted with the server secret.

use super::Database;
use chrono::Utc;
use rusqlite::{params, OptionalExtension, Result as SqlResult, Row};
use serde::Serialize;

pub(super) const SCHEMA: &str = "
    CREATE TABLE IF NOT EXISTS vm_servers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'proxmox',
        url TEXT NOT NULL,
        token_id TEXT NOT NULL,
        token_secret_enc TEXT,
        fingerprint TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
";

#[derive(Debug, Clone, Serialize)]
pub struct VmServer {
    pub id: String,
    pub name: String,
    /// Only "proxmox" for now.
    pub kind: String,
    /// Base address, e.g. https://pve.example.local:8006
    pub url: String,
    /// Proxmox API token id, e.g. remote@pve!remote
    pub token_id: String,
    /// Encrypted; never sent to the browser.
    #[serde(skip)]
    pub token_secret_enc: Option<String>,
    /// SHA-256 of the trusted certificate (AB:CD:..), for a server with a self-made
    /// certificate. None = the certificate must be trusted the normal way.
    pub fingerprint: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

fn from_row(r: &Row) -> SqlResult<VmServer> {
    Ok(VmServer {
        id: r.get(0)?,
        name: r.get(1)?,
        kind: r.get(2)?,
        url: r.get(3)?,
        token_id: r.get(4)?,
        token_secret_enc: r.get(5)?,
        fingerprint: r.get(6)?,
        created_at: r.get(7)?,
        updated_at: r.get(8)?,
    })
}

const COLUMNS: &str = "id, name, kind, url, token_id, token_secret_enc, fingerprint, created_at, updated_at";

impl Database {
    pub fn list_vm_servers(&self) -> SqlResult<Vec<VmServer>> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(&format!("SELECT {COLUMNS} FROM vm_servers ORDER BY name COLLATE NOCASE"))?;
        let rows = stmt.query_map([], from_row)?;
        rows.collect()
    }

    pub fn get_vm_server(&self, id: &str) -> SqlResult<Option<VmServer>> {
        self.conn
            .lock()
            .query_row(&format!("SELECT {COLUMNS} FROM vm_servers WHERE id = ?1"), params![id], from_row)
            .optional()
    }

    /// Insert or update (by id).
    pub fn save_vm_server(&self, s: &VmServer) -> SqlResult<()> {
        self.conn.lock().execute(
            "INSERT INTO vm_servers (id, name, kind, url, token_id, token_secret_enc, fingerprint, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(id) DO UPDATE SET name = excluded.name, kind = excluded.kind, url = excluded.url,
                token_id = excluded.token_id, token_secret_enc = excluded.token_secret_enc,
                fingerprint = excluded.fingerprint, updated_at = excluded.updated_at",
            params![s.id, s.name, s.kind, s.url, s.token_id, s.token_secret_enc, s.fingerprint, s.created_at, Utc::now().to_rfc3339()],
        )?;
        Ok(())
    }

    /// Connections that may be linked to a VM: (id, name, settings_json).
    pub fn list_vm_linked_connections(&self) -> SqlResult<Vec<(String, String, String)>> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare("SELECT id, name, settings_json FROM connections WHERE settings_json LIKE '%\"vm\"%'")?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?;
        rows.collect()
    }

    pub fn delete_vm_server(&self, id: &str) -> SqlResult<bool> {
        Ok(self.conn.lock().execute("DELETE FROM vm_servers WHERE id = ?1", params![id])? > 0)
    }
}
