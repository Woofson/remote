# Getting started

From nothing to your first remote desktop in the browser, then the settings most people want next. Every step links to a detailed guide where there is one.

## 1. Install

Pick one.

### Docker (recommended)

```bash
mkdir remote && cd remote
docker run -d --name remote --restart unless-stopped \
  -p 8088:8088 -e PUID=$(id -u) -e PGID=$(id -g) \
  -v ./remote:/remote ghcr.io/woofson/remote:latest
```

Or download [`docker-compose.yml`](../docker-compose.yml) and run `docker compose up -d`. The [Docker guide](docker.md) explains the Compose file, backups, updates and logs.

Everything Remote keeps ends up in the `./remote` folder: `config.toml`, the database, the secret key, files and recordings. Back up that one folder.

### Proxmox container, or a Debian / Ubuntu machine

One command, no Docker: on a Proxmox host it creates a container with Remote in it; on Debian or Ubuntu it installs Remote as a service. Run it again to update.

```bash
# In the Proxmox host's shell:
bash -c "$(curl -fsSL https://raw.githubusercontent.com/Woofson/remote/main/scripts/proxmox-lxc.sh)"

# On a Debian or Ubuntu machine:
curl -fsSL https://raw.githubusercontent.com/Woofson/remote/main/scripts/install.sh | sudo bash
```

See [install-lxc.md](install-lxc.md) for the questions, options, web apps and updating.

### From crates.io

