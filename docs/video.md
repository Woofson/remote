# Video and graphics cards

Remote desktops can show moving things (videos, animations, 3D programs) as video. It is smoother than pictures, and it is much less work for Remote's server and the network. Windows makes the video, Remote passes it on untouched, and the browser plays it with the device's own video decoder.

## When you get video

- **Whole Windows desktops**, Windows 8 and Server 2012 or newer. Single apps do not use video yet, and older Windows versions have none.
- **A browser that can play video**, and browsers only allow that on secure pages. Open Remote with `https://` (see [HTTPS](https.md)), or on the same computer as `localhost`.
- Both network settings (*Local network* and *Internet*) use video.

Nothing has to be switched on in Remote. Windows decides itself when to use video: it sends moving parts of the screen as video and still parts (text, windows) as pictures.

## Is video on?

The speed figure in a desktop's header says whether Windows sends video:

| It says | Meaning |
| :--- | :--- |
| **video** | Video is ready. Windows uses it as soon as something moves. |
| **▶ video** | Windows is sending video right now. |
| **no video** | No video in this session. Point at it to see why; click it to open this guide. |

The reasons for *no video*, and what to do:

| Reason | What to do |
| :--- | :--- |
| Browsers only play video on secure pages | Open Remote with `https://` (see [HTTPS](https.md)). |
| This browser or device cannot play video | Update the browser, or use another device. |
| Single apps do not use video yet | Open the whole desktop instead, if the program needs video. |
| Older Windows (XP, Server 2003, or before Windows 8) | No video on these versions. |
| Windows did not agree to send video | Video is turned off on that Windows computer (by its administrator), or Windows is too old. |
| Off while someone watching cannot play it | A viewer of a shared session has a browser without video. It comes back when they leave. |

## Sharing and recordings

- **Sharing**: viewers get the same video. If someone joins whose browser cannot play video, the session switches video off for everyone while they watch, and on again when they leave. Each switch reconnects to Windows in about a second.
- **Recordings** keep the video as it came. About once a minute, at a quiet moment, Windows is asked for a fresh start of the screen, so you can jump to any minute in the player.

## Without a graphics card

Windows makes the video with the processor, and only for parts that move. That is fine for the odd video or animation. A virtual machine without a graphics card works this way.

## With a graphics card

For 3D and drawing programs, or a lot of video, a Windows computer with a graphics card does better. Windows uses the card in two steps, which you switch on with three settings on that Windows computer:

1. **Draw** the remote session on the card, so 3D programs run on it.
2. **Make the video** with the card's own video encoder, and send the whole screen as video, so the processor stays free.

### Switching it on

You need an administrator account on the Windows computer (Windows Pro, Enterprise or Server).

1. Open **Edit group policy** (`gpedit.msc`).
2. Go to *Computer Configuration → Administrative Templates → Windows Components → Remote Desktop Services → Remote Desktop Session Host → Remote Session Environment*.
3. Set these three to **Enabled**:
   - *Use hardware graphics adapters for all Remote Desktop Services sessions*
   - *Prioritize H.264/AVC 444 graphics mode for Remote Desktop Connections*
   - *Configure H.264/AVC hardware encoding for Remote Desktop Connections*
4. Sign out of Windows (or restart it) and connect again. The settings apply when you sign in.

Good to know:

- These are Windows settings. They change every remote desktop connection to that computer, not only Remote's.
- The first setting alone is enough for 3D programs to run on the card. The other two move the video work to the card.
- To undo, set the three back to **Not configured** and sign out.
- With the card, Windows sends the whole screen as video, with a second stream for sharper colours. Remote shows the main stream, so small coloured text can look a little softer than without the card's encoder.

### What it changes

Measured with an entry-level workstation graphics card, an animation playing in a 1600×900 window:

| | Pictures per second | Remote's server | 97 seconds recorded |
| :--- | :--- | :--- | :--- |
| Virtual machine without a card | mixed video and pictures | 15% | 500–700 MB |
| Card draws, Windows makes the video | 32 | 12% | 86 MB |
| Card draws and makes the video | 36 | 15% | 22 MB |

Turning a model in a 3D drawing program for 20 seconds, on the same computer with all three settings on:

| | Pictures per second | Remote's server | Sent to the browser |
| :--- | :--- | :--- | :--- |
| Video | about 30 | 13% | 5–7 MB |
| Without video, network setting *Internet* | 35 | 170% | 337 MB |
| Without video, network setting *Local network* | 35 | 82% | 2,353 MB |

Without video, the browser only keeps up like this when it is next to the server: 337 MB in 20 seconds is more than most internet connections carry.

## Virtual machines

A virtual machine has no graphics card of its own. For the card's benefits, give the machine one:

- **Pass through** a whole card to one machine (in Proxmox: *Hardware → Add → PCI Device*). The card then belongs to that machine only.
- **Share** a card between several machines, with a card and driver that can be split into parts.

Install the card's Windows driver in the machine, then switch on the settings above. Without a card the machine still gets video, made by the processor.
