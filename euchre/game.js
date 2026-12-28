var GameLogic = (function () {
  var suits = ["S", "H", "C", "D"];
  var ranks = ["9", "T", "J", "Q", "K", "A"];
  var suitNames = { S: "Spades", H: "Hearts", C: "Clubs", D: "Diamonds" };
  var mate = { S: "C", C: "S", D: "H", H: "D" };

  function suit(card, trump) {
    return card === "J" + mate[trump] ? trump : card[1];
  }
  function strength(card, trump, lead) {
    if (card === "J" + trump) return 22;
    if (card === "J" + mate[trump]) return 21;
    return (
      (card[1] === trump ? 14 : card[1] === lead ? 7 : 0) +
      ranks.indexOf(card[0])
    );
  }
  function name(card) {
    return (card[0] === "T" ? "10" : card[0]) + " of " + suitNames[card[1]];
  }
  function deal(s) {
    var deck = s.deals[s.hand - 1];
    s.dealer = (s.hand + 2) % 4;
    s.seat = (s.dealer + 1) % 4;
    s.hands = s.players.map(function (_, i) {
      return deck.slice(i * 5, i * 5 + 5);
    });
    s.up = deck[20];
    s.phase = "offer";
    s.trump = null;
    s.maker = null;
    s.bench = -1;
    s.tricks = [0, 0];
    s.table = [];
    s.sweep = null;
  }
  function setup(ctx) {
    var deck = suits.flatMap(function (u) {
      return ranks.map(function (r) {
        return r + u;
      });
    });
    var s = {
      players: ctx.players.map(function (p) {
        return { id: p.id, name: p.name || "Player" };
      }),
      deals: Array.from({ length: 19 }, function () {
        return ctx.random.shuffle(deck.slice());
      }),
      score: [0, 0],
      hand: 1,
      serial: 0,
      award: null,
      event: "deal",
    };
    deal(s);
    return s;
  }
  function next(s, i) {
    var n = (i + 1) % 4;
    return n === s.bench ? (n + 1) % 4 : n;
  }
  function options(s, i) {
    if (i < 0 || s.phase === "over" || i !== s.seat) return [];
    var out = [];
    if (s.phase === "offer" || s.phase === "call") {
      if (s.phase === "offer" || i !== s.dealer)
        out.push({ decision: { type: "pass" }, label: "Pass" });
      suits.forEach(function (u) {
        if ((u === s.up[1]) !== (s.phase === "offer")) return;
        [false, true].forEach(function (alone) {
          out.push({
            decision: { type: "bid", suit: u, alone: alone },
            label: suitNames[u] + (alone ? " • solo" : " • team"),
          });
        });
      });
      return out;
    }
    var cards = s.hands[i];
    if (s.phase === "play" && s.table.length) {
      var lead = suit(s.table[0].card, s.trump);
      var following = cards.filter(function (c) {
        return suit(c, s.trump) === lead;
      });
      if (following.length) cards = following;
    }
    return cards.map(function (c) {
      return { decision: { type: s.phase, card: c }, label: name(c) };
    });
  }
  function index(s, id) {
    return s.players.findIndex(function (p) {
      return p.id === id;
    });
  }
  function accepts(s, id, d) {
    return (
      d &&
      options(s, index(s, id)).some(function (o) {
        var v = o.decision;
        return (
          Object.keys(v).every(function (k) {
            return v[k] === d[k];
          }) && Object.keys(v).length === Object.keys(d).length
        );
      })
    );
  }
  function collect(s) {
    var lead = suit(s.table[0].card, s.trump);
    var high = s.table.reduce(function (a, b) {
      return strength(b.card, s.trump, lead) > strength(a.card, s.trump, lead)
        ? b
        : a;
    });
    s.tricks[high.seat % 2]++;
    s.seat = high.seat;
    s.sweep = { winner: high.seat, cards: s.table };
    s.table = [];
    s.event = "trick";
    if (s.tricks[0] + s.tricks[1] !== 5) return;
    var team = s.maker % 2;
    var won = s.tricks[team];
    var awarded = won >= 3 ? team : 1 - team;
    var points = won < 3 ? 2 : won < 5 ? 1 : s.bench === -1 ? 2 : 4;
    s.score[awarded] += points;
    s.award = {
      team: awarded,
      points: points,
      hand: s.hand,
      reason: won < 3 ? "Euchred!" : won === 5 ? "Clean sweep!" : "Hand won",
      sweep: s.sweep,
    };
    s.event = "point";
    if (s.score[awarded] >= 10) {
      s.phase = "over";
      return;
    }
    s.hand++;
    deal(s);
  }
  function apply(state, id, d) {
    if (!accepts(state, id, d)) return state;
    var s = JSON.parse(JSON.stringify(state));
    var i = s.seat;
    s.serial++;
    s.event = d.type;
    if (d.type === "pass") {
      if (i === s.dealer) s.phase = "call";
      s.seat = next(s, i);
    } else if (d.type === "bid") {
      s.trump = d.suit;
      s.maker = i;
      if (d.alone) s.bench = (i + 2) % 4;
      if (s.phase === "offer") {
        s.hands[s.dealer].push(s.up);
        s.phase = "discard";
        s.seat = s.dealer;
      } else {
        s.phase = "play";
        s.seat = next(s, s.dealer);
      }
    } else {
      s.hands[i].splice(s.hands[i].indexOf(d.card), 1);
      if (d.type === "discard") {
        s.phase = "play";
        s.seat = next(s, s.dealer);
      } else {
        s.table.push({ seat: i, card: d.card });
        s.seat = next(s, i);
        if (s.table.length === (s.bench < 0 ? 4 : 3)) collect(s);
      }
    }
    return s;
  }
  function project(s, id) {
    var me = index(s, id);
    var view = {
      players: s.players,
      me: me,
      hand: s.hand,
      dealer: s.dealer,
      phase: s.phase,
      up: s.up,
      trump: s.trump,
      maker: s.maker,
      bench: s.bench,
      tricks: s.tricks,
      score: s.score,
      cards: me < 0 ? [] : s.hands[me],
      counts: s.hands.map(function (h) {
        return h.length;
      }),
      table: s.table,
      sweep: s.sweep,
      award: s.award,
      serial: s.serial,
      event: s.event,
    };
    if (id === null) Object.assign(view, { hands: s.hands });
    return { view: view, agentView: view };
  }
  function opportunities(s, id) {
    var i = index(s, id);
    if (i < 0 || s.phase === "over") return [];
    var actions = options(s, i);
    var chat = { channels: ["room"], defaultChannel: "room", memberships: [] };
    if (!actions.length)
      return [
        {
          id: "wait",
          kind: "wait",
          prompt: "Waiting for " + s.players[s.seat].name,
          decision: { type: "none" },
          chat: chat,
        },
      ];
    var prompts = {
      offer: "Order the upcard suit or pass.",
      call: "Pick a different trump suit.",
      discard: "Discard one of your six cards.",
      play: "Play one card. Follow suit if possible.",
    };
    var key = "hand-" + s.hand + "-" + s.serial;
    return [
      {
        id: key,
        kind: "turn",
        prompt: prompts[s.phase],
        decision: { type: "choose", options: actions },
        deadline: { id: key, timeoutMs: 60000, onExpire: actions[0].decision },
        chat: chat,
      },
    ];
  }
  function outcome(s) {
    if (s.phase !== "over") return null;
    return {
      type: "winners",
      playerIds: s.players
        .filter(function (_, i) {
          return i % 2 === s.award.team;
        })
        .map(function (p) {
          return p.id;
        }),
      summary: "Euchre • " + s.score.join(" – "),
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
