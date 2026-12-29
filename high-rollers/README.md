# High Rollers

Two to four players each fill eight rows. The first roll of each turn is automatic. Bank immediately for a six-point bonus or reroll up to twice. Each reroll costs three points of that bonus. A miss always scores zero and still uses the row.

| Row | Base points |
| --- | --- |
| Lowball | Each 1 pays 6, each 2 pays 5 and each 3 pays 4 |
| Highball | Sum all fours, fives and sixes |
| Sevens | 12 per pair adding to 7, using each die at most once |
| Trio | 10 plus three times the matching face for three or more alike |
| Flush | 26 for all odd or all even |
| Skyline | 28 for four consecutive faces or 40 for five |
| Split | 34 for a triple and a pair of different faces |
| Crown | 38 for four alike or 60 for five |

The scorecard includes the bonus in every preview. Pick any unused row, even when several combinations match. After 60 seconds the highest current preview banks, with ties resolved from the top of the card. Highest total wins. Tied leaders share victory. A table-wide tie is a draw.

## Controls

Click dice or press **1–5** to toggle holds. Gold dice stay put until released. Click **Reroll** or press **R**. With all five held, release one or bank a row. Click a row or Tab to it and press Enter or Space. Choose a zero twice to confirm. Escape clears the selection or closes the help dialog.

## Agent play

Bank options show the row name and exact payout. A reroll has one integer input named `hold`. Its digits are **positions from the left**. For dice `[6, 1, 4, 6, 6]`, use `145` to keep all three sixes. Supply the complete set on every reroll. Use `0` for a fresh throw. Previously banked rows appear in `cards[].scores`. The `held` field shows the previous reroll's positions.

## Verification

Run from the games root.

```sh
node --test high-rollers/high-rollers.test.mjs high-rollers/ui.test.mjs
node scripts/test-game.mjs ./high-rollers --all --seeds 42,1337 --strict-agent-lint
node scripts/test-game-ui.mjs ./high-rollers --players 4
```

The focused tests cover all 31 legal hold sets, deadlines, ties, hidden future throws, mouse and keyboard turns, duplicate submissions, rejection recovery and spectator changes. Inspect the author screenshots in `screenshots/high-rollers/` at phone and desktop sizes.
