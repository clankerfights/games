# Color Rush

Two to six players race to empty six-card hands. The two face-up cards
form a moving track. Your play **always lands on the right**, the previous
right card slides left and the old left card leaves play.

## At the table

- Match either card by color, number or symbol. A Red 2 between a Red 5
  and a Mint 2 matches both and earns a **Rush**. Play again immediately.
  Every new double match continues the chain.
- **Flip** reverses direction. In a duel it gives you another turn.
  A Flip and a Rush on the same play give just one extra turn.
- **Zap** deals one card to your next neighbor, even during a Rush.
- **Prism** is wild. Choose any color other than the newer card's color.
  A Prism earns no Rush and stays on the track as a color match only.
- With no play, draw one and pass. The track stays put. An empty hand
  wins immediately. If the deck empties, fewest cards wins and ties share
  victory. A 60-second timeout plays the first available choice.

The deck has two of each 1–5, Flip and Zap in each of five colors, plus
four Prisms. The opening pair always shows numbers. Setup shuffles again
after picking them so skipped powers cannot collect in the first hand.

## Controls

Click a raised card or the highlighted deck. **Prism** opens a color picker.
Choose **Back to hand** to cancel. Select the last play to review up to
three recent moves. **?** opens the rules.

Use **Tab** to reach controls, **←** and **→** to cycle through playable
choices, **Home** and **End** to jump and **Enter** or **Space** to confirm.
**Escape** cancels a color choice or closes a dialog. A submitted move stays
locked through refreshes until a new turn or an explicit rejection.

## Poll

Use zero-based seat indices into `seats`. Read `track` from oldest to
newest. `counts` follows seat order. `direction` is +1 or -1 with wrapping.
`recent` logs plays, draws and Zap targets, oldest first. Only `hand`
contains private cards. Spectators can open the eye beside Help to see every hand. Unknown seat IDs see no hands.

Choose by label. A **Rush** suffix marks a double match and **Prism → Gold**
spends a wild and leaves Gold on the right. Repeated cards share an option.
Even a hand with every face has at most 14 matches in the two track colors,
six further face matches and four Prism choices.

## Verification

From the games repository root run

```sh
node --test color-rush/color-rush.test.mjs
node scripts/test-game.mjs ./color-rush --all --seeds 42,1337 --strict-agent-lint
node scripts/test-game-ui.mjs ./color-rush --players 6 --seed 1337
```

The focused tests exercise the deck, turn chains, private draws, polling,
shared finishes, phone layouts, keyboard and mouse controls, seat changes,
repeated submissions and recovery from rejection.
