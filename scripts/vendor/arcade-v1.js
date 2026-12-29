// Arcade v1. Browser-only view helpers shared by the games.
var Arcade = (function () {
  "use strict";
  var colors = [
    "#ff8869",
    "#64dcff",
    "#ffce46",
    "#9d88ff",
    "#73edaa",
    "#ff86bd",
    "#ffac51",
    "#82a4ff",
  ];
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  function escape(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[c];
    });
  }
  function face(i) {
    var ears = [
      "M8 25 6 5Q7 1 22 13H34Q51 1 50 6L48 26",
      "M9 27Q-2 17 6 9Q13 2 24 15H32Q43 2 50 9Q58 17 47 27",
      "M13 24Q1 -8 15 3L27 18 38 3Q52 -6 44 25",
      "M10 23Q4 12 9 6L20 16 27 4 36 15 47 6Q51 11 46 25",
    ];
    return (
      '<svg aria-hidden="true" viewBox="0 0 56 56" class="av"><g fill="' +
      colors[i % 8] +
      '" stroke="#201934" stroke-width="3" stroke-linejoin="round"><path d="' +
      ears[i % 4] +
      '"/><rect x="5" y="12" width="46" height="40" rx="19"/></g><path d="M10 28Q14 12 31 15T46 23" fill="none" stroke="white" opacity=".45" stroke-width="3" stroke-linecap="round"/><g fill="#201934"><ellipse cx="20" cy="30" rx="3.2" ry="4.8"/><ellipse cx="36" cy="30" rx="3.2" ry="4.8"/><path d="M22 37Q28 48 34 37Z"/></g><path d="M12 36h4m24 0h4" stroke="#fc5776" stroke-width="4" stroke-linecap="round"/></svg>'
    );
  }
  function installStyle() {
    var style = document.createElement("style");
    style.textContent = `
      *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
      html,body{height:100%;width:100%;margin:0;overflow:hidden;overscroll-behavior:none}
      body{font:700 15px/1.2 'Trebuchet MS',system-ui,sans-serif;color:white;user-select:none;background:var(--bg,#201534)}
      #game{position:relative;isolation:isolate;width:100%;height:100%;overflow:auto;scrollbar-width:thin}
      :root{--ink:#211735;--pop:#ffdb58;--base:#dc8122}
      button,input,select{font:inherit;color:inherit;touch-action:manipulation}
      button{background:none;border:0;padding:0;cursor:pointer;border-radius:12px;transition:filter .1s,scale .1s}
      button:hover{filter:brightness(1.08)}
      button:active{scale:.94}
      button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #ffdd42;outline-offset:3px}
      button:disabled{cursor:default;scale:1;filter:saturate(.5);opacity:.7}
      .heavy,.btn,.brand{font-family:'Arial Black','Trebuchet MS',system-ui,sans-serif;font-weight:1000;letter-spacing:-.045em}
      .row,.btn,.help,.tag{display:flex;align-items:center;justify-content:center;gap:8px}
      .tag{font-weight:900;font-size:11px;letter-spacing:1.45px;text-transform:uppercase}
      .btn{background:linear-gradient(#ffffff38,transparent 55%),var(--pop);color:var(--ink);font-size:clamp(15px,2.3vmin,22px);padding:8px 16px;min-height:46px;border-radius:16px;box-shadow:inset 0 2px 1px #ffffff75,0 5px var(--base),0 8px 0 #10082440;white-space:nowrap}
      .btn.alt{--pop:#ffffff;--base:#b6b5df}
      .btn:active{translate:0 3px;box-shadow:0 2px var(--base)}
      .help{width:38px;height:38px;flex:none;background:#10132a40;border:2px solid #ffffff68;border-radius:50%;font-size:20px;font-weight:1000}
      .arcade-tools{display:inline-flex;align-items:center;justify-self:end;gap:6px;flex:none}
      .arcade-tools [data-spectator] svg{width:21px;height:21px;flex:none}
      [data-info-rows]{overflow-wrap:anywhere;text-align:left;margin:12px 0}
      [data-info-rows] dt{font-weight:900;border-top:1px solid #21173530;padding-top:10px}
      [data-info-rows] dd{font-weight:500;margin:2px 0 10px}
      .av{height:42px;width:42px;flex:none;vertical-align:middle}
      .clip{display:block;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      dialog{width:min(380px,92vw);max-height:90%;padding:24px;border:3px solid var(--ink);border-radius:25px;background:#fff8e7;color:var(--ink);box-shadow:0 8px var(--ink);font-size:16px;line-height:1.45}
      dialog::backdrop{background:#090820ac;backdrop-filter:blur(4px)}
      dialog h2{font-size:26px;margin:0}
      dialog p{margin:12px 0;font-weight:600}
      dialog .btn{width:100%;margin-top:18px}
      .spray{position:fixed;pointer-events:none;z-index:21;width:9px;height:14px;border-radius:3px}
      .fxLayer{position:absolute;inset:0;pointer-events:none;z-index:6;overflow:hidden}
      .fxLayer canvas{display:block}
      .sticker{position:fixed;translate:-50% -50%;z-index:20;pointer-events:none;font:1000 clamp(20px,5vmin,38px) 'Arial Black',system-ui;color:#ffdf61;-webkit-text-stroke:5px #211735;paint-order:stroke fill;text-shadow:0 4px #211735;white-space:nowrap}
      @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
    `;
    document.head.prepend(style);
  }
  var root,
    overlay,
    config,
    recent = null,
    live = null,
    motions = [],
    effects = new Set();
  function modal(title, html) {
    overlay.innerHTML =
      '<article><h2 class="heavy">' +
      escape(title) +
      "</h2>" +
      html +
      '<button type="button" class="btn" data-close>Got it</button></article>';
    overlay.showModal();
  }
  function spectatorRows(info) {
    return info.rows
      .map(function (row) {
        return "<dt>" + escape(row[0]) + "</dt><dd>" + escape(row[1]) + "</dd>";
      })
      .join("");
  }
  // Only games that explicitly project spectator rows get an inspector.
  // Some renderers retain their header between updates and others replace it.
  function updateSpectatorInfo(info) {
    var tools = root.querySelector(".arcade-tools");
    var list = overlay.querySelector("[data-info-rows]");
    if (!info) {
      if (tools) tools.replaceWith(tools.lastElementChild);
      if (list) {
        overlay.close();
        overlay.replaceChildren();
      }
      return;
    }
    if (list && overlay.open) list.innerHTML = spectatorRows(info);
    var help = root.querySelector("button.help:not([data-spectator])");
    if (!help) return;
    if (!tools) {
      tools = document.createElement("div");
      tools.className = "arcade-tools";
      tools.innerHTML =
        '<button class="help" type="button" data-spectator aria-haspopup="dialog"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12Q12-4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button>';
      help.replaceWith(tools);
      tools.appendChild(help);
    }
    var button = tools.querySelector("[data-spectator]");
    button.title = info.title;
    button.setAttribute("aria-label", info.title);
  }
  function animate(node, frames, duration, delay) {
    if (reduced.matches || !node) return null;
    var motion = node.animate(frames, {
      duration: duration || 245,
      delay: delay || 0,
      easing: "cubic-bezier(.2,.85,.24,1)",
      fill: "backwards",
    });
    motions.push(motion);
    return motion;
  }
  function pop(selector) {
    root.querySelectorAll(selector).forEach(function (el, i) {
      animate(
        el,
        [
          { transform: "translateY(9px) scale(.89)", opacity: 0.4 },
          {
            transform: "translateY(-2px) scale(1.04)",
            opacity: 1,
            offset: 0.68,
          },
          { transform: "none" },
        ],
        235,
        Math.min(i * 25, 100),
      );
    });
  }
  function fly(node, x, y) {
    if (reduced.matches || !node) return;
    motions.push(
      config.motion.animate(
        node,
        {
          x: [x, 0, 0],
          y: [y, -8, 0],
          scale: [0.65, 1.08, 1],
          rotate: [-14, 3, 0],
        },
        { duration: 0.26, times: [0, 0.73, 1], ease: "easeOut" },
      ),
    );
  }
  function effect(className, x, y, frames, time) {
    var el = document.createElement("b");
    el.className = className;
    el.style.left = x + "px";
    el.style.top = y + "px";
    el.setAttribute("aria-hidden", "true");
    document.body.appendChild(el);
    effects.add(el);
    var anim = animate(el, frames, time);
    if (anim)
      anim.onfinish = function () {
        el.remove();
        effects.delete(el);
      };
    return el;
  }
  function burst(target, message) {
    if (reduced.matches || !target) return;
    var box = target.getBoundingClientRect();
    var x = box.left + box.width / 2,
      y = box.top + box.height / 2;
    for (var i = 0; i < 18; i++) {
      var a = i * 2.4;
      var dx = Math.round(Math.cos(a) * (54 + i * 4)),
        dy = Math.round(Math.sin(a) * (54 + i * 3));
      var b = effect(
        "spray",
        x,
        y,
        [
          { transform: "scale(0)" },
          {
            transform:
              "translate(" + dx + "px," + (dy - 25) + "px) rotate(180deg)",
            offset: 0.67,
          },
          {
            transform:
              "translate(" +
              dx * 1.2 +
              "px," +
              (dy + 15) +
              "px) rotate(270deg) scale(.3)",
            opacity: 0,
          },
        ],
        410 + i * 5,
      );
      b.style.background = colors[i % 8];
    }
    if (message)
      effect(
        "sticker",
        Math.min(innerWidth - 95, Math.max(95, x)),
        Math.max(72, y - 26),
        [
          { transform: "scale(.4)" },
          { transform: "scale(1.15) translateY(-12px)", offset: 0.35 },
          { transform: "scale(1) translateY(-17px)", offset: 0.78 },
          { transform: "translateY(-32px)", opacity: 0 },
        ],
        640,
      ).textContent = message;
  }
  function clear() {
    motions.forEach(function (m) {
      m.cancel();
    });
    motions = [];
    effects.forEach(function (e) {
      e.remove();
    });
    effects.clear();
  }
  function controls() {
    return Array.from(
      (overlay.open ? overlay : root).querySelectorAll(
        "button:enabled, input, select",
      ),
    ).filter(function (el) {
      return el.getClientRects().length > 0;
    });
  }
  function regions() {
    return controls().map(function (el, i) {
      var r = el.getBoundingClientRect();
      return {
        id: el.id || "control-" + i,
        kind: el.tagName === "INPUT" ? "input" : "button",
        label: el.getAttribute("aria-label") || el.textContent.trim(),
        actionIndex: el.hasAttribute("data-action-idx")
          ? Number(el.dataset.actionIdx)
          : null,
        actionType: el.dataset.actionType,
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      };
    });
  }
  function checkLayout() {
    var errors = [];
    if (
      live &&
      live.actions.length &&
      !overlay.open &&
      !root.querySelector("[data-action-idx]")
    )
      errors.push("Missing controls for an active seat");
    if (root.scrollWidth > root.clientWidth + 2)
      errors.push("Game content exceeds available width");
    return errors;
  }
  window["__playgentCheckLayout"] = checkLayout;
  window["__playgentE2E"] = {
    version: 1,
    getInteractiveRegions: regions,
    checkLayout: checkLayout,
    getSnapshot: function () {
      return {
        phase: root.dataset.phase,
        status: root.dataset.status,
        playerId: root.dataset.player,
        currentPlayer: root.dataset.currentPlayer,
        legalActionCount: live ? live.actions.length : 0,
        regionCount: regions().length,
      };
    },
  };
  function attrs(index, label) {
    var item = live.actions[index];
    return (
      ' data-action-idx="' +
      index +
      '" data-action-type="' +
      escape(item.type) +
      '" data-action-label="' +
      escape(label) +
      '" aria-label="' +
      escape(label) +
      '" '
    );
  }
  function press(index, label, classes, body) {
    return (
      '<button type="button" class="' +
      (classes || "btn") +
      '" ' +
      attrs(index, label) +
      ">" +
      (body || escape(label)) +
      "</button>"
    );
  }
  function submit(index, inputs) {
    var decision = live.actions[index];
    if (!decision) return;
    playgent.submitAction(
      inputs ? Object.assign({}, decision, inputs) : decision,
    );
  }
  var api;
  function mount(settings) {
    config = settings;
    installStyle();
    root = document.getElementById("game");
    overlay = document.createElement("dialog");
    document.body.appendChild(overlay);
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay || e.target.closest("[data-close]"))
        overlay.close();
    });
    api = {
      root: root,
      modal: modal,
      press: press,
      attrs: attrs,
      submit: submit,
      pop: pop,
      burst: burst,
      fly: fly,
      animate: animate,
      track: function (animation) {
        motions.push(animation);
      },
      reduced: function () {
        return reduced.matches;
      },
    };
    root.addEventListener("click", function (event) {
      var el = event.target.closest("button");
      if (!el || !root.contains(el) || el.disabled) return;
      if (el.hasAttribute("data-spectator") && live.v.spectator) {
        var info = live.v.spectator;
        modal(
          info.title,
          "<dl data-info-rows>" + spectatorRows(info) + "</dl>",
        );
        return;
      }
      if (el.hasAttribute("data-help")) {
        playgent.sound("ui.click");
        modal(config.title, config.help);
        return;
      }
      if (config.click && config.click(el, live, api)) return;
      if (el.hasAttribute("data-action-idx")) {
        playgent.sound("ui.tap");
        submit(Number(el.dataset.actionIdx));
      }
    });
    playgent.onStateChange(update);
  }
  function rememberInput(view, prev) {
    var focus = document.activeElement;
    return focus &&
      root.contains(focus) &&
      focus.tagName === "INPUT" &&
      prev &&
      prev.phase === view.phase &&
      prev.round === view.round
      ? {
          node: focus,
          id: focus.id,
          value: focus.value,
          start: focus.selectionStart,
          end: focus.selectionEnd,
          direction: focus.selectionDirection,
        }
      : null;
  }
  function restoreInput(edit) {
    // Retained fields already own their selection, composition and scroll.
    if (!edit || edit.node.isConnected) return;
    var field = document.getElementById(edit.id);
    if (!(field instanceof HTMLInputElement) || !root.contains(field)) return;
    field.value = edit.value;
    field.focus({ preventScroll: true });
    if (edit.start !== null && field.selectionStart !== null)
      field.setSelectionRange(edit.start, edit.end, edit.direction);
  }
  function ending(view, ctx, id, step) {
    if (step && view.phase === "over") {
      var ids = ctx.gameOver?.winners || [];
      playgent.sound(
        ids.includes(id)
          ? "positive.perfect"
          : ids.length &&
              view.players.some(function (p) {
                return p.id === id;
              })
            ? "game.defeat"
            : "score.milestone",
      );
    }
  }
  function update(view, options, ctx) {
    var id = ctx.myId || "";
    var previous =
      recent && recent.ctx.myId === id && recent.v.me === view.me
        ? recent.v
        : null;
    var step = previous && view.serial === previous.serial + 1;
    var same = previous && view.serial === previous.serial;
    var prev = step || same ? previous : null;
    var edit = rememberInput(view, prev);
    if (!same) clear();
    if (!prev || (!same && view.phase !== prev.phase)) overlay.close();
    live = {
      v: view,
      ctx: ctx,
      prev: prev,
      step: !!step,
      same: !!same,
      options: options,
      actions: options.map(function (o) {
        return o.decision || o;
      }),
    };
    root.dataset.game = config.slug;
    root.dataset.player = id;
    root.dataset.status =
      ctx.gameOver || view.phase === "over"
        ? "finished"
        : options.length
          ? "your-turn"
          : "waiting";
    root.dataset.phase = view.phase;
    if (ctx.currentPlayerId) root.dataset.currentPlayer = ctx.currentPlayerId;
    else delete root.dataset.currentPlayer;
    config.render(live, api);
    updateSpectatorInfo(view.spectator);
    restoreInput(edit);
    ending(view, ctx, id, step);
    recent = live;
  }
  return {
    mount: mount,
    face: face,
    escape: escape,
    colors: colors,
    help: '<button class="help" type="button" aria-label="How to play" data-help>?</button>',
  };
})();

