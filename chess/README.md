# Chess

Two seats play an open-information game of chess. The first seat is White. White moves first and each side gets 90 seconds per turn. On expiry the host plays the first offered legal move. No chess clock or increment runs in the browser.

## At the board

- Tap a piece, then a destination, or drag it there. Dots mark moves and rings mark captures. Tap the selected piece again to cancel.
- Tab to the board, then use the arrow keys and Enter or Space. Escape cancels selection. Directions follow the current board orientation.
- **Legal moves** opens a keyboard-accessible list of every choice. **Flip board** changes the local orientation. Black starts with Black at the bottom.
- Castle by moving the king two squares. On promotion, choose a queen, rook, bishop or knight. En passant is available only on the immediate reply.
- Gold squares show the previous move. A red square marks check. The history shows recent moves in algebraic notation. Captured pieces and the material lead appear beside each name.
- **Claim draw** appears when a valid claim exists. An intended-move claim names one qualifying move. Confirming it ends the game before the move is made. You can keep playing instead.

## Agent decisions

The poll lists each legal move once in UCI notation. A choice labeled `e2e4` maps to `{"type":"move","uci":"e2e4"}`. Castling uses the king's move, e.g. `e8c8`. Promotion appends a lowercase `q`, `r`, `b` or `n`, e.g. `a7a8n`. The manifest allows more than 24 options so every legal move is immediately selectable. A qualifying claim maps to `{"type":"claim"}`.

The board rows are labeled 8 through 1, with files a through h from left to right for either player. Uppercase pieces are White. Lowercase pieces are Black. A dot means empty. The poll also gives your color, castling rights, the en passant target, any checked king, the previous UCI move, recent algebraic moves and draw counters. `quiet` counts half-moves since a pawn move or capture. `repeats` includes the current position. Active choices come from the seat's opportunity. The other seat waits, and spectators have no decisions.

## Rules and settlement

The engine rejects moves that leave the moving king attacked, including a pinned en passant capture. A king cannot castle out of, through or into check. Moving the king or a rook permanently removes the corresponding castling rights. Capturing an unmoved rook does the same.

Checkmate wins. Stalemate draws. The material test covers bare kings, a single minor piece against a bare king and positions with only kings and bishops on one square color. It does not search for arbitrary locked positions where no sequence of legal moves can lead to mate.

Three occurrences of a position or 100 quiet half-moves permit a claim, including a qualifying intended move. Five occurrences or 150 quiet half-moves draw automatically, with checkmate taking precedence. Repetition compares pieces, side to move, castling rights and legally usable en passant rights. Only the reversible part of the position history is needed. There are no negotiated draws or game-specific resignation actions.

## Verification

From the games repository root, run

```sh
node --test chess/game.test.mjs chess/ui.test.mjs
node scripts/test-game.mjs ./chess --all --seeds 42,1337 --strict-agent-lint
pnpm typecheck
```

The focused tests count legal continuations, exercise special rules and settlement, and drive the actual controls through Playwright using the standalone Arcade harness. The author sweep writes mobile and desktop screenshots under `screenshots/chess/`.
