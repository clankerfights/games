import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { GameEngine } from "../scripts/lib/playgent-core.mjs";

const game = loadGameLogic(fileURLToPath(new URL(".", import.meta.url)));
function create(count = 3, seed = 42) {
  return new GameEngine(
    game,
    Array.from({ length: count }, (_, i) => ({
      id: "d" + i,
      name: "Detective " + i,
    })),
    {},
    seed,
  );
}
function play(e, i, d) {
  const id = "d" + i;
  const action = d ?? e.getTurnConfig(id).onExpire;
  assert.equal(game.validate(e.getState(), id, action).ok, true);
  e.processAction(id, action);
}
function reject(e, i, d) {
  const state = e.getState();
  assert.equal(game.validate(state, "d" + i, d).ok, false);
  assert.equal(game.apply(state, "d" + i, d), state);
}
function order(e, i, type, fields) {
  const option = e.getActions("d" + i).find((o) => o.decision.type === type);
  assert.ok(option);
  return { ...option.decision, ...fields };
}
function publicState(e, id) {
  return JSON.parse(JSON.stringify(e.getProjection(id)));
}

await test("A poll-only detective can leave a fully ruled-out end of the train", () => {
  const e = create(2);
  for (let round = 1; round <= 4; round++) {
    play(e, 0);
    play(e, 1);
  }
  const poll = e.getProjection("d0").agentView;
  const ruledOut = new Set(poll.hand.concat(poll.shown));
  assert.equal(poll.seats[0].car, "Mail");
  const suggestion = e.getActions("d0")[0];
  assert.ok(
    suggestion.schema.fields.car.values.every((car) => ruledOut.has(car)),
  );
  assert.equal(suggestion.decision.car, "Diner");
  play(e, 0, suggestion.decision);
  play(e, 1);
  const next = e.getActions("d0")[0];
  assert.equal(ruledOut.has(next.decision.car), false);
  assert.equal(next.schema.fields.car.values.length, 5);
});

await test("A sealed theory cannot be read by opponents before the bell or reset another detective's deadline", () => {
  const a = create(),
    b = create();
  const clock = a.getTurnConfig("d1");
  const d = order(a, 0, "investigate", { car: "Mail" });
  play(a, 0, d);
  play(b, 0, { ...d, car: "Salon", suspect: "Niko" });
  assert.deepEqual(a.getTurnConfig("d1"), clock);
  assert.notDeepEqual(publicState(a, null), publicState(b, null));
  for (const id of ["d1", "d2", "outsider"])
    assert.deepEqual(publicState(a, id), publicState(b, id));
  assert.equal(a.getOpportunities("d0")[0].kind, "wait");
  assert.equal(a.getView("d0").myOrder.car, "Mail");
  reject(a, 0, d);
  play(a, 1);
  play(a, 2);
  reject(a, 0, d);
  reject(a, 0, { ...d, round: 2, car: "Vault" });
  reject(a, 0, { ...d, round: 2, tool: 7 });
  reject(a, 0, { ...d, round: 2, forged: true });
  assert.deepEqual(
    [...a.getActions("d0")[0].schema.fields.car.values],
    ["Mail", "Salon", "Diner"],
  );
});

await test("The investigator and spectators see the evidence and searchlight count.", () => {
  const e = create(4);
  const { agentView: poll } = e.getProjection("d0");
  const d = order(e, 0, "investigate", {
    car: poll.lit,
    suspect: "Vale",
    tool: "Lens",
  });
  play(e, 0, d);
  for (let i = 1; i < 4; i++) play(e, i);
  const s = e.getState();
  const row = e.getView("d0").reports[0];
  const fields = ["suspect", "tool", "car"];
  const first = s.hands.findIndex(
    (hand, k) => k > 0 && fields.some((key) => hand.includes(d[key])),
  );
  assert.ok(first > 0);
  assert.equal(row.responder, first);
  assert.ok(s.hands[first].includes(row.shown));
  assert.equal(
    row.matches,
    fields.filter((key) => s.solution[key] === d[key]).length,
  );
  const myPoll = e.getProjection("d0").agentView;
  assert.ok(myPoll.reports[0].includes("shown=" + row.shown));
  assert.ok(myPoll.reports[0].includes("correct=" + row.matches));
  assert.deepEqual(e.getView(null).reports[0], row);
  assert.equal(e.getProjection(null).agentView.reports[0], myPoll.reports[0]);
  for (const id of ["d1", "d2", "d3", "outsider"]) {
    const { view, agentView } = e.getProjection(id);
    assert.equal(view.reports[0].responder, first);
    assert.equal("shown" in view.reports[0], false);
    assert.equal("matches" in view.reports[0], false);
    assert.doesNotMatch(agentView.reports[0], /shown=|correct=/);
    assert.equal(view.solution, null);
    if (view.me === -1) assert.equal(view.hand.length + view.shown.length, 0);
  }
});

await test("Repeated tests prefer fresh evidence. A theory with all missing cards gets no response.", () => {
  const e = create(2);
  const first = e.getView("d0");
  const names = [first.suspects, first.tools, first.cars].map(
    (group) =>
      group.find((item) => e.getState().hands[1].includes(item)) ?? group[0],
  );
  const [suspect, tool, car] = names;
  for (let i = 0; i < 2; i++) {
    play(e, 0, order(e, 0, "investigate", { suspect, tool, car }));
    play(e, 1);
  }
  assert.equal(new Set(e.getView("d0").shown).size, 2);
  const f = create(3);
  play(f, 0, order(f, 0, "investigate", f.getState().solution));
  play(f, 1);
  play(f, 2);
  assert.equal(f.getView("d0").reports[0].responder, null);
  assert.equal(f.getResult(), null);
});

await test("Simultaneous correct accusations share the win in either submission order", () => {
  const playthrough = (orderOfSeats) => {
    const e = create(3);
    for (const i of orderOfSeats) play(e, i);
    for (const i of orderOfSeats)
      play(
        e,
        i,
        i === 1 ? undefined : order(e, i, "accuse", e.getState().solution),
      );
    assert.deepEqual([...e.getResult().playerIds], ["d0", "d2"]);
    assert.equal(e.getView(null).solution.car, "Vault");
    assert.equal(e.getActions("d0").length, 0);
    return JSON.stringify(e.getState());
  };
  assert.equal(playthrough([0, 1, 2]), playthrough([2, 1, 0]));
});

await test("A wrong accusation locks early filing only. At dawn all must accuse and a cold case draws.", () => {
  for (const count of [2, 3, 4]) {
    const e = create(count, 1337);
    const miss = { suspect: "Niko" };
    assert.notEqual(e.getState().solution.suspect, miss.suspect);
    for (let round = 1; round <= 8; round++) {
      for (let i = 0; i < count; i++) {
        if (round === 2 || round === 8) play(e, i, order(e, i, "accuse", miss));
        else {
          assert.equal(e.getActions("d" + i).length, 1);
          play(e, i);
        }
      }
    }
    assert.equal(e.getResult().type, "draw");
    assert.equal(e.getState().serial, 8 * count);
  }
});
