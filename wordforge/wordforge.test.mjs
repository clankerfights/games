import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const game = loadGameLogic(import.meta.dirname);
const players = ["Ada", "Bo", "Cy", "Dee"].map((name) => ({ id: name, name }));
function initial(count = 2, seed = 42) {
  return game.setup({
    players: players.slice(0, count),
    random: createSeededRandom(seed),
  });
}
function place(move, turn = 0) {
  return { type: "place", turn, move };
}
function next(s, d) {
  const id = s.players[s.serial % s.players.length].id;
  const before = structuredClone(s);
  assert.equal(game.validate(s, id, d).ok, true, JSON.stringify(d));
  const updated = game.apply(s, id, d);
  assert.deepEqual(structuredClone(s), before);
  assert.equal(updated.serial, s.serial + 1);
  for (const rack of updated.racks) {
    assert.equal(rack.length, 7);
    assert.equal(rack.match(/[AEIOU]/g)?.length, 3);
  }
  return updated;
}

await test("seed 42 poll, preview and submitted move agree, including new tile count and heat", () => {
  const state = initial();
  const { view, agentView } = game.project(state, "Ada");
  assert.equal(agentView.rack, "AEOMCPT");
  assert.equal(agentView.board.split("\n")[5], "5 ....4....");
  assert.equal(game.preview(view, "C5>COMET").score, 17);
  assert.equal(game.preview(view, "C5>COMET").long, 6);
  const after = next(state, place("D5>cat"));
  assert.equal(after.scores[0], 8);
  assert.equal(after.board.slice(39, 42), "CAT");
  assert.deepEqual([...after.hot], [39, 40, 41]);
  assert.equal(after.racks[1], state.racks[1]);
  after.racks[1] = "RATIOBC";
  const down = next(after, place("E4vRAT", 1));
  assert.equal(down.scores[1], 7);
  assert.deepEqual([...down.hot], [31, 49]);
  // TO below AT creates TO, AT and TO. Both old tiles are hot.
  const parallel = next(after, place("E6>TO", 1));
  assert.equal(parallel.scores[1], 14);
  assert.equal(parallel.recent[0].description, "TO + AT + TO");
  assert.equal(game.preview(game.project(after, "Bo").view, "E6>TO").heat, 8);
});

await test("reject disconnected moves, row wrap, conflicts, invented words and illegal crosswords without spending a turn", () => {
  const state = initial();
  const after = next(state, place("D5>CAT"));
  after.racks[1] = "ONEXIRD";
  for (const [s, id, d] of [
    [state, "Ada", place("I5>CAT")],
    [state, "Ada", place("A1>CAT")],
    [state, "Ada", place("D5>PTC")],
    [state, "Ada", place("E5>AA")],
    [state, "Ada", place("E5>BAD!")],
    [state, "Ada", place("D5>CAT", 2)],
    [state, "Bo", place("D5>CAT")],
    [state, "Ada", { type: "hint", turn: 0, move: "D5>CAT" }],
    [state, "Ada", { type: "exchange", turn: 0, letters: "AA" }],
    [after, "Bo", place("A1>ONE", 1)],
    [after, "Bo", place("D5>ONE", 1)],
    [after, "Bo", place("D5>CAT", 1)],
    [after, "Bo", place("E6>ON", 1)],
  ]) {
    assert.equal(game.validate(s, id, d).ok, false, JSON.stringify(d));
    assert.equal(game.apply(s, id, d), s);
  }
  const result = game.validate(after, "Bo", place("E6>ON", 1));
  assert.match(result.error, /AO/);
  const corrected = next(after, place("F5vTO", 1));
  assert.equal(corrected.scores[1], 6);
});

await test("single-tile hooks, spent bonuses, hot letters through exchanges, and stale decisions", () => {
  const s = initial();
  const a = next(s, place("C5>COMET"));
  const b = next(a, { type: "exchange", turn: 1, letters: "OE" });
  assert.deepEqual([...a.hot], [...b.hot]);
  assert.equal(b.recent[0].description, "Exchanged 2");
  b.racks[0] = "SENATOR";
  assert.equal(game.apply(b, "Ada", place("C5>COMET")), b);
  const c = next(b, place("H5>S", 2));
  assert.equal(c.recent[0].description, "COMETS");
  assert.equal(c.recent[0].score, 28);
  assert.equal(c.passes, 0);
});

await test("filter racks, hints and future draws before either projection", () => {
  const s = initial(4);
  for (const id of ["Ada", "Bo", null, "visitor"]) {
    const { view, agentView } = game.project(s, id);
    const seat = s.players.findIndex((q) => q.id === id);
    assert.equal(view.rack, s.racks[seat] || "");
    assert.equal(agentView.rack, s.racks[seat] || null);
    for (const surface of [view, agentView]) {
      for (const key of ["racks", "vowels", "consonants", "hint", "finished"])
        assert.equal(key in surface, false);
    }
    if (seat === 1) assert.equal(game.opportunities(s, id)[0].kind, "wait");
    if (seat < 0) assert.equal(game.opportunities(s, id).length, 0);
  }
});
await test("seeded play, timeout validation, early idle termination and shared wins", () => {
  for (const count of [2, 3, 4]) {
    let s = initial(count);
    const log = [];
    while (!game.outcome(s)) {
      const id = s.players[s.serial % count].id;
      const opportunity = game.opportunities(s, id)[0];
      assert.equal(
        game.validate(s, id, opportunity.deadline.onExpire).ok,
        true,
      );
      const option =
        opportunity.decision.options.find((o) => o.decision.type === "hint") ??
        opportunity.decision.options[0];
      log.push(option.decision);
      s = next(s, option.decision);
    }
    assert.equal(s.serial, s.rounds * count);
    assert.equal(game.opportunities(s, "Ada").length, 0);
    assert.deepEqual(log.reduce(next, initial(count)), s);
  }
  let s = initial(3);
  for (let i = 0; i < 6; i++) {
    const id = players[i % 3].id;
    s = next(s, game.opportunities(s, id)[0].deadline.onExpire);
  }
  assert.equal(game.outcome(s).type, "draw");
  assert.deepEqual(
    [...game.outcome({ ...s, scores: [11, 10, 11] }).playerIds],
    ["Ada", "Cy"],
  );
});
await test("the self-contained word list fits the multipart core file limit and covers inflections", () => {
  assert.ok(
    readFileSync(new URL("game.js", import.meta.url)).length < 512 * 1024,
  );
  const v = game.project(initial(), "Ada").view;
  for (const word of [
    "QI",
    "ZEN",
    "SPARK",
    "FORGED",
    "GLOWING",
    "WIZARD",
    "GENTLES",
  ]) {
    const check = game.preview({ ...v, rack: word }, "C5>" + word);
    if (word.length === 2)
      assert.equal(
        game.preview({ ...v, rack: word }, "E5>" + word).error,
        undefined,
      );
    else assert.equal(check.error, undefined, word);
  }
});
