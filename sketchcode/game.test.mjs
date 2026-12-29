import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { GameEngine } from "../scripts/lib/playgent-core.mjs";

const logic = loadGameLogic(fileURLToPath(new URL(".", import.meta.url)));
const clock = "__system__";
function create(count = 3, seed = 42) {
  return new GameEngine(
    logic,
    Array.from({ length: count }, (_, i) => ({
      id: "p" + i,
      name: "Seat " + i,
    })),
    {},
    seed,
  );
}
function choice(engine, id, type, fields) {
  const option = engine.getActions(id).find((o) => o.decision.type === type);
  assert.ok(option, "Available " + type + " for " + id);
  return { ...option.decision, ...fields };
}
function play(engine, id, decision) {
  const before = JSON.stringify(engine.getState());
  assert.equal(logic.validate(engine.getState(), id, decision).ok, true);
  engine.processAction(id, decision);
  assert.notEqual(JSON.stringify(engine.getState()), before);
}
function reject(engine, id, decision) {
  const state = engine.getState();
  assert.equal(logic.validate(state, id, decision).ok, false);
  assert.equal(logic.apply(state, id, decision), state);
}
function expire(engine) {
  play(engine, clock, engine.getTurnConfig(null).onExpire);
}

await test("agent draws and a second seat guesses from its own poll", () => {
  const e = create();
  assert.equal(e.getProjection("p0").agentView.word, "castle");
  assert.equal(e.getOpportunities("p1")[0].kind, "wait");
  const deadline = e.getOpportunities(clock)[0].deadline;
  const ink =
    "box blue 0 100 123 500 350;poly red 0 61 128 160 22 261 128;oval black 0 260 220 340 365;line green 9 40 352 560 352";
  play(e, "p0", choice(e, "p0", "draw", { ink }));
  const view = e.getProjection("p1").agentView;
  assert.equal(view.word, null);
  assert.equal(view.hint, "______");
  assert.equal(view.lastMarks.join(";"), ink);
  assert.equal(view.picture.length, 24);
  assert.match(view.picture.join(""), /R.*B.*#.*G/);
  const d = choice(e, "p1", "guess", { word: "Castle" });
  play(e, "p1", d);
  reject(e, "p1", d);
  assert.equal(e.getProjection("p1").agentView.word, "castle");
  assert.doesNotMatch(JSON.stringify(e.getProjection("p2")), /castle/i);
  assert.equal(e.getProjection(null).agentView.word, "castle");
  assert.deepEqual(e.getOpportunities(clock)[0].deadline, deadline);
  expire(e);
  assert.equal(e.getProjection("p2").agentView.hint, "c_____");
  reject(e, clock, deadline.onExpire);
  reject(e, "p2", e.getTurnConfig(null).onExpire);
  play(e, "p2", choice(e, "p2", "guess", { word: "castle" }));
  assert.equal(e.getState().phase, "reveal");
  assert.deepEqual([...e.getState().scores], [8, 10, 7]);
  expire(e);
  assert.equal(e.getState().artist, 1);
  reject(e, "p0", d);
});

await test("bad input, oversized batches, stale marks and duplicate packets cannot change state", () => {
  const e = create();
  const line = "line red 3 0 0 600 400";
  const valid = choice(e, "p0", "draw", { ink: line });
  for (const ink of [
    null,
    {},
    false,
    "",
    "line",
    " ".repeat(2000),
    "line blue 0 1 2 3 4",
    "oval red 1 1 2 1 4",
    "line red 30 601 0 2 10",
    "line red 5 0 401 6 1",
    "line red 1 -1 0 100 100",
    "line red 49 2 2 3 5",
    "poly black 5 1 2 3 4",
    "box black 0 1 2 3 4 5 6",
    "text black 0 4 3 5 6",
    "line purple 1 0.8 3 5 3",
    line + ";bad",
    Array(13).fill(line).join(";"),
    "line red 1 " + "2 3 ".repeat(49),
  ]) {
    reject(e, "p0", { ...valid, ink });
  }
  reject(e, "p2", valid);
  play(e, "p0", valid);
  reject(e, "p0", valid);
  const guess = choice(e, "p2", "guess", { word: "Tent" });
  for (const word of ["--  ", 4, "", {}, null, "a".repeat(33), "<tag>"])
    reject(e, "p2", { ...guess, word });
  play(e, "p0", choice(e, "p0", "undo"));
  play(e, "p2", guess);
  reject(e, "p2", guess);
  assert.equal(e.getProjection("p0").agentView.players[2].lastGuess, "Tent");
  assert.equal(e.getProjection("p1").agentView.players[2].lastGuess, null);
  for (let i = 0; i < 6; i++)
    play(
      e,
      "p0",
      choice(e, "p0", "draw", { ink: Array(12).fill(line).join(";") }),
    );
  assert.equal(e.getState().ink.length, 72);
  assert.equal(e.getActions("p0").length, 1);
  assert.equal(e.getActions("p0")[0].decision.type, "undo");
  reject(e, "p0", { ...valid, revision: e.getState().revision });
});

await test("two-player win, missed rounds, draws, seat fairness and deterministic replay", () => {
  for (const count of [2, 3, 4, 8]) {
    const e = create(count);
    const artists = [];
    while (!e.getResult()) {
      const s = e.getState();
      if (s.phase === "sketch") {
        artists.push(s.artist);
        if (s.round === 1 && count === 2) {
          play(e, "p0", choice(e, "p0", "draw"));
          play(e, "p1", choice(e, "p1", "guess", { word: "castle" }));
          continue;
        }
      }
      expire(e);
    }
    assert.equal(artists.length, count * (count < 4 ? 2 : 1));
    artists.forEach((a, i) => assert.equal(a, i % count));
    if (count === 2) assert.deepEqual([...e.getResult().playerIds], ["p1"]);
    else assert.equal(e.getResult().type, "draw");
    const replay = create(count);
    for (const { playerId, action } of e.getActionLog())
      play(replay, playerId, action);
    assert.equal(
      JSON.stringify(e.getState()),
      JSON.stringify(replay.getState()),
    );
    assert.equal(e.getOpportunities(clock).length, 0);
  }
});

await test("last exhausted player closes the round immediately", () => {
  const e = create(2);
  play(e, "p0", choice(e, "p0", "draw"));
  for (let i = 0; i < 8; i++) play(e, "p1", choice(e, "p1", "guess"));
  assert.equal(e.getState().phase, "reveal");
  assert.equal(e.getState().scores[1], 0);
  assert.equal(e.getProjection(null).agentView.word, "castle");
});

await test("fresh attempts reject repeated words without burning another try", () => {
  const e = create(2);
  play(e, "p0", choice(e, "p0", "draw"));
  play(e, "p1", choice(e, "p1", "guess", { word: "Hotel" }));
  const repeat = choice(e, "p1", "guess", { word: "ho-TEL" });
  reject(e, "p1", repeat);
  assert.equal(e.getProjection("p1").agentView.remaining, 7);
  play(e, "p1", { ...repeat, word: "castle" });
});

await test("artists, guessers and early solvers have no side chat before the reveal", () => {
  const e = create();
  const check = () => {
    for (const id of ["p0", "p1", "p2"]) {
      const chat = logic.opportunities(e.getState(), id)[0].chat;
      assert.equal(chat.canSend, false);
      assert.equal(chat.channels.length, 0);
      assert.equal(chat.defaultChannel, null);
    }
  };
  check();
  play(e, "p0", choice(e, "p0", "draw"));
  play(e, "p1", choice(e, "p1", "guess", { word: "castle" }));
  check();
  expire(e);
  check();
  play(e, "p2", choice(e, "p2", "guess", { word: "castle" }));
  assert.equal(e.getState().phase, "reveal");
  assert.equal(logic.opportunities(e.getState(), "p0")[0].chat, undefined);
  expire(e);
  check();
});
