var GameLogic = (function () {
  var files = "abcdefgh";
  var colors = ["White", "Black"];
  var backRank = "RNBQKBNR";
  var corners = { 0: "Q", 7: "K", 56: "q", 63: "k" };

  // Squares run from a1 = 0 to h8 = 63. Precompute the rays once for both
  // movement and attacks, so sliders cannot wrap around a board edge.
  function square(i) {
    return files[i % 8] + (1 + (i >> 3));
  }
  function offset(i, x, y) {
    var f = (i % 8) + x,
      r = (i >> 3) + y;
    return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : f + r * 8;
  }
  var straight = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  var diagonal = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  var steps = [
    [2, 1],
    [2, -1],
    [-2, 1],
    [-2, -1],
    [1, 2],
    [1, -2],
    [-1, 2],
    [-1, -2],
  ];
  var geometry = Array.from({ length: 64 }, function (_, i) {
    var rays = straight.concat(diagonal).map(function (d) {
      var ray = [];
      for (var j = offset(i, d[0], d[1]); j >= 0; j = offset(j, d[0], d[1]))
        ray.push(j);
      return ray;
    });
    function jumps(dirs) {
      return dirs
        .map(function (d) {
          return offset(i, d[0], d[1]);
        })
        .filter(function (j) {
          return j >= 0;
        });
    }
    return {
      rays: rays,
      knights: jumps(steps),
      kings: jumps(straight.concat(diagonal)),
      pawns: [
        jumps([
          [-1, 1],
          [1, 1],
        ]),
        jumps([
          [-1, -1],
          [1, -1],
        ]),
      ],
    };
  });
  function own(piece, side) {
    return (
      piece !== "." &&
      (side === 0
        ? piece === piece.toUpperCase()
        : piece === piece.toLowerCase())
    );
  }
  function colored(letter, side) {
    return side ? letter.toLowerCase() : letter;
  }
  // Even a pinned attacker protects a square from the enemy king.
  function attacked(board, i, side) {
    var g = geometry[i];
    var knight = colored("N", side),
      king = colored("K", side),
      pawn = colored("P", side);
    if (
      g.knights.some(function (j) {
        return board[j] === knight;
      }) ||
      g.kings.some(function (j) {
        return board[j] === king;
      }) ||
      g.pawns[1 - side].some(function (j) {
        return board[j] === pawn;
      })
    )
      return true;
    for (var d = 0; d < 8; d++) {
      for (var j of g.rays[d]) {
        var p = board[j];
        if (p === ".") continue;
        if (p === colored("Q", side) || p === colored(d < 4 ? "R" : "B", side))
          return true;
        break;
      }
    }
    return false;
  }
  function checkSquare(s) {
    var king = s.board.indexOf(colored("K", s.side));
    return attacked(s.board, king, 1 - s.side) ? square(king) : null;
  }
  function legal(s) {
    var result = [],
      side = s.side,
      board = s.board,
      king = board.indexOf(colored("K", side));
    var push = side ? -8 : 8;
    function add(from, to, promotion) {
      var piece = board[from],
        kind = piece.toUpperCase(),
        dest = board[to];
      if (own(dest, side)) return;
      var next = board.slice();
      var passant = kind === "P" && to === s.ep;
      var castle = kind === "K" && Math.abs(from - to) === 2;
      var captured = passant ? board[to - push] : dest;
      if (passant) next[to - push] = ".";
      if (castle) {
        var rook = from + (from < to ? 3 : -4);
        next[(from + to) / 2] = board[rook];
        next[rook] = ".";
      }
      next[from] = ".";
      next[to] = promotion ? colored(promotion.toUpperCase(), side) : piece;
      if (attacked(next, from === king ? to : king, 1 - side)) return;
      var rights = s.rights;
      if (kind === "K") rights = rights.replace(side ? /[kq]/g : /[KQ]/g, "");
      if (corners[from]) rights = rights.replace(corners[from], "");
      if (corners[to]) rights = rights.replace(corners[to], "");
      result.push({
        from: from,
        to: to,
        uci: square(from) + square(to) + (promotion || ""),
        captured: captured,
        castle: castle,
        passant: passant,
        position: {
          board: next,
          side: 1 - side,
          rights: rights,
          ep: kind === "P" && to - from === 2 * push ? from + push : -1,
          half: kind === "P" || captured !== "." ? 0 : s.half + 1,
        },
      });
    }
    function pawnMove(from, to) {
      if (to < 8 || to >= 56) {
        for (var upgrade of "qrbn") add(from, to, upgrade);
      } else add(from, to);
    }
    function tryCastle(i, dir) {
      var flank = dir === 1 ? "K" : "Q";
      if (
        !s.rights.includes(colored(flank, side)) ||
        board[i + (dir === 1 ? 3 : -4)] !== colored("R", side) ||
        board[i + dir] !== "." ||
        board[i + 2 * dir] !== "." ||
        (dir === -1 && board[i - 3] !== ".") ||
        attacked(board, i, 1 - side) ||
        attacked(board, i + dir, 1 - side)
      )
        return;
      add(i, i + 2 * dir);
    }
    for (var i = 0; i < 64; i++) {
      if (!own(board[i], side)) continue;
      var piece = board[i].toUpperCase(),
        g = geometry[i];
      if (piece === "P") {
        if (board[i + push] === ".") {
          pawnMove(i, i + push);
          if (i >> 3 === (side ? 6 : 1) && board[i + 2 * push] === ".")
            add(i, i + 2 * push);
        }
        for (var dest of g.pawns[side]) {
          if (
            own(board[dest], 1 - side) ||
            (dest === s.ep && board[dest - push] === colored("P", 1 - side))
          )
            pawnMove(i, dest);
        }
      } else if (piece === "K" || piece === "N") {
        for (var to of piece === "N" ? g.knights : g.kings) add(i, to);
        if (piece === "K" && i === (side ? 60 : 4)) {
          tryCastle(i, 1);
          tryCastle(i, -1);
        }
      } else {
        for (var d = piece === "B" ? 4 : 0; d < (piece === "R" ? 4 : 8); d++) {
          for (var target of g.rays[d]) {
            add(i, target);
            if (board[target] !== ".") break;
          }
        }
      }
    }
    return result;
  }

  function insufficient(board) {
    var minor = 0,
      knights = 0,
      bishopColor = -1;
    for (var i = 0; i < 64; i++) {
      var p = board[i].toUpperCase();
      if (p === "K" || p === ".") continue;
      if (p !== "N" && p !== "B") return false;
      minor++;
      if (p === "N") knights++;
      else {
        var color = (i + (i >> 3)) % 2;
        if (bishopColor >= 0 && bishopColor !== color) return false;
        bishopColor = color;
      }
    }
    return minor <= 1 || knights === 0;
  }

  // An unusable en passant target makes no difference to repetition, even
  // when a pawn could reach it but would expose its own king.
  function key(s, moves) {
    var ep =
      s.ep >= 0 &&
      moves.some(function (m) {
        return m.passant;
      })
        ? square(s.ep)
        : "-";
    return s.board.join("") + s.side + s.rights + ep;
  }
  function claim(s, moves) {
    if (s.repeats >= 3) return "Threefold repetition";
    if (s.half >= 100) return "50-move rule";
    for (var m of moves) {
      var pos = m.position;
      // A pawn move or capture cannot recreate an earlier position.
      if (!pos.half) continue;
      if (pos.half >= 100) return "50-move rule with " + m.uci;
      if (s.counts[key(pos, [])] >= 2)
        return "Threefold repetition with " + m.uci;
    }
    return null;
  }
  function notation(s, m, moves) {
    if (m.castle) return m.from < m.to ? "O-O" : "O-O-O";
    var piece = s.board[m.from],
      kind = piece.toUpperCase(),
      src = square(m.from);
    var san = kind === "P" ? "" : kind;
    if (kind === "P" && m.captured !== ".") san += src[0];
    var others = moves.filter(function (x) {
      return x.from !== m.from && x.to === m.to && s.board[x.from] === piece;
    });
    if (others.length && kind !== "P") {
      var sameFile = others.some(function (x) {
        return x.from % 8 === m.from % 8;
      });
      var sameRank = others.some(function (x) {
        return x.from >> 3 === m.from >> 3;
      });
      san += sameFile ? (sameRank ? src : src[1]) : src[0];
    }
    return (
      san +
      (m.captured === "." ? "" : "x") +
      square(m.to) +
      (m.uci[4] ? "=" + m.uci[4].toUpperCase() : "")
    );
  }
  function setup(ctx) {
    var board = (
      backRank +
      "PPPPPPPP" +
      ".".repeat(32) +
      "pppppppp" +
      backRank.toLowerCase()
    ).split("");
    var s = {
      players: ctx.players.map(function (p, i) {
        return { id: p.id, name: p.name || colors[i] };
      }),
      board: board,
      side: 0,
      rights: "KQkq",
      ep: -1,
      half: 0,
      counts: {},
      repeats: 1,
      serial: 0,
      history: [],
      captured: "",
      last: null,
      finish: null,
    };
    s.counts[key(s, [])] = 1;
    return s;
  }
  function apply(s, id, d) {
    if (
      s.finish ||
      s.players[s.side].id !== id ||
      !d ||
      typeof d !== "object" ||
      Array.isArray(d)
    )
      return s;
    var moves = legal(s);
    if (d.type === "claim" && Object.keys(d).length === 1) {
      var reason = claim(s, moves);
      return reason
        ? Object.assign({}, s, { serial: s.serial + 1, finish: reason })
        : s;
    }
    if (d.type !== "move" || Object.keys(d).length !== 2) return s;
    var m = moves.find(function (item) {
      return item.uci === d.uci;
    });
    if (!m) return s;
    var n = Object.assign({}, s, m.position, {
      serial: s.serial + 1,
      last: m.uci,
    });
    var replies = legal(n),
      check = checkSquare(n);
    var stamp = key(n, replies);
    n.counts =
      n.half && n.rights === s.rights ? Object.assign({}, s.counts) : {};
    n.repeats = (n.counts[stamp] || 0) + 1;
    n.counts[stamp] = n.repeats;
    if (m.captured !== ".") n.captured += m.captured;
    n.history = s.history.concat(
      notation(s, m, moves) + (check ? (replies.length ? "+" : "#") : ""),
    );
    if (!replies.length) n.finish = check ? "Checkmate" : "Stalemate";
    else if (insufficient(n.board)) n.finish = "Insufficient material";
    else if (n.repeats >= 5) n.finish = "Fivefold repetition";
    else if (n.half >= 150) n.finish = "75-move rule";
    return n;
  }
  function opportunities(s, id) {
    var me = s.players.findIndex(function (p) {
      return p.id === id;
    });
    if (me < 0 || s.finish) return [];
    var chat = { channels: ["room"], defaultChannel: "room", memberships: [] };
    if (me !== s.side)
      return [
        {
          id: "wait",
          kind: "wait",
          prompt:
            "You are " + colors[me] + ". Waiting for " + colors[s.side] + ".",
          decision: { type: "none" },
          chat: chat,
        },
      ];
    var moves = legal(s);
    var options = [];
    for (var m of moves) {
      options.push({ decision: { type: "move", uci: m.uci }, label: m.uci });
    }
    var draw = claim(s, moves);
    if (draw)
      options.push({
        decision: { type: "claim" },
        label: "Claim draw · " + draw,
      });
    var turn = "move-" + s.serial;
    return [
      {
        id: turn,
        kind: "turn",
        chat: chat,
        prompt:
          colors[me] +
          (checkSquare(s) ? " in check. Escape check." : " to move."),
        decision: { type: "choose", options: options },
        deadline: { id: turn, timeoutMs: 90000, onExpire: options[0].decision },
      },
    ];
  }
  function project(s, id) {
    var me = s.players.findIndex(function (p) {
      return p.id === id;
    });
    var check = checkSquare(s),
      rights = s.rights || "-",
      ep = s.ep >= 0 ? square(s.ep) : "-";
    var rows = Array.from({ length: 8 }, function (_, i) {
      var start = 56 - i * 8;
      return 8 - i + " " + s.board.slice(start, start + 8).join("");
    });
    return {
      view: {
        phase: s.finish ? "over" : "play",
        serial: s.serial,
        me: me,
        players: s.players,
        board: s.board.join(""),
        ply: s.history.length,
        history: s.history.slice(-16),
        last: s.last,
        captured: s.captured,
        check: check,
        rights: rights,
        ep: ep,
        quiet: s.half,
        repeats: s.repeats,
      },
      agentView: {
        you: colors[me] || "Spectator",
        board: rows,
        ply: s.history.length,
        castling: rights,
        ep: ep,
        check: check,
        quiet: s.half,
        repeats: s.repeats,
        last: s.last,
        recent: s.history.slice(-10),
      },
    };
  }
  function outcome(s) {
    if (!s.finish) return null;
    if (s.finish === "Checkmate")
      return {
        type: "winners",
        playerIds: [s.players[1 - s.side].id],
        summary: colors[1 - s.side] + " wins by checkmate",
      };
    return { type: "draw", summary: "Draw · " + s.finish };
  }
  return {
    rules: { visibility: "public" },
    setup: setup,
    apply: apply,
    project: project,
    opportunities: opportunities,
    outcome: outcome,
  };
})();
export default GameLogic;
