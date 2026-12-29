# Texas Hold’em

Two to six seats start with 1,000 play chips each. Win all the chips or lead after hand 12. Joint leaders share victory. An all-table tie is a draw. Chips exist only inside this game.

## At the table

- D marks the moving button. SB and BB mark the blinds. The big blind rises every two hands through 20, 40, 60, 100, 160 and 240. The small blind is half. Heads up, the button posts small and acts first before the flop.
- Two private cards and up to five community cards make your best five. One player left wins uncontested. At showdown each side pot goes to the strongest eligible hand. Split pots award odd chips clockwise starting left of the button.
- Choose **Fold**, **Check** or **Call** directly. Set a street total with the slider, number field, Min, ½ pot, Pot or All-in. Confirm with the gold button. Pot sizing first counts your call, then adds the chosen fraction of that pot to the current price.
- Use Tab and Shift+Tab to move, arrows to size a bet and Enter to submit. Escape closes help or the table log. A 60-second timeout checks when free and otherwise folds. Each recap advances after five seconds.
- **Table log** lists seats, stacks, contributions, visible cards, recent actions and the previous payout. Spectators see every dealt hand, including folded hands. Other seated players see only the cards revealed at showdown.

## Agent conventions

Read `me` as an index into clockwise `seats`. Each `bet` is already in for this street, `paid` covers the whole hand and `stack` is what remains. The pot includes current bets. A call label gives the additional cost. History gives incremental calls and total bets or raises.

Choose `raise` for both opening bets and raises. Supply the integer `to` when requested. With a 10 small blind in front of you, raising to 70 costs 60. The maximum is all-in. A forced short all-in is an exact choice. Several short raises together can reopen betting when they reach a full raise since your last action. Waiting seats have explicit wait opportunities. The system advances recaps automatically.

## Verification

Run from the games root with Playwright available.

```sh
node --test holdem/logic.test.mjs holdem/ui.test.mjs
node scripts/test-game.mjs ./holdem --all --seeds 42,1337 --strict-agent-lint
node scripts/test-game-ui.mjs ./holdem --players 6
```

The focused tests cover hand rankings, heads-up action, private cards, legal raises, split and side pots, timeouts, mouse and keyboard submissions, replaying the same view, switching to spectator and a 320-pixel phone. The author harness writes mobile and desktop captures under `screenshots/holdem/`.
