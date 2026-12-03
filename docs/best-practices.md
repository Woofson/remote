# Running Remote well

Remote is the front door to your machines, so it deserves the care of any front door: good locks, a spare key in a safe place, and a look now and then at who came in. This guide collects what keeps an installation safe, recoverable and pleasant to run.

## Checklist

- [ ] The built-in **admin** has its own strong password (Remote asks at the first sign-in).
- [ ] **https** is on (a reverse proxy, or Remote's built-in https).
- [ ] **Two-factor** is required for admins, and ideally for everyone (Admin > Security).
- [ ] People have their **own accounts** with the smallest role that works.
- [ ] Connections are **assigned** to people or groups instead of made global for everyone.
- [ ] **Backups** of the data folder, including `secret.key`, run automatically and a restore was tried once.
- [ ] **Email** is set up, so people can reset their own password.
- [ ] Remote is **updated** regularly, after reading the upgrade notes.
- [ ] Only Remote's port is reachable from outside; the machines behind it are not.

New installations show most of this as a **Set up Remote** list on the admin's Home page.

## Security

### Accounts and roles

| Role | Can |
| :--- | :--- |
| **Viewer** | Use the connections assigned to them. |
| **Operator** | Also make and edit their own connections. |
| **Admin** | Everything: users, all connections, settings. |

- Give everyone their own account; never share the admin login. Use the admin account for administration, a normal account for daily work.
- Use **groups** (Admin > Users & Groups) to give access to many people in one step, and remove people from groups when they leave.
- Disable accounts of people who left, rather than deleting them at once: the activity log keeps their history either way.
- Directory sign-in (Admin > Directory) or single sign-on keeps passwords in one place for larger teams.

### Signing in

- **Two-factor** (an authenticator app): require it per role in Admin > Security. People keep recovery codes for a lost phone; admins can reset two-factor for someone (Reset 2FA).
- **Login lifetime and idle timeout** (Admin > Security): how long a login lasts, and whether an idle screen locks or signs out.
- Repeated wrong passwords slow down further attempts automatically.
- The minimum password length is set in `config.toml` (`min_password_length`, 12 by default).

### Connections

- Prefer **assignments** over global connections: a global connection is visible to everyone.
- Use **view only** for people who should watch but not act, and limit the **clipboard** and **file transfer** per connection or per assignment where data must not leave.
- **Record** sessions where an audit trail is needed (per connection or per group).
- Saved passwords and keys are stored encrypted with `secret.key`; they are never sent to the browser.
- For SSH, keys or certificates are better than passwords.

### The network

- Expose **only Remote** to the internet (or better: reach it through a VPN or an identity-aware proxy). The machines behind it need no open ports.
- Use **https**. Behind a reverse proxy, list the proxy in `trusted_proxies` so the activity log shows real addresses.
- The **browser host** for web apps has no password: keep it reachable only by Remote.
- Legacy RDP (Windows XP, Server 2003) uses weak encryption between Remote and the machine: only on trusted networks.

## Backups

What to back up: the whole folder Remote keeps its data in (Docker: `./remote`; otherwise `config.toml` and `data/`). The two that matter most belong together:

- `data/remote.db`: users, connections, settings, activity log.
- `data/secret.key`: unlocks saved passwords. A database without its key loses every saved connection password.

How:

- Copy while Remote is stopped for a moment, for a consistent database (see [docker.md](docker.md#backups)).
- Keep copies somewhere else than the Remote server, and keep several generations.
- Try a restore once, on a test machine.
- Recordings can be large; back them up separately or leave them out if they are not needed.

To move a few connections between installations instead, use **Admin > Connections, Export** (with a passphrase to bring the saved passwords along).

## Updates

- Remote releases often while it is young. Each release's notes start with **Upgrading**: read them first.
- Update with `docker compose pull && docker compose up -d` (or `cargo install remoted` again). The database is updated at start.
- Pin a version tag in Docker if you want to update on purpose only.
- Back up before updating across several versions.
- Reload open browser tabs after an update.

## Keeping an eye on it

- **Activity Log** (Admin): sign-ins, failed attempts, connections, refused access, settings changes, shared sessions, power actions on virtual machines, print jobs.
- **In use** badges show who is connected right now; admins see names and durations.
- **Health check**: `GET /api/version` answers when Remote runs (the Docker image uses it). Point your monitoring at it.
- **Server log**: `docker compose logs remote`, or the console Remote runs in.

## Sizing

- Remote itself: tens of MB of memory while idle; each open remote desktop adds some (more for large screens).
- A small VM or container with 1 to 2 CPU cores and 1 GB of memory serves a homelab or a small team comfortably.
- **Recordings**: desktop recordings can use a lot of disk. Set how long they are kept and the maximum total size under `[recording]` in `config.toml`, or put them on a larger disk.
- **Web apps**: the browser host needs roughly 100 to 150 MB per open web app, on its own machine or container.

## Making it pleasant for everyone

- Give connections clear names, icons and tags; arrange the Home page for everyone (Customise > Everyone) with groups such as "Servers" or "Workstations".
- **Single apps** (one Windows program instead of the desktop) and **web apps** (admin pages) let people open exactly what they need.
- Virtual machines that **start on connect** and **shut down when idle** save power without anyone having to think about it.
- New people get a short tour at their first sign-in; the Help center has the guides, troubleshooting and support details.
