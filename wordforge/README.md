# Wordforge

Forge a connected crossword for 2–4 players. New tiles glow orange until the next word. A long play scores well, but it also gives the next player more glowing letters to reuse.

## Play a turn

Start on the star at E5 or pick a different starting cell. The opening word must include E5. Later words must share a letter or meet an existing tile along an edge. All new words of two letters or more, including perpendicular words, must be in the dictionary.

- Click a square to set the start. Click the selected square again or use the direction button to rotate. Tap rack tiles in order, skipping letters already on the board. Tap a spent tile to recall it. Move the start to reposition the entire draft.
- Arrow keys move the start, Space rotates it, and typing uses rack letters. Backspace undoes, Escape clears and Enter confirms. Tab reaches help, hint, shuffle, exchange and pass. Enter or Space activates a focused button.
- **Hint** fills a legal draft to edit. **Shuffle** rearranges your rack locally. **Exchange** replaces the selected letters and spends a turn. **Pass** keeps the rack. The 90-second deadline passes automatically.
- The preview checks words and scores in the game iframe. An invalid play never spends a turn. Same-turn refreshes retain your draft. Changing seats clears it.

## Score

Each new word scores the sum of its letters. A crossing letter scores in both words. JQXZ are worth 5, FKVWHY 3, BCDGMP 2 and all others 1.

| Bonus | Points |
| --- | --- |
| Cover ice, ruby or the center star | +3, +6 or +4 once |
| Reuse a glowing tile in any new word | +4 per distinct tile |
| Place at least five fresh tiles | +6 |

For example, CAT at D5 across earns 8 including the star. Playing TO just below AT at E6 across makes TO, AT and TO. That scores 6 in letters and 8 in heat. Passes and exchanges leave the glow in place.

Seeded vowel and consonant pools replenish racks to three vowels (AEIOU) and four consonants. Players get 8 turns each with two players, 6 with three or 5 with four. A full board or two consecutive circuits with no placement also end the game. High scores share the win. An all-player tie draws.

## Agent play

Read the compact map with columns A–I and rows 1–9. Dots and digits are free squares. Digits mark one-use bonuses. The separate hot coordinates identify reusable tiles. Seat numbers index the scoreboard. Playing seats see their own rack. Spectators can see all racks with the eye beside Help. The four latest turns reveal words, points, exchange counts and passes.

Choose the editable placement and supply `{"move":"D5>CAT"}` for across or `{"move":"E4vRAT"}` for down. Include existing letters. For example, if E5 already holds A, the second move consumes only R and T. The exact **Play hint** option submits the printed move without edits. Use `{"letters":"AE"}` to exchange A and E, or select **Pass**.

## Dictionary and payload

The 105,241 two- through nine-letter entries in [ENABLE](https://github.com/dolph/dictionary/blob/master/enable1.txt) come from Alan Beale and M. Cooper. They remain in the [public domain](https://raw.githubusercontent.com/wooorm/dictionaries/main/dictionaries/en/license#L219-L235). The house list also accepts ordinary newer terms and short forms, including QI, ZA, OK, ZEN, BLOG, EMOJI and WIFI. The final dictionary contains 105,269 entries.

The isolate loads a single classic game script. Each block encodes 192 sorted words or fewer. A digit indicates how many characters to retain from the previous word in that block, followed by the uppercase suffix. Decoding once at startup supports binary search for complete words and hint prefixes without dependencies, network requests or dictionary data in room snapshots.

## Verify from the games root

```sh
node --test wordforge/*.test.mjs
node scripts/test-game.mjs ./wordforge --all --seeds 42,1337 --strict-agent-lint
node scripts/test-game-ui.mjs ./wordforge --players 4 --seed 1337
```

The controls tests run in a sandboxed iframe with the vendored libraries and the real game script. Seed 42 gives seat zero AEOMCPT. Check D5 across with CAT by click, keyboard and agent input. Try an invalid cross, undo it, then confirm that the new tiles glow for the next seat.
