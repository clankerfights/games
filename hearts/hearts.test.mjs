import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "../scripts/lib/html-test-harness.mjs";
import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const dir = import.meta.dirname;
const game = loadGameLogic(dir);
const players = ["Adelaide", "Bea", "Casey", "Dawn"].map((name, i) => ({
  name,
  id: "p" + i,
}));
const start = () => game.setup({ players, random: createSeededRandom(42) });
const turn = (s, i) => game.opportunities(s, "p" + i)[0];
const choices = (s, i = 0) =>
  Array.from(turn(s, i).decision.options, (o) => o.label);
const play = (s, i, c) => game.apply(s, "p" + i, { type: s.phase, card: c });
function fullExchange(s) {
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) s = play(s, i, choices(s, i)[0]);
    if (i !== 3) assert.equal(turn(s, i).kind, "wait");
  }
  return s;
}
function nextPlay(s) {
  return play(s, s.seat, choices(s, s.seat)[0]);
}

await test("Concurrent passes preserve each other's deadlines and reveal pending cards only to spectators", () => {
  const s = start();
  const first = play(s, 1, choices(s, 1)[0]);
  const alternate = play(s, 1, choices(s, 1)[1]);
  assert.equal(first.serial, 1);
  assert.equal(s.serial, 0);
  assert.equal(turn(s, 0).deadline.id, turn(first, 0).deadline.id);
  assert.notEqual(turn(s, 1).deadline.id, turn(first, 1).deadline.id);
  assert.equal(play(first, 1, first.sent[1][0]), first);
  assert.equal(
    game.validate(first, "p1", turn(s, 1).deadline.onExpire).ok,
    false,
  );
  assert.notDeepEqual(game.project(first, null), game.project(alternate, null));
  for (const viewer of ["p0", "p2", "p3", "other"]) {
    assert.deepEqual(
      game.project(first, viewer),
      game.project(alternate, viewer),
    );
    const { view, agentView } = game.project(first, viewer);
    for (const surface of [view, agentView]) {
      assert.equal("deals" in surface, false);
      assert.equal("hands" in surface, false);
      assert.equal(surface.cards.length, view.me < 0 ? 0 : 13);
      assert.equal(surface.received?.length ?? 0, 0);
      assert.equal(surface.sent?.length ?? 0, 0);
    }
  }
});

await test("Poll-only decisions complete the four pass directions and the next cycle with validated timeouts", () => {
  let s = start();
  for (const offset of [1, 3, 2, 0, 1]) {
    const before = s;
    const number = s.hand;
    assert.equal(s.phase, offset ? "pass" : "play");
    if (offset) {
      s = fullExchange(s);
      for (let i = 0; i < 4; i++) {
        const poll = game.project(s, "p" + i).agentView;
        assert.equal(poll.recipient, (i + offset) % 4);
        assert.deepEqual(
          Array.from(poll.sent),
          Array.from(before.hands[i].slice(0, 3)),
        );
        assert.deepEqual(
          Array.from(poll.received),
          Array.from(before.hands[(i + 4 - offset) % 4].slice(0, 3)),
        );
        assert.ok(poll.received.every((c) => poll.cards.includes(c)));
        assert.ok(poll.sent.every((c) => !poll.cards.includes(c)));
      }
    }
    assert.equal(new Set(s.hands.flat()).size, 52);
    for (let j = 0; j < 52; j++) {
      const actor = players.find(
        (p) => game.opportunities(s, p.id)[0].kind === "turn",
      );
      const poll = game.project(s, actor.id).agentView;
      const opportunity = game.opportunities(s, actor.id)[0];
      const labels = Array.from(opportunity.decision.options, (o) => o.label);
      assert.ok(labels.every((c) => poll.cards.includes(c)));
      if (!j) assert.deepEqual(labels, ["2C"]);
      assert.ok(game.validate(s, actor.id, opportunity.deadline.onExpire).ok);
      s = game.apply(s, actor.id, opportunity.deadline.onExpire);
      assert.equal(s.hand, number + Number(j === 51));
    }
    const result = game.project(s, "p0").agentView;
    assert.equal(result.lastHand.hand, number);
    assert.equal(result.lastTrick.number, 13);
    assert.equal(result.lastTrick.cards.length, 4);
  }
});

