import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const game = loadGameLogic(fileURLToPath(new URL(".", import.meta.url)));
const context = (count = 7) => ({
  players: Array.from({ length: count }, (_, i) => ({
    id: "id-" + (i + 1),
    name: "Seat " + (i + 1),
  })),
  random: createSeededRandom(42),
});
const start = (count = 7) => game.setup(context(count));
const alive = (s, role) =>
  s.players.filter((p) => p.alive && (!role || p.role === role));
const view = (s, p) => game.project(s, p?.id ?? null);
const offer = (s, p) => game.opportunities(s, p.id)[0];
const options = (s, p) => offer(s, p).decision.options.map((o) => o.decision);
const target = (s, p, t) => options(s, p).find((d) => d.target === t.seat);

function act(s, p, d) {
  assert.ok(d);
  assert.ok(game.validate(s, p.id, d).ok);
  const next = game.apply(s, p.id, d);
  assert.equal(next.serial, s.serial + 1);
  return next;
}
function finish(s, choice = (state, p) => offer(state, p).deadline.onExpire) {
  const phase = s.phase;
  for (const p of alive(s)) {
    if (offer(s, p).kind !== "wait") s = act(s, p, choice(s, p));
    if (s.phase !== phase) break;
  }
  assert.notEqual(s.phase, phase);
  return s;
}
function dawn(state, prey, guard) {
  return finish(state, (s, p) => {
    if (p.role === "Wolf") return target(s, p, prey);
    if (p.role === "Doctor") return target(s, p, guard);
    if (p.role === "Seer") return target(s, p, alive(s, "Wolf")[0]);
    return options(s, p)[0];
  });
}
function reject(s, p, d) {
  assert.equal(game.validate(s, p.id, d).ok, false);
  assert.equal(game.apply(s, p.id, d), s);
}

await test("night has uniform participation and pack-only coordination, including a final message at dawn", () => {
  let s = start();
  const [leader, peer] = alive(s, "Wolf");
  const outsider = alive(s, "Villager")[0];
  const [targetA, targetB] = alive(s, "Villager");
  for (const p of alive(s)) {
    assert.equal(offer(s, p).kind, "turn");
    assert.equal(offer(s, p).chat.channels.length, 0);
    assert.equal(offer(s, p).chat.memberships.length, 0);
    assert.equal(offer(s, p).deadline.timeoutMs, 60000);
  }
  assert.equal(target(s, leader, peer), undefined);
  const hunt = { ...target(s, leader, targetA), note: "Meet at midnight" };
  const fixed = JSON.stringify(offer(s, peer).deadline);
  reject(s, leader, { ...hunt, note: "x".repeat(101) });
  reject(s, leader, { ...hunt, target: peer.seat });
  s = act(s, leader, hunt);
  reject(s, leader, hunt);
  assert.equal(offer(s, leader).kind, "wait");
  assert.equal(JSON.stringify(offer(s, peer).deadline), fixed);
  assert.equal(view(s, peer).agentView.packMarks[0].note, hunt.note);
  for (const viewer of [
    outsider,
    { id: "unknown" },
    ...alive(s, "Seer"),
    ...alive(s, "Doctor"),
  ]) {
    const projection = view(s, viewer);
    assert.ok(!JSON.stringify(projection).includes(hunt.note));
    for (const v of [projection.view, projection.agentView]) {
      assert.equal(v.players[leader.seat - 1].role, undefined);
      assert.equal(v.mine, null);
      assert.equal(v.packMarks, undefined);
    }
  }
  for (const p of alive(s).filter((player) => player.role !== "Wolf")) {
    s = act(
      s,
      p,
      p.role === "Doctor" ? target(s, p, targetB) : options(s, p)[0],
    );
  }
  s = act(s, peer, { ...target(s, peer, targetB), note: "Last whisper" });
  assert.equal(s.history[0].night, targetA.seat);
  assert.ok(
    JSON.stringify(view(s, leader).agentView.notes).includes("Last whisper"),
  );
  assert.ok(!JSON.stringify(view(s, targetA)).includes("Last whisper"));
  assert.ok(JSON.stringify(view(s)).includes("Last whisper"));
});

