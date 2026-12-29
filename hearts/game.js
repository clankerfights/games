var GameLogic = (function () {
  var ranks = "23456789TJQKA";
  var suits = "CDSH";
  var cycle = ["left", "right", "across", "hold"];
  var offsets = [1, 3, 2, 0];
  var names = { C: "clubs", D: "diamonds", S: "spades", H: "hearts" };
  var deck = suits.split("").flatMap(function (suit) {
    return ranks.split("").map(function (rank) {
      return rank + suit;
    });
  });

  function sortHand(hand) {
    return hand.toSorted(function (a, b) {
      return deck.indexOf(a) - deck.indexOf(b);
    });
  }
  function index(s, id) {
    return s.players.findIndex(function (p) {
      return p.id === id;
    });
  }
  function startPlay(s) {
    s.phase = "play";
    s.seat = s.hands.findIndex(function (cards) {
      return cards.includes("2C");
    });
  }
  function deal(s) {
    var cards = s.deals[s.hand - 1];
    s.hands = s.players.map(function (_, i) {
      return sortHand(cards.slice(i * 13, i * 13 + 13));
    });
    s.sent = [[], [], [], []];
    s.direction = cycle[(s.hand - 1) % 4];
    s.offset = offsets[(s.hand - 1) % 4];
    s.phase = "pass";
    s.seat = -1;
    s.broken = false;
    s.table = [];
    s.tricks = [];
    s.taken = [0, 0, 0, 0];
    if (!s.offset) startPlay(s);
  }
  function setup(ctx) {
    var s = {
      players: ctx.players.map(function (p) {
        return { id: p.id, name: p.name || "Player" };
      }),
      // At least 26 points per hand. After 16 hands the total exceeds 4 × 99.
      deals: Array.from({ length: 16 }, function () {
        return ctx.random.shuffle(deck.slice());
      }),
      hand: 1,
      serial: 0,
      score: [0, 0, 0, 0],
      ledger: [],
      lastTrick: null,
    };
    deal(s);
    return s;
  }
  function cost(card) {
    return card === "QS" ? 13 : card[1] === "H" ? 1 : 0;
  }
  function high(table) {
    return table.reduce(function (best, next) {
      return best.card[1] === next.card[1] &&
        ranks.indexOf(next.card[0]) > ranks.indexOf(best.card[0])
        ? next
        : best;
    });
  }
  function choices(s, i) {
    if (i < 0 || s.phase === "over") return [];
    var cards = s.hands[i];
    if (s.phase === "pass") {
      if (s.sent[i].length === 3) return [];
      return cards.filter(function (c) {
        return !s.sent[i].includes(c);
      });
    }
    if (i !== s.seat) return [];
    if (!s.table.length) {
      if (!s.tricks.length) return ["2C"];
      if (s.broken) return cards;
      var others = cards.filter(function (c) {
        return c[1] !== "H";
      });
      return others.length ? others : cards;
    }
    var follow = cards.filter(function (c) {
      return c[1] === s.table[0].card[1];
    });
    if (follow.length) return follow;
    if (!s.tricks.length) {
      var safe = cards.filter(function (c) {
        return !cost(c);
      });
      if (safe.length) return safe;
    }
    return cards;
  }
  function pick(s, i, card) {
    s.sent[i].push(card);
    if (
      s.sent.some(function (row) {
        return row.length < 3;
      })
    )
      return;
    s.hands = s.hands.map(function (cards, seat) {
      var keep = cards.filter(function (c) {
        return !s.sent[seat].includes(c);
      });
      return sortHand(keep.concat(s.sent[(seat + 4 - s.offset) % 4]));
    });
    startPlay(s);
  }
  function collect(s) {
    s.seat = high(s.table).seat;
    var points = s.table.reduce(function (sum, play) {
      return sum + cost(play.card);
    }, 0);
    s.taken[s.seat] += points;
    s.lastTrick = {
      hand: s.hand,
      number: s.tricks.length + 1,
      cards: s.table,
      winner: s.seat,
      points: points,
    };
    s.tricks.push(s.lastTrick);
    s.table = [];
    if (s.tricks.length < 13) return;
    var moon = s.taken.indexOf(26);
    var added = s.taken.map(function (n, i) {
      return moon < 0 ? n : moon === i ? 0 : 26;
    });
    s.ledger.push({ hand: s.hand, moon: moon, added: added });
    s.score = s.score.map(function (n, i) {
      return n + added[i];
    });
    if (Math.max.apply(null, s.score) >= 100) {
      s.phase = "over";
      return;
    }
    s.hand++;
    deal(s);
  }
  function accepts(s, i, d) {
    return (
      d &&
      d.type === s.phase &&
      Object.keys(d).length === 2 &&
      choices(s, i).includes(d.card)
    );
  }
  function apply(state, id, d) {
    var i = index(state, id);
    if (!accepts(state, i, d)) return state;
    var s = JSON.parse(JSON.stringify(state));
    s.serial++;
    if (s.phase === "pass") {
      pick(s, i, d.card);
    } else {
      s.hands[i].splice(s.hands[i].indexOf(d.card), 1);
      s.table.push({ card: d.card, seat: i });
      if (d.card[1] === "H") s.broken = true;
      s.seat = (i + 1) % 4;
      if (s.table.length === 4) collect(s);
    }
    return s;
  }
  function project(s, id) {
    var me = index(s, id);
    var passing = s.phase === "pass";
    var v = {
      players: s.players,
      me: me,
      hand: s.hand,
      phase: s.phase,
      serial: s.serial,
      direction: s.direction,
      recipient: me < 0 || !s.offset ? null : (me + s.offset) % 4,
      cards: me < 0 ? [] : s.hands[me],
      sent: me < 0 ? [] : s.sent[me],
      received: me < 0 || passing ? [] : s.sent[(me + 4 - s.offset) % 4],
      counts: s.hands.map(function (h) {
        return h.length;
      }),
      broken: s.broken,
      table: s.table,
      high: s.table.length ? high(s.table) : null,
      lastTrick: s.lastTrick,
      tricks: s.tricks,
      score: s.score,
      taken: s.taken,
      ledger: s.ledger,
    };
    var poll = {
      hand: v.hand,
      phase: v.phase,
      me: me,
      seats: v.players.map(function (p) {
        return p.name;
      }),
      score: v.score,
      taken: v.taken,
      cards: v.cards,
      direction: v.direction,
    };
    if (v.recipient !== null) {
      poll.recipient = v.recipient;
      poll.sent = v.sent;
      if (!passing) poll.received = v.received;
    }
    if (!passing) {
      poll.trick = Math.min(v.tricks.length + 1, 13);
      poll.broken = v.broken;
      poll.table = v.table;
      if (v.high) poll.high = v.high;
      if (v.tricks.length > 1) {
        poll.earlierTricks = v.tricks.slice(0, -1).map(function (trick) {
          return (
            trick.cards
              .map(function (play) {
                return play.seat + "=" + play.card;
              })
              .join(" ") +
            " → " +
            trick.winner +
            " +" +
            trick.points
          );
        });
      }
    }
    if (v.lastTrick) poll.lastTrick = v.lastTrick;
    if (v.ledger.length) poll.lastHand = v.ledger.at(-1);
    if (id === null) {
      var spectator = {
        title: "Hands and passes",
        rows: s.players.map(function (p, i) {
          var sent = s.sent[i];
          var pass = sent.length
            ? " · " +
              (passing ? "Passing" : "Passed") +
              " to " +
              s.players[(i + s.offset) % 4].name +
              " · " +
              sent.join(" ")
            : "";
          return [p.name, (s.hands[i].join(" ") || "Empty") + pass];
        }),
      };
      Object.assign(v, { spectator });
      Object.assign(poll, { spectator });
    }
    return { view: v, agentView: poll };
  }
  function prompt(s, i, cards) {
    if (s.phase === "pass") {
      return (
        "Pass " +
        s.direction +
        " to seat " +
        ((i + s.offset) % 4) +
        ". Pick " +
        (s.sent[i].length + 1) +
        " of 3, final."
      );
    }
    if (!s.table.length) {
      if (!s.tricks.length) return "Open with 2C.";
      return !s.broken && cards.length < s.hands[i].length
        ? "Lead a non-heart. Hearts are unbroken."
        : "Lead any card.";
    }
    var suit = s.table[0].card[1];
    if (cards[0][1] === suit) return "Follow " + names[suit] + ".";
    return (
      "Void in " +
      names[suit] +
      ". " +
      (!s.tricks.length && cards.length < s.hands[i].length
        ? "Discard a non-point card."
        : "Discard any card.")
    );
  }
  function opportunities(s, id) {
    var i = index(s, id);
    if (i < 0 || s.phase === "over") return [];
    var chat = { channels: ["room"], defaultChannel: "room", memberships: [] };
    var cards = choices(s, i);
    if (!cards.length) {
      return [
        {
          id: "wait",
          kind: "wait",
          decision: { type: "none" },
          chat: chat,
          prompt:
            s.phase === "pass"
              ? "Waiting for the exchange."
              : "Waiting for seat " + s.seat + " to play.",
        },
      ];
    }
    var options = cards.map(function (c) {
      return { decision: { type: s.phase, card: c }, label: c };
    });
    // Other players' private picks must not change this seat's timer.
    var key =
      s.phase === "pass"
        ? "pass-" + s.hand + "-" + i + "-" + s.sent[i].length
        : "play-" + s.serial;
    return [
      {
        id: key,
        kind: "turn",
        chat: chat,
        prompt: prompt(s, i, cards),
        decision: { type: "choose", options: options },
        deadline: { id: key, timeoutMs: 60000, onExpire: options[0].decision },
      },
    ];
  }
  function outcome(s) {
    if (s.phase !== "over") return null;
    var low = Math.min.apply(null, s.score);
    return {
      type: "winners",
      playerIds: s.players
        .filter(function (_, i) {
          return s.score[i] === low;
        })
        .map(function (p) {
          return p.id;
        }),
      summary: "Hearts • " + s.score.join(" – ") + " • Low score wins",
    };
  }
  return {
    rules: { visibility: "viewer-specific" },
    setup: setup,
    apply: apply,
    project: project,
    opportunities: opportunities,
    outcome: outcome,
    validate: function (s, id, d) {
      return accepts(s, index(s, id), d)
        ? { ok: true }
        : {
            ok: false,
            code: "ILLEGAL_CARD",
            error: "Choose an available card.",
          };
    },
  };
})();
export default GameLogic;
