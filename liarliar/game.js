var GameLogic = (function () {
  // Each deck supplies plausible house bluffs without exposing the solution.
  /** @type {Array<[string, string, string[], Array<[string, string]>]>} */
  var decks = [
    [
      "Wild things",
      "an animal",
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
        [
          "The ___ leaves a little pile of cubes every time it poops.",
          "wombat",
        ],
        ["The ___ can taste dinner with the suckers on its arms.", "octopus"],
        [
          "One pink bird feeds its chicks a kind of milk. It’s the ___.",
          "flamingo",
        ],
        [
          "The ___ has a spiral tooth so long it passes for a unicorn horn.",
          "narwhal",
        ],
        [
          "The male ___ has a bill like a duck and a venomous spur on each ankle.",
          "platypus",
        ],
        [
          "In the ___ family, Dad carries the babies in a pouch and gives birth.",
          "seahorse",
        ],
      ],
    ],
    [
      "Out of this world",
      "a world in our solar system",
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
        [
          "On ___, a full turn on its axis takes longer than a trip around the Sun.",
          "Venus",
        ],
        ["A rover sent home a photo of a blue sunset from ___.", "Mars"],
        [
          "Of the eight planets, ___ is the one that spins almost on its side.",
          "Uranus",
        ],
        ["At the north pole of ___, clouds trace a giant hexagon.", "Saturn"],
        ["The Great Red Spot on ___ is actually a raging storm.", "Jupiter"],
        ["On ___, you’d celebrate a birthday every 88 Earth days.", "Mercury"],
      ],
    ],
    [
      "Snack attack",
      "a food",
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
          "A single ___ is a finger. A cluster of these yellow fruits is a hand.",
          "banana",
        ],
        [
          "The ___ is a legume with a nutty name and a starring role in PB&J.",
          "peanut",
        ],
        ["The ___ also goes by the nickname “alligator pear.”", "avocado"],
        [
          "Under that spiky crown, a ___ is a crowd of tiny fruits fused together.",
          "pineapple",
        ],
        [
          "In 1995 NASA sent ___ seedlings into orbit aboard a space shuttle.",
          "potato",
        ],
        [
          "A traditional British toffee ___ is a whole fruit on a stick.",
          "apple",
        ],
      ],
    ],
    [
      "Passport please",
      "a country",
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
          "On a map of Europe, ___ looks enough like a hexagon to earn that nickname.",
          "France",
        ],
        ["Wild kangaroos outnumber people in ___.", "Australia"],
        ["In 1982, ___ had 22 sheep for every person.", "New Zealand"],
        [
          "Some countries stockpile oil. In ___ there’s a strategic maple syrup reserve.",
          "Canada",
        ],
        [
          "A race in Sonkajärvi, ___, pays out the weight of a wife in beer.",
          "Finland",
        ],
        ["A hike along the Inca Trail in ___ can end at Machu Picchu.", "Peru"],
      ],
    ],
    [
      "There’s a word for it",
      "a single word",
      [
        "aglet",
        "tittle",
        "glabella",
        "philtrum",
        "octothorpe",
        "petrichor",
        "vinculum",
        "lunula",
        "ferrule",
        "diastema",
        "finial",
        "grommet",
      ],
      [
        [
          "The little cap that keeps a shoelace from fraying is called the ___.",
          "aglet",
        ],
        ["A typesetter can call the dot above a lowercase i a ___.", "tittle"],
        [
          "That patch of forehead between your eyebrows has a name. It’s the ___.",
          "glabella",
        ],
        ["The groove between your nose and upper lip is your ___.", "philtrum"],
        [
          "At Bell Labs, the # key on a telephone got the unusual name ___.",
          "octothorpe",
        ],
        [
          "The earthy smell when rain hits dry ground is called ___.",
          "petrichor",
        ],
      ],
    ],
    [
      "Party animals",
      "a plural animal name",
      [
        "ferrets",
        "lemurs",
        "jellyfish",
        "flamingos",
        "ravens",
        "hippos",
        "sloths",
        "beavers",
        "hyenas",
        "bats",
        "alpacas",
        "starfish",
        "badgers",
        "pigeons",
      ],
      [
        ["No suits required. A group of ___ is called a business.", "ferrets"],
        ["A gathering of ___ can be called a conspiracy.", "lemurs"],
        ["Ocean trivia! A group of ___ can be called a smack.", "jellyfish"],
        [
          "A crowd of ___ has the collective name “a flamboyance.”",
          "flamingos",
        ],
        ["A group of ___ can be called an unkindness.", "ravens"],
        [
          "There’s a name for a whole bunch of ___ together in a river. A bloat.",
          "hippos",
        ],
      ],
    ],
    [
      "Record breakers",
      "a plural noun",
      [
        "tennis balls",
        "sticky notes",
        "spoons",
        "T-shirts",
        "socks",
        "toothpicks",
        "marshmallows",
        "clothespins",
        "rubber bands",
        "sugar cubes",
        "pencils",
        "bottle caps",
        "coins",
        "drinking straws",
      ],
      [
        [
          "Finley the dog made the record books by fitting six ___ in his mouth.",
          "tennis balls",
        ],
        [
          "In one minute, Taylor Maurer stuck 60 ___ to her face.",
          "sticky notes",
        ],
        ["In 2013, Dalibor Jablanovic balanced 31 ___ on his face.", "spoons"],
        [
          "In 2019, Canadian Ted Hastings wore 260 ___ all at once.",
          "T-shirts",
        ],
        [
          "In Poland, Kamil Kulik managed to wear 184 ___ on one foot.",
          "socks",
        ],
        [
          "In 2018, Joel Strasser managed to fit 3,500 ___ in his beard.",
          "toothpicks",
        ],
      ],
    ],
    [
      "Exit here",
      "a US place name",
      [
        "Chicken",
        "Sandwich",
        "Pie Town",
        "Soda Springs",
        "Normal",
        "Boring",
        "Sleepy Hollow",
        "Eagle Point",
        "Two Forks",
        "Dry Creek",
        "Hiccup",
        "Lost Lake",
        "Pancake",
        "Biscuit Hill",
      ],
      [
        [
          "Legend says Alaska miners couldn’t spell “ptarmigan” so they named the place ___.",
          "Chicken",
        ],
        [
          "Cape Cod’s oldest town sounds like lunch. Welcome to ___, Massachusetts.",
          "Sandwich",
        ],
        [
          "Local lore credits a baker selling desserts for the name of ___, New Mexico.",
          "Pie Town",
        ],
        [
          "Idaho’s famous captive geyser is in the fizzy-sounding city of ___.",
          "Soda Springs",
        ],
        [
          "Illinois State University is in ___, Illinois. Nothing unusual about that.",
          "Normal",
        ],
        [
          "Dull, Scotland, found its perfect match across the Atlantic in ___, Oregon.",
          "Boring",
        ],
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
    var rounds = ctx.random
      .shuffle(decks)
      .slice(0, 5)
      .map(function (deck) {
        var q = ctx.random.pick(deck[3]);
        return {
          category: deck[0],
          style: deck[1],
          question: q[0],
          truth: q[1],
          decoys: ctx.random.shuffle(
            deck[2].filter(function (x) {
              return norm(x) !== norm(q[1]);
            }),
          ),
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
      tallies: ctx.players.map(function () {
        return { correct: 0, fooled: 0 };
      }),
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
      if (item.truth) {
        s.gain[i] += 500;
        if (s.tallies) s.tallies[i].correct++;
      }
      item.authors.forEach(function (a) {
        s.gain[a] += 250;
        if (s.tallies) s.tallies[a].fooled++;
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
      style: q.style || "a short answer",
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
    if (show && i >= 0) {
      var bluff = view.answers.find(function (a) {
        return a.authors.includes(i);
      });
      view.recap = {
        correct: view.answers.some(function (a) {
          return a.id === view.pick && a.truth;
        }),
        fooled: bluff.voters.length,
      };
    }
    if (s.phase === "over" && s.tallies) view.tallies = s.tallies;
    if (id === null) {
      var rows = [["Truth", q.truth]];
      s.players.forEach(function (p, k) {
        var vote = s.choices.find(function (c) {
          return c.id === s.votes[k];
        });
        rows.push([
          p.name,
          (s.lies[k] || "Writing") +
            (vote ? " · Voted for “" + vote.text + "”" : ""),
        ]);
      });
      var spectator = { title: "Bluffs and votes", rows };
      return {
        view: { ...view, spectator },
        agentView: { ...agentPresentation(view), spectator },
      };
    }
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
      style: view.style,
      question: view.question,
      me: view.me,
      mine: view.mine,
      pick: view.pick,
      answers: view.answers,
      standings: view.players.map(function (p, i) {
        var row = { seat: i, name: p.name, score: view.scores[i] };
        if (view.phase !== "over") row.locked = view.submitted[i];
        if (reveal) row.gain = view.gain[i];
        if (view.tallies) {
          row.correct = view.tallies[i].correct;
          row.fooled = view.tallies[i].fooled;
        }
        return row;
      }),
    };
    if (view.recap) poll.recap = view.recap;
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
