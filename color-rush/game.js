var GameLogic = (function () {
  var colors = ["Red", "Gold", "Mint", "Blue", "Grape"];
  var faces = ["1", "2", "3", "4", "5", "Flip", "Zap"];

  function setup(ctx) {
    var pack = colors.flatMap(function (color) {
      return faces.map(function (face) {
        return color + " " + face;
      });
    });
    var deck = ctx.random.shuffle(pack.concat(pack, Array(4).fill("Prism")));
    var track = [];
    while (track.length < 2) {
      var pos = deck.findIndex(function (c) {
        return / [1-5]$/.test(c);
      });
      track.push(deck.splice(pos, 1)[0]);
    }
    // Searching for numbers brings skipped powers to the front. Mix them
    // back in before dealing so the first seat gets an unbiased hand.
    deck = ctx.random.shuffle(deck);
    return {
      players: ctx.players.map(function (p) {
        return { id: p.id, name: p.name || "Player" };
      }),
      hands: ctx.players.map(function () {
        return deck.splice(0, 6);
      }),
      deck: deck,
      track: track,
      direction: 1,
      seat: 0,
      serial: 0,
      phase: "play",
      recent: [],
    };
  }

  function index(s, id) {
    return s.players.findIndex(function (p) {
      return p.id === id;
    });
  }

  // A duplicate is the same decision. At most 14 same-color cards,
  // 6 other face matches and 4 Prism colors overlap on a single turn.
  function choices(s) {
    var hand = new Set(s.hands[s.seat]);
    var options = [];
    hand.forEach(function (card) {
      if (card === "Prism") return;
      var parts = card.split(" ");
      var matches = s.track.filter(function (c) {
        var target = c.split(" ");
        return parts[0] === target[0] || parts[1] === target[1];
      });
      if (!matches.length) return;
      var rush = matches.length === 2;
      options.push({
        decision: { type: rush ? "rush" : "play", card: card },
        label: card + (rush ? " • Rush" : ""),
      });
    });
    if (hand.has("Prism")) {
      colors.forEach(function (color) {
        if (s.track[1].startsWith(color + " ")) return;
        options.push({
          decision: { type: "wild", color: color },
          label: "Prism → " + color,
        });
      });
    }
    if (!options.length)
      options.push({ decision: { type: "draw" }, label: "Draw one" });
    return options;
  }

  function legal(s, id, d) {
    return (
      s.phase === "play" &&
      s.players[s.seat].id === id &&
      d &&
      choices(s).some(function (o) {
        var a = o.decision;
        return (
          Object.keys(a).length === Object.keys(d).length &&
          Object.keys(a).every(function (k) {
            return a[k] === d[k];
          })
        );
      })
    );
  }

  function neighbor(s) {
    return (s.seat + s.direction + s.players.length) % s.players.length;
  }

  function apply(state, id, d) {
    if (!legal(state, id, d)) return state;
    var s = JSON.parse(JSON.stringify(state));
    var hand = s.hands[s.seat];
    var event = { seat: s.seat, type: d.type };
    var again = d.type === "rush";
    if (d.type === "draw") {
      hand.push(s.deck.pop());
    } else {
      var wild = d.type === "wild";
      hand.splice(hand.indexOf(wild ? "Prism" : d.card), 1);
      event.card = wild ? d.color + " Prism" : d.card;
      s.track = [s.track[1], event.card];
      var face = event.card.split(" ")[1];
      if (face === "Flip") {
        s.direction *= -1;
        if (s.players.length === 2) again = true;
      } else if (face === "Zap") {
        event.zapped = neighbor(s);
        s.hands[event.zapped].push(s.deck.pop());
      }
    }
    s.serial++;
    s.recent = s.recent.slice(-2).concat(event);
    if (!hand.length || !s.deck.length) s.phase = "over";
    else if (!again) s.seat = neighbor(s);
    return s;
  }

  function project(s, id) {
    var me = index(s, id);
    var facts = {
      me: me,
      phase: s.phase,
      track: s.track,
      direction: s.direction,
      hand: me < 0 ? [] : s.hands[me],
      ...(id === null
        ? {
            spectator: {
              title: "All hands",
              rows: s.players.map(function (p, i) {
                return [p.name, s.hands[i].join(" · ") || "Empty"];
              }),
            },
          }
        : {}),
      counts: s.hands.map(function (h) {
        return h.length;
      }),
      remaining: s.deck.length,
      recent: s.recent,
    };
    return {
      view: Object.assign({ players: s.players, serial: s.serial }, facts),
      agentView: Object.assign(
        {
          seats: s.players.map(function (p) {
            return p.name;
          }),
        },
        facts,
      ),
    };
  }

  function opportunities(s, id) {
    var i = index(s, id);
    if (i < 0 || s.phase === "over") return [];
    var chat = { channels: ["room"], defaultChannel: "room", memberships: [] };
    if (i !== s.seat)
      return [
        {
          id: "wait",
          kind: "wait",
          prompt: "Waiting for seat " + s.seat + ".",
          decision: { type: "none" },
          chat: chat,
        },
      ];
    var options = choices(s);
    var key = "card-" + s.serial;
    return [
      {
        id: key,
        kind: "turn",
        prompt:
          options[0].decision.type === "draw"
            ? "No match. Draw one and pass."
            : "Match either card. Rush grants another turn.",
        decision: { type: "choose", options: options },
        deadline: { id: key, timeoutMs: 60000, onExpire: options[0].decision },
        chat: chat,
      },
    ];
  }

  function outcome(s) {
    if (s.phase !== "over") return null;
    var fewest = Math.min.apply(
      null,
      s.hands.map(function (h) {
        return h.length;
      }),
    );
    return {
      type: "winners",
      playerIds: s.players
        .filter(function (_, i) {
          return s.hands[i].length === fewest;
        })
        .map(function (p) {
          return p.id;
        }),
      summary: !fewest ? "Empty hand!" : "Pile gone • " + fewest + " left",
    };
  }
  return {
    rules: { visibility: "viewer-specific" },
    setup: setup,
    apply: apply,
    project: project,
    opportunities: opportunities,
    outcome: outcome,
  };
})();
export default GameLogic;
