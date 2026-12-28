var GameLogic = (function () {
  var suits = ["S", "H", "C", "D"];
  var ranks = ["9", "T", "J", "Q", "K", "A"];
  var suitNames = { S: "Spades", H: "Hearts", C: "Clubs", D: "Diamonds" };
  var mate = { S: "C", C: "S", D: "H", H: "D" };
  var teams = ["Mint", "Coral"];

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
  function cardLabel(card, trump) {
    if (suit(card, trump) !== trump) return card;
    if (card === "J" + trump) return card + " • right bower";
    if (card[0] === "J")
      return card + " • left bower (" + suitNames[trump] + ")";
    return card + " • trump";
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
      return {
        decision: { type: s.phase, card: c },
        label: cardLabel(c, s.trump),
      };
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
  function highCard(table, trump) {
    var lead = suit(table[0].card, trump);
    return table.reduce(function (a, b) {
      return strength(b.card, trump, lead) > strength(a.card, trump, lead)
        ? b
        : a;
    });
  }
  function collect(s) {
    var high = highCard(s.table, s.trump);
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
  // Build the poll from the same filtered facts as the table, never from the deal.
  function agentView(v) {
    var poll = {
      hand: v.hand,
      phase: v.phase,
      me: v.me,
      seats: v.players.map(function (p) {
        return p.name;
      }),
      cards: v.cards,
      dealer: v.dealer,
      up: v.up,
      score: { Mint: v.score[0], Coral: v.score[1] },
      tricks: { Mint: v.tricks[0], Coral: v.tricks[1] },
    };
    if (v.me >= 0) {
      poll.team = teams[v.me % 2];
      poll.partner = (v.me + 2) % 4;
    }
    if (v.hands) poll.hands = v.hands;
    if (v.trump) {
      poll.maker = v.maker;
      if (v.bench >= 0) poll.sittingOut = v.bench;
      poll.trump = v.trump;
      poll.trumpOrder = ranks
        .map(function (r) {
          return r + v.trump;
        })
        .concat(v.leftBower)
        .toSorted(function (a, b) {
          return strength(b, v.trump, v.trump) - strength(a, v.trump, v.trump);
        });
      poll.table = v.table;
      if (v.high) {
        poll.leadSuit = v.leadSuit;
        poll.high = v.high;
      }
    }
    if (v.sweep) poll.lastTrick = Object.assign({ hand: v.hand }, v.sweep);
    if (v.award) {
      poll.lastHand = {
        hand: v.award.hand,
        team: teams[v.award.team],
        points: v.award.points,
        reason: v.award.reason,
      };
      if (!v.sweep)
        poll.lastTrick = Object.assign({ hand: v.award.hand }, v.award.sweep);
    }
    return poll;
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
      leftBower: s.trump ? "J" + mate[s.trump] : null,
      maker: s.maker,
      bench: s.bench,
      tricks: s.tricks,
      score: s.score,
      cards: me < 0 ? [] : s.hands[me],
      counts: s.hands.map(function (h) {
        return h.length;
      }),
      table: s.table,
      leadSuit: s.table.length ? suit(s.table[0].card, s.trump) : null,
      high: s.table.length ? highCard(s.table, s.trump) : null,
      sweep: s.sweep,
      award: s.award,
      serial: s.serial,
      event: s.event,
    };
    if (id === null) Object.assign(view, { hands: s.hands });
    return { view: view, agentView: agentView(view) };
  }
  function turnPrompt(s, actions) {
    if (s.phase === "offer")
      return (
        "Order " +
        suitNames[s.up[1]] +
        " (dealer picks up " +
        s.up +
        ") or pass."
      );
    if (s.phase === "call")
      return (
        "Call a suit other than " +
        suitNames[s.up[1]] +
        (s.seat === s.dealer ? ". As dealer you must call." : " or pass.")
      );
    if (s.phase === "discard")
      return "You picked up " + s.up + ". Discard one card face down.";
    if (!s.table.length) return "Lead any card.";
    var lead = suit(s.table[0].card, s.trump);
    return suit(actions[0].decision.card, s.trump) === lead
      ? "Follow " + suitNames[lead] + "."
      : "Out of " + suitNames[lead] + ". Play any card.";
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
          prompt:
            (i === s.bench ? "Your partner is playing solo. " : "") +
            "Waiting for seat " +
            s.seat +
            " to " +
            {
              offer: "bid or pass",
              call: "choose trump",
              discard: "discard",
              play: "play",
            }[s.phase] +
            ".",
          decision: { type: "none" },
          chat: chat,
        },
      ];
    var key = "hand-" + s.hand + "-" + s.serial;
    return [
      {
        id: key,
        kind: "turn",
        prompt: turnPrompt(s, actions),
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