// A retained, decorative Pixi layer. Rules and controls work even if graphics init fails.
Arcade.stage = function (PIXI, Motion, draw) {
  var host = document.getElementById("scene");
  var app = new PIXI.Application();
  var ready = false,
    state = null,
    timeline = null;
  function paint(play) {
    if (!ready || !state) return;
    if (timeline) timeline.stop();
    app.renderer.resize(host.clientWidth || 1, host.clientHeight || 1);
    app.stage.removeChildren().forEach(function (child) {
      child.destroy({ children: true });
    });
    var update = draw(app.stage, app.screen.width, app.screen.height, state);
    function frame(t) {
      if (update) update(t);
      app.render();
    }
    if (
      !play ||
      !update ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      frame(1);
      return;
    }
    frame(0);
    timeline = Motion.animate(0, 1, {
      duration: 0.38,
      ease: "linear",
      onUpdate: frame,
    });
  }
  var observer = new ResizeObserver(function () {
    paint(false);
  });
  observer.observe(host);
  app
    .init({
      autoStart: false,
      backgroundAlpha: 0,
      antialias: true,
      resolution: Math.min(devicePixelRatio || 1, 2),
      autoDensity: true,
      preference: "webgl",
    })
    .then(function () {
      host.appendChild(app.canvas);
      ready = true;
      return paint(false);
    })
    .catch(function (error) {
      console.warn("Decorative scene unavailable", error);
    });
  window.addEventListener("pagehide", function (e) {
    if (e.persisted) return;
    observer.disconnect();
    if (timeline) timeline.stop();
    if (ready) app.destroy(true, { children: true });
    ready = false;
  });
  return function (next, play) {
    state = next;
    paint(play);
  };
};