await test("Following, voids and forced points respect the opening trick and breaking hearts", () => {
  const s = fullExchange(start());
  s.table = [{ seat: 3, card: "2C" }];
  s.seat = 0;
  s.hands[0] = ["5C", "9D", "QS", "AH"];
  assert.deepEqual(choices(s), ["5C"]);
  assert.equal(play(s, 0, "9D"), s);
  assert.equal(play(s, 1, "5C"), s);
  s.hands[0] = ["9D", "QS", "AH"];
  assert.deepEqual(choices(s), ["9D"]);
  s.hands[0] = ["QS", "AH"];
  assert.deepEqual(choices(s), ["QS", "AH"]);
  assert.equal(play(s, 0, "QS").broken, false);
  assert.equal(play(s, 0, "AH").broken, true);
  s.tricks = [{ hand: 1, number: 1, cards: [], points: 0, winner: 0 }];
  s.table = [];
  assert.deepEqual(choices(s), ["QS"]);
  s.broken = true;
  assert.deepEqual(choices(s), ["QS", "AH"]);
  s.broken = false;
  s.hands[0] = ["3H", "AH"];
  assert.deepEqual(choices(s), ["3H", "AH"]);
});

await test("Only the led suit wins, even against off-suit aces and QS, and that winner leads", () => {
  const s = fullExchange(start());
  s.tricks = [{}];
  s.seat = 0;
  s.table = [
    { seat: 1, card: "4C" },
    { seat: 2, card: "8C" },
    { seat: 3, card: "QS" },
  ];
  s.hands[0] = ["AH"];
  const after = play(s, 0, "AH");
  assert.equal(after.lastTrick.winner, 2);
  assert.equal(after.seat, 2);
  assert.equal(after.taken[2], 14);
  assert.equal(after.lastTrick.points, 14);
  assert.equal(after.broken, true);
  assert.equal(after.lastTrick.cards.length, 4);
});

await test("The moon redirects every point, scoring ends only after the hand and tied low totals share the win", () => {
  let s = fullExchange(start());
  for (let j = 0; j < 51; j++) s = nextPlay(s);
  const lastSeat = s.seat;
  const winner = 0;
  s.hands[lastSeat] = ["3H"];
  s.table = [1, 2, 3].map((n, i) => ({
    seat: (lastSeat + n) % 4,
    card: ["2H", "4H", "5H"][i],
  }));
  if (lastSeat === winner) s.hands[lastSeat] = ["AH"];
  else s.table.find((p) => p.seat === winner).card = "AH";
  s.taken = [22, 0, 0, 0];
  s.score = [35, 9, 74, 40];
  assert.equal(game.outcome(s), null);
  const end = play(s, lastSeat, s.hands[lastSeat][0]);
  assert.equal(end.phase, "over");
  assert.equal(end.ledger[0].moon, 0);
  assert.deepEqual(Array.from(end.score), [35, 35, 100, 66]);
  assert.deepEqual(Array.from(game.outcome(end).playerIds), ["p0", "p1"]);
  assert.equal(game.opportunities(end, "p0").length, 0);
  s.taken = [20, 2, 0, 0];
  s.score = [76, 0, 0, 0];
  const ordinary = play(s, lastSeat, s.hands[lastSeat][0]);
  assert.equal(ordinary.ledger[0].moon, -1);
  assert.deepEqual(Array.from(ordinary.score), [100, 2, 0, 0]);
});

