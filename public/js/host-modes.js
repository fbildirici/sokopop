// Büyük ekran: Manşet Uydur, Kaç Kişi Bildi?, Frekans. host.js'teki yardımcıları kullanır.
const field = (label, key, vals, cur, opts, fmt) =>
  `<label class="field">${label}<select data-opt="${key}">${opts(vals, cur, fmt)}</select></label>`;
const sec = v => v + ' sn';

// Frekans skalası: target/guess 0–100, verilmezse çizilmez
function scaleHtml([left, right], { target = null, guess = null } = {}) {
  const zones = target == null ? '' : [20, 12, 5]
    .map(w => `<i class="scale-zone" style="left:${Math.max(0, target - w)}%;right:${Math.max(0, 100 - target - w)}%"></i>`).join('');
  return `<div class="scale">
    <div class="scale-track">${zones}
      ${target == null ? '' : `<i class="scale-mark" style="left:${target}%"></i>`}
      ${guess == null ? '' : `<i class="scale-mark guess" style="left:${guess}%"></i>`}
    </div>
    <div class="scale-ends"><span>◀ ${esc(left)}</span><span>${esc(right)} ▶</span></div>
  </div>`;
}

const ringHtml = () => `<div class="ring" id="ring"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="46"/>
  <circle class="arc" id="ringArc" cx="50" cy="50" r="40" stroke-dasharray="${CIRC_SMALL}"/></svg>
  <div class="num" id="ringNum"></div></div>`;
const waiting = label => `<div class="qmeta">${ringHtml()}<div class="answered">${S.done} / ${Math.max(S.expected, S.done)} ${label}</div></div>`;

function finalHtml(extra = '') {
  const [a, b] = S.scores;
  const w = a === b ? null : a > b ? 0 : 1;
  return `<div class="final">
    <div class="burst champ ${w === null ? 'tie' : 'team' + w}">${w === null ? 'BERABERE!' : `MANŞET:<br>${esc(S.teams[w].name)}<br>KAZANDI!`}</div>
    <div class="big-team team${w ?? 0}">${a} — ${b}</div>${extra}</div>`;
}

