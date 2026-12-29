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
const players = ["Alice", "Bruno", "Cassandra", "Dewey"].map((name, index) => ({
  id: "p" + index,
  name,
}));
const start = () => game.setup({ players, random: createSeededRandom(42) });
const offered = (s, id) => game.opportunities(s, id)[0];
const labels = (s, id) =>
  Array.from(offered(s, id).decision.options, (o) => o.label);
const bid = (tricks) => ({ type: "bid", tricks });
const play = (card) => ({ type: "play", card });
const select = (s, choice) => game.apply(s, players[s.seat].id, choice);
const open = () => [3, 2, 0, 4].reduce((s, n) => select(s, bid(n)), start());

await test("One bidder at a time. Only spectators see every hand, including in polls", () => {
  const s = start();
  assert.equal(new Set(s.hands.flat()).size, 52);
  assert.equal(
    s.hands.every((h) => h.length === 13),
    true,
  );
  assert.equal(offered(s, "p1").kind, "wait");
  assert.equal(labels(s, "p0").length, 14);
  assert.equal(offered(s, "p0").deadline.onExpire.tricks, 3);
  assert.equal(game.apply(s, "p1", bid(3)), s);
  for (const wrong of [
    bid(14),
    bid(-1),
    bid("3"),
    bid(1.1),
    { ...bid(3), extra: 5 },
    play(s.hands[0][0]),
  ]) {
    assert.equal(select(s, wrong), s);
  }
  const next = select(s, bid(0));
  assert.equal(game.apply(next, "p0", bid(0)), next);
  assert.equal(
    game.project(next, null).agentView.spectator.rows[1][1],
    next.hands[1].join(" "),
  );
  assert.equal("deals" in game.project(next, null).view, false);
  for (const id of ["p0", "unknown"]) {
    const projection = game.project(next, id);
    const other = structuredClone(next);
    other.deals.reverse();
    [other.hands[1], other.hands[2]] = [other.hands[2], other.hands[1]];
    if (id !== "p0") other.hands[0] = other.hands[3];
    assert.equal(
      JSON.stringify(game.project(other, id)),
      JSON.stringify(projection),
    );
    for (const v of [projection.view, projection.agentView]) {
      assert.equal(v.bids[0], 0);
      assert.equal(v.cards.length, id === "p0" ? 13 : 0);
      assert.equal("hands" in v, false);
      assert.equal("deals" in v, false);
    }
  }
});

await test("Follow suit, break trump, compare two trumps and lead from the winner", () => {
  let s = open();
  s.hands = [
    ["AS", "AH"],
    ["2H", "KS"],
    ["2S", "AC"],
    ["QS", "AD"],
  ];
  assert.deepEqual(labels(s, "p0"), ["AH"]);
  assert.equal(select(s, play("AS")), s);
  s = select(s, play("AH"));
  assert.equal(select(s, play("KS")), s);
  assert.deepEqual(labels(s, "p1"), ["2H"]);
  assert.equal(offered(s, "p1").deadline.onExpire.card, "2H");
  s = select(s, play("2H"));
  assert.deepEqual(labels(s, "p2"), ["2S", "AC"]);
  assert.equal(
    game.project(select(s, play("AC")), "p3").agentView.high.card,
    "AH",
  );
  s = select(s, play("2S"));
  const poll = game.project(s, "p3").agentView;
  assert.equal(poll.high.card, "2S");
  assert.equal(poll.leadSuit, "H");
  assert.equal(poll.broken, true);
  s = select(s, play("QS"));
  assert.equal(s.seat, 3);
  assert.equal(s.tricks[3], 1);
  assert.equal(game.project(s, "p1").agentView.Jade.tricks, 1);
  assert.deepEqual(Array.from(game.project(s, "p1").agentView.history[0]), [
    0,
    "AH",
    "2H",
    "2S",
    "QS",
    3,
  ]);
  s.hands[3] = ["AD", "9S"];
  assert.deepEqual(labels(s, "p3"), ["AD", "9S"]);
  const only = open();
  only.hands[0] = ["3S", "TC", "7S"].filter((c) => c.endsWith("S"));
  assert.deepEqual(labels(only, "p0"), ["3S", "7S"]);
  assert.equal(select(only, play("3S")).broken, true);
});

