import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const game = loadGameLogic(fileURLToPath(new URL(".", import.meta.url)));
const players = ["Ada", "Billie", "Cleo", "Darcy"].map((name) => ({
  id: name,
  name,
}));
const start = (count = 2) =>
  game.setup({
    players: players.slice(0, count),
    random: createSeededRandom(42),
  });
function actions(s, id = "Ada") {
  return game.opportunities(s, id)[0].decision.options;
}
function bank(s, row, id = "Ada") {
  const decision = actions(s, id).find((o) => o.decision.row === row).decision;
  assert.equal(game.validate(s, id, decision).ok, true);
  return game.apply(s, id, decision);
}

await test("all row payouts, disjoint pairs, overlapping combinations and early bonuses", () => {
  const s = start();
  for (const [dice, roll, expected] of [
    [[1, 1, 6, 6, 1], 3, [18, 12, 24, 13, 0, 0, 34, 0]],
    [[1, 6, 6, 6, 6], 2, [9, 27, 15, 31, 0, 0, 0, 41]],
    [[2, 3, 6, 5, 4], 1, [15, 21, 30, 0, 0, 46, 0, 0]],
    [[1, 2, 3, 4, 4], 3, [15, 8, 12, 0, 0, 28, 0, 0]],
    [[5, 5, 5, 5, 5], 1, [0, 31, 0, 31, 32, 0, 0, 66]],
    [[2, 2, 2, 4, 6], 2, [18, 13, 0, 19, 29, 0, 0, 0]],
  ]) {
    const state = { ...s, dice, roll };
    const { view } = game.project(state, "Ada");
    assert.deepEqual([...view.payouts], expected);
    for (const [i, row] of view.rows.entries()) {
      assert.equal(actions(state)[i].label, row.name + " +" + expected[i]);
      assert.equal(
        bank(state, row.name).players[0].scores[row.name],
        expected[i],
      );
    }
  }
});

await test("every legal set of holds rerolls precisely the other positions", () => {
  const s = start();
  const original = JSON.stringify(s);
  const template = actions(s).at(-1).decision;
  for (let mask = 0; mask < 31; mask++) {
    const digits = [1, 2, 3, 4, 5].filter((i) => mask & (1 << (i - 1)));
    const reroll = { ...template, hold: Number(digits.join("")) };
    const next = game.apply(s, "Ada", reroll);
    assert.deepEqual([...next.held], digits);
    assert.deepEqual(
      [...next.dice],
      [...s.dice].map((value, i) =>
        digits.includes(i + 1) ? value : s.throws[1][i],
      ),
    );
    assert.equal(game.apply(next, "Ada", reroll), next);
    const last = game.apply(next, "Ada", { ...reroll, serial: 1, hold: 0 });
    assert.deepEqual([...last.dice], [...s.throws[2]]);
    assert.equal(
      actions(last).some((o) => o.decision.type === "reroll"),
      false,
    );
    assert.equal(game.apply(last, "Ada", { ...reroll, serial: 2 }), last);
    assert.deepEqual([...bank(last, "Crown").dice], [...bank(s, "Crown").dice]);
  }
  assert.equal(JSON.stringify(s), original);
});

await test("invalid, stale and out-of-turn decisions leave the turn intact", () => {
  const s = start();
  const reroll = actions(s).at(-1).decision;
  for (const hold of [null, "1", 11, 16, 1.3, 10, -4, 12345, { toString: 0 }]) {
    const d = { ...reroll, hold };
    assert.equal(game.validate(s, "Ada", d).ok, false);
    assert.equal(game.apply(s, "Ada", d), s);
  }
  assert.equal(game.apply(s, "Billie", reroll), s);
  assert.equal(game.apply(s, "Ada", { ...reroll, extra: true }), s);
  assert.equal(game.opportunities(s, "Billie")[0].kind, "wait");
  assert.equal(game.opportunities(s, null).length, 0);
  for (const id of ["Ada", "Billie", null]) {
    const other = { ...s, throws: [[0], [99]] };
    assert.deepEqual(game.project(s, id), game.project(other, id));
  }
  const next = bank(bank(s, "Crown"), "Crown", "Billie");
  assert.equal(next.players[0].scores.Crown, 0);
  assert.equal(
    actions(next).some((o) => o.decision.row === "Crown"),
    false,
  );
  const repeat = { type: "bank", serial: next.serial, row: "Crown" };
  assert.equal(game.apply(next, "Ada", repeat), next);
});

await test("deadlines bank the largest score, rotate the turn, and finish eight rounds", () => {
  let s = start(4);
  for (let turn = 0; turn < 32; turn++) {
    const id = players[turn % 4].id;
    const { deadline } = game.opportunities(s, id)[0];
    const values = actions(s, id)
      .filter((o) => o.decision.type === "bank")
      .map((o) => Number(o.label.split("+")[1]));
    assert.equal(game.validate(s, id, deadline.onExpire).ok, true);
    s = game.apply(s, id, deadline.onExpire);
    assert.equal(s.last.points, Math.max(...values));
    assert.equal(game.apply(s, id, deadline.onExpire), s);
    if (turn < 31) assert.equal(game.outcome(s), null);
  }
  assert.equal(s.phase, "over");
  assert.equal(game.opportunities(s, "Ada").length, 0);
  assert.equal(
    s.players.every((p) => Object.keys(p.scores).length === 8),
    true,
  );
  function result(totals) {
    return game.outcome({
      ...s,
      players: players.map((p, i) => ({ id: p.id, total: totals[i] })),
    });
  }
  assert.equal(result([20, 20, 20, 20]).type, "draw");
  assert.deepEqual([...result([20, 19, 20, 15]).playerIds], ["Ada", "Cleo"]);
  assert.deepEqual([...result([9, 14, 25, 50]).playerIds], ["Darcy"]);
});
