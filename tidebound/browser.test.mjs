import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "../scripts/lib/html-test-harness.mjs";
import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const game = loadGameLogic(import.meta.dirname);
const players = [
  "Kai <West>",
  "June",
  "A very long captain name to wrap",
  "Val",
].map((name, j) => ({ name, id: "player-" + j }));
function read(file) {
  return readFileSync(new URL(file, import.meta.url), "utf8");
}
function sandbox() {
  const html = buildTestHtml({
    additionalFiles: {},
    rawHtml: read("index.html"),
    libraries: ["motion", "arcade"],
  });
  return html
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
}
async function start(t, viewport) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.setContent(
    '<iframe name="play" sandbox="allow-scripts" style="border:none;position:fixed;inset:0;width:100%;height:100%"></iframe>',
  );
  await page.locator("iframe").evaluate((el, html) => {
    el.srcdoc = html;
  }, sandbox());
  const frame = page.frame({ name: "play" });
  await frame.waitForFunction(
    () => typeof window["__playgentE2E"]?.getSnapshot === "function",
  );
  let state = game.setup({ players, random: createSeededRandom(42) });
  async function render(id) {
    const options = game.opportunities(state, id)[0]?.decision.options ?? [];
    const view = game.project(state, id).view;
    await frame.evaluate(
      (args) => {
        window["__lastAction"] = null;
        window["__playgentPush"](...args);
      },
      [view, options, id, players, null],
    );
    const failures = await frame.evaluate(() => [
      ...window["__playgentCheckLayout"](),
      ...window["__playgentSoundFailures"],
    ]);
    assert.deepEqual(failures, []);
  }
  async function commit(id, type) {
    const action = await frame.evaluate(() => window["__lastAction"]);
    assert.equal(action?.type, type);
    assert.equal(game.validate(state, id, action).ok, true);
    state = game.apply(state, id, action);
    await render(id);
  }
  return {
    page,
    frame,
    render,
    commit,
    view: (id) => game.project(state, id).view,
  };
}

await test("Phone pointer path through private negotiation, acceptance, construction and spectator handoff", async (t) => {
  const { frame, render, commit, view } = await start(t, {
    width: 390,
    height: 844,
  });
  const id = players[0].id,
    other = players[1].id;
  await render(id);
  await frame.getByRole("button", { name: "Offer wood" }).click();
  await commit(id, "barter");
  const cancel = await frame
    .getByRole("button", { name: "Cancel barter" })
    .boundingBox();
  assert.ok(cancel.y + cancel.height <= 844);
  await frame.getByRole("button", { name: "Seat 2 · 1 fish" }).click();
  await commit(id, "ask");
  await render(null);
  assert.equal(await frame.locator(".stash").count(), 0);
  assert.equal(await frame.getByText(/Offer sent/).count(), 0);
  assert.equal(await frame.getByText(/Offer from seat 1/).count(), 1);
  await render(other);
  await frame.getByRole("button", { name: "Accept" }).click();
  await commit(other, "accept");
  await render(id);
  await frame.locator('[data-action-type="link"]').first().click();
  await commit(id, "link");
  await frame.locator('[data-action-type="build"]').first().click();
  await commit(id, "build");
  assert.equal(view(id).scores[0], 4);
  assert.equal(await frame.locator("[data-action-idx]").count(), 0);
  await frame.locator(".book").click();
  assert.equal(await frame.locator("dialog").isVisible(), true);
  assert.ok(
    (await frame.locator("dialog").textContent()).includes("Kai <West>"),
  );
});

await test("Keyboard-only turn through a same-view refresh, help and two consecutive map commands", async (t) => {
  const { page, frame, render, commit, view } = await start(t, {
    width: 1140,
    height: 740,
  });
  const id = players[0].id;
  await render(id);
  const key = (k) => page.keyboard.press(k);
  await key("Tab");
  await key("Tab");
  await key("Enter");
  assert.ok(await frame.locator("dialog").isVisible());
  await key("Escape");
  async function tabToLink(remaining) {
    if (!remaining) throw new Error("No link reachable by keyboard");
    await key("Tab");
    if (
      !(await frame.locator('button[data-action-type="link"]:focus').count())
    ) {
      await tabToLink(remaining - 1);
    }
  }
  await tabToLink(24);
  assert.equal(
    await frame.locator('button[data-action-type="link"]:focus').count(),
    1,
  );
  const tile = await frame.evaluate(() => document.activeElement.id);
  await render(id);
  assert.equal(await frame.evaluate(() => document.activeElement.id), tile);
  await key("Enter");
  await commit(id, "link");
  assert.equal(await frame.evaluate(() => document.activeElement.id), tile);
  await key("Space");
  await commit(id, "build");
  assert.equal(view(id).scores[0], 4);
});
