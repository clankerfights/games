import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const game = loadGameLogic(fileURLToPath(new URL(".", import.meta.url)));
function table(n) {
  const players = Array.from({ length: n }, (_, i) => ({
    id: "p" + i,
    name: "Player " + i,
  }));
  return game.setup({
    players,
    random: { ...createSeededRandom(42), integer: () => 0 },
  });
}
function act(s, type, to) {
  const id = s.phase === "recap" ? "__system__" : s.players[s.actor].id;
  const d =
    type === "continue"
      ? { type, hand: s.hand }
      : to === undefined
        ? { type }
        : { type, to };
  assert.ok(
    game.validate(s, id, d).ok,
    JSON.stringify({ actor: id, d, phase: s.phase }),
  );
  const before = JSON.stringify(s);
  const next = game.apply(s, id, d);
  assert.equal(JSON.stringify(s), before);
  assert.equal(next.serial, s.serial + 1);
  return next;
}
function choices(s) {
  return game.opportunities(s, s.players[s.actor].id)[0].decision.options;
}
function stack(s, seat, amount) {
  const p = s.players[seat];
  p.stack = amount - p.paid;
}
function rank(board, hand) {
  const s = table(2);
  s.players[0].hole = hand.split(" ");
  s.board = board.split(" ");
  return game.project(s, "p0").view.players[0].rank;
}

await test("heads up the button posts small, acts first preflop and last thereafter", () => {
  let s = table(2);
  assert.equal(s.actor, s.button);
  assert.equal(s.actor, s.sb);
  s = act(s, "call");
  assert.equal(s.actor, s.bb);
  assert.deepEqual(
    Array.from(choices(s), (o) => o.decision.type),
    ["check", "raise"],
  );
  s = act(s, "check");
  for (const n of [3, 4, 5]) {
    assert.equal(s.board.length, n);
    assert.equal(s.actor, s.bb);
    s = act(act(s, "check"), "check");
  }
  assert.equal(s.phase, "recap");
  const button = s.button;
  s = act(s, "continue");
  assert.notEqual(s.button, button);
  assert.equal(s.actor, s.button);
});

await test("spectators see folded and uncalled cards while other seats see only showdowns", () => {
  const s = table(3);
  for (const id of [null, "visitor", "p0", "p1", "p2"]) {
    const { view, agentView } = game.project(s, id);
    for (const p of s.players) {
      assert.equal(
        view.players[p.seat].cards.length,
        id === null || p.id === id ? 2 : 0,
      );
      assert.equal(
        agentView.seats[p.seat].cards?.length ?? 0,
        id === null || p.id === id ? 2 : 0,
      );
    }
    for (const key of ["decks", "runout", "hole", "seed"])
      assert.ok(!JSON.stringify({ view, agentView }).includes('"' + key + '"'));
  }
  const ended = act(act(s, "fold"), "fold");
  const pub = game.project(ended, null);
  assert.equal(pub.view.board.length, 0);
  assert.ok(pub.view.players.every((p) => p.cards.length === 2));
  assert.ok(pub.agentView.seats.every((p) => p.cards.length === 2));
  assert.equal(pub.view.pot, 20);
  assert.equal(pub.view.payout.returned, 10);
  const next = act(ended, "continue");
  assert.equal(game.project(next, "p0").agentView.previous.shown.length, 0);
  const showdown = act(act(act(s, "fold"), "raise", 1000), "call");
  const shown = game.project(showdown, null);
  assert.deepEqual(
    Array.from(shown.view.players, (p) => p.cards.length),
    [2, 2, 2],
  );
  assert.equal(shown.agentView.seats[0].cards.length, 2);
  assert.equal(
    game.project(showdown, "p1").agentView.seats[0].cards,
    undefined,
  );
  assert.equal(game.project(ended, "p0").view.players[1].cards.length, 0);
  assert.equal(game.project(showdown, "p0").view.players[0].cards.length, 2);
});

await test("invalid totals, wrong seats, stale timers and duplicate actions never move chips", () => {
  const s = table(3);
  const deadline = game.opportunities(s, "p0")[0].deadline;
  assert.equal(deadline.onExpire.type, "fold");
  assert.ok(game.validate(s, "p0", deadline.onExpire).ok);
  for (const d of [
    { type: "raise", to: 39 },
    { type: "raise", to: 40.1 },
    { type: "raise", to: 1001 },
    { type: "raise", to: "50" },
    { type: "raise" },
    { type: "check" },
    { type: "fold", to: 1 },
    null,
  ]) {
    assert.equal(game.validate(s, "p0", d).ok, false);
    assert.equal(game.apply(s, "p0", d), s);
  }
  assert.equal(game.apply(s, "p1", { type: "call" }), s);
  const raised = act(s, "raise", 70);
  assert.equal(choices(raised)[2].schema.fields.to.min, 120);
  assert.equal(game.apply(raised, "p0", { type: "raise", to: 70 }), raised);
  const recap = act(act(raised, "fold"), "fold");
  const timer = game.opportunities(recap, "__system__")[0].deadline;
  assert.equal(game.validate(recap, "p0", timer.onExpire).ok, false);
  assert.equal(
    game.validate(recap, "__system__", { type: "continue", hand: 0 }).ok,
    false,
  );
  assert.equal(game.apply(recap, "__system__", timer.onExpire).hand, 2);
});