const EXTRA_HOST = {
  manset: {
    settings: (st, opts) => `
      ${field('Manşet sayısı', 'rounds', [5, 8, 10, 15], st.rounds, opts)}
      <div class="row2">
        ${field('Uydurma süresi', 'writeTime', [30, 45, 60, 90], st.writeTime, opts, sec)}
        ${field('Oylama süresi', 'voteTime', [20, 30, 45], st.voteTime, opts, sec)}
      </div>`,
    body() {
      if (S.phase === 'gameOver') {
        return finalHtml(`<ol class="lb">${S.board.slice(0, 5).map((p, i) => `<li class="team${p.team}">
          <span class="rk">${i + 1}</span><span>${esc(p.name)}</span><span></span><span class="sc">${p.score}</span></li>`).join('')}</ol>`);
      }
      const head = `<p class="headline-card">${esc(S.headline)}</p>`;
      if (S.phase === 'write') return `<div class="stagehead">${head}<p><b>Telefonlardan sonunu uydurun!</b></p>${waiting('uydurdu')}</div>`;
      if (S.phase === 'vote') {
        return `<div class="stagehead">${head}<p><b>Hangisi gerçek?</b></p>${waiting('oy verdi')}</div>
          <div class="fakes">${S.options.map(t => `<div class="fake"><span class="txt">${esc(t)}</span></div>`).join('')}</div>`;
      }
      const gains = S.board.filter(p => p.gain);
      return `<div class="stagehead">${head}</div>
        <div class="fakes">${S.options.map(o => `<div class="fake ${o.truth ? 'truth' : ''}">
          <span class="txt">${o.truth ? '✓ ' : ''}${esc(o.text)}</span>
          <small>${o.truth ? 'GERÇEK MANŞET' : o.authors.length ? 'Uyduran: ' + esc(o.authors.join(', ')) : 'Ekranın tuzağı'}</small>
          <small>${o.voters.length ? '👉 ' + esc(o.voters.join(', ')) : 'Kimse seçmedi'}</small></div>`).join('')}</div>
        <div class="gains">${gains.map(p => `<span class="chip">${esc(p.name)} +${p.gain}</span>`).join('')}</div>`;
    },
  },

  kac: {
    settings: (st, opts) => `
      <div class="row2">
        ${field('Soru sayısı', 'rounds', [5, 8, 10, 15, 20], st.rounds, opts)}
        ${field('Süre / soru', 'time', [20, 30, 45, 60], st.time, opts, sec)}
      </div>`,
    body() {
      if (S.phase === 'gameOver') return finalHtml();
      const head = `<p class="headline-card">${esc(S.statement)}<br>kaç kişiyiz?</p>`;
      if (S.phase === 'ask') {
        return `<div class="stagehead">${head}<p><b>Gizlice cevapla, sonra takımınla toplamı tahmin et.</b></p>${waiting('cevapladı')}</div>`;
      }
      const r = S.result;
      return `<div class="stagehead">${head}
        <div class="bignum">${r.yes}</div><p><b>${r.total} kişiden ${r.yes} kişi "Evet" dedi</b></p>
        <div class="guess-cards">${r.teams.map((t, i) => `<div class="tscore team${i}">
          <span>${esc(S.teams[i].name)}</span><b>${t.guess ?? '—'}</b><span>+${t.pts} puan</span></div>`).join('')}</div></div>`;
    },
  },

  frekans: {
    settings: (st, opts) => `
      <div class="row2">
        ${field('Tur (her takım)', 'rounds', [1, 2, 3, 4, 5, 6], st.rounds, opts)}
        ${field('Tahmin süresi', 'time', [30, 45, 60, 90, 120], st.time, opts, sec)}
      </div>`,
    body() {
      if (S.phase === 'gameOver') return finalHtml();
      const t = S.activeTeam;
      const who = `<div class="big-team team${t}">${esc(S.teams[t].name)}</div>`;
      const narr = esc(S.narrator ? S.narrator.name : '?');
      if (S.phase === 'clue') {
        return `<div class="stagehead">${who}<p class="narr-line">🎤 Anlatıcı: <b>${narr}</b></p>
          ${scaleHtml(S.scale)}
          <p>Gizli nokta anlatıcının telefonunda. <b>Tek bir örnek</b> söylesin, sonra "Söyledim"e bassın.</p>
          <button class="btn small" id="skipN">Anlatıcıyı değiştir</button></div>`;
      }
      if (S.phase === 'guess') {
        return `<div class="stagehead">${who}<p class="narr-line">🎤 <b>${narr}</b> örneğini verdi</p>
          ${scaleHtml(S.scale)}${waiting('tahmin etti')}</div>`;
      }
      const r = S.result;
      return `<div class="stagehead">${who}${scaleHtml(S.scale, { target: S.target, guess: r.guess })}
        <h2 class="headline">${r.pts ? '+' + r.pts + ' PUAN' : 'ISKA!'}</h2>
        <p>${r.guess == null ? 'Tahmin gelmedi.' : 'Siyah çizgi gizli nokta, beyaz çizgi takımın tahmini.'}</p></div>`;
    },
  },
};

const letterHtml = (l, word) => `<div class="letter"><small>📮 ${l.ep ? `${esc(l.ep)} bölümünden` : 'BÖLÜM'}: ${esc(l.title)} · rumuz: ${esc(l.from)}</small><p>${esc(l.text)}</p></div>
  <span class="chip">Günün kelimesi: <b>${esc(word)}</b> +100</span>`;
const answerHtml = o => `${o.hukum ? `<span class="stamp ${o.hukum}">${HUKUM[o.hukum].label}</span>` : ''}<div>${esc(o.text)}</div>
  <small>— ${PERSONA[o.persona].name} ağzından</small>`;

const WHY = { oy: 'oy', laf: 'lafı tutturdu', kelime: 'günün kelimesi', ozgun: 'kendi cümlesi' };
const whyText = why => Object.entries(why).map(([k, n]) => `${WHY[k]} +${n}`).join(' · ');

