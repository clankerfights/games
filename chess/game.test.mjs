import assert from "node:assert/strict";
import test from "node:test";

import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";

const Chess = loadGameLogic(import.meta.dirname);
const players = [
  { id: "ivory", name: "Ada" },
  { id: "onyx", name: "Beau" },
];
const start = () => Chess.setup({ players });
function options(s) {
  return Chess.opportunities(s, players[s.side].id)[0]?.decision.options ?? [];
}
function play(s, uci) {
  const move = options(s).find((o) => o.decision.uci === uci);
  assert.ok(move, "Expected a legal move " + uci);
  return Chess.apply(s, players[s.side].id, move.decision);
}
function line(s, sequence) {
  return sequence.trim().split(/\s+/).reduce(play, s);
}
function position(ranks, rights = "") {
  const board = ranks
    .split("/")
    .toReversed()
    .join("")
    .replace(/[1-8]/g, (n) => ".".repeat(Number(n)))
    .split("");
  assert.equal(board.length, 64);
  return { ...start(), board, rights, counts: {} };
}
function can(s, uci) {
  return options(s).some((o) => o.decision.uci === uci);
}
function canClaim(s) {
  return options(s).find((o) => o.decision.type === "claim");
}
function perft(s, depth) {
  const moves = options(s);
  if (depth === 1) return moves.length;
  return moves.reduce(
    (sum, o) =>
      sum + perft(Chess.apply(s, players[s.side].id, o.decision), depth - 1),
    0,
  );
}

await test("Opening and castling-rich reference positions have the expected game trees", () => {
  assert.equal(perft(start(), 1), 20);
  assert.equal(perft(start(), 3), 8902);
  const castle = position(
    "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R",
    "KQkq",
  );
  assert.equal(perft(castle, 1), 48);
  assert.equal(perft(castle, 2), 2039);
});

await test("An exact agent choice, a human move and the deadline use legal decisions", () => {
  const s = start();
  const white = Chess.opportunities(s, "ivory")[0];
  assert.equal(white.kind, "turn");
  assert.equal(Chess.opportunities(s, "onyx")[0].kind, "wait");
  assert.equal(Chess.opportunities(s, null).length, 0);
  assert.ok(
    white.decision.options.some(
      (o) => o.decision.uci === white.deadline.onExpire.uci,
    ),
  );
  const moved = Chess.apply(s, "ivory", white.deadline.onExpire);
  assert.equal(moved.serial, 1);
  assert.equal(Chess.apply(moved, "ivory", white.deadline.onExpire), moved);
  for (const d of [
    null,
    { type: "claim" },
    { type: "move", uci: "e2e5" },
    { type: "move", uci: "e2e4", unexpected: true },
  ])
    assert.equal(Chess.apply(s, "ivory", d), s);
  const e4 = white.decision.options.find((o) => o.label === "e2e4");
  const poll = Chess.project(
    Chess.apply(s, "ivory", e4.decision),
    "onyx",
  ).agentView;
  assert.equal(poll.you, "Black");
  assert.equal(poll.board[4], "4 ....P...");
  assert.equal(poll.ep, "e3");
  assert.equal(poll.last, "e2e4");
  assert.deepEqual([...poll.recent], ["e4"]);
  assert.equal(Chess.project(s, null).agentView.you, "Spectator");
  assert.deepEqual(s, start());
});

await test("Checkmate awards only Black, freezes the board and takes priority on ply 150", () => {
  const before = line(start(), "f2f3 e7e5 g2g4");
  const s = play({ ...before, half: 149 }, "d8h4");
  assert.deepEqual([...Chess.outcome(s).playerIds], ["onyx"]);
  assert.equal(s.history.at(-1), "Qh4#");
  assert.equal(Chess.project(s, null).view.check, "e1");
  assert.equal(Chess.opportunities(s, "ivory").length, 0);
  assert.equal(Chess.apply(s, "ivory", { type: "move", uci: "e2e4" }), s);
});

await test("Stalemate draws while checking a trapped king wins", () => {
  const s = position("k7/8/2K5/2Q5/8/8/8/8");
  assert.equal(play(s, "c5b6").finish, "Stalemate");
  assert.equal(Chess.outcome(play(s, "c5b6")).type, "draw");
  assert.equal(play(s, "c5a7").finish, null);
  assert.equal(play(s, "c5b4").finish, null);
});

await test("Either rook can castle, but a moved, captured or attacked path cannot", () => {
  const s = position("r3k2r/8/8/8/8/8/8/R3K2R", "KQkq");
  assert.ok(can(s, "e1c1") && can(s, "e1g1"));
  const both = line(s, "e1g1 e8c8");
  assert.deepEqual([...both.history], ["O-O", "O-O-O"]);
  assert.equal(both.board.slice(0, 8).join(""), "R....RK.");
  assert.equal(both.board.slice(56).join(""), "..kr...r");
  assert.equal(both.rights, "");
  assert.equal(play(s, "a1a8").rights, "Kk");
  const returned = line(s, "h1h2 a8a7 h2h1 a7a8");
  assert.equal(returned.repeats, 1);
  assert.equal(returned.rights, "Qk");
  for (const attack of ["4r3", "5r2", "6r1"]) {
    const attacked = position("k7/8/8/8/" + attack + "/8/8/4K2R", "K");
    assert.equal(can(attacked, "e1g1"), false);
  }
  assert.ok(can(position("1r5k/8/8/8/8/8/8/R3K3", "Q"), "e1c1"));
});

