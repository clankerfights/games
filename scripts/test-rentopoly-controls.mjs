import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "./lib/html-test-harness.mjs";
import { loadGameLogic } from "./lib/load-game-logic.mjs";
import { createSeededRandom } from "./lib/playgent-core.mjs";

const dir = path.resolve(import.meta.dirname, "../rentopoly");
const game = loadGameLogic(dir);
const players = ["Ada", "Ben"].map((name, i) => ({ name, id: "p" + i }));
function setup() {
  const state = game.setup({ players, random: createSeededRandom(42) });
  state.rolls[0] = [1, 2];
  return state;
}

test("Rentopoly poll supports buying, building and covering a bill", () => {
  const s = setup();
  s.spaces[1].owner = 0;
  const shop = game.apply(s, "p0", { type: "roll" });
  const poll = game.project(shop, "p0").agentView;
  assert.equal(poll.me, 0);
  assert.equal(game.project(shop, "p1").agentView.me, 1);
  assert.equal(game.project(shop, null).agentView.me, -1);
  assert.deepEqual(Array.from(poll.dice), [1, 2]);
  const lot = poll.spaces[poll.focus];
  assert.equal(lot[3], 60);
  assert.equal(lot[9][1], 20);
  const owned = game.apply(shop, "p0", { type: "buy" });
  owned.seat = 0;
  const built = game.apply(owned, "p0", { type: "build", tile: lot[0] });
  assert.equal(game.project(built, "p0").agentView.changesLeft, 2);
  built.spaces[5].owner = 0;
  built.spaces[5].mortgaged = true;
  built.cash[0] = 82;
  built.pos[0] = 1;
  built.rolls[1] = [1, 2];
  const debt = game.apply(built, "p0", { type: "roll" });
  const bill = game.project(debt, "p0").agentView;
  assert.equal(bill.debt.shortfall, 118);
  assert.equal(bill.spaces[5][10], 110);
  assert.equal(bill.spaces[3][11], 25);
  const sold = game.apply(debt, "p0", {
    type: "sell",
    tile: bill.spaces[3][0],
  });
  assert.equal(game.project(sold, "p0").agentView.debt.shortfall, 93);
});

async function mount(t, viewport, hasTouch = false) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport,
    hasTouch,
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  const html = buildTestHtml({
    rawHtml: readFileSync(path.join(dir, "index.html"), "utf8"),
    additionalFiles: {
      "rejection.js":
        "playgent.onActionRejected = cb => { window.rejectMove = cb; };",
    },
    usesPixi: true,
    hasPixiLib: true,
    libraries: JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8"))
      .libraries,
  });
  const libraries = {
    "/lib/pixi.min.js": "pixi-v8.17.0.min.js",
    "/lib/motion.js": "motion-v12.38.0.min.js",
    "/lib/arcade.js": "arcade-v1.js",
  };
  await page.route("http://rentopoly.test/**", (route) => {
    const resource = new URL(route.request().url()).pathname;
    if (resource === "/")
      return route.fulfill({ body: html, contentType: "text/html" });
    if (!libraries[resource]) return route.abort();
    return route.fulfill({
      path: path.join(import.meta.dirname, "vendor", libraries[resource]),
    });
  });
  await page.goto("http://rentopoly.test/");
  await page.evaluate(() => {
    window.sent = [];
    window.playgent.submitAction = (decision) => window.sent.push(decision);
  });
  async function push(state, id = "p0") {
    const options = game.opportunities(state, id)[0]?.decision.options || [];
    await page.evaluate(
      (args) => window.__playgentPush(...args),
      [game.project(state, id).view, options, id, state.players, null],
    );
    assert.deepEqual(
      await page.evaluate(() => window.__playgentCheckLayout()),
      [],
    );
  }
  return { page, push, sent: () => page.evaluate(() => window.sent) };
}

