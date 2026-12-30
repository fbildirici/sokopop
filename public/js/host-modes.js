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

const letterHtml = l => `<div class="letter"><small>📮 ${l.live ? 'MASADAN ANONİM MAİL' : 'DİNLEYİCİ MAİLİ'} · rumuz: ${esc(l.from)}</small><p>${esc(l.text)}</p></div>`;

EXTRA_HOST.otarz = {
  settings: (st, opts) => `
    ${field('Mail sayısı', 'rounds', [3, 5, 6, 8, 10, 12], st.rounds, opts)}
    <div class="row2">
      ${field('Karar süresi', 'verdictTime', [20, 30, 45], st.verdictTime, opts, sec)}
      ${field('Yazma süresi', 'writeTime', [45, 60, 75, 90, 120], st.writeTime, opts, sec)}
    </div>
    ${field('Oylama süresi', 'voteTime', [30, 40, 60], st.voteTime, opts, sec)}`,
  body() {
    if (S.phase === 'gameOver') {
      return finalHtml(`<ol class="lb">${S.board.slice(0, 5).map((p, i) => `<li class="team${p.team}">
        <span class="rk">${i + 1}</span><span>${esc(p.name)}</span><span></span><span class="sc">${p.score}</span></li>`).join('')}</ol>`);
    }
    const head = letterHtml(S.letter);
    if (S.phase === 'verdict') return `<div class="stagehead">${head}<p class="headline-card">O tarz mı?</p>${waiting('karar verdi')}</div>`;
    if (S.phase === 'advice') return `<div class="stagehead">${head}<p><b>Telefonlardan tavsiyenizi yazın!</b></p>${waiting('yazdı')}</div>`;
    if (S.phase === 'vote') {
      return `<div class="stagehead">${head}<p><b>Tavsiyeleri yüksek sesle okuyun, en iyisine oy verin.</b></p>${waiting('oy verdi')}</div>
        <div class="fakes">${S.options.map(t => `<div class="fake">${esc(t)}</div>`).join('')}</div>`;
    }
    const { yes, no } = S.result;
    const verdict = yes === no ? 'MASA İKİYE BÖLÜNDÜ' : yes > no ? 'O TARZ!' : 'O TARZ DEĞİL!';
    return `<div class="stagehead">${head}<h2 class="headline">${verdict}</h2><p><b>${yes} "O tarz" · ${no} "Değil"</b></p></div>
      <div class="fakes">${S.options.map((o, i) => `<div class="fake ${!i && o.votes ? 'truth' : ''}">${esc(o.text)}
        <small>${esc(o.author)} · ${o.votes} oy</small></div>`).join('')}</div>
      <div class="gains">${S.board.filter(p => p.gain).map(p => `<span class="chip">${esc(p.name)} +${p.gain}</span>`).join('')}</div>`;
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

  const key = [S.phase, S.idx, S.done, S.expected, S.narrator && S.narrator.pid, S.teams[0].name, S.teams[1].name].join('|');
  if (key !== extraKey) {
    extraKey = key;
    $('#qbody').innerHTML = EXTRA_HOST[S.mode].body();
    const skip = $('#skipN');
    if (skip) skip.onclick = () => act('skipNarrator');
  }

  const last = S.idx + 1 >= S.total;
  const label = {
    write: 'Oylamaya geç ⏭',
    verdict: 'Tavsiyelere geç ⏭',
    advice: 'Oylamaya geç ⏭',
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
