# Arcade v1 · component guide

Use Arcade for turn-based games in the sandbox. It connects real HTML controls
to the current legal choices and handles short visual effects when the state
changes. A browser never needs to know the shuffle, future rolls or secret
votes to draw an effect.

| Manifest key | Browser global | What to use it for |
| --- | --- | --- |
| `motion` | `Motion` 12.38.0 | Keyframes, numeric timelines and transform animation |
| `arcade` | `Arcade` 1.1.0 | Input dispatch, help, shared visual components, state changes and test hooks |
| `pixi` | `PIXI` 8.17.0 | Optional transparent decorative layer, e.g. table lights or ocean ripples |

Start with `"libraries": ["motion", "arcade"]` as in [LiarLiar](../liarliar/index.html).
When you need a scene, use `["pixi", "motion", "arcade"]` as in
[Euchre](../euchre/index.html). The host supplies the scripts. The exact copies
in [vendor](./vendor) are for standalone tests. Leave libraries out of
`manifest.files` and keep them out of game logic.

## A minimal view

Provide a safe `view` with `phase`, `players`, a monotonically increasing
`serial` (one per accepted decision) and the fields you want to show. These
examples assume `prompt` contains display text and each choice is labeled.
A finished game uses phase `over`.

```html
<main id="game"></main>
<script>
  Arcade.mount({
    slug: "example",
    title: "How to play",
    help: "<p>Take a token. The last player to take one wins.</p>",
    motion: Motion,
    render(m, api) {
      const buttons = m.actions.map((decision, index) =>
        api.press(index, m.options[index].label || decision.type)
      );
      api.root.innerHTML = Arcade.help +
        '<h1 aria-live="polite">' + Arcade.escape(m.v.prompt) + '</h1>' +
        '<div class="row">' + buttons.join("") + '</div>';
      if (m.step && m.v.phase !== m.prev.phase) api.pop(".btn");
    }
  });
</script>
```

Mount once, after `#game` exists. Each match has its own iframe. The renderer
can keep an SVG, Pixi host or focused form mounted between updates. New DOM
should already show the authoritative destination before starting effects.

### What the renderer receives

| Field | Meaning |
| --- | --- |
| `m.v` | Current viewer projection, exactly as supplied to the callback |
| `m.ctx` | Platform context including `myId`, `currentPlayerId` when applicable, and `gameOver` |
| `m.options` | Current raw choices or wrappers with labels and schemas |
| `m.actions` | Raw decisions in that same order. An empty array means no action controls |
| `m.prev` | Previous compatible projection, or null on mount, seek, skipped serial or seat change |
| `m.step` | True on exactly one forward move for this viewer. Trigger sounds and outcome effects here |
| `m.same` | Same serial, such as a context refresh. Keep local input and skip repeated effects |

Keep visual-only selections such as the solo toggle local. Derive all available
moves from `m.actions`. Never reconstruct eligibility from a seat index or a
timer. A player can be waiting while several other players have decisions.
`opportunities()` owns deadlines and chat, including `kind: "wait"`. Timeout
decisions must pass the same validation as a regular submission.

## Spectator information

Show important facts directly on the board. For longer lists, add `spectator: { title, rows }` to the explicit null viewer’s browser and agent projections. Each row is a pair of plain text strings for a label and its detail. Arcade places an eye button next to Help, escapes both strings and updates the open dialog on new projections. Keep this field out of seat projections.

## Buttons, forms and dialogs

- `api.press(i, label, classes = "btn", body?)` returns a native button that
  submits action `i`. The label is escaped and is also the accessible name.
  An optional custom body is trusted HTML. Escape names, answers and outside
  text with `Arcade.escape(value)` first. Supply only author-defined classes.
- `api.attrs(i, label)` returns attributes for a custom button, as used by
  Euchre cards. Keep the original option index after sorting or filtering.
  Cards which cannot be played have no action attributes.
- `click(el, m, api)` in the mount settings handles button clicks before the
  default submission. Return `true` to consume a toggle, open a dialog or
  submit a custom value. Otherwise the library submits the indexed choice.
- `api.submit(i, fields?)` merges edited fields onto the indexed raw decision.
  Use it only for fields declared by that option's schema. Check blank text
  or invalid numbers locally, show an inline message and validate again in
  game logic. A form's Enter handler must prevent native navigation.
- `Arcade.help` is the help button. `api.modal(title, html)` opens a native
  dialog with a close button. Its body takes trusted markup. A phase change
  or discontinuous update closes the dialog. No time is added to a deadline.

In a trade form, pass the two selected deed indexes with the signed price. This handler assumes the form is already open. Rentopoly also handles the button that opens it.

