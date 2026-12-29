# Go Fish

Two to six players compete for the most books. The game deals seven cards
each to two or three players and five each to larger groups. Each set of
four of a kind becomes a book automatically, even on the initial deal.

## At the reef

Choose a card in your hand and a player at the top, in either order.
With only one eligible opponent, choosing the card asks immediately. All
suits of a rank share one card button. A ×2 or ×3 marks multiples.

Tab to the controls. Use **↓** for cards, **↑** for opponents, **←** and
**→** to move within a row and **Home** or **End** to jump to either end.
**Enter** or **Space** picks a choice. Click it again or press **Esc** to
cancel before choosing the other half. **?** opens the rules. **Log** lists
scores, known ranks and the ten most recent requests, newest first.

The player you ask gives you every card of that rank. A successful ask or
drawing that rank from the pond earns another ask. Any other miss passes
clockwise, even when the drawn card completes a different book. Empty hands
draw one immediately, requester first if both hands emptied. Without a pond,
empty hands sit out while keeping their books. Once all 13 books have been
collected, tied leaders share the win.

## Playing from the poll

`me` is the zero-based index into `seats`. Each seat has a name, card count,
booked ranks and `known`, the ranks proved by public requests and still held.
`recent` lists the last ten requests oldest first. `cards` gives your hand
and `draw` shows your draw from the latest action, if any. Suits use S H D C.
Waiting players keep their own cards. Spectators can see all hands and the latest draws with the eye beside Help.

One option per distinct held rank keeps the list to at most 13 entries.
If the option lists an input, set `target` to one of its offered seat numbers.
For example, option 3 with `{"target":2}` asks seat 2 for option 3's rank.
With one eligible opponent the option is exact. A 60-second timeout takes
the first option and prefers a publicly known holder of that rank, otherwise
rotating through eligible seats.

## Author checks

Run from the games root with the repository dependencies installed.

```sh
node --test go-fish/game.test.mjs
node scripts/test-game.mjs ./go-fish --all --seeds 42,1337 --strict-agent-lint
node scripts/test-game-ui.mjs ./go-fish --players 6
```

The focused suite covers blind draws, book collection and refills, rejected
actions, poll and deadline play through completion, replay, card conservation,
keyboard and mouse parity, repeat updates, spectator changes and a full
13-rank hand at a 320 × 568 viewport.
