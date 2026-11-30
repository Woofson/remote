# Single apps

A connection can open one Windows program instead of the whole desktop: no taskbar, no Start menu, no wallpaper, only the program's windows on a plain background. Windows calls this RemoteApp. Apps get their own **Apps** group on the Home page, and with Remote's floating windows an app looks almost like a program on your own computer.

## What Windows needs

- **Windows 10 or 11 Pro, Enterprise or Education**, or **Windows Server**. Windows Home cannot be reached over remote desktop at all.
- **Remote Desktop turned on** (Settings > System > Remote Desktop), as for any RDP connection.
- **Permission to start programs remotely.** Windows only starts programs from its own list unless this is turned off. On the Windows machine, open **Command Prompt as administrator** and run both lines:

  ```bat
  reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Terminal Server\TSAppAllowList" /v fDisabledAllowList /t REG_DWORD /d 1 /f
  reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows NT\Terminal Services" /v fAllowUnlistedRemotePrograms /t REG_DWORD /d 1 /f
  ```

  No restart is needed. To undo it later, run the same lines with `reg delete "<key>" /v <name> /f`.

  On Windows Server with Remote Desktop Services you can instead publish the programs as RemoteApp programs in Server Manager.

## Add an app

1. Make an RDP connection to the machine as usual (host, Windows account, Test connection).
2. In the **Display** tab, fill in **Single app**:
   - **Program**: a name Windows knows, such as `notepad.exe`, `cmd.exe` or `charmap.exe`, or a full path such as `C:\Program Files\Tool\tool.exe`. A path with spaces and arguments goes in quotes: `"C:\Program Files\Tool\tool.exe" --start`.
   - **Start in folder** (optional), for example `%USERPROFILE%\Documents`. Environment variables such as `%USERPROFILE%` work in the folder and the arguments.
3. Save. The connection now shows under **Apps** on the Home page.

Leave **Program** empty for a normal desktop connection.

## Using it

- Open the app from the Home page or the connections list. Windows signs in and shows only the program.
- Windows can be moved, resized, maximised and closed as usual. Dialogs and extra windows of the program appear too.
- There is no taskbar, so a minimised window would have nothing to click to come back: while windows are minimised, Remote shows a **Show the minimised window** button at the bottom of the tab.
- **Closing the program's last window ends the session.** Windows does this by itself, shortly after the last window closes, and Remote shows *App closed* with a button to open it again.
- If Windows cannot start the program (a wrong name or path, or the permission above is missing), Remote says why.
- Clipboard, file transfer, printing, sound and the microphone work as in a desktop session, following the connection's settings.
- Proxmox virtual machines: an app connection can be linked to its VM like any other connection, so opening the app starts the VM when needed ([virtual-machines.md](virtual-machines.md)).

## Good to know

- **One Windows session per account.** Windows runs all apps of one Windows account in the same session. Opening a second app with the same account moves that session to the new tab: the first tab disconnects and the new tab shows the windows of both apps. To use several apps side by side in separate tabs, give each app connection its own Windows account.
- **Apps and the desktop do not mix.** On Windows 10 and 11, an account that has apps open cannot also have its desktop open: opening the desktop asks whether to disconnect the other session. Use separate Windows accounts for apps and for desktop use where this matters.
- **The windows stay inside the session's tab** for now: one tab shows all windows of the app session on a plain background. Each window becoming its own floating window in Remote is planned for later.
- Windows 11's own apps such as Notepad open in their modern versions, with tabs in the title bar.
- Linux apps are not supported yet; macOS shows whole screens only.