// Açılış sırası: önce az oy alanlar, en son kazanan
function revealCards() {
  if (!S.options.length) return '<p><b>Bu tur cevap gelmedi.</b></p>';
  const max = S.options[0].votes;
  const winners = max ? S.options.filter(o => o.votes === max) : [];
  const rest = S.options.filter(o => !winners.includes(o)).reverse();
  const step = Math.min(.8, 5 / (rest.length + 1));
  const foot = o => `<p class="who"><b>${esc(o.author)}</b> · ${o.votes ? `${o.votes} oy: ${esc(o.voters.join(', '))}` : 'oy yok'}</p>
    ${o.gain ? `<p class="pts"><b>+${o.gain}</b> ${whyText(o.why)}</p>` : ''}`;
  const top = winners.length ? winners.map(o => `<div class="winner pop team${o.team}" style="animation-delay:${(rest.length * step + .8).toFixed(1)}s">
      <h2>👑 ${winners.length > 1 ? 'BERABERE: ' : 'TURUN KAZANANI: '}${esc(o.author)}</h2>${answerHtml(o)}${foot(o)}</div>`).join('')
    : '<div class="winner"><h2>BU TURDA OY ÇIKMADI</h2></div>';
  return `${top}<div class="fakes rest">${rest.map((o, i) => `<div class="fake pop team${o.team}" style="animation-delay:${(i * step).toFixed(1)}s">
    ${answerHtml(o)}${foot(o)}</div>`).join('')}</div>`;
}

// Takım neden kazandı: puan ortalama olduğu için kaynakları da kişi başına göster
function finalReason() {
  const per = [0, 1].map(t => Object.fromEntries(Object.entries(S.sources[t]).map(([k, n]) => [k, Math.round(n / (S.sizes[t] || 1))])));
  const [a, b] = S.scores;
  const w = a >= b ? 0 : 1;
  const gap = Object.keys(WHY).map(k => [k, per[w][k] - per[1 - w][k]]).sort((x, y) => y[1] - x[1])[0];
  const NAMES = { oy: 'aldığı oylar', laf: 'masanın lafını tutturması', kelime: 'günün kelimesi', ozgun: 'kendi cümleleri' };
  const reason = a === b ? 'İki takım da kişi başı aynı puanı topladı.'
    : `${esc(S.teams[w].name)} kişi başı <b>${Math.abs(a - b)} puan</b> önde bitirdi.` + (gap[1] > 0 ? ` Farkı en çok <b>${NAMES[gap[0]]}</b> yarattı (+${gap[1]}).` : '');
  return `<p class="reason">${reason}</p>
    <table class="sources"><tr><th>Kişi başı</th>${[0, 1].map(t => `<th class="team${t}">${esc(S.teams[t].name)}</th>`).join('')}</tr>
    ${Object.keys(WHY).map(k => `<tr><td>${NAMES[k]}</td><td>${per[0][k]}</td><td>${per[1][k]}</td></tr>`).join('')}</table>`;
}