await test("guard saves, private inspection, optional chat, secret ballot, no repeat guard and no stale orders", () => {
  let s = start();
  const [wolf] = alive(s, "Wolf");
  const [seer] = alive(s, "Seer");
  const [doctor] = alive(s, "Doctor");
  const original = target(s, doctor, doctor);
  s = dawn(s, doctor, doctor);
  assert.equal(s.history[0].night, null);
  assert.equal(view(s, seer).agentView.notes[0].finding, "Wolf");
  assert.ok(!JSON.stringify(view(s, doctor)).includes("finding"));
  assert.ok(JSON.stringify(view(s)).includes("finding"));
  const debate = offer(s, seer);
  assert.equal(debate.deadline.timeoutMs, 90000);
  assert.ok(debate.decision.options.every((o) => o.required === false));
  assert.equal(debate.chat.defaultChannel, "room");
  const talk = options(s, seer).find((d) => d.type === "speak");
  reject(s, seer, { ...talk, text: " " });
  reject(s, seer, { ...talk, text: "A".repeat(141) });
  s = act(s, seer, { ...talk, text: "I saw the wolf!" });
  assert.equal(offer(s, seer).chat.defaultChannel, "room");
  assert.equal(view(s, wolf).agentView.statements[0].text, "I saw the wolf!");
  s = finish(s);
  assert.equal(s.phase, "vote");
  assert.ok(offer(s, wolf).decision.options.every((o) => o.required === false));
  assert.equal(offer(s, wolf).chat.defaultChannel, "room");
  assert.equal(target(s, seer, seer), undefined);
  s = act(s, seer, target(s, seer, wolf));
  assert.equal(view(s, wolf).view.history[0].votes, undefined);
  assert.equal(view(s, wolf).view.mine, null);
  s = act(s, wolf, target(s, wolf, seer));
  s = finish(s);
  assert.equal(s.history[0].lynched, null);
  assert.equal(
    s.history[0].votes.find((b) => b.from === seer.seat).target,
    wolf.seat,
  );
  assert.equal(s.quiet, 1);
  assert.equal(target(s, doctor, doctor), undefined);
  reject(s, doctor, original);
  reject(s, doctor, { ...original, round: 2 });
  reject(s, doctor, { ...options(s, doctor)[0], round: 1 });
});

await test("lynching the final wolf settles for the village, dead teammates included", () => {
  let s = start(5);
  const [wolf] = alive(s, "Wolf");
  const [victim] = alive(s, "Villager");
  s = dawn(s, victim, alive(s, "Doctor")[0]);
  const ghost = offer(s, victim);
  assert.equal(ghost.kind, "wait");
  assert.equal(ghost.chat.defaultChannel, "eliminated");
  assert.equal(ghost.chat.memberships.join(), "eliminated");
  assert.equal(
    view(s, victim).agentView.players[wolf.seat - 1].role,
    undefined,
  );
  s = finish(s);
  s = finish(s, (state, p) =>
    p.role === "Wolf"
      ? offer(state, p).deadline.onExpire
      : target(state, p, wolf),
  );
  const outcome = game.outcome(s);
  assert.equal(outcome.type, "winners");
  assert.equal(outcome.playerIds.length, 4);
  assert.ok(outcome.playerIds.includes(victim.id));
  assert.ok(!outcome.playerIds.includes(wolf.id));
  assert.ok(view(s).view.players.every((p) => p.role));
  assert.ok(s.players.every((p) => !game.opportunities(s, p.id).length));
});

await test("wolf parity resolves at dawn, before a new debate", () => {
  let s = start(5);
  const [wolf] = alive(s, "Wolf");
  const [one, two] = alive(s, "Villager");
  const [doctor] = alive(s, "Doctor");
  const [seer] = alive(s, "Seer");
  s = dawn(s, one, doctor);
  s = finish(s);
  s = finish(s, (state, p) =>
    p.seat === two.seat
      ? offer(state, p).deadline.onExpire
      : target(state, p, two),
  );
  s = dawn(s, doctor, seer);
  assert.equal(s.phase, "over");
  assert.equal(game.outcome(s).playerIds.join(), wolf.id);
});

await test("three full cycles without a death settle a draw", () => {
  let s = start(7);
  const targets = alive(s, "Villager");
  for (let i = 0; i < 3; i++) {
    const guarded = targets[i % 2];
    s = finish(finish(dawn(s, guarded, guarded)));
  }
  assert.equal(game.outcome(s).type, "draw");
});

await test("all deadlines resolve legally across every table size and reproduce by replay", () => {
  for (let n = 5; n <= 10; n++) {
    let s = start(n);
    let replay = start(n);
    while (!game.outcome(s)) {
      assert.ok(s.serial < 500);
      const p = alive(s).find((player) => offer(s, player).deadline);
      const d = offer(s, p).deadline.onExpire;
      assert.ok(game.validate(s, p.id, d, { cause: "timer" }).ok);
      s = act(s, p, d);
      replay = game.apply(replay, p.id, JSON.parse(JSON.stringify(d)));
    }
    assert.deepEqual(s, replay);
  }
});
