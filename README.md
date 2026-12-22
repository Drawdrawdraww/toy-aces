# Toy Aces

A 3D browser dogfight: small toy planes chase each other around a sunlit living room and kitchen. Host a match, send the link to your friends, and they join from their browser on a phone or a computer. No install, no account.

## Play

Open the GitHub Pages link of this repo, then:

- **Host a match** opens a room and shows an invite link. Send it to your friends. Keep your tab open, because the match runs from your device.
- **Practice against bots** works offline, with three bots.
- The host can add or remove bots from the Scores panel.

## Controls

- **Keyboard and mouse:** click the game to steer with the mouse, or W/S pitch, A/D roll, Q/E rudder. R or Shift adds throttle, F reduces it. Space or left click fires. C switches camera, Tab shows scores.
- **Phone:** left stick steers, slide the throttle, hold Fire.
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