EXTRA_HOST.otarz = {
  settings: (st, opts) => `
    ${field('Soru sayısı', 'rounds', [3, 5, 6, 8, 10, 12, 15], st.rounds, opts)}
    <div class="row2">
      ${field('Yazma süresi', 'writeTime', [60, 90, 120, 150], st.writeTime, opts, sec)}
      ${field('Oylama süresi', 'voteTime', [40, 60, 90], st.voteTime, opts, sec)}
    </div>`,
  body() {
    if (S.phase === 'gameOver') {
      const TITLE = { oy: '💘 Halkın sevgilisi', laf: '🗣️ Masanın sözcüsü', kelime: '🔑 Kelime ustası' };
      const UNIT = { oy: 'oylardan', laf: 'laf tutturmaktan', kelime: 'günün kelimesinden' };
      return finalHtml(`${finalReason()}
        <div class="awards">${S.awards.map(w => `<div class="award"><span>${TITLE[w.kind]}</span><b>${esc(w.names.join(' & '))}</b><small>${UNIT[w.kind]} ${w.points} puan</small></div>`).join('')}</div>
        <ol class="lb">${S.board.slice(0, 5).map((p, i) => `<li class="team${p.team}">
        <span class="rk">${i + 1}</span><span>${esc(p.name)}</span><span></span><span class="sc">${p.score}</span></li>`).join('')}</ol>
        ${S.best.length ? `<h2 class="headline" style="font-size:34px">EN İYİLER</h2>
        <div class="fakes">${S.best.map(o => `<div class="fake">${answerHtml(o)}<small>${esc(o.title)} · ${esc(o.author)} · ${o.votes} oy</small></div>`).join('')}</div>` : ''}`);
    }
    const head = (S.final ? '<div class="big-team team0">SEZON FİNALİ · PUANLAR İKİ KATI</div>' : '') + letterHtml(S.letter, S.word);
    if (S.phase === 'write') {
      return `<div class="stagehead">${head}<p><b>Telefonda personanı gör; yaratıcı cevabını yaz ya da lafı yapıştır!</b></p>${waiting('cevapladı')}
        <button class="btn small" id="skipQ">Bu soruyu geç ↻</button></div>`;
    }
    if (S.phase === 'vote') {
      return `<div class="stagehead">${head}<p><b>Cevapları personanın sesiyle okuyun, en iyisine oy verin.</b></p>${waiting('oy verdi')}</div>
        <div class="fakes">${S.options.map(o => `<div class="fake">${answerHtml(o)}</div>`).join('')}</div>`;
    }
    const { counts, winner } = S.result;
    return `<div class="stagehead reveal">${S.final ? '<p><b>SEZON FİNALİ · PUANLAR İKİ KATI</b></p>' : ''}
        <p class="recap">📮 <b>${esc(S.letter.title)}</b> · ${esc(S.letter.text)}</p>
        ${revealCards()}
        <p><b>Masanın hükmü: ${winner ? HUKUM[winner].label : 'ortak laf çıkmadı'}</b> ${Object.entries(counts).map(([h, n]) => `<span class="chip">${HUKUM[h].label} × ${n}</span>`).join(' ')}</p></div>`;
  },
};

let extraKey = null;
function renderExtra() {
  if (built !== 'extra') {
    built = 'extra';
    extraKey = null;
    $('#main').innerHTML = `<section class="qhead" id="qhead"></section>
      <section class="box qbody" id="qbody"></section>${stageBar()}`;
    bindStageBar();
  }
  $('#qhead').innerHTML = `
    <div class="tscore team0"><span>${esc(S.teams[0].name)}</span><b>${S.scores[0]}</b></div>
    <div class="qnum">${S.phase === 'gameOver' ? 'FİNAL' : `TUR ${S.idx + 1} / ${S.total}`}</div>
    <div class="tscore team1"><span>${esc(S.teams[1].name)}</span><b>${S.scores[1]}</b></div>`;

  const key = [S.phase, S.idx, S.letter && S.letter.text, S.done, S.expected, S.narrator && S.narrator.pid, S.teams[0].name, S.teams[1].name].join('|');
  if (key !== extraKey) {
    extraKey = key;
    $('#qbody').innerHTML = EXTRA_HOST[S.mode].body();
    const skip = $('#skipN');
    if (skip) skip.onclick = () => act('skipNarrator');
    const skipQ = $('#skipQ');
    if (skipQ) skipQ.onclick = () => act('skip');
  }

  const last = S.idx + 1 >= S.total;
  const label = {
    write: 'Oylamaya geç ⏭',
    vote: S.mode === 'otarz' ? 'Sonucu göster ⏭' : 'Gerçeği göster ⏭',
    ask: 'Sonucu göster ⏭',
    guess: 'Noktayı göster ⏭',
    reveal: last ? 'Finale geç 🏆' : 'Sıradaki ▶',
  }[S.phase];
  $('#controls').innerHTML = S.phase === 'gameOver'
    ? '<button class="btn pink small" id="ctl">YENİ OYUN</button>'
    : label ? `<button class="btn small" id="ctl">${label}</button>` : '';
  const ctl = $('#ctl');
  if (ctl) ctl.onclick = () => act(S.phase === 'gameOver' ? 'reset' : 'next');
  tickExtra();
}

function tickExtra() {
  if (!S || !EXTRA_HOST[S.mode] || !$('#ring')) return;
  const ms = remainingMs(S.endsAt), s = Math.ceil(ms / 1000);
  $('#ringNum').textContent = s;
  $('#ringArc').style.strokeDashoffset = CIRC_SMALL * (1 - ms / S.dur);
  $('#ring').classList.toggle('hurry', s <= 5);
  if (s !== lastTick && s <= 5 && s > 0) SFX.tick();
  lastTick = s;
}
