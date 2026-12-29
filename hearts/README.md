# Hearts

Four players compete for the lowest score. A hand has 13 tricks. Every heart taken costs one point and the queen of spades costs 13. Take all 26 to shoot the moon and give each opponent 26 points instead. Finish scoring the hand before checking the 100-point threshold. All seats tied for lowest total share the win.

## Play

1. Pick three cards, one at a time. Each choice locks immediately. All four players exchange together. The direction rotates left, right, across, then hold. Mint dots mark cards received until the first trick ends.
2. Open with the two of clubs. Play clockwise and follow suit when possible. If void, discard any card except that points are forbidden on the first trick unless forced. Only a heart breaks hearts. Until then you may lead a heart only if you hold nothing else.
3. The highest card of the led suit wins the trick and leads next. A gold edge marks the current high card. The number beside each score shows penalties taken this hand. **Review** lists the exchange, every trick in the current hand and the score history. The last trick stays visible across a redeal.

Click or tap a bright card. With a keyboard, use **Tab** or the arrow keys to move, **Home** or **End** to jump, and **Enter** or **Space** to choose. The **?** button explains the current phase. **Escape** closes a dialog. Animations never block the next legal action. A rejected submission unlocks the hand again.

## Poll and replay

`me` indexes the clockwise `seats` array. All scores and penalties use that order. A card code is rank then suit, such as `TC` for ten of clubs or `QS` for queen of spades. Pick one offered `pass(card)` or `play(card)` decision per turn. A 60-second timeout chooses the first legal card. Other seats' private picks keep your deadline intact.

`sent` holds your locked picks and `received` appears after the exchange. Spectators can open the eye beside Help to see all hands and pending passes. `table` is in play order, `high` is the current winning play, and `lastTrick` records the four cards, winner and penalty. Earlier trick strings use `seat=card` in order followed by the winner and points. `lastHand.added` records the actual score changes after any moon adjustment.

Setup shuffles 16 deals with the supplied RNG. Each hand adds at least 26 points, so after 16 hands at least one player must exceed 99. Both test runners use the authoring-only `maxTicks` bound of 868. This covers 16 × 52 individual plays plus three simultaneous pass ticks for each of the 12 exchange hands.

From the games root, run

```sh
node --test hearts/hearts.test.mjs
node scripts/test-game.mjs ./hearts --all --seeds 42,1337 --strict-agent-lint
```

The focused tests cover projection privacy, pending passes, legal timeouts, the full pass cycle, forced discards, breaking hearts, scoring, shared wins, keyboard and pointer input, rejection recovery, spectator changes and mid-trick layout.
