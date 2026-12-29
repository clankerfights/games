import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "../scripts/lib/html-test-harness.mjs";
import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { GameEngine } from "../scripts/lib/playgent-core.mjs";

const game = loadGameLogic(import.meta.dirname);
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const players = [
  "Alice",
  "Bob <img>",
  "Charlie",
  "Dylan",
  "Eva",
  "Fran",
  "Grace",
  "Han",
].map((name, i) => ({ name, id: "p" + i }));
const html = buildTestHtml({
  rawHtml: read("index.html"),
  additionalFiles: {},
  libraries: ["motion", "arcade"],
})
  .replace(
    '<script src="/lib/motion.js"></script>',
    () =>
      "<script>" +
      read("../scripts/vendor/motion-v12.38.0.min.js") +
      "</script>",
  )
  .replace(
    '<script src="/lib/arcade.js"></script>',
    () => "<script>" + read("../scripts/vendor/arcade-v1.js") + "</script>",
  );

async function table(t) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(2500);
  await page.setContent(html);
  const e = new GameEngine(game, players, {}, 42);
  async function push(id = "p0") {
    await page.evaluate(
      (args) => Reflect.get(window, "__playgentPush")(...args),
      [e.getView(id), e.getActions(id), id, players, e.getResult()],
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(
      await page.evaluate(() => Reflect.get(window, "__playgentCheckLayout")()),
      [],
    );
  }
  return { page, e, push, errors };
}

await test("The result ticket, votes and match recap work on a narrow screen with mouse and keyboard", async (t) => {
  const { page, e, push, errors } = await table(t);
  const press = (key) => page.keyboard.press(key);
  await push();
  for (const [i, p] of players.entries()) {
    const text =
      i < 2 ? "Pickle" : i === 2 ? "<img src=x>" : "Z".repeat(35) + i;
    e.processAction(p.id, { type: "write", text });
  }
  await push();
  await press("ArrowRight");
  const focused = page.locator("button.answer:focus");
  const first = await focused.getAttribute("aria-label");
  await press("ArrowRight");
  assert.notEqual(await focused.getAttribute("aria-label"), first);
  await press("Space");
  const vote = await page.evaluate(() => Reflect.get(window, "__lastAction"));
  assert.equal(vote.type, "vote");
  e.processAction("p0", vote);
  await push();
  assert.equal(await page.locator(".votes,.solution,[data-voter]").count(), 0);
  const shared = e.getView("p0").answers.find((a) => a.text === "Pickle");
  await page.locator("#game").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  for (const p of players.slice(1)) {
    e.processAction(
      p.id,
      p.id === "p1" ? vote : { type: "vote", optionId: shared.id },
    );
  }
  await push();
  assert.equal(await page.locator("#game").evaluate((el) => el.scrollTop), 0);
  const truth = e.getView("p0").answers.find((a) => a.truth);
  assert.equal(await page.locator("h1 mark").textContent(), truth.text);
  assert.match(await page.locator(".callout").textContent(), /6 fooled/);
  await press("v");
  await press("Enter");
  const dialog = page.locator("dialog[open]");
  const sharedRow = await dialog
    .locator(".recap-row")
    .filter({ hasText: "Pickle" })
    .innerText();
  assert.match(sharedRow, /You/);
  assert.match(sharedRow, /Bob <img>/);
  assert.match(sharedRow, /Picked by Charlie, Dylan, Eva, Fran, Grace, Han/);
  assert.equal(await page.locator("img").count(), 0);
  await press("Escape");
  await push(null);
  assert.equal(await page.locator(".advance").count(), 0);
  await page.locator(".votes").click();
  assert.match(await dialog.innerText(), /Alice/);
  while (!e.getResult()) {
    const actor = players.find((p) => e.getActions(p.id).length > 0);
    e.processAction(actor.id, e.getActions(actor.id)[0].decision);
  }
  await push();
  assert.equal(await dialog.count(), 0);
  await page.locator(".votes").click();
  assert.match(await dialog.innerText(), /correct · \d+ fooled/);
  assert.equal(await page.locator("img").count(), 0);
  assert.deepEqual(errors, []);
});