```js
click(el, m, api) {
  if (el.dataset.actionType !== "propose_trade" || !el.closest("dialog")) return false;
  const price = api.root.querySelector("#price");
  if (!price.reportValidity()) return true;
  api.submit(Number(el.dataset.actionIdx), {
    price: price.valueAsNumber,
    take: Number(api.root.querySelector("#take").value),
    give: Number(api.root.querySelector("#give").value)
  });
  return true;
}
```

When a render replaces an active input within the same viewer, round and
phase, Arcade restores the draft and directional selection by ID. A retained
input keeps its native selection and composition untouched. Keep the input
mounted during simultaneous play. LiarLiar refreshes only its footer while
other players submit.

### Shared visual vocabulary

`Arcade.face(seatIndex)` generates one of eight color-coded SVG avatars.
`Arcade.colors[i]` gives its fill. Also show a name or seat number so color
is never the only signal. `.row` centers controls, `.btn` and `.btn.alt`
are raised actions, `.tag` marks a small label, `.clip` truncates names,
and `.heavy` sets display type. Set `--bg`, `--ink`, `--pop` and `--base`
on the relevant container to theme a game. Put game-specific styles in
`index.html`. The base stylesheet is prepended so authored styles can win.

## Effects that don't slow down a turn

| Call | Behavior |
| --- | --- |
| `api.pop(selector)` | 235 ms overshoot, 25 ms stagger capped at 100 ms, scoped to the game root |
| `api.fly(node, x, y)` | 260 ms from a pixel offset to the node's final layout position |
| `api.animate(node, keyframes, durationMs?, delayMs?)` | Web Animations, 245 ms default, returns a cancellable animation or null |
| `api.burst(target, message?)` | Non-interactive confetti and an optional text sticker that fades within 640 ms |
| `api.reduced()` | Reads the current reduced-motion preference |
| `api.track(animation)` | Registers an animation with a `cancel()` method for cleanup on the next distinct state |

Native animations use **milliseconds**. Motion durations use **seconds**.
Apply the layout, enable legal controls, then animate. Never await an effect
before accepting input or advancing a turn. Clear temporary DOM on cancel
as well as on completion, or place it in a container replaced on the next
render. Use `api.reduced()` for custom effects. The shared helpers skip
movement under reduced motion and the stylesheet disables transitions.

### Pixi scenes

Add a persistent `<div id="scene" class="fxLayer" aria-hidden="true"></div>`
inside a positioned parent. Do not replace that element in your renderer.

```js
const show = Arcade.stage(PIXI, Motion, (layer, w, h, scene) => {
  const dot = new PIXI.Graphics().circle(0, 0, 6).fill(scene.color);
  dot.position.set(w / 2, h / 2);
  layer.addChild(dot);
  return t => { dot.alpha = 1 - t; };
});
// Inside render, after putting the controls on screen
show({ color: 0xffda58 }, m.step && m.v.event === "point");
```

Create the stage once. It sizes to the container at up to 2× pixel density.
The drawing function builds a fresh display list and can return a function
of progress from 0 to 1. A requested transition runs for 380 ms. First
paint, resize and reduced motion draw the final frame. There is no idle
ticker. Scene initialization is asynchronous and optional. Keep all labels,
scores, controls and hit targets in DOM/SVG so a missing GPU still leaves
the game playable.

### Sound and feedback

Use [documented cues](../SOUND_GUIDE.md) via `playgent.sound("dice.roll")`.
Use one short cue for a visible action, save louder rewards for a score or
reveal, and avoid duplicate cues on a repeated frame. Arcade already plays
the default tap and end-of-match cue. Never infer another seat's hidden
action through sound. Sound settings belong to the shell. The standalone
UI check validates identifiers, while the practice page plays real samples.

## Test an implementation

```sh
node --test scripts/test-arcade.mjs
node scripts/test-game.mjs ./euchre --all --seeds 42,1337 --strict-agent-lint
node scripts/test-game-ui.mjs ./liarliar --players 8
node scripts/test-game-ui.mjs ./rentopoly --players 6
```

Review phone and desktop screenshots under `screenshots/<slug>`. Try a fast
second action during the last animation, a keyboard submission, a same-state
refresh, a spectator, long names, reduced motion and a jump to a later turn.
The shared `window.__playgentE2E` hooks report visible controls and state
metadata. `window.__playgentCheckLayout()` flags missing actions and horizontal
overflow. Confirm legibility, targeting and overlap by eye as well.

To update a shared file, follow the platform host README, then copy its exact
bytes into `scripts/vendor`. A game upload is just its own payload. The
platform has to serve the declared library keys before the upload can run.
