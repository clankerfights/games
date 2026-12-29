import assert from "node:assert/strict";
import test from "node:test";

import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const game = loadGameLogic(import.meta.dirname);

function launch(players = 2, seed = 42) {
  return structuredClone(
    game.setup({
      players: Array.from({ length: players }, (_, i) => ({
        name: "Captain " + (i + 1),
        id: "p" + i,
      })),
      random: createSeededRandom(seed),
    }),
  );
}

function choices(s, id = "p0") {
  return (
    game.opportunities(s, id)[0]?.decision.options?.map((o) => o.decision) ?? []
  );
}

function take(s, type, criteria = {}, id = "p0") {
  const d = choices(s, id).find(
    (o) =>
      o.type === type && Object.entries(criteria).every(([k, v]) => o[k] === v),
  );
  assert.ok(d, "Expected a " + type + " decision for " + id);
  assert.equal(game.validate(s, id, d).ok, true);
  const before = structuredClone(s);
  const next = structuredClone(game.apply(s, id, d));
  assert.equal(next.serial, s.serial + 1);
  assert.deepEqual(s, before);
  return next;
}

await test("A link reserves its island, harvests once and opens an outpost. Only a port earns the Exchange discount.", () => {
  const s = launch();
  const home = s.tiles.find((t) => t.owner === 0);
  const tile = s.tiles.find(
    (_, j) => home.near.includes(j) && s.tiles[9].near.includes(j),
  );
  const target = { island: tile.id };
  const linked = take(s, "link", target);
  const expected = [...s.stock[0]];
  expected[0]--;
  expected[["wood", "fish", "opal"].indexOf(tile.good)]++;
  assert.deepEqual(linked.stock[0], expected);
  assert.equal(linked.tiles.find((t) => t.id === tile.id).parent, home.id);
  assert.equal(game.project(linked, "p0").view.rate, 2);
  const built = take(linked, "build", target);
  assert.equal(game.project(built, "p0").view.rate, 1);
  assert.equal(game.project(built, "p0").view.scores[0], 4);
  assert.equal(
    choices(built, "p1").some((o) => o.island === tile.id),
    false,
  );
});

await test("Two adjacent beacons collect from a rival island just once per die, including on doubles.", () => {
  const s = launch();
  for (const tile of s.tiles) {
    if (tile.good) Object.assign(tile, { level: "sea", owner: -1 });
  }
  const rival = s.tiles[4];
  Object.assign(rival, { owner: 1, level: "outpost" });
  for (const j of [0, 1])
    Object.assign(s.tiles[j], { owner: 0, level: "beacon" });
  s.tides[1] = [rival.die, rival.die];
  s.seat = 1;
  s.steps = 1;
  s.turn = 1;
  const next = take(s, "gather", {}, "p1");
  const good = ["wood", "fish", "opal"].indexOf(rival.good);
  assert.equal(next.receipts[0][good], 2);
  assert.equal(next.receipts[1][good], 2);
  assert.equal(next.round, 2);
  assert.equal(next.seat, 1);
});

await test("The two parties and spectators see a pending offer. The accept swaps goods and preserves both actions.", () => {
  const s = launch(4);
  const giving = take(s, "barter", { give: "wood" });
  const request = take(giving, "ask", { seat: 3, want: "opal" });
  assert.equal(game.project(request, null).agentView.offer.want, "opal");
  assert.equal(game.project(request, null).view.offer.give, "wood");
  for (const viewer of ["p1", "p3"]) {
    const projection = game.project(request, viewer);
    assert.equal(projection.view.offer, null);
    assert.equal(projection.agentView.offer, null);
    assert.equal(projection.view.give, null);
    assert.equal(projection.agentView.giving, null);
    assert.equal(projection.view.tides, undefined);
    assert.equal(projection.view.stock.length, 3);
    const changed = structuredClone(request);
    changed.offer.want = "fish";
    changed.give = "fish";
    changed.offer.give = "fish";
    assert.deepEqual(game.project(changed, viewer), projection);
  }
  assert.equal(game.project(request, "p2").agentView.offer.want, "opal");
  assert.equal(game.opportunities(request, "p0")[0].kind, "wait");
  const next = take(request, "accept", {}, "p2");
  assert.equal(next.stock[0][0], s.stock[0][0] - 1);
  assert.equal(next.stock[2][0], s.stock[2][0] + 1);
  assert.equal(next.stock[0][2], s.stock[0][2] + 1);
  assert.equal(next.stock[2][2], s.stock[2][2] - 1);
  assert.equal(next.steps, 2);
  assert.equal(
    choices(next).some((o) => o.type === "barter"),
    false,
  );
});

