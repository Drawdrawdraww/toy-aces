# Building the assets

Everything in `assets/` comes from these scripts. You only need them to change the house, the planes or the props. The game itself has no build step.

## Setup

- Python 3.13 with `bpy` (Blender as a module), `numpy`, `scipy`, `scikit-image`, `opencv-python`, `pillow` and `cairocffi`
- Node with `three@0.170.0`, `meshoptimizer` and `@gltf-transform/core`, `functions` and `extensions` (v4), installed in a folder called `npm`
- A working folder holding `tools/` (this folder), `raw/models/*.glb`, `raw/tex/*` and `raw/hdr/noon_grass_2k.hdr`, downloaded from the places in `CREDITS.md`

Run the scripts from the working folder:

| Step | Command | Makes |
| --- | --- | --- |
| 1 | `python3 tools/make_textures.py` | surface textures, rugs, book spines, wallpaper, pictures |
| 2 | `python3 tools/preview.py all 24` | quick path-traced views of each room in `prev/` |
| 3 | `python3 tools/bake.py 48` | the baked light. About an hour on two cores; finished parts are kept, so it can resume |
| 4 | `python3 tools/plane.py`, then `python3 tools/planes.py` | the fighter and its paint, then the racer and the bomber |
| 4b | `python3 tools/cockpit.py` | the cockpit's leather glove, dashboard paint and leather |
| 5 | `python3 tools/props.py` | breakable props and their fracture pieces |
| 6 | `gcc -O3 -march=native -ffast-math -fopenmp tools/fire.c -o fire -lm && ./fire 3 64 fire3.bin 256` then `python3 tools/fxtex.py` | explosion film strip, smoke, bullet marks |
| 6b | `python3 tools/cat.py` | the cat: body, skeleton, markings and fur directions |
| 6c | `python3 tools/guns.py`, `python3 tools/hands.py`, `python3 tools/army.py`, then `python3 tools/army_pack.py` | the guns with their moving parts, the jointed hand, the soldier and the pieces he breaks into, all packed into `out/assets/kit.bin` (goes in `assets/army/`) |
| 6d | `python3 tools/toybox.py` | the picture sheet for the toys on the battlefield |
| 6e | `node tools/raid.mjs <game folder>` | what Air Raid adds: the five targets, the anti-air gun, the runway and the bombs (`raid_build.js` has the shapes and their pictures), as `assets/army/raid.bin` and `raid.webp` |
| 6f | `node tools/raid.mjs <game folder> op` | what Operation Marmalade adds: the tin truck and its parts, her basket, the wool, the treats, the mouse hole, and the torch, clock, robot, radio, feeder and bell of missions 3 and 4 (`op_build.js` has the shapes and their pictures), as `assets/army/op.bin` and `op.webp` |
| 7 | `python3 tools/assemble.py && node tools/pack.mjs` | compressed files in `out/assets/`, ready to copy here |

## Changing the army men's battlefield

`field_build.js` lays out the toys on the playroom floor. After a change, run `node tools/field.mjs <game folder>`. It writes `field.bin`, `nav.bin` and `shade.webp` in `assets/army/`. Add `quick` for a rough version while trying things out. Run it again after moving anything in the playroom.

## Changing the house

`house.py` is the whole level in real metres: rooms, doors, windows, furniture, lamps, props, spawn points, bot waypoints and pickups.

- Moving only props, pickups, spawns or waypoints: run step 7.
- Moving walls, furniture or lamps: delete `baked/`, then run steps 3 and 7. Then run `node tools/floor.mjs <game folder>`, which works out again where the cat can walk and sit.
- One small change to a room, such as a picture: `python3 tools/rebake.py 128 great " -4.35,-0.45,0.8,4.3,5.45,5.55" -` re-lights only that part (minutes, not an hour), then run step 7. The numbers are the box, in metres, around the wall to re-light.
- The big portrait in the great room is `tex/portrait_c.webp`, hung by `portrait(...)` in `house.py`. To hang another picture, replace that file; if its shape is different, change the width and height in that line too.

## Soldiers and hands

The soldier and the gloved hands are sculpted as signed distances in `sculpt/soldier.c` and `sculpt/hand.c` (shapes in `sculpt/sdf.h`). `army.py` and `hands.py` compile them with gcc, turn them into light meshes, unwrap them (`pip install xatlas`) and bake weave, stitches, folds and shading into `assets/army/man_*.webp` and `hand_*.webp` with `bakemap.py`. Then `army_pack.py` packs everything into `assets/army/kit.bin`.
