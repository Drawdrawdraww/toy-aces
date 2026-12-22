# Toy Aces

### ▶ [Play Toy Aces](https://drawdrawdraww.github.io/toy-aces/)

https://drawdrawdraww.github.io/toy-aces/

A 3D browser dogfight: small toy planes chase each other around a sunlit living room and kitchen. Host a match, send the link to your friends, and they join from their browser on a phone or a computer. No install, no account.

## Play

Open the GitHub Pages link of this repo, then:

- **Host a match** opens a room with a 5-letter code. Tap **Share link** (or Copy) and send it to your friends, or just tell them the code: they type it on the start screen under Play with friends. Keep your tab open, because the match runs from your device.
- Friends who open the link go straight into the match (first-timers tap Join once). Online matches have no bots.
- **Phones:** the game goes full screen and asks you to turn the phone sideways. On iPhone, Safari can't go full screen, so tap Share, then Add to Home Screen, and open Toy Aces from your home screen.
- **Practice against bots** works offline, with three bots.
- The host can add or remove bots from the Scores panel.

## Controls

- **Keyboard and mouse:** click the game to steer with the mouse, or W/S pitch, A/D roll, Q/E rudder. The mouse wheel sets the throttle (scroll up for faster, down for slower), or use R and F. Space or left click fires the guns, Shift fires a rocket. C or the View button switches to the cockpit view, Tab shows scores.
- **Phone:** left stick steers, slide the throttle, hold Fire, tap Rocket when you have rockets. View switches to the cockpit.
- **Rockets:** get 3 kills in a row to earn 2 rockets, then 1 more for each extra kill in the streak (up to 3). You lose them when you go down. Lock on, then fire: after a short moment the rocket chases its target. It turns slower than a plane, so a hard turn (roll and pull at the same time) across its path shakes it off, and so does putting furniture between you. A red arrow shows where an incoming rocket is. Bots in practice fire rockets too, every so often.
- **Cockpit view:** a toy dashboard with throttle, speed and hull gauges, a rocket slot panel with a lock lamp, the pink nose and propeller, and your hand on the stick.
- You can fly under the dining table and the coffee table.
- **Auto lock-on** (on by default): keep a plane inside the big circle for a moment and it locks on (the circle turns red and you hear a beep). While locked, your guns swivel up to about 25 degrees to hit where that plane is going, within 6 metres. Turn it off in Settings.
- **Flight assist** (on by default): the wings and nose level out when you let go, the plane steers clear of walls you're about to hit, and touching furniture bumps you off with a little damage instead of a crash. Turn it off in Settings for full control and real crashes.
- **Settings:** graphics (High, Medium, Low), flight assist, invert pitch, sound.

## How online play works

- Players connect straight to the host's browser over WebRTC, using [PeerJS](https://peerjs.com/).
- PeerJS's free public server only introduces the browsers to each other. If that server is down, nobody can join until it is back.
- Some networks (some school, office or mobile carrier networks) block direct connections. PeerJS then tries its free relay servers, which can be slow or busy.
- Works best with 2 to 6 players. Everyone's data goes through the host, so the host needs a decent connection.
- You can run your own PeerJS server and add `?signal=yourhost:443` to the link.

## Files

- `index.html`, `style.css`: page and menus
- `js/world.js`: the house, lighting, sunbeams and dust
- `js/plane.js`: plane model and flight model
- `js/main.js`: game loop, controls, camera, HUD, bots and multiplayer
- `js/net.js`: PeerJS rooms
- `js/fx.js`, `js/sound.js`, `js/textures.js`: effects, synthesized sound, generated textures
- `lib/`: Three.js r170 and PeerJS 1.5.4 (MIT licences included)
