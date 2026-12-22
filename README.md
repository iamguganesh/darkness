# Escape from Darkness

A first-person horror game set on a dark train, built with three.js. You wake up in the 5th compartment of an 8-car train that is racing toward a dead end. Find the clues, survive the Darkness, and escape.

## How to run (VS Code)
1. Open this folder in VS Code (File > Open Folder).
2. Install the extension "Live Server" (by Ritwick Dey).
3. Right-click `index.html` and choose "Open with Live Server".

(Opening index.html by double-click will not work, because the game uses modules and needs a local server.)

Tip: add `?skip` to the URL to jump past the opening.

## Controls

| Action | Keyboard | Phone |
|---|---|---|
| Walk | W A S D | Joystick (bottom-left) |
| Look around | Mouse drag or arrow keys | Drag the screen |
| Interact / pick up / press buttons | E | Tap |
| Torch on/off | F | Torch button |
| Toggle music | M | Music button (top left) |
| Hold a pole or handle | H | Tap |
| Swap hands | Q | Tap the swap symbol |
| Drop item | G | Tap the L or R hand |
| Next item in reach | R | Next item button |

On phones, turn the screen sideways (landscape).

## Files
- `index.html`: the page
- `style.css`: page styling
- `js/main.js`: the main game code (train, controls, items, the Darkness's attacks, sounds)
- `js/opening.js`: the opening scene
- `js/darkness.js`: the Darkness (model, swords, creeping closer at tunnel lights)
- `js/resources.js`: items (key, hammer, candle, lighter, phones)
- `js/journey.js`: speed, levers, dead-end countdown, signal
- `js/wraith.js` and `js/night.js` add the animated skull and ribs, distant scenery and rain.
- `js/outside.js`: the world outside the train (tunnel, bridge, forest, station)
- `js/ending.js`: ending 1 (climb out of the rear window)
- `js/ending2.js`: ending 2 (the emergency call brings help)
- `js/ending3.js`: ending 3 (jump out of a broken door)

## Game features
- 8 train compartments with sliding doors, seats, poles and hanging handles
- Driver cabs at both ends of the train, with a dashboard of buttons and levers (the round buttons swap places each game)
- Track curves, including deep curves that throw you down unless you hold a pole or handle
- Tunnel lights that flash past and flickering ceiling lamps
- Torch with a battery, and a charging port that needs the electricity button
- Two hands: pick up, swap and drop items
- Hammer to break the engine door, windows and passenger doors
- Candle and lighter: a lit candle keeps the Darkness away from a broken door
- Wifi signs and emergency phones (white, orange and crimson phones behave differently)
- Dead-end countdown, with a chance that the slow-down lever snaps

## The Darkness
A floating shadow with a horned skull, moving jaw, exposed ribs and two swords. It is scared of light.

**Ways it scares you**
- Creeps closer each time a tunnel light flashes past
- Appears at random from the front, back, left and right (every 14 to 28 seconds, more often during the rescue wait)
- Torch jumpscare: with the torch on, it only appears about 3 m in front of you for a moment, then vanishes
- Blackout: the lights die for a few seconds, and when they return it is standing in front of you, closer each time
- Pale hooded shapes appear in the windows and vanish when you look at them

**Ways it kills you (all end with its swords striking you)**
The Darkness reacts to footsteps and hammer strikes. It varies its approach between a rush, a pause followed by a burst of speed, and an attempt to cut across your path. An attack must get within reach to kill you.

1. **Rear chase.** Watch both shoulders. It favours the side you check less often. Turn to face it, switch on a light, or reach the next car before it closes in. Three warnings precede the strike.
2. **Front attack.** After you find the torch, staying in darkness can trigger a charge. With a working torch you get a 1.5-second warning. Switch on a light or outrun it for five seconds once the charge starts.
3. **Door ambush.** Sometimes it waits behind a connecting door. Back away as the door opens and listen for the blades.
4. **Broken passenger door.** It advances faster when you look away. A lit candle near the opening resets the hunt. If it gets inside, move more than five metres away from the broken door.

During the rescue wait, the Darkness appears more frequently and starts chases sooner.

## Sound
- Minimal train sound (rumble, clacks, engine, horn), all controlled by `TRAIN_VOL`
- Your footsteps on the metal floor (faster and louder when running)
- Sword clangs on the poles, scraping, slashes, and a jumpscare screech
- Air, cloth and sword-tip sounds when it glides (no footsteps, it floats)
- Silence just before a scare, and whispers, breathing and knocks from the left and right
- Heartbeat and red screen edges that grow with danger
- A broken station speaker with creepy announcements during the rescue wait

## Endings
1. Break the rear windshield and climb out (train slower than 25 km/h)
2. Call emergency, pass the signal, survive the 1 min 43 s wait, and walk out at the station
3. Break a passenger door and jump out (train slower than 25 km/h, with a lit candle near the door)

## Settings you can change in `main.js`
- `TRAIN_VOL`: train loudness (0.3 is quiet, 0.08 almost silent, 1 is the old volume)
- `STALK_TEST`: true = the Darkness appears every 4 seconds, for testing (keep false to play)
- `GHOST_TEST`: true = the Darkness floats in front of you so you can look at it
- `WARN_STEP`: seconds to react after the final warning
- `WARN_FRONT`, `RUN_SECONDS`, `GHOST_RUN_SPEED`, `RUN_BOOST`: the front attack
- `DOOR_CHANCE`: chance of a door ambush (use 1 to test)
- `RESCUE_SECONDS`: how long the wait for help lasts
- `BRIGHT_COMPARTMENT` / `BRIGHT_ENGINE`: brightness when the lights are on

## Build steps
- [x] Step 1: dark train compartment, look around
- [x] Step 2: movement (keyboard, phone joystick)
- [x] Step 3: torch + battery + charging port
- [x] Step 4: the Darkness (tunnel lights, hunt, random appearances)
- [x] Step 5: items, two hands, hammer, candle, phones
- [x] Step 6: dead-end countdown, levers, signal
- [x] Step 7: endings 1, 2 and 3
- [x] Step 8: chase warnings, sword kill, torch jumpscare, ghost sounds
- [x] Step 9: scary ambience (silence, whispers, breathing, knocks)
- [x] Step 10: station announcements during the rescue wait
- [x] Step 11: blackout, and it is closer when the lights return
- [x] Step 12: pale shapes in the windows
- [x] Step 13: front attack (light or run), floating sounds, heartbeat
- [x] Step 14: random door ambush
- [x] Step 15: quieter train and player footsteps
## Browser build

Serve the repository root over HTTP. The browser loads Three.js 0.160.0 and BufferGeometryUtils from `vendor/` under the included MIT license. The menu artwork (`train.webp`) was generated for this game. The bundled PA recordings are synthesized with eSpeak and filtered to sound like a train speaker. The optional Kokoro script is an alternative voice source.

To package the browser files from a committed revision, run

```sh
git archive --format=zip -o ../escape-from-darkness.zip HEAD index.html style.css manifest.json train.webp icons audio vendor 'js/*.js'
```

For a quick playtest, use a fresh browser profile or append `?resettips`. Walk toward the first seat on the right, pick up the torch and check the guide changes to the hammer. Turn around to check the arrow. The hammer hangs near either end of car 4. Four hits open the front cab in car 1. Use `?gfx=low` to check the lightweight effects.

## Adaptive music

The game synthesizes the score in `js/score.js` through the train's Web Audio context. The quiet bell motif gives way to detuned strings in tunnels, a descending pitch during blackouts and a rhythmic chase cue. The countdown raises the tempo during the final 45 seconds. Passing the signal and reaching the rescue station each play a different chord. Music dips for announcements and quiet encounters. The music button and M key save a separate music preference, so players can still hear the train and enemy cues.
