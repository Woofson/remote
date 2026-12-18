# Using Remote

Remote opens your remote desktops, terminals and web apps in the browser. Nothing has to be installed on the computer, tablet or phone you work from. This guide covers everyday use; administrators find the setup guides in the Help center too.

New here? **Help > Take the tour** shows where everything is in about a minute.

## The Home page

After signing in you see the **Home page**: everything you may use, as tiles, in groups such as Desktops, Apps and Terminals.

- **Click a tile** to open it. Whether it opens in the workspace or in a floating window is chosen with the two-icon switch at the top right of the Home page.
- **Pin** a tile with its star: pinned tiles come first.
- **Search**: click the magnifier, or just start typing.
- An **In use** badge shows that someone has a session open on that connection: green when all of them are yours, amber when someone else is on it. Admins and the connection's owner see who and for how long when they point at the badge (or tap it on a touch screen). The badge also tells you when you have a session open in another tab or on another device.
- **Customise** (the sliders icon, when allowed): your own background, tile alignment and size, groups and order. Only you see your changes.
- The **Home** button in the top bar brings you back from anywhere.

## The connections list

The **Connections** button in the top bar (on a phone: the menu button) lists everything you can use, with its address, tags and who has access.

- **Start typing** to find a connection. The best match is highlighted; **Enter** connects, the arrow keys pick another. The first Esc clears the search, the next closes the list.
- The filter and sort options narrow the list by protocol, tag or scope.
- The link button copies a **direct link** for a bookmark or desktop shortcut: opening it signs you in if needed and connects.
- Admins and operators add connections with **+** and edit them with the pencil.

## Sessions, panes and tabs

A session is one open connection: a remote desktop, a terminal or a web app.

- **Panes**: the workspace can show 1, 2, 3 or 4 panes side by side. Choose a layout with the layout button in the top bar, or press **Alt+1** to **Alt+4**. When you go back to fewer panes, the sessions of the panes that disappear move into the remaining ones as tabs; nothing is closed.
- **Tabs**: one pane can hold several sessions as tabs. **+** in the pane header opens another; drag a tab to reorder it or onto another pane to move it there. Sessions in hidden tabs keep running.
- **Floating windows**: the float button (an arrow out of a box) opens a session in its own window that you can move, resize, minimise and maximise. Dock it back the same way. On phones and tablets floating windows become tabs.
- **Full window** (F10 or Alt+W) gives a session the whole browser tab; **full screen** (F11) the whole screen. In both, the toolbar can be moved by its handle, or hidden (Alt+T, or hold the mouse at the top edge to show it again). Double-click (or double-tap) the handle or an empty spot of the toolbar to shrink it to a small round button: drag the button anywhere, click it for the toolbar's menu, and double-click it to get the toolbar back. *Toolbar back to top centre* is in that menu.
- **Closing**: the × on a pane or tab ends the session (Remote asks first, unless you turned that off in Settings > Sessions). In a terminal, **Ctrl+D** or `exit` closes it too.

Remote remembers your layout, tabs and floating windows on your account, so they come back on your next visit and on other devices.

## Session tools

With a session open, its tools are on the right of the pane header (on a phone: the ⋯ button):

| Tool | What it does |
| :--- | :--- |
| Clipboard | Copy and paste between your computer and the session. Also **Ctrl+Shift+V** for the clipboard drawer. |
| Files | Your own files and the shared folder. In Windows sessions they appear as drives (`\\tsclient\Files` and `\\tsclient\Shared`). |
| Keyboard layout | The layout Windows uses for this session (Auto follows your browser's language). |
| Scaling | Fit the remote desktop to the pane, or show it at its real size. |
| Sound and microphone | Mute or unmute the session's sound; switch the microphone on or off (when the connection allows it). |
| Share this session | Let someone else watch, or watch and control, through a link. They need their own Remote login; sharing ends when you close the session. |
| Full window / full screen | See above. |

What a session may do (clipboard, files, view only) is set per connection by its owner or an administrator.

## Clipboard

- **Copy from the session**: copy as usual inside the session; it arrives on your computer's clipboard.
- **Paste into the session**: paste as usual (Ctrl+V); Remote types or pastes it into the session.
- Browsers only give full clipboard access over **https**. Over plain http, use the clipboard drawer (Ctrl+Shift+V), or see *Browser setup* in the Help center.

## Files

The **Files** button in the top bar opens two areas:

- **My files**: your private folder.
- **Shared**: a folder shared by everyone (administrators decide who may write to it).

Upload by dragging files onto the window, download with a click. Windows sessions see both folders as drives, and printing from Windows saves a PDF here (when the connection allows printing). SSH connections can also browse the remote machine's files.

## Terminals

- Text size: **Ctrl+Shift+plus / minus / 0**, pinch on a touch screen, or the tools menu.
- Select text to copy it. The terminal shows icons and symbols from modern shells.

## Web apps

Web apps are web pages on your network, such as admin pages and dashboards, opened through Remote.

- They work like a desktop session: click, type, scroll, copy and paste.
- **Back, Forward, Reload and Start page** are in the small bar at the bottom left.
- Dropdown lists open as a Remote menu.
- Only the web app's own site opens; links to other sites are blocked with a short notice.
- You sign in to the web app itself as usual; each session starts fresh.

## Phones and tablets

Remote works on phones and tablets, also on foldable phones folded and unfolded.

- **Touchpad mode** (default for desktops): one finger moves the pointer, a tap clicks, a two-finger tap right-clicks. **Tap mode** clicks where you tap. Switch with the mode button in the key bar.
- Pinch to zoom into a remote desktop; the view follows the pointer.
- The **key bar** shows the on-screen keyboard and has Esc, Tab, Ctrl, Alt, the arrows and the F-keys.
- On narrow screens the workspace shows one pane; the menu button in the top bar holds connections, clipboard, files and full screen.

## Your account and settings

Your name or photo at the top right opens the menu:

- **Settings**: your photo, name and password; **two-factor sign-in** (an authenticator app); the **theme** (or follow your device's light or dark mode); whether Home opens at sign-in; how closing sessions works; keyboard shortcuts; recordings shared with you.
- **Lock**: hides the screen until you enter your password again. Sessions keep running.
- **Log out**.
- **Help**: this Help center.
- Administrators also find the **Admin Control Panel** here.

## Keyboard shortcuts

| Keys | What they do |
| :--- | :--- |
| Alt+1 … Alt+4 | Pane layout: single, dual, triple, quad |
| F10 or Alt+W | Full window |
| F11 | Full screen |
| Alt+T | Show or hide the toolbar in full window or full screen |
| Ctrl+Shift+V | Clipboard drawer |
| Ctrl+Shift+plus / minus / 0 | Terminal text size |
| Ctrl+D, `exit` | Close a terminal session |
| Enter / Esc | Confirm / cancel in dialogs; Esc closes the top window |

## When something does not work

See **Troubleshooting** in the Help center. If that does not help, **Support** has a button that copies the details to include when you ask your administrator or report a problem.
