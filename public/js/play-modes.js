// Telefon: Manşet Uydur, Kaç Kişi Bildi?, Frekans. play.js'teki yardımcıları kullanır.
const timebarHtml = () => '<div class="timebar" id="timebar"><i id="timefill"></i><b id="timetxt"></b></div>';
const panel = (title, body = '', team = null) =>
  `<div class="box panel ${team == null ? '' : 'team' + team}"><h2>${title}</h2>${body}</div>`;

// Yazarken / seçerken gelen yayınlar ekranı bozmasın: taslak tur boyunca saklanır
let draft = { round: null };
function roundDraft() {
  const round = [S.mode, S.idx, S.headline, S.statement, S.scale, S.letter && S.letter.text].join('|');
  if (draft.round !== round) draft = { round, text: '', yes: null, guess: null, value: 50, mail: '' };
  return draft;
}

function finalPanel() {
  const [a, b] = S.scores;
  const w = a === b ? null : a > b ? 0 : 1;
  return panel(w === null ? 'BERABERE!' : w === S.me.team ? 'KAZANDINIZ! 🏆' : 'KAYBETTİNİZ 😢',
    `<p>${teamName(0)} ${a} — ${b} ${teamName(1)}</p>`, w);
}

const EXTRA_PLAY = {
  manset(app, d) {
    const head = `<div class="box panel"><p class="manset-text">${esc(S.headline)}</p></div>`;
    const m = S.mine;
    if (S.phase === 'write') {
      app.innerHTML = `${header()}${timebarHtml()}${head}
        <div class="box panel">
          <p><b>${m.fake ? 'Uydurman alındı! Süre bitene kadar değiştirebilirsin.' : 'Boşluğa inandırıcı bir şey uydur.'}</b></p>
          <input id="fake" maxlength="60" autocomplete="off" placeholder="Senin uydurman…" value="${esc(d.text || m.fake || '')}">
          <button class="btn ink" id="send">${m.fake ? 'DEĞİŞTİR' : 'GÖNDER'}</button>
        </div>`;
      $('#fake').oninput = e => { d.text = e.target.value; };
      $('#send').onclick = () => act('write', { idx: S.idx, text: $('#fake').value });
    } else if (S.phase === 'vote') {
      app.innerHTML = `${header()}${timebarHtml()}${head}
        <p style="text-align:center;font-weight:800">${m.vote == null ? 'Hangisi gerçek?' : 'Oyun kilitlendi 🔒'}</p>
        <div class="choices">${S.options.map((t, i) => `<button class="btn ${m.vote === i ? 'picked' : ''}" data-v="${i}"
          ${m.vote != null || m.own === i ? 'disabled' : ''}>${esc(t)}${m.own === i ? ' (senin)' : ''}</button>`).join('')}</div>`;
      app.querySelectorAll('[data-v]').forEach(b => b.onclick = () => act('vote', { idx: S.idx, choice: +b.dataset.v }));
    } else {
      const truth = S.options.find(o => o.truth);
      const picked = m.vote == null ? null : S.options[m.vote];
      app.innerHTML = `${header()}
        ${panel(!picked ? 'OY VERMEDİN 😴' : picked.truth ? 'GERÇEĞİ BULDUN! 🎯' : 'KANDIN! 🙈',
          `<p>Gerçek: <b>${esc(truth.text)}</b></p><p>Bu turda <b>+${m.gain}</b> · Toplam <b>${m.score}</b></p>`, S.me.team)}`;
    }
  },

  kac(app, d) {
    const head = `<div class="box panel"><p class="manset-text">${esc(S.statement)}<br>kaç kişiyiz?</p></div>`;
    if (S.phase === 'ask') {
      if (S.mine) {
        app.innerHTML = `${header()}${timebarHtml()}${head}
          ${panel('Kilitlendi 🔒', `<p>Sen: <b>${S.mine.yes ? 'Evet' : 'Hayır'}</b> · Tahminin: <b>${S.mine.guess}</b></p>`)}`;
        return;
      }
      const max = S.players_total;
      if (d.guess == null) d.guess = Math.round(max / 2);
      app.innerHTML = `${header()}${timebarHtml()}${head}
        <div class="box panel">
          <p><b>1) Sen?</b> (kimse göremez)</p>
          <div class="btnrow">
            <button class="btn ${d.yes === true ? 'picked' : ''}" data-y="1">EVET</button>
            <button class="btn ${d.yes === false ? 'picked' : ''}" data-y="0">HAYIR</button>
          </div>
          <p><b>2) Toplam kaç "Evet" çıkar?</b> (${max} oyuncu)</p>
          <div class="stepper"><button class="btn" data-s="-1">−</button><b id="num">${d.guess}</b><button class="btn" data-s="1">+</button></div>
          <button class="btn ink" id="send">KİLİTLE</button>
        </div>`;
      app.querySelectorAll('[data-y]').forEach(b => b.onclick = () => {
        d.yes = b.dataset.y === '1';
        app.querySelectorAll('[data-y]').forEach(x => x.classList.toggle('picked', x === b));
      });
      app.querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
        d.guess = Math.min(max, Math.max(0, d.guess + +b.dataset.s));
        $('#num').textContent = d.guess;
      });
      $('#send').onclick = () => {
        if (d.yes == null) return toast('Önce Evet ya da Hayır de');
        act('guess', { idx: S.idx, yes: d.yes, guess: d.guess });
      };
    } else {
      const t = S.result.teams[S.me.team];
      app.innerHTML = `${header()}${head}
        ${panel(`${S.result.yes} kişi "Evet" dedi`,
          `<p>Takımının tahmini: <b>${t.guess ?? '—'}</b></p><p><b>+${t.pts}</b> puan</p>`, S.me.team)}`;
    }
  },

  frekans(app, d) {
    const t = S.activeTeam;
    const narr = esc(S.narrator ? S.narrator.name : '?');
    const [left, right] = S.scale;
    const ends = `<div class="scale-ends"><span>◀ ${esc(left)}</span><span>${esc(right)} ▶</span></div>`;
    if (S.phase === 'clue') {
      if (S.myRole === 'narrator') {
        app.innerHTML = `${header()}
          ${panel('🎤 SEN ANLATIYORSUN!', `${scale(S.scale, S.target)}
            <p>Gizli nokta burada. Bu noktaya uyan <b>tek bir örnek</b> yüksek sesle söyle. Sayı ve skala uçları yasak!</p>`, t)}
          <div class="grow"></div>
          <button class="btn team huge team${t}" id="said">SÖYLEDİM ✓</button>`;
        $('#said').onclick = () => { unlockAudio(); act('said'); };
      } else {
        app.innerHTML = `${header()}${panel(S.myRole === 'guesser' ? 'Kulaklar açık! 👂' : 'Rakip sahnede 👀',
          `<p><b>${narr}</b> (${teamName(t)}) bir örnek verecek.</p>${ends}`, t)}`;
      }
    } else if (S.phase === 'guess') {
      if (S.myRole === 'guesser') {
        if (S.mine != null) d.value = S.mine;
        app.innerHTML = `${header()}${timebarHtml()}
          <div class="box panel team${t}">
            <p><b>${narr}</b> ne dedi? İbreyi oraya getir.</p>
            <input type="range" class="slider" id="val" min="0" max="100" value="${d.value}">
            ${ends}
            <button class="btn ink" id="send">${S.mine == null ? 'KİLİTLE' : 'DEĞİŞTİR'}</button>
            ${S.mine == null ? '' : '<p>Alındı 🔒 Arkadaşların bekleniyor.</p>'}
          </div>`;
        $('#val').oninput = e => { d.value = +e.target.value; };
        $('#send').onclick = () => act('guess', { idx: S.idx, value: d.value });
      } else {
        app.innerHTML = `${header()}${timebarHtml()}${panel(S.myRole === 'narrator' ? 'Sus ve bekle 🤐' : 'Rakip tahmin ediyor 👀',
          S.myRole === 'narrator' ? scale(S.scale, S.target) : ends, t)}`;
      }
    } else {
      const r = S.result;
      app.innerHTML = `${header()}${panel(r.pts ? `+${r.pts} PUAN` : 'ISKA!', `${scale(S.scale, S.target, r.guess)}<p>${teamName(t)}</p>`, t)}`;
    }
  },
};

