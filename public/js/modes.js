// Manşet Uydur, Kaç Kişi Bildi?, Frekans — motor tarafı.
// Her mod: defaults, limits, minPerTeam, start, act, tick, settle, view. engine.js çağırır.
(function () {
  const HOST_ONLY = 'Bu işlemi sadece büyük ekran yapabilir';

  // Kullanılmamış içerikten rastgele n tane sıra numarası seç; arşiv biterse baştan
  function pick(S, key, len, n) {
    S.used = S.used || {};
    let used = S.used[key] || [];
    const all = Array.from({ length: len }, (_, i) => i);
    let pool = all.filter(i => !used.includes(i));
    const count = Math.min(n, len);
    const list = [];
    while (list.length < count) {
      if (!pool.length) {
        used = [];
        pool = all.filter(i => !list.includes(i));
      }
      const i = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      list.push(i);
      used.push(i);
    }
    S.used[key] = used;
    return list;
  }

  function open(ctx, g, phase, seconds) {
    g.phase = phase;
    g.dur = seconds * 1000;
    g.endsAt = Date.now() + g.dur;
    ctx.emit(phase);
  }
  // Herkes işini bitirdiyse süreyi bekletme
  const hurry = g => { g.endsAt = Math.min(g.endsAt, Date.now() + 700); };
  const allIn = (pids, box) => pids.length > 0 && pids.every(p => box[p] != null);
  const gameOver = (ctx, g) => { g.phase = 'gameOver'; ctx.emit('gameOver'); };

  const common = g => ({ idx: g.idx, total: g.total, endsAt: g.endsAt, dur: g.dur });

  // ───────── Manşet Uydur ─────────
  const norm = s => String(s).toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, '');
  const tooClose = (a, b) => {
    const x = norm(a), y = norm(b);
    return x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x)));
  };

  function mansetScores(ctx, g) {
    return [0, 1].map(t => {
      const pids = ctx.teamPids(t);
      const sum = pids.reduce((n, p) => n + (g.points[p] || 0), 0);
      return pids.length ? Math.round(sum / pids.length) : 0;
    });
  }

  function mansetRound(ctx, g) {
    g.idx++;
    if (g.idx >= g.total) return gameOver(ctx, g);
    g.fakes = {};
    g.votes = {};
    g.options = [];
    g.gain = {};
    open(ctx, g, 'write', ctx.S.settings.manset.writeTime);
  }

  function mansetVoting(ctx, g) {
    const item = ctx.data.headlines[g.items[g.idx]];
    const options = [{ text: item.a, truth: true, by: [] }];
    for (const [pid, text] of Object.entries(g.fakes)) {
      const same = options.find(o => !o.truth && norm(o.text) === norm(text));
      if (same) same.by.push(pid);
      else options.push({ text, truth: false, by: [pid] });
    }
    // Az kişiyle de seçecek şey olsun: en az 4 şık
    for (const text of item.d) {
      if (options.length >= 4) break;
      if (!options.some(o => tooClose(o.text, text))) options.push({ text, truth: false, by: [] });
    }
    g.options = ctx.shuffle(options);
    open(ctx, g, 'vote', ctx.S.settings.manset.voteTime);
  }

  function mansetReveal(ctx, g) {
    const add = (pid, n) => {
      g.points[pid] = (g.points[pid] || 0) + n;
      g.gain[pid] = (g.gain[pid] || 0) + n;
    };
    for (const [pid, i] of Object.entries(g.votes)) {
      const o = g.options[i];
      if (o.truth) add(pid, 1000);
      else o.by.forEach(author => add(author, 500));
    }
    g.phase = 'reveal';
    ctx.emit('reveal');
  }

  const manset = {
    defaults: { rounds: 8, writeTime: 60, voteTime: 30 },
    limits: { rounds: [3, 20], writeTime: [20, 120], voteTime: [15, 60] },
    minPerTeam: 1,
    start(ctx) {
      const items = pick(ctx.S, 'manset', ctx.data.headlines.length, ctx.S.settings.manset.rounds);
      const g = { mode: 'manset', items, total: items.length, idx: -1, points: {} };
      mansetRound(ctx, g);
      return g;
    },
    act(ctx, g, a, pid) {
      const me = pid ? ctx.S.players[pid] : null;
      if (a.type === 'write') {
        if (!me || g.phase !== 'write' || a.idx !== g.idx) return 'Yazma süresi doldu';
        const text = String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[.!?…]+$/, '');
        if (!norm(text)) return 'Bir şeyler yaz!';
        if (tooClose(text, ctx.data.headlines[g.items[g.idx]].a)) return 'Gerçeğe çok yaklaştın! Başka bir şey uydur.';
        g.fakes[pid] = text;
        if (allIn(ctx.onlinePids(), g.fakes)) hurry(g);
        return;
      }
      if (a.type === 'vote') {
        if (!me || g.phase !== 'vote' || a.idx !== g.idx) return 'Oylama süresi doldu';
        const i = Number(a.choice);
        const o = g.options[i];
        if (!o) return 'Geçersiz';
        if (o.by.includes(pid)) return 'Kendi uydurmana oy veremezsin';
        if (g.votes[pid] != null) return 'Oyun zaten kilitlendi';
        g.votes[pid] = i;
        if (allIn(ctx.onlinePids(), g.votes)) hurry(g);
        return;
      }
      if (a.type === 'next') {
        if (pid) return HOST_ONLY;
        if (g.phase === 'write') mansetVoting(ctx, g);
        else if (g.phase === 'vote') mansetReveal(ctx, g);
        else if (g.phase === 'reveal') mansetRound(ctx, g);
        else return 'Geçersiz';
        return;
      }
      return 'Geçersiz';
    },
    tick(ctx, g) {
      if (Date.now() < g.endsAt) return false;
      if (g.phase === 'write') mansetVoting(ctx, g);
      else if (g.phase === 'vote') mansetReveal(ctx, g);
      else return false;
      return true;
    },
    settle(ctx, g) {
      const box = g.phase === 'write' ? g.fakes : g.phase === 'vote' ? g.votes : null;
      if (box && Object.keys(box).length && allIn(ctx.onlinePids(), box)) hurry(g);
    },
    view(ctx, g, pid) {
      const v = { ...common(g), scores: mansetScores(ctx, g) };
      v.board = Object.entries(ctx.S.players)
        .map(([id, p]) => ({ pid: id, name: p.name, team: p.team, score: g.points[id] || 0, gain: g.gain[id] || 0 }))
        .sort((a, b) => b.score - a.score);
      v.expected = ctx.onlinePids().length;
      v.done = Object.keys(g.phase === 'vote' ? g.votes : g.fakes).length;
      if (g.phase !== 'gameOver') v.headline = ctx.data.headlines[g.items[g.idx]].h;
      if (g.phase === 'vote') v.options = g.options.map(o => o.text);
      if (g.phase === 'reveal') {
        v.options = g.options.map((o, i) => ({
          text: o.text,
          truth: o.truth,
          authors: o.by.map(ctx.pname),
          voters: Object.keys(g.votes).filter(p => g.votes[p] === i).map(ctx.pname),
        }));
      }
      if (pid) {
        v.mine = {
          fake: g.fakes[pid] || null,
          vote: g.votes[pid] ?? null,
          own: g.options.findIndex(o => o.by.includes(pid)),
          gain: g.gain[pid] || 0,
          score: g.points[pid] || 0,
        };
      }
      return v;
    },
  };

  // ───────── Kaç Kişi Bildi? ─────────
  function kacRound(ctx, g) {
    g.idx++;
    if (g.idx >= g.total) return gameOver(ctx, g);
    g.answers = {};
    g.result = null;
    open(ctx, g, 'ask', ctx.S.settings.kac.time);
  }

  function kacReveal(ctx, g) {
    const entries = Object.entries(g.answers);
    const yes = entries.filter(([, a]) => a.yes).length;
    const teams = [0, 1].map(t => {
      const list = entries.filter(([pid]) => ctx.S.players[pid] && ctx.S.players[pid].team === t);
      if (!list.length) return { guess: null, diff: null, pts: 0 };
      const guess = Math.round(list.reduce((n, [, a]) => n + a.guess, 0) / list.length);
      const diff = Math.abs(guess - yes);
      return { guess, diff, pts: diff === 0 ? 3 : diff === 1 ? 1 : 0 };
    });
    // Daha yakın olan takıma +1
    const [a, b] = teams.map(t => (t.diff == null ? Infinity : t.diff));
    if (a !== b) teams[a < b ? 0 : 1].pts++;
    teams.forEach((t, i) => { g.scores[i] += t.pts; });
    g.result = { yes, total: entries.length, teams };
    g.phase = 'reveal';
    ctx.emit('reveal');
  }

  const kac = {
    defaults: { rounds: 10, time: 30 },
    limits: { rounds: [3, 25], time: [15, 90] },
    minPerTeam: 1,
    start(ctx) {
      const items = pick(ctx.S, 'kac', ctx.data.statements.length, ctx.S.settings.kac.rounds);
      const g = { mode: 'kac', items, total: items.length, idx: -1, scores: [0, 0] };
      kacRound(ctx, g);
      return g;
    },
    act(ctx, g, a, pid) {
      if (a.type === 'guess') {
        if (!pid || !ctx.S.players[pid] || g.phase !== 'ask' || a.idx !== g.idx) return 'Süre doldu';
        if (g.answers[pid]) return 'Cevabın zaten kilitlendi';
        const n = Number(a.guess);
        if (typeof a.yes !== 'boolean' || !Number.isInteger(n) || n < 0 || n > 200) return 'Geçersiz';
        g.answers[pid] = { yes: a.yes, guess: n };
        if (allIn(ctx.onlinePids(), g.answers)) hurry(g);
        return;
      }
      if (a.type === 'next') {
        if (pid) return HOST_ONLY;
        if (g.phase === 'ask') kacReveal(ctx, g);
        else if (g.phase === 'reveal') kacRound(ctx, g);
        else return 'Geçersiz';
        return;
      }
      return 'Geçersiz';
    },
    tick(ctx, g) {
      if (g.phase !== 'ask' || Date.now() < g.endsAt) return false;
      kacReveal(ctx, g);
      return true;
    },
    settle(ctx, g) {
      if (g.phase === 'ask' && Object.keys(g.answers).length && allIn(ctx.onlinePids(), g.answers)) hurry(g);
    },
    // Kimin ne dediği hiçbir ekrana gönderilmez, sadece toplam
    view(ctx, g, pid) {
      const v = { ...common(g), scores: g.scores, done: Object.keys(g.answers).length, expected: ctx.onlinePids().length, players_total: Object.keys(ctx.S.players).length };
      if (g.phase !== 'gameOver') v.statement = ctx.data.statements[g.items[g.idx]];
      if (g.phase === 'reveal') v.result = g.result;
      if (pid) v.mine = g.answers[pid] || null;
      return v;
    },
  };

  // ───────── Frekans ─────────
  const frekansTeam = g => g.idx % 2;
  function frekansNarrator(ctx, g) {
    const list = ctx.teamPids(frekansTeam(g));
    return list.length ? list[g.rot[frekansTeam(g)] % list.length] : null;
  }
  const guessers = (ctx, g) => ctx.onlinePids()
    .filter(p => p !== g.narrator && ctx.S.players[p].team === frekansTeam(g));

  function frekansRound(ctx, g) {
    g.idx++;
    if (g.idx >= g.total) return gameOver(ctx, g);
    g.narrator = frekansNarrator(ctx, g);
    g.target = 5 + Math.floor(Math.random() * 91);
    g.guesses = {};
    g.result = null;
    g.phase = 'clue';
    g.endsAt = 0;
    ctx.emit('clue');
  }

  function frekansReveal(ctx, g) {
    const list = Object.values(g.guesses);
    const guess = list.length ? Math.round(list.reduce((n, x) => n + x, 0) / list.length) : null;
    const diff = guess == null ? null : Math.abs(guess - g.target);
    const pts = diff == null ? 0 : diff <= 5 ? 4 : diff <= 12 ? 3 : diff <= 20 ? 2 : 0;
    g.scores[frekansTeam(g)] += pts;
    g.result = { guess, pts };
    g.rot[frekansTeam(g)]++;
    g.phase = 'reveal';
    ctx.emit('reveal');
  }

  const frekans = {
    defaults: { rounds: 3, time: 60 },
    limits: { rounds: [1, 10], time: [20, 180] },
    minPerTeam: 2, // biri anlatır, en az biri tahmin eder
    start(ctx) {
      const total = ctx.S.settings.frekans.rounds * 2;
      const items = pick(ctx.S, 'frekans', ctx.data.scales.length, total);
      const g = { mode: 'frekans', items, total, idx: -1, scores: [0, 0], rot: [0, 0] };
      frekansRound(ctx, g);
      return g;
    },
    act(ctx, g, a, pid) {
      switch (a.type) {
        case 'said':
          if (g.phase !== 'clue' || !pid || pid !== g.narrator) return 'Şu an olmaz';
          open(ctx, g, 'guess', ctx.S.settings.frekans.time);
          return;
        case 'guess': {
          if (g.phase !== 'guess' || a.idx !== g.idx) return 'Süre doldu';
          const me = pid ? ctx.S.players[pid] : null;
          if (!me || pid === g.narrator || me.team !== frekansTeam(g)) return 'Tahmin sırası sizde değil';
          const n = Number(a.value);
          if (!Number.isFinite(n) || n < 0 || n > 100) return 'Geçersiz';
          g.guesses[pid] = Math.round(n);
          if (allIn(guessers(ctx, g), g.guesses)) hurry(g);
          return;
        }
        case 'skipNarrator':
          if (pid) return HOST_ONLY;
          if (g.phase !== 'clue') return 'Geçersiz';
          g.rot[frekansTeam(g)]++;
          g.narrator = frekansNarrator(ctx, g);
          return;
        case 'next':
          if (pid) return HOST_ONLY;
          if (g.phase === 'guess') frekansReveal(ctx, g);
          else if (g.phase === 'reveal') frekansRound(ctx, g);
          else return 'Geçersiz';
          return;
      }
      return 'Geçersiz';
    },
    tick(ctx, g) {
      if (g.phase !== 'guess' || Date.now() < g.endsAt) return false;
      frekansReveal(ctx, g);
      return true;
    },
    settle(ctx, g) {
      const n = ctx.S.players[g.narrator];
      if (g.phase === 'clue' && (!n || n.team !== frekansTeam(g))) g.narrator = frekansNarrator(ctx, g);
      if (g.phase === 'guess' && Object.keys(g.guesses).length && allIn(guessers(ctx, g), g.guesses)) hurry(g);
    },
    view(ctx, g, pid) {
      const t = frekansTeam(g);
      const v = {
        ...common(g),
        scores: g.scores,
        activeTeam: t,
        narrator: g.narrator && ctx.S.players[g.narrator] ? { pid: g.narrator, name: ctx.pname(g.narrator) } : null,
        done: Object.keys(g.guesses).length,
        expected: guessers(ctx, g).length,
      };
      if (g.phase !== 'gameOver') v.scale = ctx.data.scales[g.items[g.idx]];
      // Gizli nokta açıklanana kadar sadece anlatıcının telefonuna gider
      if (g.phase === 'reveal') Object.assign(v, { target: g.target, result: g.result });
      if (pid) {
        const me = ctx.S.players[pid];
        v.myRole = !me ? 'none' : pid === g.narrator ? 'narrator' : me.team === t ? 'guesser' : 'watcher';
        v.mine = g.guesses[pid] ?? null;
        if (pid === g.narrator && g.phase !== 'gameOver') v.target = g.target;
      }
      return v;
    },
  };

  // ───────── O Tarz Mı? ─────────
  const clean = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);

  function otarzRound(ctx, g) {
    g.idx++;
    if (g.idx >= g.total) return gameOver(ctx, g);
    // Oyunculardan gelen anonim mail varsa sıradaki o olur
    const own = g.queue.shift();
    if (own) g.letter = { from: 'Masadan Biri', text: own.text, live: true };
    else {
      const [from, text] = ctx.data.letters[g.items[g.idx]];
      g.letter = { from, text };
    }
    g.verdicts = {};
    g.advice = {};
    g.votes = {};
    g.options = [];
    g.gain = {};
    open(ctx, g, 'verdict', ctx.S.settings.otarz.verdictTime);
  }

  const otarzAdvice = (ctx, g) => open(ctx, g, 'advice', ctx.S.settings.otarz.writeTime);

  function otarzVoting(ctx, g) {
    g.options = ctx.shuffle(Object.entries(g.advice).map(([pid, text]) => ({ pid, text })));
    // Oylayacak en az iki tavsiye yoksa doğrudan sonuca geç
    if (g.options.length < 2) return otarzReveal(ctx, g);
    open(ctx, g, 'vote', ctx.S.settings.otarz.voteTime);
  }

  function otarzReveal(ctx, g) {
    const add = (pid, n) => {
      g.points[pid] = (g.points[pid] || 0) + n;
      g.gain[pid] = (g.gain[pid] || 0) + n;
    };
    const list = Object.values(g.verdicts);
    const yes = list.filter(v => v.yes).length, no = list.length - yes;
    const winner = yes === no ? null : yes > no;
    for (const [pid, v] of Object.entries(g.verdicts)) if (winner !== null && v.guess === winner) add(pid, 200);
    for (const i of Object.values(g.votes)) add(g.options[i].pid, 500);
    g.result = { yes, no };
    g.phase = 'reveal';
    ctx.emit('reveal');
  }

  const otarzNext = { verdict: otarzAdvice, advice: otarzVoting, vote: otarzReveal };
  const otarzBox = g => ({ verdict: g.verdicts, advice: g.advice, vote: g.votes })[g.phase];

  const otarz = {
    defaults: { rounds: 6, verdictTime: 30, writeTime: 75, voteTime: 40 },
    limits: { rounds: [3, 15], verdictTime: [15, 60], writeTime: [30, 150], voteTime: [20, 90] },
    minPerTeam: 1,
    start(ctx) {
      const items = pick(ctx.S, 'otarz', ctx.data.letters.length, ctx.S.settings.otarz.rounds);
      const g = { mode: 'otarz', items, total: items.length, idx: -1, points: {}, queue: [] };
      otarzRound(ctx, g);
      return g;
    },
    act(ctx, g, a, pid) {
      const me = pid ? ctx.S.players[pid] : null;
      if (a.type === 'next') {
        if (pid) return HOST_ONLY;
        if (otarzNext[g.phase]) otarzNext[g.phase](ctx, g);
        else if (g.phase === 'reveal') otarzRound(ctx, g);
        else return 'Geçersiz';
        return;
      }
      if (!me) return 'Önce katıl';
      if (a.type === 'mail') {
        const text = clean(a.text, 220);
        if (text.length < 10) return 'Derdini biraz daha anlat';
        if (g.idx >= g.total - 1) return 'Son turdayız, mail kutusu kapandı';
        if (g.queue.some(m => m.pid === pid)) return 'Bir mailin zaten sırada';
        g.queue.push({ pid, text });
        return;
      }
      if (a.idx !== g.idx) return 'Süre doldu';
      if (a.type === 'verdict') {
        if (g.phase !== 'verdict') return 'Süre doldu';
        if (g.verdicts[pid]) return 'Kararın zaten kilitlendi';
        if (typeof a.yes !== 'boolean' || typeof a.guess !== 'boolean') return 'Geçersiz';
        g.verdicts[pid] = { yes: a.yes, guess: a.guess };
      } else if (a.type === 'advice') {
        if (g.phase !== 'advice') return 'Yazma süresi doldu';
        const text = clean(a.text, 140);
        if (!text) return 'Bir tavsiye yaz!';
        g.advice[pid] = text;
      } else if (a.type === 'vote') {
        if (g.phase !== 'vote') return 'Oylama süresi doldu';
        const o = g.options[Number(a.choice)];
        if (!o) return 'Geçersiz';
        if (o.pid === pid) return 'Kendi tavsiyene oy veremezsin';
        if (g.votes[pid] != null) return 'Oyun zaten kilitlendi';
        g.votes[pid] = Number(a.choice);
      } else return 'Geçersiz';
      if (allIn(ctx.onlinePids(), otarzBox(g))) hurry(g);
    },
    tick(ctx, g) {
      if (!otarzNext[g.phase] || Date.now() < g.endsAt) return false;
      otarzNext[g.phase](ctx, g);
      return true;
    },
    settle(ctx, g) {
      const box = otarzBox(g);
      if (box && Object.keys(box).length && allIn(ctx.onlinePids(), box)) hurry(g);
    },
    view(ctx, g, pid) {
      const v = { ...common(g), scores: mansetScores(ctx, g), expected: ctx.onlinePids().length, waitingMail: g.queue.length };
      v.board = Object.entries(ctx.S.players)
        .map(([id, p]) => ({ pid: id, name: p.name, team: p.team, score: g.points[id] || 0, gain: g.gain[id] || 0 }))
        .sort((a, b) => b.score - a.score);
      v.done = Object.keys(otarzBox(g) || {}).length;
      if (g.phase !== 'gameOver') v.letter = g.letter;
      if (g.phase === 'vote') v.options = g.options.map(o => o.text);
      if (g.phase === 'reveal') {
        v.result = g.result;
        v.options = g.options
          .map((o, i) => ({ text: o.text, author: ctx.pname(o.pid), votes: Object.values(g.votes).filter(x => x === i).length }))
          .sort((a, b) => b.votes - a.votes);
      }
      // Mailin kimden geldiği hiçbir ekrana gönderilmez
      if (pid) {
        v.mine = {
          verdict: g.verdicts[pid] || null,
          advice: g.advice[pid] || null,
          vote: g.votes[pid] ?? null,
          own: g.options.findIndex(o => o.pid === pid),
          mailed: g.queue.some(m => m.pid === pid),
          gain: g.gain[pid] || 0,
          score: g.points[pid] || 0,
        };
      }
      return v;
    },
  };

  window.EXTRA_MODES = { manset, kac, frekans, otarz };
})();
