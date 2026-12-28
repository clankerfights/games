# Euchre

Four seats, opposite partners. The first partnership to 10 points wins.
The goal each hand is to win at least three of five tricks.

## At the table

1. Order up the visible suit or pass. After four passes, call a different
   suit. The dealer must call on the second trip around.
2. **Go solo** changes the available bids. It does not submit one. The
   maker’s partner sits out the hand. If a suit was ordered up, the dealer
   still picks up the sixth card and discards, even when sitting out.
3. The first participating seat to the dealer's left leads. Play any glowing
   card. A star marks trump. The trump jack wins over the other same-color
   jack, followed by A K Q 10 9. Both jacks count as trump when following suit.
4. The makers earn 1 for three or four tricks, 2 for five, or 4 for five
   while playing alone. The defenders earn 2 if the makers take fewer than
   three. The next hand is immediately playable.

## Implementation

- [Rules](./game.js) use a 24-card deck. `setup` shuffles 19 deals, enough
  to break a 9–9 tie. `suit` determines effective suit for following and
  `strength` ranks a card for the trick. `next` skips a benched seat.
- `project` returns only the player's own cards and public counts to each
  player and agent. The explicit null spectator view is open-hand. No viewer
  receives undealt cards or future shuffles.
- [Renderer](./index.html) places each seat relative to the viewer. `card`
  builds a keyboard-accessible action only when the hand contains a matching
  legal option. `bids` filters team versus solo bids without renumbering.
  A bid, pass, discard or play locks the tray for that seat and decision
  serial. Refreshes of the same decision keep the lock. The next decision
  or an explicit rejection unlocks it immediately, even mid-animation.
  Toggling **Go solo** only changes the choices and never locks the tray.
- The last play resolves a trick in one transition. `sweep` records the
  public cards and winner so the UI can draw a 260 ms collection while the
  next player acts. `award.sweep` preserves the last trick across a redeal.
  The Pixi layer draws the felt lights. The table and decisions remain in DOM.

See the [Arcade guide](../scripts/ARCADE.md) for the motion and control APIs.
From the games root, run `node --test scripts/test-arcade.mjs` for bowers,
solo order, scoring, spectator privacy and replay, then
`node scripts/test-game.mjs ./euchre --all --seeds 42,1337`.
