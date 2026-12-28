var GameLogic = (function () {
  // Each deck supplies plausible house bluffs without exposing the solution.
  /** @type {Array<[string, string[], Array<[string, string]>]>} */
  var decks = [
    [
      "Wild things",
      [
        "wombat",
        "platypus",
        "panda",
        "koala",
        "sloth",
        "octopus",
        "narwhal",
        "seahorse",
        "flamingo",
        "armadillo",
        "hedgehog",
        "jellyfish",
        "otter",
        "opossum",
      ],
      [
        ["What Australian animal is famous for cube-shaped poop?", "wombat"],
        [
          "Which sea creature can taste with the suckers on its arms?",
          "octopus",
        ],
        ["Which long-legged bird feeds its chicks a kind of milk?", "flamingo"],
        [
          "Which Arctic whale has a spiral tusk that looks like a unicorn horn?",
          "narwhal",
        ],
        [
          "Which duck-billed mammal lays eggs and has venomous ankle spurs?",
          "platypus",
        ],
        ["Which tiny fish has a dad who gives birth from a pouch?", "seahorse"],
      ],
    ],
    [
      "Out of this world",
      [
        "Venus",
        "Mercury",
        "Mars",
        "Earth",
        "Jupiter",
        "Saturn",
        "Neptune",
        "Uranus",
        "Pluto",
        "Titan",
        "Europa",
        "Triton",
        "Io",
        "Ganymede",
      ],
      [
        ["On which planet is one full rotation longer than its year?", "Venus"],
        ["On which planet did a rover photograph a blue sunset?", "Mars"],
        ["Which planet spins nearly on its side?", "Uranus"],
        [
          "Which planet has a giant hexagonal storm at its north pole?",
          "Saturn",
        ],
        ["Which planet has a storm called the Great Red Spot?", "Jupiter"],
        [
          "Which planet takes just 88 Earth days to go around the Sun?",
          "Mercury",
        ],
      ],
    ],
    [
      "Snack attack",
      [
        "banana",
        "pineapple",
        "tomato",
        "avocado",
        "potato",
        "cucumber",
        "peach",
        "carrot",
        "peanut",
        "coconut",
        "pumpkin",
        "apple",
        "orange",
        "lemon",
        "mango",
        "watermelon",
      ],
      [
        [
          "Which yellow fruit is a berry and grows in bunches called hands?",
          "banana",
        ],
        [
          "What nut in a popular sandwich spread is actually a legume?",
          "peanut",
        ],
        ["Which fruit goes by the nickname “alligator pear”?", "avocado"],
        [
          "What tropical fruit is built from many little fruits fused together under a spiky crown?",
          "pineapple",
        ],
        [
          "What vegetable’s seedlings flew on a NASA space shuttle in 1995?",
          "potato",
        ],
        [
          "What fruit is traditionally hidden inside a toffee coating on a stick in autumn?",
          "apple",
        ],
      ],
    ],
    [
      "Passport please",
      [
        "Sweden",
        "Iceland",
        "Australia",
        "New Zealand",
        "Italy",
        "Greece",
        "France",
        "Canada",
        "Japan",
        "Denmark",
        "Finland",
        "Peru",
        "Brazil",
        "Egypt",
        "India",
        "Mexico",
        "Norway",
      ],
      [
        [
          "Which country is nicknamed the Hexagon for its shape on a map of Europe?",
          "France",
        ],
        ["Which country is home to more kangaroos than people?", "Australia"],
        ["Which country had 22 sheep per person in 1982?", "New Zealand"],
        ["Which country keeps a strategic reserve of maple syrup?", "Canada"],
        [
          "Which country hosts a wife-carrying race with a prize paid in beer?",
          "Finland",
        ],
        ["In which country could you hike up to Machu Picchu?", "Peru"],
      ],
    ],
  ];
  function norm(t) {
    return t.trim().toLowerCase().replace(/\s+/g, " ");
  }
  function seat(s, id) {
    return s.players.findIndex(function (p) {
      return p.id === id;
    });
  }
  function setup(ctx) {
    var n = ctx.players.length;
    var pool = decks.flatMap(function (deck) {
      return deck[2].map(function (q) {
        return {
          category: deck[0],
          question: q[0],
          truth: q[1],
          decoys: deck[1].filter(function (x) {
            return x !== q[1];
          }),
        };
      });
    });
    var rounds = ctx.random
      .shuffle(pool)
      .slice(0, 5)
      .map(function (q) {
        return {
          category: q.category,
          question: q.question,
          truth: q.truth,
          decoys: ctx.random.shuffle(q.decoys),
          order: ctx.random.shuffle(
            Array.from({ length: n + 2 }, function (_, i) {
              return i;
            }),
          ),
        };
      });
    var s = {
      players: ctx.players.map(function (p) {
        return { id: p.id, name: p.name || "Player" };
      }),
      rounds: rounds,
      round: 1,
      serial: 0,
      scores: Array(n).fill(0),
    };
    reset(s);
    return s;
  }
  function reset(s) {
    s.phase = "writing";
    s.lies = s.players.map(function () {
      return null;
    });
    s.votes = s.players.map(function () {
      return null;
    });
    s.ready = s.players.map(function () {
      return false;
    });
    s.choices = [];
    s.gain = s.scores.map(function () {
      return 0;
    });
  }
  function ballot(s) {
    var q = s.rounds[s.round - 1];
    var house = q.decoys.find(function (x) {
      return !s.lies.some(function (l) {
        return norm(l) === norm(x);
      });
    });
    var texts = s.lies.concat([q.truth, house]);
    q.order.forEach(function (i) {
      var text = texts[i];
      var item = s.choices.find(function (c) {
        return norm(c.text) === norm(text);
      });
      if (!item) {
        item = {
          id: "r" + s.round + "-" + s.choices.length,
          text: text,
          authors: [],
          truth: i === s.players.length,
        };
        s.choices.push(item);
      }
      if (i < s.players.length) item.authors.push(i);
    });
    s.phase = "voting";
  }
  function resolve(s) {
    s.votes.forEach(function (v, i) {
      var item = s.choices.find(function (c) {
        return c.id === v;
      });
      if (item.truth) s.gain[i] += 500;
      item.authors.forEach(function (a) {
        s.gain[a] += 250;
      });
    });
    s.scores = s.scores.map(function (x, i) {
      return x + s.gain[i];
    });
    s.phase = s.round === s.rounds.length ? "over" : "results";
  }
  function choices(s, i) {
    if (i < 0) return [];
    var q = s.rounds[s.round - 1];
    if (s.phase === "writing" && s.lies[i] === null)
      return [
        {
          label: "Invent an answer",
          decision: { type: "write", text: q.decoys[i] },
          schema: {
            fields: {
              text: {
                kind: "string",
                freeText: true,
                minLength: 1,
                maxLength: 36,
              },
            },
          },
          required: true,
        },
      ];
    if (s.phase === "voting" && s.votes[i] === null)
      return s.choices
        .filter(function (c) {
          return !c.authors.includes(i);
        })
        .map(function (c) {
          return {
            decision: { type: "vote", optionId: c.id },
            label: "vote(" + c.id + ")",
          };
        });
    if (s.phase === "results" && !s.ready[i])
      return [
        { decision: { type: "ready", round: s.round }, label: "Next round" },
      ];
    return [];
  }
  function accepts(s, id, d) {
    var list = choices(s, seat(s, id));
    if (!d || !list.length) return false;
    if (d.type === "write" && s.phase === "writing")
      return (
        typeof d.text === "string" &&
        d.text.length <= 36 &&
        norm(d.text).length > 0 &&
        norm(d.text) !== norm(s.rounds[s.round - 1].truth)
      );
    return list.some(function (o) {
      return (
        o.decision.type === d.type &&
        (d.type === "vote"
          ? o.decision.optionId === d.optionId
          : d.type === "ready" && s.round === d.round)
      );
    });
  }
  function apply(state, id, d) {
    if (!accepts(state, id, d)) return state;
    var s = JSON.parse(JSON.stringify(state));
    var i = seat(s, id);
    s.serial++;
    if (d.type === "write") {
      s.lies[i] = d.text.trim().replace(/\s+/g, " ");
      if (s.lies.every(Boolean)) ballot(s);
    } else if (d.type === "vote") {
      s.votes[i] = d.optionId;
      if (s.votes.every(Boolean)) resolve(s);
    } else {
      s.ready[i] = true;
      if (s.ready.every(Boolean)) {
        s.round++;
        reset(s);
      }
    }
    return s;
  }
  function project(s, id) {
    var i = seat(s, id);
    var q = s.rounds[s.round - 1];
    var show = s.phase === "results" || s.phase === "over";
    var view = {
      phase: s.phase,
      me: i,
      players: s.players,
      round: s.round,
      total: s.rounds.length,
      category: q.category,
      question: q.question,
      scores: s.scores,
      gain: s.gain,
      serial: s.serial,
      mine: i < 0 ? null : s.lies[i],
      pick: i < 0 ? null : s.votes[i],
      submitted: (s.phase === "writing"
        ? s.lies
        : s.phase === "voting"
          ? s.votes
          : s.ready
      ).map(Boolean),
      answers: s.choices.map(function (c) {
        if (!show) return { id: c.id, text: c.text };
        return {
          id: c.id,
          text: c.text,
          truth: c.truth,
          authors: c.authors,
          voters: s.players
            .map(function (_, k) {
              return k;
            })
            .filter(function (k) {
              return s.votes[k] === c.id;
            }),
        };
      }),
    };
    return { view: view, agentView: agentPresentation(view) };
  }
  // Derive the poll solely from the filtered presentation. In particular,
  // neither a prompt nor a tool label should be supplied by a bluff writer.
  function agentPresentation(view) {
    var reveal = view.phase === "results" || view.phase === "over";
    var poll = {
      round: view.round,
      total: view.total,
      phase: view.phase,
      category: view.category,
      question: view.question,
      me: view.me,
      mine: view.mine,
      pick: view.pick,
      answers: view.answers,
      standings: view.players.map(function (p, i) {
        var row = { seat: i, name: p.name, score: view.scores[i] };
        if (view.phase !== "over") row.locked = view.submitted[i];
        if (reveal) row.gain = view.gain[i];
        return row;
      }),
    };
    if (reveal && view.me >= 0) {
      var bluff = view.answers.find(function (a) {
        return a.authors.includes(view.me);
      });
      poll.recap = {
        correct: view.answers.some(function (a) {
          return a.id === view.pick && a.truth;
        }),
        fooled: bluff.voters.length,
      };
    }
    return poll;
  }
  function opportunities(s, id) {
    var i = seat(s, id);
    if (i < 0 || s.phase === "over") return [];
    var list = choices(s, i);
    var chat = { channels: ["room"], defaultChannel: "room", memberships: [] };
    if (!list.length)
      return [
        {
          id: "wait",
          kind: "wait",
          prompt:
            s.phase === "writing"
              ? "Bluff locked. Waiting for the ballot."
              : s.phase === "voting"
                ? "Vote locked. Waiting for the reveal."
                : "Ready. Waiting for the next question.",
          decision: { type: "none" },
          chat: chat,
        },
      ];
    var key = s.phase + "-" + s.round + "-" + i;
    return [
      {
        id: key,
        kind: "turn",
        prompt:
          s.phase === "writing"
            ? "Invent a believable false answer in 1–36 characters."
            : s.phase === "voting"
              ? "Vote for the ID of the true answer."
              : "Ready for the next question?",
        decision: { type: "choose", options: list },
        deadline: {
          id: key,
          timeoutMs: s.phase === "results" ? 6500 : 60000,
          onExpire: list[0].decision,
        },
        chat: chat,
      },
    ];
  }
  function outcome(s) {
    if (s.phase !== "over") return null;
    var best = Math.max.apply(null, s.scores);
    var ids = s.players
      .filter(function (_, i) {
        return s.scores[i] === best;
      })
      .map(function (p) {
        return p.id;
      });
    return ids.length === s.players.length
      ? { type: "draw", summary: "All tied at " + best }
      : { type: "winners", playerIds: ids, summary: best + " points" };
  }
  return {
    rules: { visibility: "viewer-specific" },
    setup: setup,
    apply: apply,
    project: project,
    opportunities: opportunities,
    outcome: outcome,
    validate: function (s, id, d) {
      return accepts(s, id, d)
        ? { ok: true }
        : {
            ok: false,
            error: "Try a different bluff or pick an available answer.",
            code: "invalid_choice",
          };
    },
  };
})();
export default GameLogic;