await test("short raises preserve the full increment and reopen cumulatively", () => {
  const s = table(4);
  stack(s, 0, 130);
  stack(s, 1, 180);
  let t = act(act(s, "raise", 100), "raise", 130);
  assert.equal(t.increment, 80);
  const closed = act(act(t, "call"), "call");
  assert.equal(closed.actor, 3);
  assert.deepEqual(
    Array.from(choices(closed), (o) => o.decision.type),
    ["fold", "call"],
  );
  t = act(act(t, "raise", 180), "call");
  assert.equal(t.actor, 3);
  assert.equal(choices(t)[2].schema.fields.to.min, 260);
});

await test("all-in tiers pay different winners, refund the excess and conserve the chips", () => {
  const s = table(3);
  stack(s, 0, 300);
  stack(s, 1, 100);
  stack(s, 2, 200);
  s.players[0].hole = ["JS", "JH"];
  s.players[1].hole = ["AS", "AH"];
  s.players[2].hole = ["KS", "KH"];
  s.runout = ["2D", "4C", "6H", "8S", "9D"];
  const t = act(act(act(s, "raise", 300), "call"), "call");
  assert.equal(t.phase, "recap");
  assert.deepEqual(
    Array.from(t.result.pots, (p) => p.amount),
    [300, 200],
  );
  assert.equal(t.result.returned, 100);
  assert.deepEqual(
    Array.from(t.players, (p) => p.stack),
    [100, 300, 200],
  );
  assert.equal(t.board.length, 5);
});

await test("tied players split folded money as one pot before assigning odd chips", () => {
  const s = table(5);
  s.phase = "river";
  s.actor = 0;
  s.target = 50;
  s.board = s.runout = ["AS", "KS", "QS", "JS", "TS"];
  s.players.forEach((p, i) => {
    p.folded = i >= 2;
    p.bet = p.paid = [50, 50, 31, 20, 11][i];
    p.stack = 1000 - p.paid;
    p.actedAt = p.bet;
  });
  s.players[0].actedAt = null;
  const split = act(s, "check");
  assert.equal(split.result.pots.length, 1);
  assert.deepEqual(Array.from(split.result.wins), [81, 81, 0, 0, 0]);
  s.players[4].paid = 10;
  assert.deepEqual(Array.from(act(s, "check").result.wins), [80, 81, 0, 0, 0]);
});

await test("best five handles wheel, broadway, flushes, full house from two trips and all hand classes", () => {
  const cases = [
    ["2S 5H 6H 9C AD", "TS KS", "High card"],
    ["2S 5H 6H 9C AD", "TS AS", "One pair"],
    ["2S 5H 6H 9C AD", "9S AS", "Two pair"],
    ["2S 5H 6H 9C AD", "AH AS", "Three of a kind"],
    ["2S 5H 3H 9C AD", "4H JS", "Straight"],
    ["TS AH JH 9C QD", "KS AS", "Straight"],
    ["2S 5S 3S 9C AD", "7S JS", "Flush"],
    ["2S 2H 3S 3C AD", "3H 2C", "Full house"],
    ["2S 2H 2D 9C AD", "2C JS", "Four of a kind"],
    ["2S 5S 3S 9C AD", "4S AS", "Straight flush"],
    ["AS KS QS JS TS", "2H 5C", "Royal flush"],
  ];
  for (const [board, cards, name] of cases)
    assert.equal(rank(board, cards), name);
  const s = table(2);
  s.runout = ["2S", "3C", "4H", "5D", "KH"];
  s.players[0].hole = ["AD", "QC"];
  s.players[1].hole = ["6D", "JC"];
  assert.equal(act(act(s, "raise", 1000), "call").result.wins[1], 2000);
});

await test("every timeout is valid, chip totals are conserved and the twelfth recap ends the match", () => {
  for (const n of [2, 3, 4, 5, 6]) {
    let s = table(n);
    while (!game.outcome(s)) {
      const id = s.phase === "recap" ? "__system__" : s.players[s.actor].id;
      const timer = game.opportunities(s, id)[0].deadline;
      assert.ok(game.validate(s, id, timer.onExpire).ok);
      s = game.apply(s, id, timer.onExpire);
      assert.ok(s.serial < 200);
      assert.equal(
        s.players.reduce(
          (sum, p) => sum + p.stack + (s.result ? 0 : p.paid),
          0,
        ),
        n * 1000,
      );
    }
    assert.equal(s.hand, 12);
    assert.equal(s.phase, "over");
    assert.equal(game.opportunities(s, "p0").length, 0);
  }
});