// Start one card before the last trick goes to seat zero.
function finish({
  bids = [3, 3, 2, 4],
  tricks = [3, 3, 3, 3],
  bags = [0, 0],
  score = [0, 0],
  hand = 1,
} = {}) {
  const s = open();
  Object.assign(s, {
    bids,
    tricks,
    bags,
    score,
    hand,
    seat: 3,
    hands: [[], [], [], ["4C"]],
    table: [
      { seat: 0, card: "AC" },
      { seat: 1, card: "3C" },
      { seat: 2, card: "TC" },
    ],
    history: Array.from({ length: 12 }, () => ({ cards: [], winner: 0 })),
  });
  const before = JSON.stringify(s);
  const next = select(s, play("4C"));
  assert.equal(JSON.stringify(s), before);
  return next;
}

await test("Scoring handles made and set contracts, bag carry, both nil outcomes and new dealer", () => {
  const made = finish({ bags: [9, 4] });
  assert.deepEqual(Array.from(made.score), [-48, -70]);
  assert.deepEqual(Array.from(made.bags), [1, 4]);
  assert.equal(made.hand, 2);
  assert.equal(made.dealer, 0);
  assert.equal(made.seat, 1);
  assert.equal(made.broken, false);
  assert.equal(made.history.length, 0);
  assert.deepEqual(Array.from(made.bids), [null, null, null, null]);
  assert.equal(made.lastHand.results[0].penalty, -100);
  const nil = finish({ bids: [5, 0, 0, 6], tricks: [6, 1, 0, 5] });
  assert.deepEqual(Array.from(nil.score), [152, -40]);
  assert.equal(nil.lastHand.results[0].nil, 100);
  assert.equal(nil.lastHand.results[1].nil, -100);
  const double = finish({
    bids: [0, 0, 0, 0],
    tricks: [6, 0, 6, 0],
    bags: [9, 0],
  });
  assert.deepEqual(Array.from(double.score), [-387, 200]);
  assert.deepEqual(Array.from(double.bags), [2, 0]);
});

await test("Match settlement pays both partners, continues ties and terminates at the hand cap", () => {
  const win = finish({ score: [448, 10] });
  assert.equal(win.phase, "over");
  assert.deepEqual(Array.from(game.outcome(win).playerIds), ["p0", "p2"]);
  assert.equal(game.opportunities(win, "p0").length, 0);
  assert.equal(select(win, bid(3)), win);
  const loss = finish({ score: [-160, 50], bids: [6, 3, 2, 3] });
  assert.deepEqual(Array.from(game.outcome(loss).playerIds), ["p1", "p3"]);
  const tie = { score: [448, 440], bids: [3, 3, 2, 3] };
  assert.equal(finish(tie).phase, "bid");
  assert.equal(game.outcome(finish({ ...tie, hand: 20 })).type, "draw");
  assert.deepEqual(Array.from(game.outcome(finish({ hand: 20 })).playerIds), [
    "p0",
    "p2",
  ]);
});

await test("Choice labels and poll alone drive a hand. Every deadline submits one legal option", () => {
  let s = start();
  for (let i = 0; i < 56; i++) {
    const turns = players.filter((p) => offered(s, p.id).kind === "turn");
    assert.equal(turns.length, 1);
    const { id } = turns[0];
    const poll = game.project(s, id).agentView;
    assert.equal(poll.partner, (poll.me + 2) % 4);
    const op = offered(s, id);
    const opts = op.decision.options;
    assert.ok(
      opts.some(
        (o) =>
          JSON.stringify(o.decision) === JSON.stringify(op.deadline.onExpire),
      ),
    );
    const label =
      poll.phase === "bid"
        ? "3 tricks"
        : poll.cards.find((c) => labels(s, id).includes(c));
    const decision = opts.find((o) => o.label === label).decision;
    const next = game.apply(s, id, decision);
    assert.equal(next.serial, i + 1);
    assert.equal(
      JSON.stringify(game.apply(s, id, op.deadline.onExpire)),
      JSON.stringify(next),
    );
    s = next;
  }
  assert.equal(s.hand, 2);
  assert.equal(game.project(s, "p1").agentView.lastHand.lastTrick.length, 6);
});

async function table(t) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 360, height: 640 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  const libraries = JSON.parse(
    readFileSync(path.join(dir, "manifest.json"), "utf8"),
  ).libraries;
  const html = buildTestHtml({
    libraries,
    rawHtml: readFileSync(path.join(dir, "index.html"), "utf8"),
    additionalFiles: {
      "observe.js": `
      window.moves = [];
      playgent.submitAction = d => window.moves.push(d);
      playgent.onActionRejected = handler => window.rejectMove = handler;
    `,
    },
  });
  const files = {
    "/lib/arcade.js": "arcade-v1.js",
    "/lib/motion.js": "motion-v12.38.0.min.js",
  };
  await page.route("https://spades.test/**", (route) => {
    const file = files[new URL(route.request().url()).pathname];
    return route.fulfill(
      file
        ? { path: path.join(dir, "../scripts/vendor", file) }
        : { contentType: "text/html", body: html },
    );
  });
  await page.goto("https://spades.test/");
  const show = async (s, id = "p0") => {
    const { view } = game.project(s, id);
    const options = offered(s, id)?.decision.options ?? [];
    await page.evaluate(
      ([v, opts, player]) =>
        window["__playgentPush"](v, opts, player, v.players, null),
      [view, options, id],
    );
  };
  return { page, show };
}