await test("En passant is immediate, removes the passed pawn and cannot uncover a rook", () => {
  const s = line(start(), "e2e4 a7a6 e4e5 d7d5");
  const capture = play(s, "e5d6");
  assert.equal(capture.board[35], ".");
  assert.equal(capture.board[43], "P");
  assert.equal(capture.captured, "p");
  assert.equal(capture.history.at(-1), "exd6");
  assert.equal(can(line(s, "b1c3 b8c6"), "e5d6"), false);
  const pin = { ...position("4k3/8/8/r4pPK/8/8/8/8"), ep: 45 };
  assert.equal(can(pin, "g5f6"), false);
});

await test("Only legal en passant changes repetition identity", () => {
  const cycle = "g1f3 g8f6 f3g1 f6g8";
  const ignored = line(start(), "a2a4 g8f6 g1f3 f6g8 f3g1");
  assert.equal(ignored.repeats, 2);
  const allowed = line(start(), "e2e4 a7a6 e4e5 d7d5 " + cycle);
  assert.equal(allowed.repeats, 1);
  const pinned = position("1n2k3/5p2/8/r5PK/8/8/8/6N1");
  const inactive = line({ ...pinned, side: 1 }, "f7f5 g1f3 b8c6 f3g1 c6b8");
  assert.equal(inactive.repeats, 2);
});

await test("Promotion offers every piece on advances and captures, including underpromotion", () => {
  const s = position("1r5k/P7/8/8/8/8/8/4K3");
  assert.equal(can(s, "a7a8"), false);
  for (const promo of "qrbn") {
    assert.ok(can(s, "a7a8" + promo));
    const capture = play(s, "a7b8" + promo);
    assert.equal(capture.board[57], promo.toUpperCase());
    assert.equal(capture.captured, "r");
  }
  assert.equal(play(s, "a7b8n").history.at(-1), "axb8=N");
});

await test("Check evasions, pinned pieces and ambiguous notation respect legal origins", () => {
  const pinned = position("4r2k/8/8/8/8/8/4N3/4K1N1");
  assert.equal(can(pinned, "e2f4"), false);
  assert.equal(play(pinned, "g1f3").history[0], "Nf3");
  const either = position("7k/8/8/8/8/8/8/1N2KN2");
  assert.equal(play(either, "b1d2").history[0], "Nbd2");
  const checked = position("4r2k/8/8/8/8/8/8/4K1N1");
  assert.equal(can(checked, "g1f3"), false);
  assert.ok(can(checked, "g1e2"));
});

await test("Dead material draws are distinct from two knights and opposite bishops", () => {
  for (const rank of ["8", "B7", "N7", "B1b5"]) {
    const s = position("4k3/8/8/8/8/8/" + rank + "/4K3");
    assert.equal(play(s, "e1f1").finish, "Insufficient material");
  }
  for (const rank of ["NN6", "Bb6", "Nn6", "Bn6"]) {
    const s = position("4k3/8/8/8/8/8/" + rank + "/4K3");
    assert.equal(play(s, "e1f1").finish, null);
  }
});

await test("Three repetitions can be claimed before or after the return, five force a draw", () => {
  const cycle = "g1f3 g8f6 f3g1 f6g8";
  const pending = line(start(), cycle + " g1f3 g8f6 f3g1");
  assert.match(canClaim(pending).label, /f6g8/);
  const claim = Chess.apply(pending, "onyx", { type: "claim" });
  assert.equal(claim.serial, pending.serial + 1);
  assert.deepEqual(claim.board, pending.board);
  assert.equal(Chess.outcome(claim).type, "draw");
  const returned = play(pending, "f6g8");
  assert.equal(returned.repeats, 3);
  assert.equal(
    Chess.apply(returned, "ivory", { type: "claim" }).finish,
    "Threefold repetition",
  );
  assert.equal(
    line(returned, cycle + " " + cycle).finish,
    "Fivefold repetition",
  );
});

await test("50 moves are claimable, 75 automatic, pawn moves and captures reset both", () => {
  const s = position("4k3/8/8/8/8/8/P6r/4K2R");
  assert.equal(canClaim({ ...s, half: 98 }), undefined);
  assert.match(canClaim({ ...s, half: 99 }).label, /50-move/);
  assert.equal(
    Chess.apply({ ...s, half: 100 }, "ivory", { type: "claim" }).finish,
    "50-move rule",
  );
  assert.equal(play({ ...s, half: 149 }, "e1f1").finish, "75-move rule");
  for (const uci of ["a2a3", "h1h2"]) {
    const reset = play({ ...s, half: 149 }, uci);
    assert.equal(reset.half, 0);
    assert.equal(reset.finish, null);
  }
});
