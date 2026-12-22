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
1. **Chase from behind:** if you walk in one direction without looking around, it follows with `DARKNESS APPROACHING!`, `!!`, `!!!` (1.3 seconds each). Turn around and look at it to push it back. The torch stops the chase.
2. **Front attack:** after 6 to 16 seconds without any light (once you have picked up the torch), it appears in front of you.
   - Torch in hand: you have 1.5 seconds to turn a light on, or it kills you.
   - No usable torch: `RUN!` for 5 seconds with a speed boost. If it reaches you, you die.
3. **Door ambush:** about 15% of the time, when a door between compartments opens, it is standing in the doorway (same rules as the front attack).
4. **Broken door hunt:** if you break a passenger door and stay near it without a lit candle, it comes closer in stages and kills you.

**Gets worse during the rescue wait:** more appearances, sooner chases, and in the second half the torch no longer stops the chase.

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
- `WARN_STEP`: seconds between each chase warning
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
