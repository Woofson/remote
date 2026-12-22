# Roadmap

Remote aims to be the remote access gateway homelabbers dream of, and that companies can rely on: lightweight, fast and secure, in one small program. Many terminals and remote desktops can be open at once, arranged in panes, in tabs, or as floating windows.

Longer term, Remote grows into a small-scale VDI for around 10 users: each user gets one or more Proxmox VMs, first as whole desktops, later as individual apps from different platforms in one place.

Day-to-day planning lives in [GitHub Issues](https://github.com/Woofson/remote/issues). This page gives the overall direction. Items below without an issue number become issues when work on them starts.

---

## Done

- RDP, VNC, SSH, Telnet and local shell sessions in a 1 to 4 pane grid.
- Local accounts, roles (Admin, Operator, Viewer), OpenID Connect login, audit log.
- Connections assigned to users and groups, with an owner and per-assignment rights ([#18](https://github.com/Woofson/remote/issues/18)).
- Password reset, change on next login, password policy, logout everywhere ([#20](https://github.com/Woofson/remote/issues/20)).
- Admin Control Panel, personal Settings and Brum themes ([#21](https://github.com/Woofson/remote/issues/21), [#22](https://github.com/Woofson/remote/issues/22)).
- Connections directory and editor, connection icons ([#17](https://github.com/Woofson/remote/issues/17), [#19](https://github.com/Woofson/remote/issues/19)).
- Clipboard sync for RDP, VNC and SSH; SFTP file browsing.
- Files: private "My files" per user and an admin-managed Shared folder, also offered to RDP sessions as `\\tsclient\Files` and `\\tsclient\Shared` ([#5](https://github.com/Woofson/remote/issues/5), [#12](https://github.com/Woofson/remote/issues/12), [#13](https://github.com/Woofson/remote/issues/13)).
- Security hardening: private secret key, SFTP permission checks, guarded RDP drives ([#14](https://github.com/Woofson/remote/issues/14), [#15](https://github.com/Woofson/remote/issues/15)).
- Per-pane keyboard layouts, RDP dynamic resolution and performance presets.
- Full window mode and session lock screen.
- Terminal sizing for full-screen programs (tmux, editors), shell choice per local shell, layout menu with the last layout remembered per user ([#4](https://github.com/Woofson/remote/issues/4)).
- Email: SMTP settings, "Forgot password?" with single-use links, set-your-password invitations, security notices ([#27](https://github.com/Woofson/remote/issues/27)).
- Reverse proxy support: sub-path hosting, session keepalive and reconnect, trusted proxies and real client IPs, forward-auth sign-in, health checks, tested Nginx/Caddy/Traefik/HAProxy examples ([#3](https://github.com/Woofson/remote/issues/3)).
- Two-factor authentication (TOTP) with recovery codes; admin session rules: 2FA per role, login lifetime, idle lock or sign-out, server-enforced lock screen ([#26](https://github.com/Woofson/remote/issues/26)).
- RDP sound in the browser and working display settings: wallpaper, window contents while dragging, animations, themes, font smoothing ([#25](https://github.com/Woofson/remote/issues/25), [#28](https://github.com/Woofson/remote/issues/28)).
- Direct links that open a connection, for bookmarks and shortcuts ([#29](https://github.com/Woofson/remote/issues/29)).
- Login and lock screen branding: logo, texts, accent colour and wallpapers, with reset to defaults ([#30](https://github.com/Woofson/remote/issues/30)); the app header's logo and name ([#53](https://github.com/Woofson/remote/issues/53)).
- Movable and hideable toolbar in full window and full screen, which also shrinks to a small round button ([#54](https://github.com/Woofson/remote/issues/54)).
- Keyboard layouts sent to Windows, "Auto" from the browser language; VNC dead keys ([#6](https://github.com/Woofson/remote/issues/6)).
- Tabs: several sessions per pane, drag to reorder or move between panes, remembered per user, hidden remote desktops pause their screen updates ([#7](https://github.com/Woofson/remote/issues/7)).
- Floating session windows: float out and dock back, move, resize, minimise, maximise, remembered per user ([#8](https://github.com/Woofson/remote/issues/8)).
- Touch use on phones and tablets: touchpad mode, key bar above the on-screen keyboard ([#33](https://github.com/Woofson/remote/issues/33)).
- Session recording with in-browser playback, search and video export ([#31](https://github.com/Woofson/remote/issues/31)).
- LDAP / Active Directory sign-in ([#34](https://github.com/Woofson/remote/issues/34)).
- RDP printing to a PDF in the browser and the microphone ([#36](https://github.com/Woofson/remote/issues/36), [#37](https://github.com/Woofson/remote/issues/37)).
- Connection pools with load balancing ([#39](https://github.com/Woofson/remote/issues/39)).
- Responsive remote desktops over slow internet links ([#40](https://github.com/Woofson/remote/issues/40)).
- Video from Windows and its graphics card, so 3D programs such as CAD stay smooth, also in shared sessions and recordings ([#52](https://github.com/Woofson/remote/issues/52)).
- VDI on Proxmox: power state, start or resume on connect, shut down or pause when idle, users starting their own VM, pools of VMs ([#9](https://github.com/Woofson/remote/issues/9)).
- Built-in HTTPS and visible direct links ([#41](https://github.com/Woofson/remote/issues/41)).
- Home page: desktops, apps and terminals as tiles, arranged by admins and customised by users, with their own background and tile layout ([#10](https://github.com/Woofson/remote/issues/10)).
- Single Windows apps through RemoteApp: one program instead of the whole desktop ([#11](https://github.com/Woofson/remote/issues/11), first step).
- Export and import of connections between installations; assigning connections from a user or group and many at once.
- Legacy RDP for Windows XP and Server 2003, with sound, drives and clipboard ([#42](https://github.com/Woofson/remote/issues/42)).
- Own groups with names and icons on the Home page ([#43](https://github.com/Woofson/remote/issues/43)).
- Who is using what: In use badges, and fewer panes move their sessions instead of hiding them ([#45](https://github.com/Woofson/remote/issues/45)).
- Web apps: LAN web pages in a pane through a headless browser host, with light and dark ([#44](https://github.com/Woofson/remote/issues/44), first step).
- View only enforced by the server for every protocol ([#46](https://github.com/Woofson/remote/issues/46)).
- Guided tour for new users and a setup checklist for admins ([#47](https://github.com/Woofson/remote/issues/47)).
- Built-in Help center with search, troubleshooting, support details and Docker and best-practice guides ([#48](https://github.com/Woofson/remote/issues/48)).
- One-command install: ready-made Linux program per release, install script for Debian/Ubuntu, Proxmox container helper ([#49](https://github.com/Woofson/remote/issues/49)).
- Live session sharing: invite others to watch or help in a session ([#32](https://github.com/Woofson/remote/issues/32)).
- UltraVNC sign-in with a Windows account (MS-Logon) ([#23](https://github.com/Woofson/remote/issues/23)).
- Several Windows apps in one session, with an app bar, program icons and much lighter remote desktop pictures ([#50](https://github.com/Woofson/remote/issues/50)).

---

## Next: VDI

1. **Individual apps, continued**: each app window as its own floating window, then Linux apps ([#11](https://github.com/Woofson/remote/issues/11)).

Builds on the Proxmox integration (#9), pools (#39), the Home page (#10), tabs (#7) and floating windows (#8).

## Waiting for confirmation on real machines

- Wake-on-LAN ([#35](https://github.com/Woofson/remote/issues/35)) is built and released; its issue closes once a physical machine has been woken with it.

## Later

- **Video in single apps**: video from Windows also for single apps (follow-up to [#52](https://github.com/Woofson/remote/issues/52)).
- **Game-style streaming, organised by Remote**: pairing, access and Home page tiles for a self-hosted streaming host on Windows PCs and the streaming app on devices, for 60+ pictures a second ([#55](https://github.com/Woofson/remote/issues/55)).
- **SpaceMouse passthrough**: a 3D mouse on your own computer works in Windows programs ([#51](https://github.com/Woofson/remote/issues/51)).
- **Web apps, continued**: keep a web app's login per user, pass the Remote username to apps with header sign-in, several pages in one session ([#44](https://github.com/Woofson/remote/issues/44)).
- **Session limits**: maximum concurrent sessions per user or connection, time-of-day access windows.
- **Richer audit log**: session duration, client IP, disconnect reason, clipboard and file transfer records.
- **Accounts**: passkeys and hardware keys.
- **High availability**: multiple gateway nodes sharing one database.