Needs Rust (from [rustup.rs](https://rustup.rs)) and a few build tools. On Debian or Ubuntu: `sudo apt install build-essential cmake perl pkg-config libssl-dev zlib1g-dev`.

```bash
cargo install remoted
mkdir ~/remote && cd ~/remote
remoted
```

Remote keeps `config.toml` and the `data/` folder in the folder you start it from.

### From source

```bash
git clone https://github.com/Woofson/remote.git
cd remote
cargo run --release
```

## 2. Sign in

Open `http://<server>:8088` and sign in as **admin**. On first start Remote makes a random password, prints it in the console (`docker logs remote` for Docker) and saves it in `data/initial_admin_credentials.txt`. Right after signing in you choose your own password, and the file is deleted.

Lost it? Run `remoted reset-admin-password` on the server (`docker exec remote remoted reset-admin-password` for Docker).

After that, a short **tour** shows where everything is (skip it with Esc; **Help > Take the tour** shows it again), and the Home page shows a **Set up Remote** list: your own password, https, two-factor, email, the first connection and adding people. Each item has a button that goes straight there and is ticked off by itself once done. Hide the list with its × when you no longer need it.

People you add later get the same tour once, at their first sign-in.

## 3. Add your first connection

Press **+** in the connections list.

| To reach | Choose | Port | Notes |
| :--- | :--- | :--- | :--- |
| A Windows PC or server | RDP | 3389 | Turn on Remote Desktop in Windows (Settings > System > Remote Desktop). Windows Home cannot be reached over RDP. Log in with the Windows account; for a domain, `DOMAIN\user`. |
| A Linux desktop | VNC or RDP | 5900 / 3389 | Needs a VNC server (for example the desktop's own screen sharing) or an RDP server on the Linux machine. |
| A Windows PC over VNC (UltraVNC) | VNC | 5900 | For Windows Home, or to see the console itself. See [UltraVNC](#ultravnc) below. |
| A Linux server, router or switch | SSH | 22 | Password, key or OpenSSH certificate. |
| Old network gear | Telnet | 23 | Not encrypted; use only on a trusted network. |
| The Remote server itself | Local shell | | Already there as "Local Host Terminal" for admins. In Docker it opens a shell inside the container. |

Fill in the host and login, press **Test connection** to check that the machine answers, and save. Then press **Connect**. In the Connections window you can also just start typing: the best match lights up and Enter opens it (the arrow keys pick another). Saved passwords are stored encrypted. For a similar machine, the **Duplicate** button in the connections list makes a copy with the same settings and saved login and opens it for editing (the copy starts without assignments).

After sign-in, the **Home page** shows every connection you may use as a tile: click one to open it. The house button in the header brings Home back. The small buttons at the top right of the Home page:

- **Search** (magnifier): finds a desktop, app or terminal. On a computer you can also just start typing; Esc clears the search.
- **Open in**: the workspace or a floating window (where floating windows are allowed).
- **Customise** (sliders): the greeting at the top (`{name}` becomes the person's name; empty for none), the background (plain, a subtle glow, or a picture: uploaded or from a web address), tile alignment and tile size, and **Arrange tiles…** for the order, hidden tiles and each tile's own title and icon, and for groups: **+ New group** (a name and an icon), Edit on a group heading to rename it or give it an icon (also Desktops, Apps and Terminals), ↑ ↓ to order the groups, and a tile's Edit (or dragging it onto another group) to choose its group. **Reset to default** goes back to the admins' Home page.

Everyone can pin favourites with the star. Admins see two tabs in Customise: **My Home** and **Everyone** (the starting Home page for all who have not changed their own). The **Own Home** column in Admin > Users decides who may customise. Home opens after sign-in when nothing else is open; to start on the empty workspace instead, untick **Show Home at sign-in** in Settings > Appearance (the Home button still opens it).

On a slow internet connection, keep **Display > Picture over** on *Internet* (the default). On a fast local network, *Local network* gives the smoothest motion.

## 4. Turn on https

Browsers only allow copying to the clipboard, the microphone in remote desktops and installing Remote as an app on pages opened over https. Either:

- put Remote behind a reverse proxy that does https: [reverse-proxy.md](reverse-proxy.md), or
- let Remote do it itself. Add to `config.toml` and restart:

  ```toml
  [tls]
  mode = "self-signed"
  ```

  Then open `https://<server>:8088`. Each device warns once about the certificate; compare the fingerprint with **Admin > Server** and accept it. Details: [https.md](https.md).

  In Docker, add the address you use to reach the host, since the container does not know it: `names = ["192.168.1.10", "remote.home.lan"]`.

## 5. Secure it before others use it

- **Two-factor authentication**: Settings > Security for yourself; **Admin > Security** to require it per role.
- **Email** (Admin > Email), so people can reset a forgotten password themselves.
- **Back up** `data/remote.db` together with `data/secret.key`. Without the key, saved connection passwords cannot be unlocked.
- Check the checklist in **Admin > Server**: it points out what still needs attention.

## 6. Add people

- **Admin > Users & Groups**: add users (Admin, Operator or Viewer) and groups.
- Give people connections, with what they may do there: connect, edit, clipboard, files, and power for virtual machines. Three ways, all admin only:
  - **From a user or group**: **Connections…** next to them in Users & Groups lists every connection to tick or untick. For a user it also shows which connections they already get through a group, and which are global (everyone sees those).
  - **Many at once**: tick connections in **Admin > Connections**, press **Assign selected…**, tick users and groups, and choose **Give access** or **Remove access**. Giving replaces what those people had on the ticked connections; everyone else keeps theirs.
  - **From a connection**: the connection editor's **Access** tab.
- The **Who has access** column in Admin > Connections shows the users and groups of each connection (Everyone for global ones); click it to change them.
- Or let people sign in with accounts they already have: **single sign-on** (`[oidc]` in `config.toml`) or **LDAP / Active Directory** (Admin > Directory).

## 7. Optional extras

| Feature | Where |
| :--- | :--- |
| Virtual machines on Proxmox: power state, start on connect, shut down or pause when idle, users starting their own VM | [virtual-machines.md](virtual-machines.md) |
| Single apps: one Windows program instead of the whole desktop, under Apps on the Home page | [single-apps.md](single-apps.md) |
| Web apps: web pages on your network (admin pages, dashboards) in a pane, without opening their ports | [web-apps.md](web-apps.md) (off until switched on in Admin > Web apps) |
| Pools: several machines behind one entry, with load balancing | Connection editor, protocol *Pool* (admins) |
| Wake-on-LAN before connecting | Connection editor, Power tab |
| Session recording | Connection editor, Access tab, or per group (admins); `[recording]` in `config.toml` |
| Share a live session through a link | Share button in a session's toolbar |
| Printing from Windows to a PDF, microphone, sound | Connection editor, Display tab (RDP) |
| Windows XP and Server 2003 over RDP (old RC4 security, trusted networks only) | Connection editor, General tab: Security *Legacy* |
| Files: your own folder and a shared folder, also inside RDP sessions | Files button in the header |
| Branding of the login and lock screens, and the logo and name in the app header | Admin > Branding |
| Direct links for bookmarks and desktop shortcuts | The link button on a connection, or the connection editor |
| Move connections to another Remote (all, some or one) | Admin > Connections, Export and Import; see below |

## UltraVNC

UltraVNC on Windows works with two ways of logging in:

- **VNC password** (UltraVNC's default): enter it as the connection's password; leave the username empty. VNC passwords are at most 8 characters.
- **Windows account (MS-Logon)**: people log in with their own Windows account instead of one shared password. In the UltraVNC Server settings, on *Security*:
  1. Tick **MS-Logon**; leave *New MS-Logon, multiple domains* off.
  2. Click **Configure MS-Logon Groups** and enter `Administrators` (or the group your users are in) in **Group 1**. Groups 1 and 2 get full control, Group 3 may only watch. Do not rely on "local administrators always have access" with empty groups: on Windows 11 that rejects the login.
  3. Apply, and restart the UltraVNC service.

  In Remote, enter the Windows username (`user`, or `DOMAIN\user`) and password in the connection. Remote supports all of UltraVNC's Windows-login versions (MS-Logon II, III and IV) and picks the newest the server offers.

Recommended UltraVNC settings:

- Under *Connection*, limit **Permitted IPs** to the Remote server's address, so only Remote can connect.
- Leave UltraVNC's **encryption plugin** (SecureVNC) off: only UltraVNC's own viewer can use it, and Remote says so if it is on.
- VNC between the Remote server and the PC is not encrypted (UltraVNC has no TLS): keep it on a trusted network. The browser side is protected by Remote's https.

## Moving connections to another Remote

To move connections between installations, for example from a test installation to production, use **Admin > Connections**:

1. Tick the connections to move and press **Export selected**, or press **Export all**, or the **Export** button on one connection.
2. To bring the saved passwords and keys along, tick **Include passwords and keys** and choose a passphrase (at least 10 characters). They are locked in the file with it; without the passphrase nobody can read them, and it cannot be recovered. Without this, the connections arrive without their saved logins.
3. On the other installation, press **Import…** and choose the file. Tick what to import. Connections that are already there (same name, type and address) are skipped unless you tick them; then choose **Import as a copy** or **Replace the one here**. Type the passphrase if the file holds passwords.

The file holds every setting, the icon, the owner and the assignments. Owners, users and groups are matched by name: those that exist on the new installation get their access back, and the summary lists the ones that were not found. Connections whose owner was not found belong to the admin who imports them. A link to a Proxmox virtual machine is kept when a server with the same name is set up there. Pools keep the members that are imported with them. Direct links to a connection change, because imported connections get new links.

Only admins can export and import. Both are written to the activity log.

## Updating

- **Docker**: `docker pull ghcr.io/woofson/remote:latest`, then recreate the container (`docker compose up -d`).
- **crates.io**: `cargo install remoted` again, then restart.
- **Source**: `git pull`, `cargo build --release`, restart.

The database is updated automatically at start. Read the "Upgrading" notes in [CHANGELOG.md](../CHANGELOG.md) for anything to do by hand. Reload open browser tabs once after an update.

## Next steps

- [Running Remote well](best-practices.md): a checklist for security, backups and updates.
- [Using Remote](using-remote.md): everyday use, to share with the people you add.

## Something not working?

- **Connection fails right away**: press **Test connection** in the editor. If the machine does not answer, check the address, the port and the firewall between the Remote server and the machine (in Docker: between the container and the machine).
- **RDP shows a certificate or login error**: check the username (`DOMAIN\user` for a domain) and that Remote Desktop is on. Network Level Authentication is supported.
- **Copy and paste or the microphone do not work**: open Remote over https (step 4).
- **Behind a proxy, sessions drop or show "connection lost"**: the proxy must pass WebSockets; see [reverse-proxy.md](reverse-proxy.md).
- **The server log** shows what happened: the console, `docker logs remote`, or `journalctl` when run as a service. **Admin > Activity Log** shows sign-ins, connections and changes.

Still stuck? Open an issue at [github.com/Woofson/remote/issues](https://github.com/Woofson/remote/issues).
