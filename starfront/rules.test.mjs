import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const game = loadGameLogic(fileURLToPath(new URL(".", import.meta.url)));
function start(count = 2) {
  const players = Array.from({ length: count }, (_, i) => ({
    id: "p" + i,
    name: "Pilot " + i,
  }));
  return game.setup({ players, random: createSeededRandom(42) });
}
function turn(s) {
  return game.opportunities(s, s.players[s.seat].id)[0];
}
function move(s, type, to, from) {
  const option = turn(s).decision.options.find(
    ({ decision: d }) => d.type === type && d.to === to && d.from === from,
  );
  assert.ok(option, "Expected " + type + " " + from + " → " + to);
  const after = game.apply(s, s.players[s.seat].id, option.decision);
  assert.equal(after.serial, s.serial + 1);
  return after;
}

await test("Sectors have reciprocal lanes, equal supply and hidden future dice", () => {
  for (const size of [2, 3, 4]) {
    const s = start(size);
    assert.equal(s.worlds.length, size === 3 ? 10 : 13);
    for (const w of s.worlds)
      for (const id of w.links) assert.ok(s.worlds[id].links.includes(w.id));
    for (const id of [...s.players.map((p) => p.id), null]) {
      const { view, agentView } = game.project(s, id);
      assert.ok(
        view.players.every(
          (p) => p.supply === 4 && p.ships === 6 && p.worlds === 2,
        ),
      );
      assert.equal(agentView.map.length, s.worlds.length);
      assert.equal(
        JSON.stringify({ view, agentView }).includes('"dice"'),
        false,
      );
    }
    assert.equal(game.opportunities(s, "p1")[0].kind, "wait");
    assert.equal(game.opportunities(s, null).length, 0);
  }
});

await test("Roll comparisons match the displayed chance, including defensive ties and a flank", () => {
  const s = move(start(), "deploy", 0);
  assert.equal(s.worlds[0].ships, 7);
  const offer = turn(s).decision.options.find(
    ({ decision: d }) => d.from === 0 && d.to === 2,
  );
  let wins = 0;
  for (let a = 1; a <= 6; a++) {
    for (let b = 1; b <= 6; b++) {
      s.dice[0] = [a, b];
      const next = move(s, "strike", 2, 0);
      assert.equal(next.battle.mod.attack, 6);
      assert.equal(next.battle.mod.defense, 2);
      assert.equal(next.battle.won, a + 6 > b + 2);
      assert.equal(next.worlds[0].ships, 1);
      assert.equal(next.worlds[2].ships, next.battle.won ? 5 : 1);
      if (next.battle.won) wins++;
    }
  }
  assert.equal(wins, 33);
  assert.match(offer.label, /92% flank/);
});

await test("A captured relay launches the second assault; stale, friendly, distant and off-seat decisions fail", () => {
  const initial = start();
  initial.dice[0] = [6, 1];
  initial.dice[1] = [6, 1];
  const s = move(initial, "deploy", 0);
  const taken = move(s, "strike", 2, 0);
  const replay = { type: "strike", from: 2, to: 12, serial: s.serial };
  assert.equal(game.apply(taken, "p0", replay), taken);
  for (const to of [1, 6, 9]) {
    assert.equal(
      game.apply(taken, "p0", { ...replay, to, serial: taken.serial }),
      taken,
    );
  }
  assert.equal(
    game.apply(taken, "p1", { ...replay, serial: taken.serial }),
    taken,
  );
  const core = move(taken, "strike", 12, 2);
  assert.equal(core.worlds[12].owner, 0);
  assert.equal(core.phase, "fortify");
  const held = move(core, "hold");
  assert.equal(held.players[0].signal, 2);
  assert.equal(held.seat, 1);
});

await test("Rally moves through a single-ship bridge, skips disconnected docks and banks one network bonus", () => {
  const s = start();
  s.phase = "fortify";
  for (const id of [2, 3, 5, 8, 11, 12]) s.worlds[id].owner = 0;
  s.worlds[1].ships = 1;
  s.worlds[12].ships = 1;
  const fortified = move(s, "fortify", 0);
  assert.equal(fortified.worlds[0].ships, 8);
  assert.equal(fortified.worlds[8].ships, 1);
  assert.equal(fortified.worlds[12].ships, 1);
  assert.equal(fortified.players[0].signal, 6);
  s.worlds[12].owner = -1;
  const isolated = move(s, "fortify", 0);
  assert.equal(isolated.worlds[8].ships, 2);
  assert.equal(isolated.worlds[11].ships, 2);
  assert.equal(isolated.worlds[0].ships, 6);
  assert.equal(isolated.players[0].signal, 5);
  s.worlds[3].owner = -1;
  assert.equal(move(s, "hold").players[0].signal, 4);
});

await test("Winning threshold allows the final reply, ignores eliminated seats and breaks ties by worlds", () => {
  const s = start(3);
  s.phase = "fortify";
  s.players[0].signal = 7;
  s.players[1].signal = 8;
  s.players[2].signal = 99;
  s.worlds[2].owner = 0;
  s.worlds[6].owner = -1;
  s.worlds[7].owner = -1;
  const reply = move(s, "hold");
  assert.equal(reply.seat, 1);
  assert.equal(game.outcome(reply), null);
  const result = move(move(move(reply, "deploy", 3), "stand_down"), "hold");
  assert.deepEqual(Array.from(game.outcome(result).playerIds), ["p0"]);
  assert.equal(result.phase, "over");
});

await test("Everyone gets an opening turn even after a loss on the border", () => {
  const s = start(4);
  s.dice[0] = [6, 1];
  const taken = move(move(s, "deploy", 1), "strike", 3, 1);
  assert.equal(taken.worlds[3].owner, 0);
  const knockout = { type: "strike", from: 3, to: 4, serial: taken.serial };
  assert.equal(game.apply(taken, "p0", knockout), taken);
  taken.round = 2;
  assert.equal(game.apply(taken, "p0", knockout).serial, taken.serial + 1);
});

await test("A wiped-out opponent loses immediately despite having more banked signal", () => {
  const s = start();
  s.round = 2;
  s.worlds[6].owner = -1;
  s.worlds[7].owner = -1;
  s.worlds[2].owner = 1;
  s.players[1].signal = 6;
  s.dice[0] = [6, 1];
  const last = move(move(s, "deploy", 1), "strike", 2, 1);
  assert.deepEqual(Array.from(game.outcome(last).playerIds), ["p0"]);
  assert.equal(game.opportunities(last, "p0").length, 0);
});

await test("Every timeout is an offered choice and a passive campaign ends in six rounds", () => {
  let s = start(4);
  for (let i = 0; i < 75 && !game.outcome(s); i++) {
    const { deadline, decision } = turn(s);
    assert.ok(decision.options.some((o) => o.decision === deadline.onExpire));
    s = game.apply(s, s.players[s.seat].id, deadline.onExpire);
  }
  assert.equal(s.round, 6);
  assert.equal(game.outcome(s).playerIds.length, 4);
});