test("Rentopoly board is one Tab stop with spatial keys and mouse inspection", async (t) => {
  const { page, push, sent } = await mount(t, { width: 1280, height: 800 });
  const s = setup();
  await push(s);
  const press = (key) => page.keyboard.press(key);
  const cell = () => page.evaluate(() => document.activeElement.dataset.cell);
  await page.locator("[data-help]").focus();
  await press("Tab");
  assert.equal(await cell(), "0");
  await press("ArrowLeft");
  assert.equal(await cell(), "1");
  await push(s);
  assert.equal(await cell(), "1");
  await press("Enter");
  assert.equal(await page.locator("dialog[open] h2").innerText(), "Ice Pop");
  await press("Escape");
  assert.equal(await cell(), "1");
  await press("End");
  await press("ArrowUp");
  assert.equal(await cell(), "38");
  await press("Home");
  for (const key of ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"]) {
    for (let step = 0; step < 10; step++) await press(key);
  }
  assert.equal(await cell(), "0");
  await press("Tab");
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.actionType),
    "roll",
  );
  await push(s);
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.actionType),
    "roll",
  );
  await page.locator('.tile[data-cell="3"]').click();
  assert.equal(await page.locator("dialog[open] h2").innerText(), "Palm Cafe");
  await page.getByRole("button", { name: "Close" }).click();
  await press("Tab");
  await press("Enter");
  await push(s);
  assert.equal(
    await page.locator('[data-action-type="roll"]').isDisabled(),
    true,
  );
  assert.deepEqual(await sent(), [{ type: "roll" }]);
  await page.evaluate(() => window.rejectMove());
  assert.equal(
    await page.locator('[data-action-type="roll"]').isEnabled(),
    true,
  );
});

test("Rentopoly amounts accept Enter only for valid bids and signed trades", async (t) => {
  const { page, push, sent } = await mount(t, { width: 375, height: 700 });
  const s = setup();
  const shop = game.apply(s, "p0", { type: "roll" });
  const auction = game.apply(shop, "p0", { type: "pass" });
  await push(auction, "p1");
  const bid = page.locator("#bid");
  await page.getByRole("button", { name: "List $60" }).click();
  await page.getByRole("button", { name: "+$10" }).click();
  assert.equal(await bid.inputValue(), "70");
  assert.match(await page.locator("#hint").innerText(), /\$1430 left/);
  assert.deepEqual(await sent(), []);
  await bid.fill("0");
  await bid.press("Enter");
  assert.match(await page.locator("#hint").innerText(), /whole dollars/);
  assert.deepEqual(await sent(), []);
  await bid.fill("110");
  await push(auction, "p1");
  await bid.dispatchEvent("keydown", { key: "Enter", repeat: true });
  await bid.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  assert.deepEqual(await sent(), []);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  assert.deepEqual(await sent(), [{ type: "bid", price: 110 }]);
  s.spaces[1].owner = 0;
  s.spaces[3].owner = 1;
  await push(s);
  await page.getByRole("button", { name: "Trade", exact: true }).click();
  const price = page.locator("#price");
  await price.fill("-25");
  await price.press("Enter");
  assert.equal((await sent()).length, 1);
  await page.locator("#give").selectOption("1");
  await price.press("Enter");
  assert.deepEqual((await sent())[1], {
    type: "propose_trade",
    take: 3,
    give: 1,
    price: -25,
  });
});

test("Rentopoly prices a trade from the clicked deed, including an even swap", async (t) => {
  const { page, push, sent } = await mount(t, { width: 390, height: 844 });
  const state = setup();
  state.spaces[1].owner = 0;
  state.spaces[3].owner = 1;
  state.spaces[39].owner = 1;
  await push(state);
  await page.locator('.tile[data-cell="39"]').click();
  await page.getByRole("button", { name: "Trade for this deed" }).click();
  assert.equal(await page.locator("#price").inputValue(), "420");
  const even = page.getByRole("button", { name: "Even swap" });
  assert.equal(await even.isDisabled(), true);
  await page.locator("#give").selectOption("1");
  await even.click();
  await page.getByRole("button", { name: "Send offer" }).click();
  assert.deepEqual(await sent(), [
    { type: "propose_trade", take: 39, give: 1, price: 0 },
  ]);
});

