# Brax Run: arcade cabinet setup

Brax Run is the game this cabinet runs now: a two-minute side-scrolling run. The player picks one of six runners, then jumps, slides and dashes past six tech bosses while collecting Brax Coins. It replaces the Gates Crash fighting game; the folder, the launch scripts and the Windows startup shortcut keep the Gates Crash name.

The PC inside (or next to) the cabinet is the game host. It runs a small local server and shows the game full screen.
**No internet is needed to play, spin the wheel, or use the staff menu.** Internet is only needed for "Get latest from GitHub".

## One-time setup on the PC (Windows)
1. Install **Google Chrome** (Edge also works).
2. Copy this whole folder to the PC, for example `C:\GatesCrash`.
3. Double-click **`setup-arcade.bat`**. It installs Node.js if it's missing (needs internet once, so do this before the show), asks whether to start the game automatically when Windows starts, then launches the game.
4. Press **Ctrl+Shift+F12** and create the staff PIN (4 to 12 digits). Each PC has its own PIN.
5. The wheel already has the show prizes. Adjust stock and chances in the staff menu if needed, then press **SAVE ALL SETTINGS**.

After that, `start-arcade.bat` starts everything, and `stop-arcade.bat` stops the server for maintenance. To leave kiosk mode press **Alt+F4**. The server runs in the background with no window, and restarts by itself within a few seconds if it ever stops. Its log is in `data\server-out.log` and `data\server-err.log`.

Linux/macOS: install Node.js 18+ and Chrome, then run `./start-arcade.sh`.

## Cabinet controls
The game needs three buttons: **jump**, **slide** and **dash**. It reads both keyboard keys and game controllers, so it works with the usual arcade encoders, and a cabinet wired for Gates Crash needs no rewiring:
- **Encoder in keyboard mode**: Space, W, ↑ or J jumps (press again in the air for a double jump). S, ↓, L or U slides. D, →, K or I dashes. P pauses.
- **Encoder in gamepad (XInput) mode**: A jumps, B or LB slides, X, Y or RB dashes, and the stick or D-pad does the same (up, down, right). Start pauses.
- **On the start screen**: stick or arrows to highlight a runner, A / J / Enter to choose, Start to run.

## How a run goes
- The player chooses a runner: Rob, Dominic, Linus, Phil, Edward or Richard.
- The run lasts two minutes. Each of the six bosses owns a stretch of the course and throws his own hazards; at the end of his stretch the runner knocks him out and the next one takes over.
- There are no lives. A hit or a fall costs coins (Easy 12, Normal 15, Hard 25) and slows the runner for a moment.
- 500 coins unlock the **Mystery gift**. On a cabinet with the prize wheel on, opening the gift is the spin.

## Attract mode
When nobody touches the cabinet for 45 seconds on the start screen, a demo run plays with "PRESS ANY BUTTON TO PLAY". Any button returns to the start screen. Change the delay (or set 0 to turn it off) in the staff menu under Game settings.

## The prize wheel
- A player who **collects 500 coins** in a run at or above the minimum difficulty, then opens the Mystery gift on the result screen, gets one spin.
- Keep the minimum at Normal or Hard for real prizes. The hit penalties are set so that a run with no input ends under 500 coins on every difficulty, but Easy leaves only a small margin.
- The PC picks the prize, not the browser, and every spin is logged with a 6-character claim code.
- The ticket stays on screen so staff can check it. Type the code in **Tickets won** and press **MARK GIVEN OUT**.
- A prize at 0 stock leaves the wheel automatically. Download all tickets as CSV for reporting.

## The secret staff menu
- **From the cabinet, no keyboard needed:** on the start screen (not during a run), hold **PAUSE/Start for 5 seconds**. An on-screen PIN pad opens. Use the stick and A to enter the PIN. The quick menu can turn the prize wheel on or off, change difficulty and volume, mark tickets as given out and reload the game. It logs out by itself if left alone.
- On the PC: **Ctrl+Shift+F12**, or open `http://localhost:8080/admin`.
- From a phone or laptop on the same network: start the server with `node server/server.js --admin-lan` and open `http://<PC-IP>:8080/admin`. Only do this on a private network you control; the PIN is the only lock.
- Five wrong PINs lock the menu for 5 minutes.

## Emergency updates
- **Settings** (prizes, difficulty, volume, banner message) apply within 10 seconds, without restarting anything.
- **New game files**: zip the `dist` folder and upload it in the staff menu. The current version is backed up first, and the cabinet reloads after the current run.
- **From GitHub**: if this folder is a git clone and there is internet, press "Get latest from GitHub".
- **Something broke**: pick a backup under **Roll back** and restore it. The last 10 backups are kept.

## Where data lives
Everything is in the `data/` folder: `settings.json`, `tickets.json`, `admin.json` (hashed PIN), and `backups/`. Back up `data/tickets.json` at the end of each show day.
