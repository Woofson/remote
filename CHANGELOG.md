# Changelog

All notable changes to Remote are documented here. The project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) and the [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) format.

---

## [Unreleased]

## [0.36.1] - 2026-12-22

### Upgrading from 0.36.0
- Nothing to do. Docker and the release download skipped 0.36.0: update from 0.35.0 straight to 0.36.1 and read the 0.36.0 notes below.

### Fixed
- **Docker image and Linux download build again**: the drive library of the new RDP engine did not compile for the static Linux build both use, so 0.36.0 has no Docker image or download. Remote carries a fixed copy of that library until the fix is upstream. Installs with `cargo install` were not affected.

## [0.36.0] - 2026-12-22

### Upgrading from 0.35.0
- Nothing to do. Video starts by itself for remote desktops opened over https (or on the same computer as `localhost`); over plain http they work as before.
- Reload open browser tabs once (Ctrl+F5).
- Optional: to let a Windows computer's graphics card make the video, switch on three Windows settings there ([guide](docs/video.md#switching-it-on)).

### Added
- **Video from Windows** (#52): Windows sends moving things (videos, animations, 3D programs) as H.264 video, which Remote passes on untouched and the browser plays with the device's own decoder. Turning a model in a 3D drawing program: about 30 pictures a second at 13% of a server processor core and 5–7 MB per 20 seconds, where pictures took 170% and 337 MB. Works with both network settings.
- **Graphics cards** (#52): with three Windows settings on the remote computer, its graphics card draws the session and makes the video, and the whole screen goes as video. Steps, how to undo, and a note for virtual machines in the new guide [Video and graphics cards](docs/video.md).
- **Video status** in each desktop's header: *video*, *▶ video* while Windows sends it, or *no video*; pointing at it says why not (not https, browser cannot play video, single app, older Windows, a viewer without video); clicking it opens the guide.
- **Video in shared sessions and recordings**: viewers get the same video. While someone watching cannot play video, the session switches it off for everyone and back on when they leave. Recordings keep the video, with a place to jump to about every minute, and save as a video file as before.

### Changed
- Remote desktops (Windows 8 and Server 2012 or newer) use Windows' graphics channel, also without video; the RDP engine moved to the IronRDP 0.14 libraries.
- Recordings of remote desktops with video are much smaller: 22 MB for 97 seconds of animation with a graphics card, against 500–700 MB without video.

### Known limits
- Single apps do not use video yet.

## [0.35.0] - 2026-12-18

### Upgrading from 0.34.0
- Nothing to do. Nothing changes for anyone until an admin uses the new branding options.
- Reload open browser tabs once (Ctrl+F5).

### Added
- **Several apps in one session** (#50): opening another single app on the same machine with the same Windows account starts it in the session that is already open, in the same tab, instead of disconnecting the first. An **app bar** at the bottom of the tab lists the open windows with their program icons: click to bring one forward, minimise it or show it again. The tab shows the active window's title. ([guide](docs/single-apps.md))
- **UltraVNC sign-in with a Windows account** (#23): UltraVNC's MS-Logon II, III and IV, so people log in with their own Windows account. Clear messages when the server asks for a Windows login that is missing, and for the SecureVNC plugin, which Remote does not support. Setup steps in [Getting started](docs/getting-started.md#ultravnc).
- **App header branding** (#53): Admin > Branding sets what the header shows (logo and name, logo only, or name only), the header picture (Remote's, the login logo, or an own picture, also a wide wordmark) and the name. The picture is 22 px high and at most 160 px wide on computers, 120 px on tablets and 96 px on phones. Clicking the logo or name always opens About Remote.
- **Toolbar as a round button** (#54): in full window and full screen, double-click (or double-tap) the toolbar's handle or an empty spot on it to shrink it to a small round button. Drag the button anywhere; click it for the toolbar's menu; double-click it to get the toolbar back. Its place is saved on your account.

### Changed
- **Much lighter remote desktops**: only the part of the picture that changed is processed. Dragging a window in an app or desktop session went from 15–89% to about 1% of a server processor core in tests.
- *Toolbar back to top centre* moved from double-clicking the toolbar's handle to the round button's menu (and the "…" menu on phones).

### Fixed
- Windows logon notices no longer end the session, and a session taken over by another connection says so clearly.
- Proxmox install helper: picks the container template for the host's processor, shows a clear error when a container does not start, and no longer prints locale warnings (#49).

## [0.34.0] - 2026-12-03

### Upgrading from 0.33.0
- Nothing to do. Reload open browser tabs once (Ctrl+F5).

### Added
- **One-command install without Docker** (#49), from a ready-made Linux program now attached to every release (`remoted-x86_64-linux.tar.gz`, one self-contained file, with a SHA-256 checksum):
  - **Proxmox**: `bash -c "$(curl -fsSL https://raw.githubusercontent.com/Woofson/remote/main/scripts/proxmox-lxc.sh)"` in the host's shell asks a few questions (web apps first, so memory and disk follow), shows a summary, then creates an unprivileged Debian container with Remote in it and shows the address and first admin password. Run again, it offers to update a container it made.
  - **Debian or Ubuntu**: `curl -fsSL https://raw.githubusercontent.com/Woofson/remote/main/scripts/install.sh | sudo bash` installs Remote as a service (`remote` user, `/opt/remote`, starts at boot). Running it again, or `remote-update`, updates and keeps everything. Optional web apps install a browser reachable only from the machine and switch web apps on. Options for automation, offline installs and uninstalling.
  - Guide: [Proxmox and Linux install](docs/install-lxc.md), also in the Help center.
- `remoted --version` prints the version (it used to start the server), and `remoted web-apps on <host:port>` / `off` switches web apps from the command line.

## [0.33.0] - 2026-12-03

### Upgrading from 0.31.0
- Nothing to do. Reload open browser tabs once (Ctrl+F5).
- People who have used Remote before do not get the new tour or setup list; only people new to Remote do.

### Added
- **Help center** (#48): Help in the profile menu opens every guide built into Remote, so the help matches the installed version and works offline. Search over all guides, Getting started with the tour, Using Remote, Troubleshooting, Keyboard shortcuts, Browser setup, the administrator guides, and Support with a **Copy details** button for bug reports and where to ask. Each Admin page has a **?** that opens its guide at the right place; links to guides in the interface stay inside Remote. People who are not admins or operators see the user guides only.
- **New guides**: [Using Remote](docs/using-remote.md) (everyday use, for everyone), [Troubleshooting](docs/troubleshooting.md), [Docker](docs/docker.md) (the Compose file explained, the data folder, backups and restoring, updates and version pinning, logs, reverse proxy, moving hosts) and [Running Remote well](docs/best-practices.md) (a checklist for security, backups, updates, monitoring and sizing).
- **Guided tour** (#47): people new to Remote get a short tour at their first sign-in (after a required password change), pointing at the Home page, the connections list, panes, tabs, the session tools and the account menu; Next, Back, Skip and Esc; adapts to phones. Done or skipped is kept on the account. Help > Take the tour shows it again.
- **Set up Remote list** (#47): the admin of a new installation gets a checklist on the Home page (own password, https, two-factor, email, first connection, adding people, optionally web apps), each with a button that goes there and ticked off automatically when done. It can be hidden.

### Changed
- `docker-compose.yml` explains version pinning, publishing only to the host, the time zone and an optional memory limit; the example config points to the guides.

## [0.31.0] - 2026-12-03

### Upgrading from 0.28.0
- Nothing to do. New settings are created automatically; nothing changes for anyone until they use the new options.
- Reload open browser tabs once (Ctrl+F5).
- Web apps are off until an admin switches them on. They need a headless browser running next to Remote; see the [web apps guide](docs/web-apps.md) (Docker Compose users: uncomment the `browser` service in `docker-compose.yml`).

### Added
- **Web apps** (#44): web pages on your network, such as admin pages, dashboards and inventory apps, open in a pane, a tab or a floating window like any session, so their ports stay closed to the internet. A headless browser on a browser host (an existing image such as `chromedp/headless-shell`, next to Remote or on another machine) opens the page in a private window per session, and Remote shows it as a picture with mouse, keyboard, scrolling, copy and paste. Only the connection's own site opens (links elsewhere are blocked with a notice), downloads are off, pages opened in a new window show in the same pane, dropdown lists open as a Remote menu (easy on phones) and page dialogs appear as your browser's own. Self-signed certificates are trusted per connection by fingerprint and checked before every session. **Admin > Web apps**: on/off (off by default), browser host and a Test button. Web apps show under Apps on the Home page. ([guide](docs/web-apps.md))
- **Light or dark web apps**: per web app, *Follow Remote* (default, switches along with your Remote theme), *Light*, *Dark* (the page's own dark mode) or *Force dark* (also pages without one).
- **Who is using what** (#45): an *In use* badge on Home tiles and in the Connections window when someone has a session open; green when all of them are yours. Admins and the connection's owner see who and for how long (hover, or tap on touch screens); others only see how many. Also tells you when you have a session open in another tab or device. A pool adds up its machines.

### Changed
- **Fewer panes no longer hide sessions** (#45): switching to a layout with fewer panes moves the sessions of the panes that disappear into the remaining panes as tabs (pane 3 to pane 1, pane 4 to pane 2), live and without reconnecting, with a short note. They used to keep running out of sight.

### Security
- **View only is enforced by the server** (#46): for every connection type (RDP, VNC, SSH, Telnet, local shell, web apps), a view-only connection now only passes messages that change how the session is seen (size, redraw, scrolling a web app). Keys, mouse, pasting, terminal input and microphone sound are dropped on the server, whatever the browser sends; guests on a shared view-only session get no control either, even through a control link. Before, only the browser page blocked input.

## [0.28.0] - 2026-12-02

### Upgrading from 0.27.0
- Nothing to do. New settings are created automatically; nothing changes for anyone until they use the new options.
- Reload open browser tabs once (Ctrl+F5).
- Windows XP or Server 2003 machines: edit their connections and set Security to *Legacy* (General tab). Only on a trusted network.

### Added
- **Groups on the Home page** (#43): make your own groups with a name and an icon, rename the built-in Desktops, Apps and Terminals and give them icons, order the groups, and put tiles in any group (a tile's Edit, or drag it onto another group). Admins arrange them for everyone; users who may customise can make their own. Empty groups are hidden.
- **Legacy RDP** (#42): connect to Windows XP and Server 2003, which only offer the old Remote Desktop security. Per connection: Security *Legacy* in the editor (General tab), with a warning that its RC4 encryption is weak and meant for trusted networks; admins see a Legacy label in Admin > Connections and the switch is written to the activity log. Signs in with the saved password; picture, keyboard, mouse, clipboard, sound and the Files / Shared drives work (tested on Windows XP). A machine that needs it while set to Automatic now says so plainly.
- **Type to find in the Connections window**: just start typing; the list narrows, the best match (name starting with what you typed first) is highlighted with a glowing Connect button, Enter opens it and the arrow keys pick another. The first Esc clears the search, the next closes the window.

### Changed
- **Connection editor tabs rearranged**: username, password, and for RDP the domain and certificate trust are on General, next to the host they belong to and the Test connection button. Wake-on-LAN and the virtual machine link have their own **Power** tab. Private or global (Access Scope) moved to Access, next to the owner. The Login tab is now **Keys** and only shows for SSH (private key and certificate). Nothing about saved connections changes.
- **Esc closes one window at a time**: only the window on top closes (the Admin panel or connections list under the connection editor stays open). A window with a form (connection editor, user, Customise Home, change tile, group members, access, export and import) asks "Discard your changes?" when something was changed and not saved; Enter or Esc keeps editing. Holding Esc down closes one window, not the whole stack.

### Fixed
- Triple pane layout: pane 1 is on the left at full height again with panes 2 and 3 stacked on the right (since the Home page the panes were shifted one place, leaving a hole) (#43).
- Why an RDP connection failed (wrong password, security mismatch) now shows under "Session Disconnected"; the explanation used to be dropped before it reached the browser.
- Pictures from older Windows (XP, Server 2003) no longer slide into diagonal stripes: tiles stored wider than they are drawn are cropped first.

## [0.27.0] - 2026-12-02

### Upgrading from 0.26.0
- Nothing to do. New settings are created automatically; nothing changes for anyone until they use the new options.
- Reload open browser tabs once (Ctrl+F5).

### Added
- **Export and import connections** (Admin > Connections): all, the ticked ones, or one, to a file that another Remote imports. Settings, icons, owner and assignments come along (users and groups matched by name); saved passwords and keys only when a passphrase is chosen, locked in the file with it. On import you choose what to bring in, and for connections that are already there whether to skip, copy or replace them; a summary lists users, groups and virtual machine servers that were not found. ([guide](docs/getting-started.md#moving-connections-to-another-remote))
- **Connections for a user or group**: a Connections… button in Admin > Users & Groups lists every connection to tick, with the permissions for each; for a user it also shows what they get through groups. ([guide](docs/getting-started.md#6-add-people))
- **Show Home at sign-in** (Settings > Appearance, on by default): untick it to start on the empty workspace; saved on the account, so it follows you to every device.
- **Assign many at once**: tick connections in Admin > Connections and use Assign selected… to give or remove access for several users and groups in one step.

### Changed
- Admin > Connections: the Assigned to column is now **Who has access**, with users, groups and Everyone (global) as labels; click it to open the connection's Access tab.
- **Home page top bar**: small ghost buttons that glow on hover replace the big search box, the Open in dropdown and the Customise and Arrange buttons. Search opens from the magnifier or by just typing; Open in is a two-icon switch (workspace or floating window).
- **Customise Home** dialog: the greeting (new; `{name}` becomes the person's name, empty for none), background, tile alignment and size in one place, with Arrange tiles… and Reset to default. Admins switch between My Home and Everyone.
- Admin > Users & Groups: users are listed as rows that wrap instead of a wide table, and no admin page scrolls sideways any more, also on phones.
- About shows the build number, the commit (linked to GitHub, marked when built with local changes) and the build time, so a self-built copy shows exactly what it is.
- The connection editor, the user dialog, group members and the icon picker keep one size while open; longer content scrolls inside, and the buttons stay in place.

### Fixed
- Saving the Local Host Terminal that a new installation creates no longer fails with "Invalid icon" (it had an icon name from before the icon library). Such old icon names are cleared at start-up, and an unknown icon is saved as no icon instead of refusing the save.
- The title bar of the connection editor no longer shrinks on the longer tabs (General, Display).
- Changing a connection's owner in the editor is saved (it was silently kept as before).

## [0.26.0] - 2026-11-30

### Upgrading from 0.25.0
- Nothing to do. New settings and columns are created automatically; nothing changes for anyone until they use the new options.
- Reload open browser tabs once (Ctrl+F5).
- Single apps need one Windows setting on the machines that run them; see the [single-apps guide](docs/single-apps.md).

### Added
- **Home page** (#10): after sign-in, the desktops, apps and terminals you may use as tiles, grouped, with search, the power state of virtual machines and a power button where allowed. Opens in the workspace or a floating window; the Home button in the header brings it back.
  - **Pins**: everyone pins favourites to the front.
  - **Arrange for everyone** (admins): the order of the tiles, tiles hidden for everyone, and the look.
  - **Customise** (users): their own order, hidden tiles, titles and icons (uploaded or from selfh.st). Admins decide per user whether they may (the **Own Home** column in Admin > Users, on by default). **Reset to default** returns to the admins' Home page.
  - **Look**: background plain, a subtle glow like the login screen, or a picture (uploaded, or from a web address); tiles aligned left, centre or right; tile size small, normal or large. Set for everyone by admins, and per user by those who may customise.
- **Single apps** (#11, [guide](docs/single-apps.md)): a connection can open one Windows program instead of the whole desktop (RemoteApp), on Windows 10/11 Pro and Windows Server. Only the program's windows are shown, with no taskbar or wallpaper; windows can be moved, resized and closed, a button brings back minimised windows, and closing the last window ends the session ("App closed", with Open again). Apps get their own group on the Home page. Programs that cannot be started are reported with the reason.
- **Duplicate connections**: a button in the connections list makes a copy with the same settings and saved login (copied on the server) and opens it for editing. The copy belongs to whoever made it and starts without assignments.

### Changed
- The new-connection button in the header is half the size of the other header buttons.

### Fixed
- The header's menus (profile, tools) open above the Home page.

---

## [0.25.0] - 2026-11-30

### Upgrading from 0.24.1
- Nothing to do. New database tables and columns are created automatically. Proxmox integration and built-in https are off until you set them up; existing connections behave as before.
- Reload open browser tabs once (Ctrl+F5).
- New to Remote, or want the overview? See the new [Getting started](docs/getting-started.md) guide.

### Added
- **Virtual machines on Proxmox** (#9, [guide](docs/virtual-machines.md)):
  - **Admin > Virtual machines**: add Proxmox servers with an API token that only needs to see VMs and switch their power (stored encrypted). A step-by-step Test checks the connection, the token and its rights. A server with its own certificate is trusted by its fingerprint, which you confirm once; the token is never sent before the certificate matches.
  - **Link a connection to its VM** (connection editor, General tab, admins). The connections list shows Running, Stopped or Paused, refreshed while the list is open.
  - **Power buttons**: Start (or Resume), Shut down, Reboot and Force stop for admins, and for users or groups whose assignment has the new **Power** permission ticked (Access tab). Every action is in the activity log; refused attempts are logged too.
  - **Start on connect**: connecting to a VM that is off starts it, a paused one is resumed; the session shows "Starting…" and connects as soon as the machine answers (wait time per connection, 180 seconds by default). Linked connections use this instead of Wake-on-LAN.
  - **When nobody uses it**: per connection, leave the VM running, shut it down or pause it after a set time without Remote sessions (30 minutes by default). Ignored shutdowns are asked again, at most three times.
  - **Pools of VMs**: when no machine in a pool answers, connecting starts a VM member before trying Wake-on-LAN.
- **Built-in HTTPS** (#41, [guide](docs/https.md)): `[tls] mode = "self-signed"` makes a certificate for the server's names and addresses and renews it before it expires; `mode = "files"` uses your own certificate (read again daily). Plain http on the same port is sent on to https. Admin > Server shows the certificate's fingerprint and expiry, and warns when Remote is opened over plain http. Off by default.
- **Direct links you can see** (#41): the link button shows the link selected, with Copy and as a real link (copy link address works without https). Copying that the browser blocks no longer pretends to have worked. The connection editor shows the direct link of a saved connection.
- **Documentation**: a [Getting started](docs/getting-started.md) guide from install to first desktop, with https, securing, adding people, updating and troubleshooting, and an index of all guides in [docs/](docs/README.md).

---

## [0.24.1] - 2026-11-30

### Upgrading from 0.24.0
- Nothing to do. Existing RDP and VNC connections switch to the new Internet picture mode automatically. For a machine on a fast local network, pick "Local network" under Network in the connection editor to keep the old behaviour. Reload the page once (Ctrl+F5) after upgrading.

### Fixed
- **Remote desktops are responsive over slow internet connections** (#40). Before, every screen change was sent uncompressed and in full, so on a slow link the picture fell further and further behind until the session became unusable. Now RDP and VNC connections send the picture compressed (lossless, so it looks exactly the same) and always up to date: when the connection cannot keep up, intermediate frames are skipped and only the newest picture is sent. In tests over a slow link this used about 20 times less data and the picture no longer lagged behind. A new per-connection setting (Network) chooses between "Internet: compressed, skips frames on a slow connection" (the default) and "Local network: uncompressed, every frame".

---

## [0.24.0] - 2026-11-30

### Upgrading from 0.23.0
- Nothing to do. Pools only exist once an admin makes one. A new database table is created automatically.

### Added
- **Connection pools with load balancing** (#39). An admin can put several equivalent machines of one protocol behind a single entry in the connections list. Connecting sends the user to the machine with the fewest open Remote sessions, skipping machines that do not answer. "Keep me on the same machine" sends a returning user back to the machine they had before (on by default for RDP pools). When no machine answers, the first one with Wake-on-LAN set up is woken. Access works as for any connection; normal users see only the pool, while the pane and tab show the chosen machine. Connection rules, recording and printing follow the chosen machine, and the choice is in the activity log.

---

## [0.23.0] - 2026-11-26

### Upgrading from 0.22.0
- Nothing to do. Directory sign-in, printing and the microphone are off until an admin or connection owner turns them on. New database tables are created automatically.

### Added
- **Sign in with LDAP / Active Directory accounts** (#34, Admin > Directory). People use their directory account in the normal login form; the Remote account is made at the first sign-in and the role (Admin / Operator / everyone else) follows the directory groups at every sign-in, including groups inside groups in Active Directory. Optional: only one group may sign in. LDAPS or StartTLS, certificate check, service account password stored encrypted, presets for Active Directory and OpenLDAP, and a Test button that checks the form step by step. Local accounts always keep working, also when the directory is down. A Remote group can follow a directory group, so connections assigned to it follow the directory. Directory accounts use Remote's two-factor authentication and lock screen too.
- **Print from Windows to a PDF in the browser** (#36). A per-connection option adds a printer "Remote" to RDP sessions (Windows 10 / Server 2016 or newer). Print jobs are saved in your Files (Prints folder) and a notice in the pane opens or saves the PDF. Follows the connection's file transfer setting; every job is in the activity log.
- **Microphone into RDP sessions** (#37). A per-connection option sends the browser's microphone to Windows, for calls and dictation. The browser asks for permission when the session starts; the microphone is only live while a program in Windows records, shown by a red microphone button in the pane header, which also mutes it. Needs Remote opened over HTTPS.
- **Phones and tablets**: the key bar (Esc, Tab, Ctrl, Alt, arrows, F-keys) now sits right above the on-screen keyboard, with a tools button for everything the session toolbar offers, tabs and Disconnect; no floating toolbar over the session in full window. A calmer, frosted look.
- **Terminal text size on the fly**: pinch the terminal, use A− / A+ in the tools menu, or Ctrl+Shift+plus / minus / 0. Remembered on your account, separately for touch screens and PCs.
- **Install Remote as an app** ("Install app" / "Add to Home screen"): its own window without the address bar.

### Changed
- Header and session bar follow the Phone / Tablet / PC sizes: on phones and tablets the tools are in one menu, the profile button shows only the picture, and on phones the session bar keeps its main buttons with the rest in a "more" menu.
- Connections: on phones each connection is a card; its buttons show when you tap it. Search and filters open from a magnifier button next to the + above the list. Deleting a connection is done in the editor.
- Texts no longer name third-party products (authenticator apps, sign-in providers); the sign-in button says "Sign in with single sign-on" unless a provider name is set.

### Fixed
- Two-finger gestures in sessions no longer zoom the whole page.
- On phones the connection editor's Save and Cancel buttons were cut off.

---

## [0.22.0] - 2026-11-26

### Added
- **Remember this device for two-factor sign-in.** Admins choose under Admin > Security how many days (1 to 90; off by default). With it on, the code step offers "Remember this device", and that browser then skips the code at sign-in and on the lock screen; the password is always needed. A remembered device ends when the days run out, the password changes, two-factor is turned off or reset, or the setting is turned off. Settings > Security lists your remembered devices with Forget and Forget all; admins can forget a user's devices from the Users page. Skipped codes are recorded in the activity log.

### Fixed
- Refreshing the page no longer briefly shows the signed-in app before the login or lock screen.
- A login that has ended (lifetime reached, password changed or reset, account disabled, signed out elsewhere) now always returns to the login screen with the reason. An open page checks every minute and when you come back to it.
- The lock screen appears straight away in a new tab when the login is locked.
- Signing out and locking now survive a server restart.

---

## [0.21.1] - 2026-11-25

Covers everything since 0.14.0 (versions 0.15.0 to 0.21.0 were pushed to git without a release).

### Upgrading from 0.14.0: read first
- **Session sharing is allowed by default.** Users can share a session they have open through a link (viewers sign in with their own Remote login). Change it under Admin > Security: watch-only links, or off.
- **Session recording is off until an admin turns it on**, per connection (connection editor, Access tab) or per group (Users & Groups). Sharing recordings is off by default too.
- **New optional `[recording]` section** in `config.toml`: folder (default `data/recordings`), days to keep (30) and total size limit (20 GB). Without it these defaults apply.
- **Docker:** recordings live in `./remote/data/recordings`, inside the folder you already back up. `docker-compose.yml` shows how to put them on another disk or NAS.

### Added
- **Tabs inside a pane** (#7): several sessions per pane, "+" for a new tab, drag tabs to reorder them or move them to another pane without reconnecting. Open tabs are remembered on your account and come back unconnected after sign-in.
- **Floating windows** (#8): float any session out of the grid into a window that can be moved, resized, minimised and maximised, and dock it back as a tab. Window positions are remembered.
- **Share a live session** (#32): from the pane's share menu, watch only or with control, with a time limit; see and remove viewers. Viewers join the same session with their own login. Admin rule under Security.
- **Session recording** (#31): terminal and desktop (RDP, VNC; picture only) sessions are recorded as the browser showed them, never keystrokes, and stored encrypted. A REC marker shows while recording. Admin > Recordings lists every recording with search inside terminal recordings, play, download, share and delete; Settings > Recordings shows your own and those shared with you. The player has a timeline, 1x to 8x speed, skip pauses and find text; desktop recordings can be saved as a video (.webm). Sessions that must be recorded are refused if recording cannot start. Everything is written to the activity log.
- **Phones and tablets** (#33): touchpad or touchscreen mode for remote desktops, pinch to zoom, and a key bar with Esc, Tab, Ctrl, Alt, Win, arrows, F-keys and Ctrl+Alt+Del, also for terminals.
- **Wake-on-LAN** (#35): wake a sleeping machine before connecting, or with the Wake button in the connections list.
- **Keyboard layout for RDP** (#6): sessions start with the chosen layout ("Auto" follows the browser language); the pane's layout button switches it.
- A waiting notice while a remote screen connects or redraws after a resize, instead of a black screen.
- Hidden remote desktops (background tab, hidden pane) pause their screen updates to save bandwidth.

### Fixed
- Start menu > Disconnect in Windows no longer makes Remote reconnect, also when many screen updates were still on their way.
- RDP sessions no longer drop after a resize (F10, F11, pane or window size).
- VNC: typing after a pane resize, dead keys and stuck keys after Shift.
- The connection editor kept replacing a saved custom port with the protocol's default.

---

## [0.14.0] - 2026-11-25

### Added
- **Sound from RDP sessions** plays in the browser (#25). Turn on "Audio" in the connection settings; a speaker button in the pane header mutes it. If the browser blocks sound at first, one click or key press starts it.
- **Direct links to connections** (#29): "Copy link" on a connection gives an address that opens it straight away, for bookmarks and desktop shortcuts. You are asked to sign in first if needed.
- **Login and lock screen branding** (#30, Admin > Branding): your own logo, title, welcome text, accent colour and wallpapers (one picked at random per visit), with a one-click reset to Remote's defaults. Changes are recorded in the activity log.
- **Movable and hideable toolbar** in full window and full screen: drag it by its grip (double-click the grip to put it back), or hide it completely. Bring it back with Alt+T or by holding the mouse at the top edge of the screen for a second. Remembered on your account.
- The version in the corner now includes the build number.

### Fixed
- RDP display settings were ignored (#28): wallpaper, showing window contents while dragging, menu animations, themes and font smoothing now follow the connection settings.

### Changed
- The login and lock screens match Brum's look.
- The RDP client code is now part of Remote (adapted from IronRDP, MIT licensed) so these settings and sound can be controlled; see `docs/rdp-client.md`.

---

## [0.13.1] - 2026-11-19

Covers everything since 0.8.1 (versions 0.9.0 to 0.13.0 were pushed to git without a release).

### Upgrading from 0.8.1: read first
- **Login lifetime moves to Admin > Security.** `token_expiry_hours` in `config.toml` is now only the starting value; change it in the web interface.
- **Logging out now ends the login on the server.** A copied login token stops working at log out.
- **The lock screen is enforced by the server.** While locked, nothing new can be opened; running sessions keep going.
- **Cross-site access (CORS) is switched off.** Remote's own pages are unaffected; scripts on other websites can no longer call Remote's API from a browser.
- **The login cookie is limited to Remote's own path** and marked secure on HTTPS. You may need to sign in once.
- **New optional settings** in `config.toml`: `base_path` and `trusted_proxies` under `[server]`, and `[auth.header_login]`. Without them Remote behaves as before; see `config.example.toml` and `docs/reverse-proxy.md`.

### Security
- **Two-factor authentication** (TOTP) for local accounts: setup with a QR code in Settings > Security, one-time recovery codes, codes cannot be reused, secrets encrypted at rest.
- **Admin session rules** (Admin > Security): require 2FA per role, login lifetime, idle timeout that locks the screen or signs out, optional 2FA code on the lock screen.
- Repeated wrong passwords or codes are slowed down, per account and per address.
- Failed sign-ins, 2FA changes, policy changes and email settings changes are recorded in the activity log, now with the visitor's IP address.
- Admins can reset a user's 2FA (lost phone), which also ends that user's logins.
- Local shells no longer inherit SSH and tmux markers from the Remote server process.

### Added
- **Email** (Admin > Email): SMTP settings with a test email; "Forgot password?" on the login screen with a single-use link (30 minutes); admins can email set-your-password links; users are told when their password or 2FA settings change.
- **Reverse proxy support**: hosting under a sub-path, keepalive pings so proxies do not close idle sessions, automatic reconnect for dropped RDP/VNC sessions, real client IPs from trusted proxies, optional sign-in from Authelia/Authentik forward-auth headers, `/api/health` and `/api/ready`. Guide with tested Nginx, Caddy, Traefik and HAProxy examples: `docs/reverse-proxy.md`.
- **Shell choice** for local shell connections (fish, bash, zsh and other installed login shells).
- **Layout menu** in the header, like Brum's; the last layout is remembered on your account.
- Settings follow you between devices (stored on your account).
- New app icon; README with screenshots.

### Changed
- Toasts appear top-centre with a themed glass look.
- Pane header buttons and the pane badge match Brum's style; outline icons throughout.
- The pane settings popup sizes itself to the window instead of scrolling.
- Pane headers show "Local shell" instead of LOCAL_PTY.
- Plain wording in the About dialog, page title and package description.

### Fixed
- Terminal sizing for full-screen programs (tmux, editors, Claude Code): no stretched text, correct rows and columns, font measured after loading.
- Behind a slow proxy, the shell was told a rough first guess of the terminal size, garbling tmux and similar programs; the real size is now sent once the session connects.
- The built-in "Local Host Terminal" on fresh installs was refused after the shell-choice change.

---

## [0.8.1] - 2026-11-18

### Docker
- Official Alpine Linux container image: `ghcr.io/woofson/remote` (tags `latest`, `alpine`, `0.8.1`, `0.8`), linux/amd64. On arm64, build it yourself with `docker build -t remote .`.
- Built from source in a multi-stage `Dockerfile`; runs as `PUID`:`PGID` (default 1000:1000) instead of root, with a health check.
- One volume, `/remote`, holds `config.toml` (created on first start), `data/` and optional `themes/`. Example `docker-compose.yml` included; see the README's Docker section.
- Published automatically when a release tag is pushed.

### Maintenance
- Updated `crypto-bigint` (used by the RDP library) from a withdrawn version to 0.7.11.

---

## [0.8.0] - 2026-11-18

Covers everything since 0.2.0 (versions 0.3.0 to 0.7.0 were pushed to git without a release).

### Upgrading from 0.2.0: read first
- **Secret key moves to `data/secret.key`.** On first start Remote generates a private secret, re-encrypts saved connection passwords with it, and everyone is logged out once. **Back up `data/secret.key` together with `data/remote.db`**; without it saved connection passwords cannot be unlocked.
- **`config.toml` is no longer in the repository.** It was replaced by `config.example.toml`; your existing `config.toml` keeps working. On `git pull`, git removes a tracked `config.toml`: copy yours aside first, or Remote recreates one with defaults.
- **Admin password:** fresh installs generate a random admin password (shown in the console and saved to `data/initial_admin_credentials.txt`). An existing `admin` still using a published default (`remote`, or `remotedog` from the RemoteDog days) must choose a new password at next login. Lost it? Run `remoted reset-admin-password`.
- **Files:** the old shared "Dropbox" folder becomes **Files**. Its contents move into the new **Shared** folder on first start; every user gets a private **My files** folder.
- **Connections stay global** (visible to every user) until you make them private in the Admin Control Panel.
- New single sign-on users now get the **viewer** role by default.

### Security
- RDP drive redirection is guarded: paths sent by the remote machine can no longer escape the drive folder (`..`, alternate data streams, symlinks), so a compromised remote host cannot reach server files. Read-only drives refuse every write.
- Private, randomly generated secret instead of the published default; hardcoded fallback removed.
- SFTP checks connection permissions, the connection's file-transfer setting, view-only and role; refusals are audited.
- Explicit "may not connect" assignments are honoured.
- Unauthenticated file download and settings endpoints closed; the connection test needs Operator or Admin.
- Every request checks that the account is active and the login current; password changes, resets, disabling and role changes end other logins.
- Login no longer reveals whether an account exists or is disabled.
- Theme files and connection icons are validated (no CSS injection, PNG only, no SVG).

### Users and access
- Admins assign connections to users and groups with Connect, Edit, Clipboard and File transfer rights, and choose a connection's owner.
- Groups: create, rename, delete, members.
- Password reset (generated or set), change on next login, entered twice, minimum length (`min_password_length`, default 12), own change needs the current password.
- SSH asks for a password when none is saved; session errors are shown on the disconnected screen.

### Interface
- **Admin Control Panel:** Users & Groups, Connections (global warning, make private), Activity Log with filters, Server status.
- **Settings:** Account, Appearance, Shortcuts.
- **Themes:** Brum's 38 themes, per user, followed by terminals; extra themes from `themes/`.
- **Pane appearance** like Brum: name, two-tone borders, fade direction, width, ring and glow, saved per user.
- **Connections directory:** search, protocol/tag/scope filters, sorting; editor in tabs with checks before saving and a Test connection button.
- **Connection icons** from selfh.st/icons (downloaded and cached by the server) or uploaded.
- In-app dialogs and coloured toasts replace browser pop-ups.
- Version shown from the server; new Remote icon.

### Files
- Private **My files** per user and an admin-managed **Shared** folder (e.g. scripts), in the browser and in RDP as `\\tsclient\Files` and `\\tsclient\Shared`.
- Real file names, folders, upload/download/delete, large uploads streamed to disk.

### Protocols
- RDP drive redirection restored (Windows needs a sound channel to start drive sharing).
- SSH, Telnet and VNC accept hostnames and IPv6.
- VNC clipboard uses Latin-1 as the standard requires, so æ, ø and å work with UltraVNC and others.

---

## [0.2.0] - 2026-09-01

### RDP
- New RDP engine built on IronRDP: NLA/CredSSP, TLS and RDPGFX graphics decoding.
- Only changed 64×64 screen tiles are sent to the browser; a full frame is sent when more than 40% of the screen changes. Intermediate frames are dropped under load so the view stays current.
- Mouse: pointer movement is sent separately from button presses, fixing unreliable clicks, double-clicks and dragging. Pointer updates are throttled to 60 per second.
- Keyboard: browser keys are mapped to hardware scancodes, including Nordic ISO keys and AltGr combinations. Falls back to Unicode input for virtual and touch keyboards.
- Dynamic resolution: sessions start at the pane's size and resize live when panes or the browser window change size.
- Drive redirection: the staging folder appears in Windows as `\\tsclient\Dropbox`, toggled per connection.
- Performance presets: High Speed, Balanced, High Quality and Custom (wallpaper, window drag, animations, themes, font smoothing, audio, 16/32-bit colour).
- Disconnect screen with a one-click Reconnect button.

### Keyboard layouts
- Per-pane layout switcher: NO, US, GB, SE, DK, FI, DE, FR, ES, IT and Auto.
- Default layout per connection, remembered in the browser.

---

## [0.1.1] - 2026-09-01

### Interface
- Header toolbar redone with icon buttons and right-aligned layout switchers, matching the Woofson design used in Brum.
- Profile, user management, user edit and About dialogs reworked to match.
- Badge on the Dropboxes button showing active transfers.

### Users
- Profile pictures: cropped and resized to 160×160 in the browser and stored in the database, so backups and moves keep them.
- Users can change display name, email, password and picture; the username is fixed.
- Admins can disable and re-enable accounts, including the built-in `admin`. Disabled accounts are refused at login, session renewal and when opening sessions.

### Connections and access control
- Global (shared, admin-managed) and personal (private, per-user) connections.
- Per-connection policies: view-only mode; clipboard direction (both ways, to remote only, from remote only, off); file transfer (full, upload only, download only, off).
- Connection list with Global/Personal filters, search, and policy badges.

---

## [0.1.0] - 2026-09-01

### Initial release
- Single Rust binary (Axum, Tokio, bundled SQLite) with a browser interface using HTML5 canvas and WebSockets.
- Protocols: RDP, VNC (RFB 3.8), SSH and local shell.
- 1 to 4 pane layouts, switched with `Alt+1` to `Alt+4`.
- Argon2id password hashing, JWT sessions, role and permission tables, OpenID Connect login.
- Clipboard drawer, SFTP file browser and upload staging.