async function openTable(t) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const html = buildTestHtml({
    libraries: JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8"))
      .libraries,
    rawHtml: readFileSync(path.join(dir, "index.html"), "utf8"),
    additionalFiles: {
      "observe.js":
        "window.moves=[];playgent.submitAction=d=>window.moves.push(d);playgent.onActionRejected=cb=>window.reject=cb;",
    },
    usesPixi: false,
    hasPixiLib: false,
  });
  await page.route("https://hearts.test/**", (route) => {
    const file = new URL(route.request().url()).pathname;
    return route.fulfill(
      file === "/"
        ? { contentType: "text/html", body: html }
        : {
            path: path.resolve(
              dir,
              "../scripts/vendor",
              file === "/lib/arcade.js"
                ? "arcade-v1.js"
                : "motion-v12.38.0.min.js",
            ),
          },
    );
  });
  await page.goto("https://hearts.test/");
  async function show(s, i = 0) {
    const id = i === null ? null : "p" + i;
    const { view } = game.project(s, id);
    const options = game.opportunities(s, id)[0]?.decision.options ?? [];
    await page.evaluate(
      ([v, opts, me]) => window["__playgentPush"](v, opts, me, v.players, null),
      [view, options, id],
    );
  }
  const moves = () => page.evaluate(() => window.moves);
  const press = (key) => page.keyboard.press(key);
  const focused = () =>
    page.evaluate(() => document.activeElement.dataset.card);
  return { page, show, moves, press, focused, errors };
}

async function checkLayout(page, width, height) {
  await page.setViewportSize({ width, height });
  const bounds = await page
    .locator(".playfield .play")
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  assert.equal(bounds.length, 3);
  const lowest = bounds.toSorted((a, b) => b.top - a.top)[0];
  const highest = bounds.toSorted((a, b) => a.top - b.top)[0];
  assert.ok(
    highest.bottom <= lowest.top,
    "Opposite cards should not obscure one another",
  );
  assert.deepEqual(
    await page.evaluate(() => window["__playgentCheckLayout"]()),
    [],
  );
}

await test("Keyboard, pointer, rejection, role change, private review and a narrow trick all use the projected choices", async (t) => {
  const { page, show, moves, press, focused, errors } = await openTable(t);
  let s = start();
  await show(s);
  await press("End");
  const last = choices(s).at(-1);
  assert.equal(await focused(), last);
  await show(s);
  assert.equal(await focused(), last);
  await press("Enter");
  await press("Enter");
  s = play(s, 1, choices(s, 1)[0]);
  await show(s);
  assert.equal(await page.locator(".hand button:enabled").count(), 0);
  assert.deepEqual(await moves(), [{ type: "pass", card: last }]);
  await page.evaluate(() => window.reject());
  assert.equal(await focused(), last);
  await press("ArrowRight");
  async function pickNext() {
    const choice = choices(s)[0];
    assert.equal(await focused(), choice);
    await press("Space");
    assert.deepEqual((await moves()).at(-1), { type: "pass", card: choice });
    s = play(s, 0, choice);
    await show(s);
  }
  await pickNext();
  await pickNext();
  await pickNext();
  assert.equal(await page.locator(".hand button").count(), 0);
  await page.locator("#review").click();
  assert.match(await page.locator("dialog").innerText(), /Passed left/);
  await show(s, null);
  assert.equal(await page.locator(".hand .card").count(), 0);
  assert.equal(await page.locator("dialog").innerText(), "");
  s = fullExchange(start());
  for (let i = 0; i < 7; i++) s = nextPlay(s);
  await show(s, s.seat);
  const legal = choices(s, s.seat);
  assert.equal(await page.locator(".hand button").count(), legal.length);
  await page.locator(".hand button").first().click();
  assert.deepEqual((await moves()).at(-1), { type: "play", card: legal[0] });
  await page.evaluate(() => window.reject());
  await press("End");
  await press("Enter");
  assert.deepEqual((await moves()).at(-1), {
    type: "play",
    card: legal.at(-1),
  });
  await show(s, null);
  await checkLayout(page, 320, 560);
  await checkLayout(page, 390, 844);
  await checkLayout(page, 640, 360);
  await checkLayout(page, 1280, 800);
  await page.locator("#rules").click();
  assert.match(await page.locator("dialog").innerText(), /shoot the moon/);
  await press("Escape");
  assert.deepEqual(errors, []);
});
