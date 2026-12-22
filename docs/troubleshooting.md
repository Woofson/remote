# Troubleshooting

Common problems and what to do. Administrators find more in the setup guides (Docker, HTTPS, reverse proxy, web apps); each has its own troubleshooting section.

When you ask for help, **Help > Support > Copy details** copies the Remote version, your browser and screen size, which helps whoever looks at it.

## Signing in

| Problem | What to do |
| :--- | :--- |
| *Invalid username or password* | Check Caps Lock and the keyboard layout. After several wrong attempts Remote slows down new attempts for a while. |
| Forgot the password | **Forgot password?** on the login screen sends a link when email is set up. Otherwise an administrator resets it (Admin > Users & Groups). |
| Lost the two-factor phone | Sign in with one of your recovery codes instead of the six-digit code. Without them, an administrator can turn two-factor off for your account (Admin > Users & Groups, Reset 2FA). |
| The admin password is lost | On the Remote server, run `remoted reset-admin-password` (Docker: `docker exec remote remoted reset-admin-password`). |
| Signed out by itself | Administrators set how long a login lasts and what happens when you are idle (lock or sign out), in Admin > Security. |

## Connecting

| Problem | What to do |
| :--- | :--- |
| *Access denied: you do not have permission to use this connection* | An administrator or the connection's owner gives you access (Access tab of the connection). |
| The session closes right away, with a reason under *Session Disconnected* | The reason says what the remote machine refused: wrong password, security mismatch, machine not reachable. Fix the login in the connection, or ask its owner. |
| *This UltraVNC server asks for a Windows login (MS-Logon)* | UltraVNC is set to MS-Logon: enter the Windows username and password in the connection. |
| *VNC authentication failed: authentication rejected* with a Windows login (UltraVNC) | Check the username and password, then UltraVNC's *Configure MS-Logon Groups*: the account's group (for example `Administrators`) must be in Group 1, 2 or 3. Empty groups reject everyone on Windows 11. Restart the UltraVNC service after a change. |
| *This UltraVNC server requires its SecureVNC encryption plugin* | Turn UltraVNC's encryption plugin off in its settings; only UltraVNC's own viewer can use it. |
| Windows XP or Server 2003 does not connect | Set the connection's Security to *Legacy* (General tab). Only on a trusted network. |
| *Connection error*, or nothing happens | The machine may be off or unreachable from the Remote server. With Wake-on-LAN or a linked virtual machine, Remote can start it; otherwise switch it on first. |
| "Starting…" or "Waking up…" takes long | The machine is starting; Remote connects as soon as it answers, within the waiting time set on the connection. |
| *This connection is recorded, but recording could not start* | The connection must be recorded and the server could not write the recording. An administrator checks the recordings folder and free disk space. |
| A shared link does not open | The person opening it needs their own Remote login, and the session must still be open. |

## Remote desktops

| Problem | What to do |
| :--- | :--- |
| Black or frozen picture | Wait a moment after connecting or resizing. Try the session's Scaling button, or close and open the session again. Over a slow connection, leave the connection's network setting on *Internet*. |
| Wrong characters when typing | Choose the right **Keyboard layout** in the session's toolbar (Auto follows the browser's language). |
| No sound | Browsers block sound until you click in the page: click the sound button in the session's toolbar. The connection must also have sound turned on (Display tab). |
| Microphone does not work | Allow the microphone in the browser when asked, and use https; the connection must allow the microphone. |
| The picture is too small or too big | The Scaling button switches between fitting the pane and the real size. |
| Video or animations are jerky | Check that the session's header says *video*; point at *no video* to see why not. See [Video and graphics cards](video.md), also for using a graphics card. |

## Clipboard and files

| Problem | What to do |
| :--- | :--- |
| Copy and paste do not work | Browsers only allow full clipboard access over **https**. Over http, use the clipboard drawer (Ctrl+Shift+V) or see *Browser setup* in the Help center. The connection may also limit the clipboard (one way or off). |
| The drives are missing in Windows | The connection must have drive redirection on, and you need file permission on it. Reconnect after changing it. |
| Upload fails | The file may be larger than the server allows (an administrator sets the limit), or you may not write to the Shared folder. |

## Phones and tablets

| Problem | What to do |
| :--- | :--- |
| The on-screen keyboard does not appear | Tap the keyboard button in the key bar of the session. |
| Clicking lands in the wrong place | Switch between Touchpad and Tap mode with the mode button in the key bar. |
| No Ctrl, Alt or Esc | Use the key bar above the on-screen keyboard. |

## Web apps

| Problem | What to do |
| :--- | :--- |
| *Web apps are switched off* | An administrator switches them on in Admin > Web apps. |
| *The certificate of … is not trusted* | The connection's owner trusts the certificate in the connection editor (Check certificate). |
| *Blocked: this web app only opens pages on …* | The page tried to open another site. Ask for a separate web app for that site. |
| Dropdowns or pop-ups look different | Remote shows dropdown lists and page messages itself; that is expected. |

## Still stuck?

- Reload the page (Ctrl+F5). After an update the browser may still use the old version.
- Try another browser, or a private window, to rule out extensions.
- Ask your administrator, with the details from **Help > Support**.
- Administrators: the server's log shows what happened (`docker logs remote`, or the console Remote runs in), and Admin > Activity Log shows sign-ins, connections and refusals.
