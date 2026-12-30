# <img src="assets/RemoteIcon-256.png" alt="Remote logo" height="64" style="vertical-align: -16px; margin-right: 8px;" /> Remote

<div align="center">
  <img src="assets/screenshots/workspace.webp" alt="Remote with a Windows desktop and a terminal side by side" width="800" />
  <p><em>Your remote desktops and terminals in one browser workspace — By Woofson</em></p>
  <p>
    <a href="https://github.com/Woofson/remote/releases/latest"><img src="https://img.shields.io/github/v/release/Woofson/remote?style=flat-square&color=f59e0b&label=version" alt="Version" /></a>
    <a href="https://crates.io/crates/remoted"><img src="https://img.shields.io/crates/v/remoted?style=flat-square&color=f59e0b" alt="Crates.io" /></a>
    <img src="https://img.shields.io/badge/rust-2021_edition-orange?style=flat-square" alt="Rust 2021" />
    <img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="License MIT" />
    <a href="https://ghcr.io/woofson/remote"><img src="https://img.shields.io/badge/docker_ghcr-linux%2Famd64-cyan?style=flat-square" alt="Docker GHCR" /></a>
    <a href="https://ko-fi.com/J7P327BXTR"><img src="https://img.shields.io/badge/Ko--fi-Support-FF5E5B?style=flat-square&logo=kofi&logoColor=white" alt="Support on Ko-fi" /></a>
  </p>
</div>

Remote is a web gateway for remote access. You open RDP and VNC desktops, SSH and Telnet terminals, and shells on the server itself in your browser, side by side in one workspace. Nothing needs to be installed on the computer you work from.

It also works as a small VDI: a Home page with each person's desktops and apps as tiles, single Windows apps without the desktop around them, smooth video from Windows (also from a graphics card, for 3D and drawing programs), and virtual machines that start when someone connects and shut down or pause when nobody uses them. Web pages on your network, such as admin pages and dashboards, open as web apps in the same workspace, so their ports stay closed to the internet.

It is a single Rust program with the web interface built in and an embedded SQLite database.

