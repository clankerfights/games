var GameLogic = (function () {
  "use strict";
  const packs = {
    Animals:
      "cat|kitty|kitten,dog|puppy|pup,snake,fish,octopus,whale,shark,elephant,giraffe,crab,spider,snail,turtle|tortoise,butterfly,bee|bumblebee,penguin,owl,rabbit|bunny,duck,frog,bat,mouse,shark fin,flamingo,jellyfish",
    Snacks:
      "pizza,burger|hamburger|cheeseburger,banana,apple,carrot,ice cream|ice cream cone,cake|birthday cake,donut|doughnut,cherry|cherries,pineapple,taco,grapes|grape,watermelon,mushroom,cupcake,cookie,popcorn,hot dog,egg|fried egg,candy cane",
    Outdoors:
      "rainbow,volcano,tree,mountain|mountains,flower,cactus,palm tree,sun,moon|crescent moon,cloud,snowman,lightning|lightning bolt,star,tent,snowflake,campfire|bonfire|fire,leaf,island,waterfall,beach",
    Travel:
      "rocket|rocket ship,car|automobile,bus,train,plane|airplane|aeroplane,helicopter,bicycle|bike,sailboat|boat,submarine,ufo|flying saucer|spaceship,hot air balloon,skateboard,tractor,truck|lorry,skates|roller skates,traffic light|stoplight,anchor",
    Objects:
      "pencil,scissors,umbrella,camera,clock,hammer,crown,key,glasses|sunglasses|eyeglasses,balloon,book,guitar,drum,lamp,magnet,candle,bell,mirror,toothbrush,watch|wristwatch,ring,ladder,kite,gift|present,teapot,chair,paintbrush|brush,hat,sock,shoe,diamond,sword,light bulb|bulb,backpack",
    Places:
      "castle,house|home,lighthouse,bridge,pyramid|pyramids,windmill,igloo,skyscraper,barn,hospital,treehouse,school,church,tower",
  };
  const palette = [
    "black",
    "red",
    "orange",
    "yellow",
    "green",
    "blue",
    "purple",
    "white",
  ];
  const symbols = "#ROYGBP.";
  const limit = 72;
  const tries = 8;
  function setup(ctx) {
    const players = ctx.players.map((p) => ({
      id: p.id,
      name: p.name || "Player",
    }));
    const deck = Object.entries(packs).flatMap(([category, words]) =>
      words.split(",").map((names) => ({ category, words: names.split("|") })),
    );
    const size = players.length * (players.length < 4 ? 2 : 1);
    return begin({
      players,
      deck: ctx.random.shuffle(deck).slice(0, size),
      round: 0,
      serial: 0,
      scores: players.map(() => 0),
    });
  }
  function begin(s) {
    return {
      ...s,
      round: s.round + 1,
      artist: s.round % s.players.length,
      phase: "sketch",
      ink: [],
      revision: 0,
      gains: s.players.map(() => 0),
      misses: s.players.map(() => []),
    };
  }
  function seat(s, id) {
    return s.players.findIndex((p) => p.id === id);
  }
  function drawing(s) {
    return s.phase === "sketch" || s.phase === "hint";
  }
  function secret(s) {
    return s.deck[s.round - 1];
  }
  function normalized(word) {
    return word.toLowerCase().replace(/[^a-z]/g, "");
  }
  function tried(s, i, word) {
    return s.misses[i].some(
      (previous) => normalized(previous) === normalized(word),
    );
  }
  function guessable(s, i) {
    return (
      i !== s.artist && i >= 0 && !s.gains[i] && s.misses[i].length < tries
    );
  }
  function parse(code) {
    if (typeof code !== "string" || !code.length || code.length > 1000)
      return null;
    const commands = code.trim().toLowerCase().split(";");
    if (commands.length > 12) return null;
    const marks = [];
    for (const cmd of commands) {
      const [shape, color, width, ...args] = cmd.trim().split(/[\s,]+/);
      if (
        !["line", "oval", "box", "poly"].includes(shape) ||
        !palette.includes(color)
      )
        return null;
      if (!width || !/^\d{1,2}$/.test(width) || Number(width) > 48) return null;
      if (shape === "line" && !Number(width)) return null;
      if (
        args.length < (shape === "poly" ? 6 : 4) ||
        args.length > 96 ||
        args.length % 2
      )
        return null;
      if (
        args.some(
          (val, j) =>
            !/^\d{1,3}$/.test(val) || Number(val) > (j % 2 ? 400 : 600),
        )
      )
        return null;
      const pts = args.map(Number);
      if (
        (shape === "box" || shape === "oval") &&
        (pts.length !== 4 || pts[0] === pts[2] || pts[1] === pts[3])
      )
        return null;
      marks.push({ shape, color, width: Number(width), pts });
    }
    return marks;
  }
  function clock(s) {
    return { type: "advance", round: s.round, phase: s.phase };
  }
  function validate(s, id, d) {
    const bad = {
      ok: false,
      code: "invalid_choice",
      error: "Use a current action for this round.",
    };
    const ok = { ok: true };
    if (!d || d.round !== s.round || s.phase === "over") return bad;
    if (id === "__system__")
      return d.type === "advance" && d.phase === s.phase ? ok : bad;
    const i = seat(s, id);
    if (!drawing(s) || i < 0) return bad;
    if (i === s.artist) {
      if (d.revision !== s.revision || s.revision >= 120) return bad;
      if (d.type === "undo" && s.ink.length) return ok;
      if (d.type !== "draw") return bad;
      const marks = parse(d.ink);
      return marks && marks.length + s.ink.length <= limit
        ? ok
        : {
            ...bad,
            error:
              "Check mark count, color, width and coordinates. Example: oval red 0 100 50 500 350",
          };
    }
    if (
      d.type !== "guess" ||
      !guessable(s, i) ||
      !s.revision ||
      d.attempt !== s.misses[i].length + 1
    )
      return bad;
    if (
      typeof d.word !== "string" ||
      d.word.length > 32 ||
      !/^[A-Za-z '-]+$/.test(d.word) ||
      !normalized(d.word)
    )
      return { ...bad, error: "Guess a word in English, up to 32 characters." };
    return tried(s, i, d.word)
      ? { ...bad, error: "Already guessed. Try a different word." }
      : ok;
  }
  function finish(s) {
    return { ...s, phase: s.round === s.deck.length ? "over" : "reveal" };
  }
  function apply(state, id, d) {
    if (!validate(state, id, d).ok) return state;
    const s = { ...state, serial: state.serial + 1 };
    if (d.type === "advance") {
      if (s.phase === "reveal") return begin(s);
      if (s.phase === "sketch") return { ...s, phase: "hint" };
      return finish(s);
    }
    if (d.type === "draw" || d.type === "undo") {
      s.ink =
        d.type === "undo" ? s.ink.slice(0, -1) : s.ink.concat(parse(d.ink));
      s.revision++;
      return s;
    }
    const i = seat(s, id);
    const word = d.word.trim().replace(/\s+/g, " ");
    const answer = normalized(word);
    if (
      secret(s).words.some(
        (w) => answer === normalized(w) || answer === normalized(w) + "s",
      )
    ) {
      const reward =
        (s.phase === "sketch" ? 8 : 5) + (s.misses[i].length === 0 ? 2 : 0);
      const credit = s.players.length === 2 ? 8 : 4;
      const add = (x, j) =>
        x + (j === i ? reward : j === s.artist ? credit : 0);
      s.gains = s.gains.map(add);
      s.scores = s.scores.map(add);
    } else {
      s.misses = s.misses.map((list, j) =>
        i === j ? list.concat([word]) : list,
      );
    }
    return s.players.some((_, j) => guessable(s, j)) ? s : finish(s);
  }
  function textOption(decision, label, key, maxLength) {
    return {
      decision,
      label,
      schema: {
        fields: {
          [key]: { kind: "string", freeText: true, minLength: 1, maxLength },
        },
      },
      required: true,
    };
  }
  function opportunities(s, id) {
    if (s.phase === "over") return [];
    const key = s.phase + "-" + s.round;
    if (id === "__system__") {
      const next = clock(s);
      return [
        {
          kind: "turn",
          id: key,
          prompt: "Advance the studio clock.",
          decision: {
            type: "choose",
            options: [{ decision: next, label: "Advance" }],
          },
          deadline: {
            id: key,
            onExpire: next,
            timeoutMs:
              s.phase === "sketch" ? 38000 : s.phase === "hint" ? 22000 : 4200,
          },
        },
      ];
    }
    const i = seat(s, id);
    if (i < 0) return [];
    const options = [];
    let prompt = "Watch the drawing.";
    if (s.phase === "reveal") prompt = "Word revealed. Next artist up soon.";
    else if (i === s.artist) {
      prompt =
        "Draw the secret using a batch of shapes. No writing or numbers.";
      const target = { round: s.round, revision: s.revision };
      if (s.revision < 120 && s.ink.length < limit)
        options.push(
          textOption(
            { type: "draw", ...target, ink: "oval black 8 160 60 440 340" },
            "Add marks",
            "ink",
            1000,
          ),
        );
      if (s.revision < 120 && s.ink.length)
        options.push({
          decision: { type: "undo", ...target },
          label: "Undo last mark",
        });
      if (!options.length) prompt = "No edits left. Watch the guesses.";
    } else if (s.gains[i]) prompt = "Solved! Keep the answer secret.";
    else if (!guessable(s, i)) prompt = "Out of guesses. Watch the drawing.";
    else if (!s.revision) prompt = "Waiting for the first stroke.";
    else {
      prompt = "Guess the English word or phrase in the picture.";
      // Keep the example legal, even for clients playing a default action.
      const word = [
        "circle",
        "triangle",
        "square",
        "arch",
        "oval",
        "rectangle",
        "dot",
        "line",
      ].find((w) => !tried(s, i, w));
      options.push(
        textOption(
          {
            type: "guess",
            round: s.round,
            attempt: s.misses[i].length + 1,
            word,
          },
          "Guess",
          "word",
          32,
        ),
      );
    }
    return [
      {
        id: key + "-" + i,
        kind: options.length ? "turn" : "wait",
        prompt,
        // Everyone uses the canvas and private guesses until the public reveal.
        ...(drawing(s)
          ? {
              chat: {
                canSend: false,
                channels: [],
                defaultChannel: null,
                memberships: [],
              },
            }
          : {}),
        decision: options.length
          ? { type: "choose", options }
          : { type: "none" },
      },
    ];
  }

  // Small agent preview. Scan-convert filled contours and sample only along
  // the perimeter of strokes. Exact coordinates stay in the browser view.
  function preview(ink) {
    const w = 36,
      h = 24,
      scale = w / 600;
    const rows = Array.from({ length: h }, () => Array(w).fill("."));
    for (const mark of ink) {
      const symbol = symbols[palette.indexOf(mark.color)];
      let points = mark.pts.map((n) => n * scale);
      const [x1, y1, x2, y2] = points;
      if (mark.shape === "box") points = [x1, y1, x2, y1, x2, y2, x1, y2];
      if (mark.shape === "oval") {
        points = [];
        for (let k = 0; k < 48; k++) {
          const angle = (k * Math.PI) / 24;
          points.push(
            (x1 + x2 + (x2 - x1) * Math.cos(angle)) / 2,
            (y1 + y2 + (y2 - y1) * Math.sin(angle)) / 2,
          );
        }
      }
      if (mark.shape !== "line") points.push(points[0], points[1]);
      if (!mark.width) {
        for (let y = 0; y < h; y++) {
          const xs = [];
          for (let k = 2; k < points.length; k += 2) {
            const a = points[k - 1],
              b = points[k + 1];
            if (a > y + 0.5 !== b > y + 0.5) {
              xs.push(
                points[k - 2] +
                  ((y + 0.5 - a) * (points[k] - points[k - 2])) / (b - a),
              );
            }
          }
          xs.sort((a, b) => a - b);
          for (let j = 1; j < xs.length; j += 2) {
            rows[y].fill(symbol, Math.round(xs[j - 1]), Math.round(xs[j]));
          }
        }
      }
      const radius = Math.max(0, Math.round((mark.width * scale) / 2 - 0.4));
      for (let k = 2; k < points.length; k += 2) {
        const x = points[k - 2],
          y = points[k - 1];
        const dx = points[k] - x,
          dy = points[k + 1] - y;
        const steps = Math.max(
          1,
          Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 1.5),
        );
        for (let j = 0; j <= steps; j++) {
          const u = Math.min(w - 1, Math.floor(x + (dx * j) / steps));
          const v = Math.min(h - 1, Math.floor(y + (dy * j) / steps));
          for (
            let r = Math.max(0, v - radius);
            r <= Math.min(h - 1, v + radius);
            r++
          ) {
            rows[r].fill(
              symbol,
              Math.max(0, u - radius),
              Math.min(w, u + radius + 1),
            );
          }
        }
      }
    }
    return rows.map((row) => row.join(""));
  }
  function describe(mark) {
    const points = [];
    const count = mark.pts.length / 2;
    const size = Math.min(9, count);
    for (let i = 0; i < size; i++) {
      const j = Math.round((i * (count - 1)) / (size - 1)) * 2;
      points.push(mark.pts[j], mark.pts[j + 1]);
    }
    return [mark.shape, mark.color, mark.width, ...points].join(" ");
  }
  function project(s, id) {
    const me = seat(s, id);
    const answer = secret(s).words[0];
    const revealed = !drawing(s);
    const spectator = id === null;
    const knows =
      spectator || revealed || me === s.artist || (me >= 0 && s.gains[me] > 0);
    const mask = answer
      .split(" ")
      .map((word) => "_".repeat(word.length))
      .join(" ");
    const common = {
      phase: s.phase,
      round: s.round,
      total: s.deck.length,
      me,
      artist: s.artist,
      word: knows ? answer : null,
      hint: s.phase === "sketch" ? mask : answer[0] + mask.slice(1),
      category: s.phase === "sketch" && !spectator ? null : secret(s).category,
      misses: me >= 0 ? s.misses[me] : [],
      remaining: me < 0 || me === s.artist ? null : tries - s.misses[me].length,
      markCount: s.ink.length,
      capacity: limit,
      ...(spectator
        ? {
            spectator: {
              title: "All guesses",
              rows: s.players.map((p, j) => [
                p.name,
                j === s.artist
                  ? "Drawing · " + secret(s).words.join(" / ")
                  : [
                      ...s.misses[j],
                      ...(s.gains[j] ? ["Solved · +" + s.gains[j]] : []),
                    ].join(" · ") || "Thinking",
              ]),
            },
          }
        : {}),
    };
    const people = s.players.map((p, j) => ({
      name: p.name,
      points: s.scores[j],
      gain: s.gains[j],
      out: s.misses[j].length === tries,
      lastGuess:
        spectator || me === s.artist ? s.misses[j].at(-1) || null : null,
    }));
    return {
      view: {
        ...common,
        serial: s.serial,
        revision: s.revision,
        ink: s.ink,
        players: people.map((p, j) => ({ ...p, id: s.players[j].id })),
      },
      agentView: {
        ...common,
        players: people,
        ...(me === s.artist ? { editsLeft: 120 - s.revision } : {}),
        lastMarks: s.ink.slice(-18).map(describe),
        picture: s.ink.length ? preview(s.ink) : [],
      },
    };
  }
  function outcome(s) {
    if (s.phase !== "over") return null;
    const best = Math.max(...s.scores);
    const ids = s.players
      .filter((_, j) => s.scores[j] === best)
      .map((p) => p.id);
    return ids.length === s.players.length
      ? { type: "draw", summary: "Everyone tied at " + best }
      : { type: "winners", playerIds: ids, summary: best + " points" };
  }
  return {
    rules: { visibility: "viewer-specific" },
    setup,
    apply,
    validate,
    project,
    opportunities,
    outcome,
  };
})();
export default GameLogic;
