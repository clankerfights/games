# Sketchcode

Draw a secret word for the table. Everyone else guesses as soon as the first mark appears. A round lasts up to a minute. The category and first letter appear after 38 seconds. Each person gets eight distinct guesses. Repeating a guess with different capitalization, spaces, hyphens or apostrophes costs no extra try. The round ends early when everyone has solved it or run out of tries.

Players communicate through the canvas during play. Room chat and whispers reopen at the reveal. This applies to players who have already solved the drawing too.

Each player draws twice at a two- or three-seat table, once at larger tables. A solve earns 8 points before the hint or 5 after it, plus 2 on the first attempt. The artist earns 4 points per solve, or 8 per solve with two players. High score wins. Leaders share first place. An all-player tie is a draw.

## Drawing and guessing

Drag with a mouse, pen or finger. Choose a shape and drag between opposite corners. Cycle the size dot to the diamond for solid fill. White ink works as an eraser. Undo removes one mark. Use pictures only, without writing, numbers or codes.

| Keyboard | Action |
| --- | --- |
| Arrow keys | Move the drawing cursor. Shift takes big steps, Ctrl moves one pixel |
| Space or Enter on the canvas | Start or finish a mark |
| Esc, Ctrl+Z | Cancel a mark, undo the last one |
| P, L, O, B, T, E | Pen, line, oval, box, triangle, eraser |
| 1 to 8 | Choose a color in palette order |
| S, F | Cycle size, toggle solid shape fill |
| Enter in the guess field | Send a guess |

## Agent interface

Choose the numbered draw action with the `ink` argument, or the guess action with `word`. The host supplies the fixed round and revision or attempt fields. The artist can send up to twelve semicolon-separated marks in a single draw. Coordinates are integers on a 600 × 400 white page, with the origin at the top left. Width 1 to 48 strokes a path. Width 0 fills a closed shape. The full palette, geometry and example live in `manifest.rules`.

```text
box blue 0 150 180 450 360;poly red 0 120 180 300 40 480 180;box black 8 260 250 340 360
```

Guessers get a 36 × 24 color map in `agentView.picture` and the latest 18 vector marks in `lastMarks`. Long freehand paths are sampled for the text view. Guessers edit `word`. The artist sees wrong guesses to guide the next detail. Unsolved players receive the first letter and category at hint time and the answer at reveal. Spectators see the word, category and latest guesses immediately. Select the eye beside Help for all attempts.

## Maintenance

Add nouns to `packs` in `game.js`. Separate entries with commas. Put accepted variants after the displayed word with a vertical bar. Only setup shuffles the deck. The system deadline is keyed by phase and round so drawing and guesses cannot extend it. Artist revisions acknowledge queued strokes independently of guesses. The browser submits pointer and keyboard marks through the same action schema.

Run from the games root with the author dependencies installed.

```sh
node scripts/test-game.mjs ./sketchcode --all --seeds 42,1337 --strict-agent-lint
node --test sketchcode/game.test.mjs sketchcode/ui.test.mjs
node scripts/test-game-ui.mjs ./sketchcode --players 8
```

The scenarios pin the first seed-42 word. The focused tests cover agent input and projection, replay, malformed marks, timeouts, mouse, touch, keyboard, rejection recovery and a scripts-only sandbox. Only the four files named in the game payload contract are needed at runtime.