await test("Refusal and cancellation expire safely. An unpayable offer cannot be accepted.", () => {
  const s = launch();
  s.stock[1][1] = 0;
  const market = take(s, "barter", { give: "opal" });
  const request = take(market, "ask", { seat: 2, want: "fish" });
  for (const [state, actor] of [
    [market, "p0"],
    [request, "p1"],
  ]) {
    const d = game.opportunities(state, actor)[0].deadline.onExpire;
    assert.equal(game.validate(state, actor, d).ok, true);
    const after = game.apply(state, actor, d);
    assert.deepEqual(structuredClone(after.stock), s.stock);
    assert.equal(after.phase, "sail");
    assert.equal(after.traded, true);
  }
  const forged = { type: "accept", step: request.serial };
  assert.equal(game.validate(request, "p1", forged).ok, false);
  assert.equal(game.apply(request, "p1", forged), request);
});

await test("Affordable choices, exact serials, agent chart targets and order progression agree.", () => {
  const s = launch();
  const d = choices(s).find((o) => o.type === "ship");
  const shipped = take(s, "ship");
  const p = game.project(shipped, "p0");
  assert.equal(p.agentView.order, game.project(s, "p0").agentView.next);
  assert.equal(p.agentView.seats[0].stars, 5);
  assert.equal(game.apply(shipped, "p0", d), shipped);
  assert.equal(game.apply(s, "p1", d), s);
  assert.equal(game.apply(s, "p0", { ...d, extra: 1 }), s);
  for (const o of choices(s).filter((option) => option.type === "link")) {
    assert.ok(
      p.agentView.chart
        .join(" ")
        .split(" ")
        .some((key) => key.startsWith(o.island)),
    );
  }
  s.stock[0] = [0, 0, 0];
  assert.equal(choices(s).length, 3);
  assert.ok(choices(s).every((o) => o.type === "gather"));
});

await test("The trigger does not end the round early, and tied captains share the win.", () => {
  let s = launch();
  s.shipments = [4, 4];
  s = take(s, "ship");
  assert.equal(game.outcome(s), null);
  s = take(s, "gather");
  s.stock[1] = [5, 5, 5];
  s = take(s, "ship", {}, "p1");
  assert.equal(game.outcome(s), null);
  s = take(s, "gather", {}, "p1");
  assert.deepEqual([...game.outcome(s).playerIds], ["p0", "p1"]);
  assert.equal(game.opportunities(s, "p1").length, 0);
});

await test("The full timeout path is replayable, with two actions per seat in each of twelve rounds.", () => {
  let state = launch(4, 1337);
  let replay = launch(4, 1337);
  const steps = [0, 0, 0, 0];
  for (let i = 0; i < 96; i++) {
    const id = "p" + state.seat;
    steps[state.seat]++;
    const op = game.opportunities(state, id)[0];
    assert.ok(op.decision.options.length <= 24);
    assert.equal(game.validate(state, id, op.deadline.onExpire).ok, true);
    state = game.apply(state, id, op.deadline.onExpire);
    replay = game.apply(replay, id, structuredClone(op.deadline.onExpire));
  }
  assert.deepEqual(steps, [24, 24, 24, 24]);
  assert.equal(state.round, 12);
  assert.deepEqual(game.outcome(state), game.outcome(replay));
  assert.deepEqual(state, replay);
  assert.equal(game.outcome(state).playerIds.length, 4);
});
