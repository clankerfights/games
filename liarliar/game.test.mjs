import assert from "node:assert/strict";
import test from "node:test";

import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const game = loadGameLogic(import.meta.dirname);
const players = Array.from({ length: 8 }, (_, i) => ({
  id: "p" + i,
  name: "Seat " + i,
}));
function start(seed) {
  return game.setup({ players, random: createSeededRandom(seed) });
}
function act(s, id, d) {
  assert.ok(game.validate(s, id, d).ok);
  return game.apply(s, id, d);
}

await test("Every deal has five categories and room for a full table of unique fallbacks", () => {
  const seen = new Map();
  for (let seed = 0; seed < 256; seed++) {
    const s = start(seed);
    assert.equal(new Set(s.rounds.map((q) => q.category)).size, 5);
    for (const q of s.rounds) {
      assert.equal(q.question.split("___").length, 2);
      assert.ok(q.style);
      assert.equal(q.order.length, players.length + 2);
      const choices = [q.truth, ...q.decoys].map((x) => x.toLowerCase());
      assert.equal(new Set(choices).size, choices.length);
      assert.ok(choices.length >= players.length + 2);
      assert.ok(choices.every((x) => x.length > 0 && x.length <= 36));
      seen.set(q.question, q.category);
    }
  }
  assert.ok(seen.size >= 48);
  assert.ok(new Set(seen.values()).size >= 8);
});

await test("Shared bluffs credit each writer, keep votes secret, then attribute the whole match", () => {
  let s = start(1337);
  for (let round = 1; round <= 5; round++) {
    for (const [i, p] of players.entries()) {
      const { agentView } = game.project(s, p.id);
      assert.equal(agentView.style, s.rounds[round - 1].style);
      const text = i === 0 ? "Goose jam" : i === 1 ? "goose  JAM" : "Jam " + i;
      s = act(s, p.id, { type: "write", text });
    }
    const shared = s.choices.find((a) => a.authors.length === 2);
    const truth = s.choices.find((a) => a.truth);
    const house = s.choices.find((a) => !a.truth && !a.authors.length);
    for (const [i, p] of players.entries()) {
      for (const id of [null, "p0", p.id]) {
        for (const v of Object.values(game.project(s, id))) {
          assert.equal("recap" in v, false);
          assert.equal("tallies" in v, false);
          assert.ok(v.answers.every((a) => Object.keys(a).length === 2));
        }
      }
      s = act(s, p.id, {
        type: "vote",
        optionId: (i < 2 ? truth : i === 2 ? house : shared).id,
      });
    }
    for (const v of Object.values(game.project(s, "p0"))) {
      assert.equal(v.recap.correct, true);
      assert.equal(v.recap.fooled, 5);
      assert.equal(v.answers.find((a) => a.id === shared.id).voters.length, 5);
    }
    assert.equal(s.gain[0], 1750);
    assert.equal(s.gain[1], 1750);
    assert.equal("recap" in game.project(s, null).view, false);
    if (round < 5)
      for (const p of players) s = act(s, p.id, { type: "ready", round });
  }
  const end = game.project(s, null);
  assert.equal(end.view.tallies[0].fooled, 25);
  assert.equal(end.view.tallies[1].correct, 5);
  assert.equal(end.agentView.standings[1].fooled, 25);
  assert.equal(end.agentView.standings[1].correct, 5);
  assert.deepEqual(Array.from(game.outcome(s).playerIds), ["p0", "p1"]);
});