// O Tarz Mı?
EXTRA_PLAY.otarz = (app, d) => {
  const head = `<div class="box panel"><p class="muted">📮 rumuz: <b>${esc(S.letter.from)}</b></p><p class="letter-text">${esc(S.letter.text)}</p></div>`;
  const m = S.mine;
  if (S.phase === 'verdict') {
    if (m.verdict) {
      app.innerHTML = `${header()}${timebarHtml()}${head}${panel('Kilitlendi 🔒', `<p>Sen: <b>${m.verdict.yes ? 'O tarz' : 'O tarz değil'}</b></p>`)}`;
      return;
    }
    const pair = (name, title) => `<p><b>${title}</b></p><div class="btnrow">
      <button class="btn ${d[name] === true ? 'picked' : ''}" data-k="${name}" data-v="1">O TARZ</button>
      <button class="btn ${d[name] === false ? 'picked' : ''}" data-k="${name}" data-v="0">DEĞİL</button></div>`;
    app.innerHTML = `${header()}${timebarHtml()}${head}<div class="box panel">
      ${pair('yes', '1) Sence o tarz mı?')}${pair('guess', '2) Masanın çoğunluğu ne der?')}
      <button class="btn ink" id="send">KİLİTLE</button></div>`;
    app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
      d[b.dataset.k] = b.dataset.v === '1';
      app.querySelectorAll(`[data-k="${b.dataset.k}"]`).forEach(x => x.classList.toggle('picked', x === b));
    });
    $('#send').onclick = () => {
      if (d.yes == null || d.guess == null) return toast('İki soruyu da cevapla');
      act('verdict', { idx: S.idx, yes: d.yes, guess: d.guess });
    };
  } else if (S.phase === 'advice') {
    app.innerHTML = `${header()}${timebarHtml()}${head}<div class="box panel">
      <p><b>${m.advice ? 'Tavsiyen alındı! Süre bitene kadar değiştirebilirsin.' : 'Dert sahibine ne dersin?'}</b></p>
      <textarea id="advice" maxlength="140" rows="3" placeholder="Bence sen…">${esc(d.text || m.advice || '')}</textarea>
      <button class="btn ink" id="send">${m.advice ? 'DEĞİŞTİR' : 'GÖNDER'}</button></div>`;
    $('#advice').oninput = e => { d.text = e.target.value; };
    $('#send').onclick = () => act('advice', { idx: S.idx, text: $('#advice').value });
  } else if (S.phase === 'vote') {
    app.innerHTML = `${header()}${timebarHtml()}
      <p style="text-align:center;font-weight:800">${m.vote == null ? 'En iyi tavsiye hangisi?' : 'Oyun kilitlendi 🔒'}</p>
      <div class="choices">${S.options.map((t, i) => `<button class="btn plain ${m.vote === i ? 'picked' : ''}" data-v="${i}"
        ${m.vote != null || m.own === i ? 'disabled' : ''}>${esc(t)}${m.own === i ? ' (senin)' : ''}</button>`).join('')}</div>`;
    app.querySelectorAll('[data-v]').forEach(b => b.onclick = () => act('vote', { idx: S.idx, choice: +b.dataset.v }));
  } else {
    const mail = S.idx + 1 >= S.total ? '' : `<div class="box panel">
      <p><b>Senin de derdin mi var?</b> Anonim yaz, sıradaki turda ekrana düşsün.</p>
      ${m.mailed ? '<p>Mailin sırada 📮</p>' : `<textarea id="mail" maxlength="220" rows="3" placeholder="Sevgili O Tarz Mı ekibi…">${esc(d.mail)}</textarea>
      <button class="btn ink" id="sendMail">MAİLİ GÖNDER</button>`}</div>`;
    app.innerHTML = `${header()}${panel(`+${m.gain} puan`, `<p>Toplam <b>${m.score}</b></p>`, S.me.team)}${mail}`;
    if ($('#mail')) {
      $('#mail').oninput = e => { d.mail = e.target.value; };
      $('#sendMail').onclick = () => act('mail', { text: $('#mail').value });
    }
  }
};

// Telefonda skala
function scale([left, right], target, guess = null) {
  return `<div class="scale">
    <div class="scale-track"><i class="scale-mark" style="left:${target}%"></i>
      ${guess == null ? '' : `<i class="scale-mark guess" style="left:${guess}%"></i>`}</div>
    <div class="scale-ends"><span>◀ ${esc(left)}</span><span>${esc(right)} ▶</span></div>
  </div>`;
}

function renderExtra(app) {
  const key = JSON.stringify([S.mode, S.phase, S.idx, S.mine, S.myRole, S.scores, S.narrator, S.options, S.teams, S.players_total]);
  if (built === 'extra' && key === renderKey) return tick();
  // Aynı ekran yeniden çiziliyorsa yazı kutusundaki imleç kaybolmasın
  const typing = document.activeElement && /^(fake|advice|mail)$/.test(document.activeElement.id) ? document.activeElement.id : null;
  built = 'extra';
  renderKey = key;
  if (S.phase === 'gameOver') app.innerHTML = header() + finalPanel();
  else EXTRA_PLAY[S.mode](app, roundDraft());
  if (typing && $('#' + typing)) $('#' + typing).focus();
  tick();
}
