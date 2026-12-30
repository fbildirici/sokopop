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
  // Herkes bir persona ağzından hüküm verir (Ayrıl / Sapla / Ahbab-ı tenasül) ve savunur
  const clean = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);
  const PERSONAS = ['sef', 'haldun', 'ekrem', 'bonomo', 'gevgev', 'beyhan', 'kazulet', 'mistik', 'anneanne', 'dayi', 'asko', 'doktor', 'steril', 'freud',
    'kerrut', 'saglikli', 'tombul', 'caycia', 'kombici', 'erdal', 'kazim', 'aybars', 'tiktok', 'motivator', 'antrenor', 'mantar', 'aktivist', 'pasif', 'jack', 'tekzip'];
  // Anonim soruya özel cevap yazılamaz; her derde uyanlar
  const ANY_ANSWERS = ['Bunu bir hafta unut, hâlâ aklındaysa o zaman dert et.', 'Konuşun, ama yemekte; aç karnına ilişki tartışılmaz.', 'SS al, arkadaş grubuna sor, sonra tam tersini yap.', 'Hiçbir şey yapma, karşı taraf sıkılır.'];
  // Oyuncudan gelen soruda uygun set bilinmez: hükümler + havuzdan rastgele
  const EXTRA_LAFS = ['ss', 'anneanne', 'rahatla', 'carsamba', 'neolucam', 'nagaptim', 'hayat', 'dogrudur', 'konus', 'sabir', 'yokdeve', 'oyleboyle', 'bilim', 'simdi'];
  const WORDS = ['dumanşov', 'dalyo', 'tenasül', 'şefim', 'sorunsal', 'bebiştay', 'anneanne', 'dayı'];

  // Bölümlerden gelen sorular (fresh ve sonrası) bitmeden eskiler sorulmaz
  function pickLetters(ctx, n) {
    const { letters, fresh } = ctx.data;
    const S = ctx.S;
    S.used = S.used || {};
    let used = S.used.otarz || [];
    const list = [];
    while (list.length < Math.min(n, letters.length)) {
      const free = letters.map((_, i) => i).filter(i => !used.includes(i) && !list.includes(i));
      if (!free.length) { used = []; continue; }
      const first = free.filter(i => i >= fresh);
      const pool = first.length ? first : free;
      const i = pool[Math.floor(Math.random() * pool.length)];
      list.push(i);
      used.push(i);
    }
    S.used.otarz = used;
    return list;
  }

  function otarzRound(ctx, g) {
    g.idx++;
    if (g.idx >= g.total) return gameOver(ctx, g);
    // Oyunculardan gelen anonim soru varsa sıradaki o olur
    const own = g.queue.shift();
    let episode;
    if (own) {
      g.letter = { title: 'Masadan Gelen', from: 'Gizli Dinleyici', text: own.text, live: true };
      g.choices = ['ayril', 'sapla', 'ahbab', ...ctx.shuffle(EXTRA_LAFS.slice()).slice(0, 8)];
    } else {
      const [title, from, text, lafs, ep, ready] = ctx.data.letters[g.items[g.idx]];
      g.letter = { title, from, text, ep };
      episode = ready;
      g.choices = ctx.shuffle(lafs.split(' '));
    }
    // Hazır cevap: { t: metin, h: bağlı olduğu laf }
    g.ready = episode ? episode.map(([h, t]) => ({ h, t }))
      : ((!own && ctx.data.answers[g.letter.title]) || ANY_ANSWERS).map(t => ({ h: null, t }));
    g.word = WORDS[Math.floor(Math.random() * WORDS.length)];
    // Herkese farklı persona dağıtılır; oyuncu isterse değiştirir
    const order = ctx.shuffle(PERSONAS.slice());
    g.personas = {};
    ctx.shuffle(Object.keys(ctx.S.players)).forEach((pid, i) => { g.personas[pid] = order[i % order.length]; });
    g.answers = {};
    g.votes = {};
    g.options = [];
    g.gain = {};
    g.result = null;
    open(ctx, g, 'write', ctx.S.settings.otarz.writeTime);
  }

  const personaOf = (g, pid) => g.personas[pid] || 'sef';

  const otarzFactor = g => (g.idx === g.total - 1 ? 2 : 1);

  function otarzVoting(ctx, g) {
    g.why = {};
    g.options = ctx.shuffle(Object.entries(g.answers).map(([pid, a]) => ({ pid, ...a })));
    // Oylayacak en az iki cevap yoksa doğrudan sonuca geç
    if (g.options.length < 2) return otarzReveal(ctx, g);
    open(ctx, g, 'vote', ctx.S.settings.otarz.voteTime);
  }

  const readyFor = (ctx, g, pid) => {
    // Herkese dört hazır cevabın üçü, sırayla kaydırılmış
    const i = Math.max(0, Object.keys(ctx.S.players).indexOf(pid));
    return [0, 1, 2].map(k => g.ready[(i + k) % g.ready.length]);
  };
  const plain = s => String(s).toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, '');

  function otarzReveal(ctx, g) {
    const factor = otarzFactor(g);
    g.why = g.why || {};
    g.gain = {};
    const add = (pid, kind, n) => {
      const pts = n * factor;
      const w = g.why[pid] || (g.why[pid] = {});
      w[kind] = (w[kind] || 0) + pts;
      const t = g.totals[pid] || (g.totals[pid] = {});
      t[kind] = (t[kind] || 0) + pts;
      g.points[pid] = (g.points[pid] || 0) + pts;
      g.gain[pid] = (g.gain[pid] || 0) + pts;
      const team = ctx.S.players[pid] ? ctx.S.players[pid].team : null;
      if (team != null) g.sources[team][kind] += pts;
    };
    const counts = g.choices.map(h => Object.values(g.answers).filter(a => a.hukum === h).length);
    const top = Math.max(0, ...counts);
    const leaders = g.choices.filter((h, i) => top > 0 && counts[i] === top);
    const winner = leaders.length === 1 ? leaders[0] : null;
    const votes = g.options.map((o, i) => Object.values(g.votes).filter(x => x === i).length);
    g.options.forEach((o, i) => {
      if (!votes[i]) return;
      add(o.pid, 'oy', votes[i] * 500);
      // Hazır cevap değil, kendi cümlesiyse
      if (plain(o.text) && !g.ready.some(r => plain(r.t) === plain(o.text))) add(o.pid, 'ozgun', 100);
    });
    for (const [pid, a] of Object.entries(g.answers)) {
      if (a.hukum === winner) add(pid, 'laf', 200);
      if (a.text.toLocaleLowerCase('tr').includes(g.word)) add(pid, 'kelime', 100);
    }
    const most = Math.max(0, ...votes);
    if (most > 0) g.options.forEach((o, i) => {
      if (votes[i] === most) g.best.push({ title: g.letter.title, text: o.text, hukum: o.hukum, persona: o.persona, author: ctx.pname(o.pid), votes: most });
    });
    g.result = { counts: Object.fromEntries(g.choices.map((h, i) => [h, counts[i]]).filter(([, n]) => n)), winner };
    g.phase = 'reveal';
    ctx.emit('reveal');
  }

  const otarzNext = { write: otarzVoting, vote: otarzReveal };
  const otarzBox = g => ({ write: g.answers, vote: g.votes })[g.phase];

  const otarz = {
    defaults: { rounds: 6, writeTime: 90, voteTime: 60 },
    limits: { rounds: [3, 15], writeTime: [30, 180], voteTime: [20, 120] },
    minPerTeam: 1,
    start(ctx) {
      const items = pickLetters(ctx, ctx.S.settings.otarz.rounds);
      const g = { mode: 'otarz', items, total: items.length, idx: -1, points: {}, queue: [], best: [], totals: {}, sources: [0, 1].map(() => ({ oy: 0, laf: 0, kelime: 0, ozgun: 0 })) };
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
      if (a.type === 'skip') {
        if (pid) return HOST_ONLY;
        if (g.phase !== 'write') return 'Geçersiz';
        g.items[g.idx] = pickLetters(ctx, 1)[0];
        g.idx--;
        otarzRound(ctx, g);
        return;
      }
      if (!me) return 'Önce katıl';
      if (a.type === 'mail') {
        const text = clean(a.text, 220);
        if (text.length < 10) return 'Derdini biraz daha anlat';
        if (g.idx >= g.total - 1) return 'Son turdayız, mail kutusu kapandı';
        if (g.queue.some(m => m.pid === pid)) return 'Bir sorun zaten sırada';
        g.queue.push({ pid, text });
        return;
      }
      if (a.idx !== g.idx) return 'Süre doldu';
      if (a.type === 'answer') {
        if (g.phase !== 'write') return 'Yazma süresi doldu';
        const hukum = g.choices.includes(a.hukum) ? a.hukum : null;
        const persona = PERSONAS.includes(a.persona) ? a.persona : personaOf(g, pid);
        const text = clean(a.text, 180);
        if (!hukum && text.length < 3) return 'Bir cevap yaz ya da kilit laf seç şefim!';
        g.answers[pid] = { hukum, text, persona };
      } else if (a.type === 'vote') {
        if (g.phase !== 'vote') return 'Oylama süresi doldu';
        const o = g.options[Number(a.choice)];
        if (!o) return 'Geçersiz';
        if (o.pid === pid) return 'Kendi cevabına oy veremezsin';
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
      const v = { ...common(g), scores: mansetScores(ctx, g), expected: ctx.onlinePids().length };
      v.board = Object.entries(ctx.S.players)
        .map(([id, p]) => ({ pid: id, name: p.name, team: p.team, score: g.points[id] || 0, gain: g.gain[id] || 0 }))
        .sort((a, b) => b.score - a.score);
      v.done = Object.keys(otarzBox(g) || {}).length;
      v.final = otarzFactor(g) > 1;
      if (g.phase === 'gameOver') {
        v.best = g.best.slice().sort((a, b) => b.votes - a.votes).slice(0, 4);
        v.sources = g.sources;
        // Kalem kalem en çok toplayanlar
        v.awards = ['oy', 'laf', 'kelime'].map(kind => {
          const max = Math.max(0, ...Object.values(g.totals).map(t => t[kind] || 0));
          return max ? { kind, points: max, names: Object.keys(g.totals).filter(p => g.totals[p][kind] === max).map(ctx.pname) } : null;
        }).filter(Boolean);
        v.sizes = [0, 1].map(t => ctx.teamPids(t).length);
      }
      if (g.phase !== 'gameOver') Object.assign(v, { letter: g.letter, word: g.word, choices: g.choices });
      if (g.phase === 'vote') v.options = g.options.map(o => ({ text: o.text, hukum: o.hukum, persona: o.persona }));
      if (g.phase === 'reveal') {
        v.result = g.result;
        v.options = g.options
          .map((o, i) => {
            const voters = Object.keys(g.votes).filter(p => g.votes[p] === i).map(ctx.pname);
            return { text: o.text, hukum: o.hukum, persona: o.persona, author: ctx.pname(o.pid), team: ctx.S.players[o.pid] ? ctx.S.players[o.pid].team : 0, votes: voters.length, voters, why: g.why[o.pid] || {}, gain: g.gain[o.pid] || 0 };
          })
          .sort((a, b) => b.votes - a.votes);
      }
      // Sorunun kimden geldiği hiçbir ekrana gönderilmez
      if (pid) {
        v.mine = {
          persona: personaOf(g, pid),
          ready: g.phase === 'write' ? readyFor(ctx, g, pid) : [],
          why: (g.why && g.why[pid]) || {},
          answer: g.answers[pid] || null,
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