**In development: Remote Host and Client.** Two programs for Linux and Windows that stream a whole computer fast enough for games and CAD, directly from one computer to the other. They will belong to Remote and also work on their own. There is no release yet: [follow the work here](https://github.com/Woofson/flow).

| Home page | Single apps |
| :---: | :---: |
| ![Home page with pinned, desktop, app and terminal tiles](assets/screenshots/home.webp) | ![A single Windows app (Notepad) without the desktop around it](assets/screenshots/single-app.webp) |
| **Video from Windows** | **Graphics cards** |
| ![A Windows desktop playing an animation as video, with video shown in the session's header](assets/screenshots/video.webp) | ![The Video and graphics cards guide, at the three Windows settings for a graphics card](assets/screenshots/video-guide.webp) |
| **Web apps** | **Who is using what** |
| ![A dashboard from the local network opened as a web app in a pane, in dark mode](assets/screenshots/web-app.webp) | ![Connections list with an In use badge and who is using it](assets/screenshots/in-use.webp) |
| **Built-in help** | **Guided tour** |
| ![Help center showing the Docker guide, with all guides and search](assets/screenshots/help.webp) | ![Guided tour highlighting the Home page tiles](assets/screenshots/tour.webp) |
| **Connections** | **Themes** |
| ![Connections list with icons, tags and assignments](assets/screenshots/connections.webp) | ![Theme picker in Settings](assets/screenshots/themes.webp) |
| **Who has access** | **Assign many at once** |
| ![Admin connections page with a Who has access column showing users and groups](assets/screenshots/who-has-access.webp) | ![Assign connections dialog: give or remove access for users and groups on the ticked connections](assets/screenshots/assign.webp) |
| **Connections for a user** | **Import connections** |
| ![Connections for one user: tick connections and permissions, with access through groups shown](assets/screenshots/user-access.webp) | ![Import dialog listing new connections and ones that are already there](assets/screenshots/import.webp) |
| **Two-factor setup** | **Admin security settings** |
| ![Two-factor authentication setup with QR code](assets/screenshots/two-factor.webp) | ![Admin security page: 2FA requirements, login lifetime, idle timeout](assets/screenshots/security.webp) |

---

## Features

**Connections**
- **RDP** (IronRDP): NLA/CredSSP and TLS (and, per connection, the old security of Windows XP and Server 2003 for trusted networks), `DOMAIN\user` logins, clipboard, sound playback in the browser, printing to a PDF that opens in the browser (saved in your Files, Prints folder), your microphone for calls and dictation (live only while a program in Windows records, with a mute button), resolution that follows the pane size, and quality presets (wallpaper, window contents while dragging, animations, themes, font smoothing). **Video**: Windows sends moving things (videos, animations, 3D programs) as H.264 video, which Remote passes on untouched and the browser plays with the device's own decoder (on https pages), for shared sessions and recordings too; with a graphics card in the Windows computer, the card can draw the session and make the video. The session's header shows whether video is on, or why not ([guide](docs/video.md)).
- **VNC** (RFB 3.8): Raw, CopyRect, Hextile, Zlib and ZRLE encodings, VNC password and VeNCrypt TLS/X.509, clipboard.
- **SSH**: password, key or OpenSSH certificate login, plus SFTP file browsing.
- **Telnet**.
- **Local shell** on the Remote server. Each connection can use the server default or any shell installed on the server (fish, bash, zsh and so on).

**Workspace**
- **Home page**: after sign-in, the desktops, apps and terminals you may use as tiles, grouped, with search, the power state of virtual machines and a power button where allowed. Pin favourites to the front, and arrange your own Home page: your own order, titles and icons (uploaded or from selfh.st), hide what you do not use, sort tiles into your own groups with names and icons, and choose the greeting, the background (plain, a subtle glow or your own picture), tile alignment and tile size, all in one Customise dialog. Admins arrange the starting layout for everyone and decide per user whether they may customise (on by default). Opens in the workspace or a floating window, after sign-in unless you switch that off. The Home button brings it back.
- One to four panes (single, side by side, stacked, triple, 2x2), picked from the layout menu or with `Alt+1` to `Alt+4`. Your last layout is remembered.
- Tabs: several sessions in one pane. Opening a connection into a busy pane adds a tab, and sessions in hidden tabs keep running. Drag tabs to reorder them or onto another pane to move the live session there. Your tabs are remembered on your account and come back unconnected; each connects when you open it. Remote desktops in hidden tabs or panes pause their screen updates to save bandwidth.
- Works over slow internet connections: per connection, remote desktops send the picture compressed and always up to date, skipping frames when the connection cannot keep up, or uncompressed with every frame for a fast local network.
- HTTPS built in: a self-signed certificate Remote makes and renews itself, or your own certificate files; plain http is redirected ([guide](docs/https.md)). Off by default, for use behind a reverse proxy.
- Wake-on-LAN: wake a sleeping machine before connecting, or with the Wake button in the connections list.
- **Single apps**: a connection can open one Windows program instead of the whole desktop (RemoteApp), with no taskbar or wallpaper around it; apps get their own group on the Home page ([guide](docs/single-apps.md)).
- **Help center**: every guide built in and searchable (Help in the profile menu), with troubleshooting, keyboard shortcuts, a **?** on each Admin page and support details for bug reports.
- **Getting started**: a short guided tour for people new to Remote (once, at their first sign-in; again from Help), and for the admin of a new installation a setup list on the Home page that ticks itself off.
- **Web apps**: web pages on your network, such as admin pages and dashboards, open in a pane like any session, so their ports stay closed to the internet. A headless browser running next to Remote opens the page in a private window per session and Remote shows it as a picture; only the connection's own site opens. Off until an admin switches it on ([guide](docs/web-apps.md)).
- Virtual machines on Proxmox: see whether the machine behind a connection is running, start it automatically when someone connects, shut it down or pause it when nobody uses it (also in pools), and start, shut down, reboot or force stop it from the connections list (admins, and users they allow). Uses an API token with only the rights it needs ([guide](docs/virtual-machines.md)).
- Connection pools: several equivalent machines (terminal servers, desktops) behind one entry. Remote opens the one with the fewest open sessions, skips machines that do not answer, can keep each user on the same machine, and wakes one with Wake-on-LAN when all are off. Normal users see only the pool.
- Phones and tablets: touchpad or touchscreen mode, pinch to zoom, and a key bar with Esc, Tab, Ctrl, Alt, Win, arrows, F-keys and Ctrl+Alt+Del.
- Session sharing: share a live session through a link, watch only or with control; viewers sign in with their own Remote login.
- Session recording: admins switch it on per connection or per group. Terminal and desktop sessions (RDP, VNC; picture only) are recorded as the browser showed them, never keystrokes, stored encrypted and played back in the browser with seek and speed; terminal recordings are searchable as text, desktop recordings can be saved as a video (.webm). Recordings live in `data/recordings`, which Docker users can mount on a separate disk or NAS. Users see their own recordings and can share them with others when allowed. Kept for a set number of days and within a size limit (`[recording]` in config.toml).
- Floating windows: pop any session out of the grid into a window you can move, resize, minimise and maximise, and dock it back into a pane. Windows are remembered on your account.
- Direct links to saved connections for bookmarks and desktop shortcuts: shown and selectable from the link button and in the connection editor, also over plain http.
- Full window mode (`F10` or `Alt+W`), full screen per pane, and a lock screen that keeps your sessions running.
- Terminal based on xterm.js with a bundled JetBrainsMono Nerd Font, so prompts like starship and tools like `eza --icons` display correctly. Full-screen programs such as tmux resize with the pane.
- Keyboard layout for RDP sessions, per connection or per pane (NO, US, GB, SE, DK, FI, DE, FR, ES, IT, or Auto from your browser language). VNC, SSH and terminals follow your own keyboard automatically.
- Clipboard drawer for sending text to and fetching text from a session.
- Themes shared with Brum (Woofsons Amber, Catppuccin, Nord, Dracula, Tokyo Night, Gruvbox, Solarized and more). Add your own `*.toml` theme files to `themes/` or `data/themes/`.

**Files**
- Every user has a private **My files** folder, and there is a **Shared** folder everyone can read and only admins can change, for example for scripts and installers.
- Browse, upload, download and organise both in the browser. RDP sessions with drive redirection see them as `\\tsclient\Files` and `\\tsclient\Shared` (read-only for non-admins).

**Users and access**
- Local accounts with Argon2id password hashing, or single sign-on with any OpenID Connect provider, with automatic accounts and group-to-role mapping.
- **Directory sign-in** with LDAP or Active Directory accounts from the normal login form: accounts are made at the first sign-in, roles and Remote groups follow the directory groups (also groups inside groups), and Remote's two-factor authentication works for them too. Set up and tested under Admin > Directory.
- Roles: Admin, Operator and Viewer. Per connection you control who may connect or edit, the clipboard direction, file transfer and view-only mode.
- Connections are private or global; admins choose a connection's owner and share it with users and groups: from the connection, from a user or group (tick the connections they may use), or many connections at once. A Who has access column shows it at a glance.
- Export and import connections to move them to another Remote, with settings, icons and assignments; saved passwords only when locked with a passphrase.
- Saved connection passwords and keys are encrypted (AES-256-GCM).
- Connections directory with search, filters and sorting; an editor with a **Test connection** button; icons from [selfh.st/icons](https://selfh.st/icons/) (fetched and cached by the server) or your own upload.
- Your settings (theme, layout, pane colours and names) are stored on your account and follow you to other devices.

**Security**
- **Two-factor authentication** with an authenticator app, with one-time recovery codes.
- Admins can require two-factor authentication per role, let users remember a device so it skips the code for a set number of days, set how long a login lasts, and lock or sign out sessions after a period without activity.
- Repeated wrong passwords or codes are slowed down. Sign-ins, failures and security changes are recorded in the activity log, with the visitor's address.
- **Email** (optional): people reset a forgotten password themselves with a single-use link, admins can email new users a link to choose their own password, and users are told when their password or two-factor settings change. Works with any SMTP server; set up under Admin > Email.
- **Admin Control Panel**: users and groups, all connections, the activity log, security settings and a server status checklist.
- **Branding** (Admin > Branding): your own logo, title, welcome text, wallpapers (one picked at random per visit) and accent colour on the login and lock screens, and the app header's logo and name (logo and name, logo only, or name only), each with a reset to Remote's defaults.

---

## Quick start

**New here? Follow [Getting started](docs/getting-started.md)**: install, first connection, https and the settings to check before others use Remote. All guides: [docs/](docs/README.md).

Pick one:

```bash
# Proxmox: a container with Remote, from the host's shell (run again to update)
bash -c "$(curl -fsSL https://raw.githubusercontent.com/Woofson/remote/main/scripts/proxmox-lxc.sh)"

# Debian or Ubuntu: Remote as a service (run again to update)
curl -fsSL https://raw.githubusercontent.com/Woofson/remote/main/scripts/install.sh | sudo bash

# Docker: see docs/docker.md
docker run -d --name remote -p 8088:8088 -v ./remote:/remote ghcr.io/woofson/remote:latest

# From source
cargo install remoted && remoted
```

Open `http://localhost:8088` and sign in as `admin`. On first start Remote creates a random password for it, prints it in the console and saves it to `data/initial_admin_credentials.txt` (readable only by you). You choose your own password right after signing in, and the file is then deleted.

Lost the admin password? On the Remote machine run `remoted reset-admin-password` (or `cargo run --release -- reset-admin-password`). It prints a new password and saves it to the same file.

### Docker

```bash
docker run -d --name remote --restart unless-stopped \
  -p 8088:8088 -e PUID=$(id -u) -e PGID=$(id -g) \
  -v ./remote:/remote ghcr.io/woofson/remote:latest
```

Or use the included [`docker-compose.yml`](docker-compose.yml). The `./remote` folder holds everything Remote keeps: `config.toml` (created on first start), `data/` (database, `secret.key`, files, icons) and an optional `themes/` folder. Back up that one folder.

- The first admin password is shown by `docker logs remote` and saved in `remote/data/initial_admin_credentials.txt`. To reset it: `docker exec remote remoted reset-admin-password`.
- Remote runs as the user `PUID`:`PGID` (default 1000:1000), not as root.
- Images are built for **linux/amd64**. On arm64, build your own with `docker build -t remote .`.
- The built-in local shell opens a shell inside the container, not on the Docker host. Delete it or make it private if you do not need it.
- The machines you connect to must be reachable from the container.

---

## Configuration

Settings live in `config.toml` in the working directory. Start from `config.example.toml`; without a `config.toml`, Remote creates one with defaults. `config.toml` is ignored by git.

| Section | Settings |
| :--- | :--- |
| `[server]` | `bind_address` (default `0.0.0.0:8088`), `data_dir`, `token_expiry_hours` (starting value for the login lifetime, later changed under Admin > Security), optional `jwt_secret`, `base_path` and `trusted_proxies` (see below) |
| `[storage]` | `staging_dir`, `max_upload_size_mb`, `auto_cleanup_hours` |
| `[auth]` | `allow_local_login`, `default_role` (default `viewer`), `min_password_length` (default `12`); `[auth.header_login]` for signing in through a reverse proxy |
| `[oidc]` | `enabled`, `issuer_url`, `client_id`, `client_secret`, `redirect_uri`, `scopes`, `auto_provision_users`, `admin_group`, `operator_group` |
| `[clipboard]` | `default_mode` (`bidirectional`, `server_to_client`, `client_to_server`, `disabled`), `max_text_size_bytes` |
| `[logging]` | `level` |
| `[recording]` | `dir`, `keep_days`, `max_total_gb` for session recordings |
| `[tls]` | `mode` (`off`, `self-signed`, `files`), `cert_file`, `key_file`, `names`: built-in https, see [docs/https.md](docs/https.md) |

Two-factor requirements, login lifetime and idle timeout are set under **Admin > Security**, the mail server under **Admin > Email**, directory sign-in under **Admin > Directory**, Proxmox servers under **Admin > Virtual machines** and the browser host for web apps under **Admin > Web apps**. They are stored in the database.

### Behind a reverse proxy

Remote works behind Nginx, Caddy, Traefik, HAProxy and Cloudflare Tunnel, at its own address or under a sub-path such as `https://example.com/remote/`. Open sessions stay connected through proxy idle limits, the activity log shows visitors' real addresses, and Remote can sign people in from the headers of a sign-in proxy (forward auth). Settings and tested example configurations: [docs/reverse-proxy.md](docs/reverse-proxy.md).

Health checks for monitoring and load balancers: `/api/health` and `/api/ready`.

### Secret key and backups

On first start Remote creates a random secret in `data/secret.key` (readable only by its owner). It signs logins and encrypts saved connection passwords, keys and two-factor secrets. Back it up together with `data/remote.db`: without it, saved credentials cannot be unlocked and two-factor authentication has to be set up again. To use your own secret instead, set a private `jwt_secret` in `config.toml`.

### Passwords and logins

- With email set up, "Forgot password?" on the sign-in page emails a link that works once, for 30 minutes. Two-factor authentication still applies afterwards.
- Admins can reset a user's password (generate one, shown once, set one, or email a link) and require a new password at the next sign-in. New users choose their own password at first sign-in by default.
- If a user loses their phone, an admin can turn off their two-factor authentication from the Users page.
- A password change, reset, disable or role change ends that user's other logins straight away.

Before exposing Remote to a network, review `default_role` and consider requiring two-factor authentication for admins.

---

## Project layout

```
src/
  main.rs            Startup and first-run admin account
  config/            Configuration loader
  db/                SQLite storage: users, groups, connections, settings, audit log
  auth/              Passwords, logins, encryption, two-factor, session rules, OIDC
  server/            HTTP API, WebSocket session tunnels, pools and virtual machines
  transfer/          Files (browser file manager and RDP drive)
  tls.rs             Built-in HTTPS (self-signed or own certificate)
  protocols/         rdp.rs, vnc.rs, ssh.rs, telnet.rs, local_pty.rs
frontend/            Web interface (index.html, app.js, app.css), built into the program
```

---

## Documentation

[Getting started](docs/getting-started.md) · [Proxmox and Linux install](docs/install-lxc.md) · [Docker](docs/docker.md) · [Running Remote well](docs/best-practices.md) · [Using Remote](docs/using-remote.md) · [All guides](docs/README.md)

---

## Status and roadmap

Planned work and known bugs are tracked in [GitHub Issues](https://github.com/Woofson/remote/issues); the overall direction is in [ROADMAP.md](ROADMAP.md).

Release history: [CHANGELOG.md](CHANGELOG.md).

---

## Support & Contributions

I am very humbled for your support. If you find Remote worthy of a ko-fi, I would be very very grateful. Thank you.

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/J7P327BXTR)

---

## License

MIT, see [LICENSE](LICENSE). Copyright (c) 2026 Bolt J Woofson.