async function rollIntoShop(t, s, hasTouch = false) {
  const { page, push, sent } = await mount(
    t,
    { width: 390, height: 844 },
    hasTouch,
  );
  await push(s);
  const shop = game.apply(s, "p0", { type: "roll" });
  await page.evaluate(
    (args) => {
      window.playgent.submitAction = (decision) => {
        window.sent.push(decision);
        if (decision.type === "roll") window.__playgentPush(...args);
      };
    },
    [
      game.project(shop, "p0").view,
      game.opportunities(shop, "p0")[0].decision.options,
      "p0",
      players,
      null,
    ],
  );
  return { page, sent };
}

test("Rentopoly accepts a quick Auction click where Roll was beside Manage", async (t) => {
  const s = setup();
  s.spaces[1].owner = 0;
  const { page, sent } = await rollIntoShop(t, s);
  await page.getByRole("button", { name: "Roll dice" }).click();
  await page.getByRole("button", { name: "Auction", exact: true }).click();
  assert.deepEqual(await sent(), [{ type: "roll" }, { type: "pass" }]);
});

test("Rentopoly accepts a second independent mouse click on a new choice", async (t) => {
  const { page, sent } = await rollIntoShop(t, setup());
  const roll = await page
    .getByRole("button", { name: "Roll dice" })
    .boundingBox();
  const x = roll.x + roll.width * 0.75;
  const y = roll.y + roll.height / 2;
  await page.mouse.click(x, y);
  await page.mouse.click(x, y);
  assert.deepEqual(await sent(), [{ type: "roll" }, { type: "buy" }]);
});

test("Rentopoly accepts an aimed touch near the previous roll without a cooldown", async (t) => {
  const s = setup();
  s.spaces[1].owner = 0;
  const { page, sent } = await rollIntoShop(t, s, true);
  await page.getByRole("button", { name: "Roll dice" }).tap();
  await page.getByRole("button", { name: "Auction", exact: true }).tap();
  assert.deepEqual(await sent(), [{ type: "roll" }, { type: "pass" }]);
});

test("Rentopoly guards a second tap on a new action but allows keyboard input", async (t) => {
  const { page, sent } = await rollIntoShop(t, setup());
  const roll = await page
    .getByRole("button", { name: "Roll dice" })
    .boundingBox();
  const x = roll.x + roll.width * 0.75;
  const y = roll.y + roll.height / 2;
  await page.mouse.dblclick(x, y);
  const underneath = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y).dataset.actionType,
    [x, y],
  );
  assert.equal(underneath, "buy");
  assert.deepEqual(await sent(), [{ type: "roll" }]);
  await page.getByRole("button", { name: "Buy $60" }).press("Enter");
  assert.deepEqual(await sent(), [{ type: "roll" }, { type: "buy" }]);
});

test("Rentopoly keeps six-player auction controls in view on a landscape phone", async (t) => {
  const { page, push } = await mount(t, { width: 844, height: 390 });
  const seats = Array.from({ length: 6 }, (_, i) => ({
    id: "p" + i,
    name: "Player " + i,
  }));
  const state = game.setup({ players: seats, random: createSeededRandom(42) });
  state.rolls[0] = [1, 2];
  const shop = game.apply(state, "p0", { type: "roll" });
  await push(game.apply(shop, "p0", { type: "pass" }), "p1");
  const clipped = await page
    .locator("button:visible, input:visible")
    .evaluateAll((controls) =>
      controls
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.top < 0 ||
            r.bottom > innerHeight ||
            r.left < 0 ||
            r.right > innerWidth
          );
        })
        .map((el) => el.textContent),
    );
  assert.deepEqual(clipped, []);
});