await test("Keyboard and pointer choose the same bids and cards. Rejection, refresh and seat change recover safely", async (t) => {
  const { page, show } = await table(t);
  const press = (key) => page.keyboard.press(key);
  const moves = () => page.evaluate(() => window.moves);
  const focus = () =>
    page.evaluate(() => document.activeElement.getAttribute("aria-label"));
  const reject = () => page.evaluate(() => window.rejectMove());
  await show(start());
  await press("Home");
  assert.equal(await focus(), "Bid Nil");
  await press("ArrowDown");
  await press("ArrowRight");
  await show(start());
  assert.equal(await focus(), "Bid 8");
  await press("Enter");
  await press("Enter");
  await show(start());
  assert.equal(await page.locator(".bid:enabled").count(), 0);
  assert.deepEqual(await moves(), [bid(8)]);
  await reject();
  assert.equal(await focus(), "Bid 8");
  await page.getByRole("button", { name: "Bid 8", exact: true }).click();
  assert.deepEqual(await moves(), [bid(8), bid(8)]);
  const state = open();
  await show(state);
  assert.equal(await page.locator("button[data-card=JS]").count(), 0);
  await page.locator("[data-card=JS]").click();
  assert.equal((await moves()).length, 2);
  await press("End");
  await press("ArrowRight");
  assert.equal(await focus(), "Play 4 of clubs");
  await press("Space");
  assert.deepEqual((await moves()).at(-1), play("4C"));
  await reject();
  await page.locator("button[data-card='4C']").click();
  assert.deepEqual((await moves()).at(-1), play("4C"));
  await show(state, null);
  assert.equal(await page.locator(".hand,[data-action-idx]").count(), 0);
  await show(state, "p1");
  assert.equal(await page.locator("[data-action-idx]").count(), 0);
  assert.equal(await page.locator(".hand .card").count(), 13);
  await page.getByRole("button", { name: "How to play" }).click();
  await press("Escape");
  assert.equal(await page.locator("dialog[open]").count(), 0);
});

await test("Mobile and desktop fit long names. A completed trick never blocks a winning player's next lead", async (t) => {
  const { page, show } = await table(t);
  const state = start();
  state.players.forEach((p) => {
    p.name += "x".repeat(70) + "<em>";
  });
  const fits = async (width, height) => {
    await page.setViewportSize({ width, height });
    await show(state);
    assert.deepEqual(
      await page.evaluate(() => window["__playgentCheckLayout"]()),
      [],
    );
    assert.equal(
      await page.evaluate(
        () => document.getElementById("game").scrollHeight <= innerHeight + 1,
      ),
      true,
      "Vertical overflow at " + width + " × " + height,
    );
    assert.equal(await page.locator(".seat em").count(), 0);
    const card = await page.locator(".hand .card").first().boundingBox();
    assert.ok(card.width >= 36);
  };
  await fits(320, 568);
  await fits(360, 640);
  await fits(390, 844);
  await fits(640, 360);
  await fits(768, 430);
  await fits(1280, 800);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  let s = open();
  s.hands = [
    ["2H", "KH"],
    ["3H", "4C"],
    ["9H", "6D"],
    ["AH", "KS", "AS"],
  ];
  s = ["2H", "3H"].reduce((prev, card) => select(prev, play(card)), s);
  await show(s, "p3");
  s = select(s, play("9H"));
  await show(s, "p3");
  assert.equal(
    await page.locator(".placed.winning").getAttribute("data-card"),
    "9H",
  );
  assert.equal(await page.locator(".hand button").count(), 1);
  await page.locator("button[data-card=AH]").click();
  s = select(s, play("AH"));
  await show(s, "p3");
  await page.locator("button[data-card=AS]").click();
  assert.deepEqual(await page.evaluate(() => window.moves), [
    play("AH"),
    play("AS"),
  ]);
  await page.locator("#record").click();
  assert.match(await page.locator("dialog .won").innerText(), /A♥/);
});
