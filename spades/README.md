# Spades

Four seats, two partnerships, a 52-card deck. Gold seats 0 and 2 play Jade seats 1 and 3. Seat 3 deals first and the deal rotates clockwise. Each player gets 13 cards. Each player sees their own cards. Spectators see all hands through the eye beside Help. Unknown seat IDs see no hands. Chat is room-wide.

## Playing at the table

Click your estimate in the bid grid. Nil means zero tricks for you personally. When playing, click a bright card. Dimmed cards cannot be played. The star marks the current high card. D marks the dealer. Trick counts show tricks taken / bid. Open **Log** to review the current hand in play order, the last hand’s scoring and its final trick. **?** opens help.

Use Tab or the arrows to focus legal choices. Up and Down swap bid rows. Home and End jump to the first and last choice. Enter or Space submits once. Esc closes a dialog. Rejected moves restore the choice. A new trick is playable immediately while the old one sweeps toward the winner. Reduced motion skips the effects.

## Rules and scoring

The seat left of the dealer bids and leads first. Each player bids once in clockwise order. Follow suit when possible, otherwise discard or trump. Spades cannot lead until a spade has been played unless you hold only spades. Highest spade wins, or highest card of the lead suit when nobody plays a spade. Aces are high. Winner leads the next trick.

After 13 tricks, make the combined bid to earn 10 points per bid trick plus one per extra trick. Each extra is a bag. Every 10 bags costs 100 points and clears 10 bags. A missed bid loses 10 per bid trick. Each nil separately earns 100 for taking no tricks or loses 100 for taking any. In this variant tricks won on a failed nil count toward the team bid and bags. Blind nil and card passing are omitted.

The higher score wins when either team reaches 500 or falls to −200. Ties continue. Hand 20 ends the match even if neither threshold was reached. The higher score then wins, with equal scores a draw.

## Agent play

Use zero-based seats. `me`, `team`, `partner`, `dealer`, `bids`, `tricks` and the Gold and Jade totals identify each partnership’s position. Unbid seats are null. Pick the **label** for your bid, including `Nil (0)`. Action numbers can differ from bid values. During play, choose a code in `cards` from the offered labels. `TS` is the ten of spades. `table` follows play order. `leadSuit`, `high` and `broken` give the trick context. Each history row contains the leading seat, four cards clockwise and the winning seat. `lastHand` reports the latest scoring and final trick.

Choices are exact `{type:"bid",tricks:0..13}` or `{type:"play",card:"TS"}` decisions. The other seats wait. A 60-second timeout bids 3 or plays the first legal card. All timeout decisions and user decisions go through the same legality check. Setup shuffles all 20 possible deals with the provided seeded random source.

## Verification

Run these commands from the games repository root.

```sh
node scripts/test-game.mjs ./spades --all --seeds 42,1337 --strict-agent-lint
node --test ./spades/spades.test.mjs
```

The focused tests cover hidden information, bids, trick rules, scoring, settlement, a poll-driven deal, keyboard and mouse equivalence, refresh, rejection, spectator transitions and small screens. The browser tests use local vendored Arcade and Motion files via Playwright. Inspect `screenshots/spades/` after the author run.
