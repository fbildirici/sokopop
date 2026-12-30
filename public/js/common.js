const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: k => { try { localStorage.removeItem(k); } catch {} },
};

// Saat farkı: telefonlar büyük ekranın saatine göre geri sayar
let clockOffset = 0;
const syncClock = s => { clockOffset = s.now - Date.now(); };
const serverNow = () => Date.now() + clockOffset;
const remainingMs = until => Math.max(0, until - serverNow());

let toastTimer;
function toast(msg) {
  if (!msg) return;
  let el = $('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
}

// Yeni olay geldi mi? (ilk yüklemede eski olayı tekrar oynatma)
let lastSeq = null;
function newEvent(s) {
  const seq = s.event ? s.event.seq : 0;
  if (lastSeq === null || seq < lastSeq) { lastSeq = seq; return null; }
  if (seq === lastSeq) return null;
  lastSeq = seq;
  return s.event;
}

const FLASH = { ok: 'DOĞRU!<br>+1', taboo: 'TABU!<br>−1', pass: 'PAS!', timeup: 'SÜRE<br>BİTTİ!', start: 'BAŞLA!' };
function flash(type, html) {
  const el = document.createElement('div');
  el.className = 'flash';
  el.innerHTML = `<div class="burst ${type}">${html || FLASH[type] || ''}</div>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

// Retro bip sesleri
let audio;
function tone(freqs, dur = 0.12, wave = 'square', vol = 0.12) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    let t = audio.currentTime;
    for (const f of freqs) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = wave; o.frequency.value = f;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + dur);
      t += dur * 0.85;
    }
  } catch {}
}
const SFX = {
  ok: () => tone([660, 880, 1320], 0.1),
  taboo: () => tone([150, 110], 0.35, 'sawtooth', 0.18),
  pass: () => tone([440, 330], 0.1, 'triangle'),
  timeup: () => tone([880, 660, 440, 220], 0.18),
  start: () => tone([523, 659, 784, 1046], 0.09),
  question: () => tone([392, 523, 784], 0.08, 'triangle', 0.14),
  reveal: () => tone([523, 659, 784, 1046, 1318], 0.07, 'square', 0.1),
  win: () => tone([523, 523, 784, 659, 1046], 0.16, 'square', 0.12),
  tick: () => tone([1200], 0.05, 'square', 0.06),
};
const unlockAudio = () => tone([1], 0.01, 'sine', 0.0001);

// ───────── Magazin figürleri ─────────
// Alttaki afişteki (img/figurler.webp) karakterler, soldan sağa
const SPRITES = ['Tarkan', 'Mustafa Sandal', 'Seda Sayan', 'Mahsun Kırmızıgül', 'Zeki Müren', 'Ajda Pekkan',
  'Sezen Aksu', 'Emel Sayın', 'İbrahim Tatlıses', 'Bülent Ersoy', 'Yonca Evcimik', 'Harun Kolçak'];

function hash(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

// Afişte olmayan ünlüler için isimden türetilen retro karikatür portre
function avatarSvg(name) {
  const h = hash(name);
  const pick = (arr, shift) => arr[(h >>> shift) % arr.length];
  const bg = pick(['#ff3ea5', '#22b5ff', '#7b3fe4', '#18c47a', '#ff8a00', '#ffe14d'], 0);
  const skin = pick(['#f6d2b4', '#e8b48f', '#c98e66', '#a86f4c'], 3);
  const hair = pick(['#141014', '#5a341f', '#f2c14e', '#b8321f', '#ff3ea5', '#8a8a8a'], 6);
  const shirt = pick(['#141014', '#ffffff', '#ff3ea5', '#22b5ff', '#ffe14d', '#7b3fe4'], 9);
  const style = (h >>> 12) % 4;
  const shades = (h >>> 15) % 3 === 0;
  const earrings = (h >>> 17) % 2 === 0;
  const ink = 'stroke="#141014" stroke-width="3" stroke-linejoin="round"';
  const back = style === 1 ? `<rect x="24" y="30" width="52" height="56" rx="22" fill="${hair}" ${ink}/>` : '';
  const top = [
    [[32, 32], [42, 24], [54, 23], [66, 28], [72, 40], [28, 44]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="${hair}" ${ink}/>`).join(''),
    `<path d="M29 46 Q29 20 50 20 Q71 20 71 46 L63 34 L37 34 Z" fill="${hair}" ${ink}/>`,
    `<path d="M29 42 L33 24 L41 32 L47 18 L54 30 L62 20 L66 33 L71 42 Q50 30 29 42 Z" fill="${hair}" ${ink}/>`,
    `<circle cx="50" cy="16" r="10" fill="${hair}" ${ink}/><path d="M29 44 Q31 24 50 24 Q69 24 71 44 Q50 32 29 44 Z" fill="${hair}" ${ink}/>`,
  ][style];
  const eyes = shades
    ? `<rect x="35" y="44" width="13" height="8" rx="3" fill="#141014"/><rect x="52" y="44" width="13" height="8" rx="3" fill="#141014"/><path d="M48 47 H52" stroke="#141014" stroke-width="3"/>`
    : `<circle cx="42" cy="48" r="3" fill="#141014"/><circle cx="58" cy="48" r="3" fill="#141014"/>`;
  const ears = earrings ? `<circle cx="30" cy="58" r="3.5" fill="#ffd23f" ${ink.replace('3"', '2"')}/><circle cx="70" cy="58" r="3.5" fill="#ffd23f" ${ink.replace('3"', '2"')}/>` : '';
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect width="100" height="100" fill="${bg}"/>
    <circle cx="50" cy="50" r="40" fill="rgba(255,255,255,.18)"/>
    ${back}
    <path d="M14 100 Q50 66 86 100 Z" fill="${shirt}" ${ink}/>
    <ellipse cx="50" cy="50" rx="20" ry="24" fill="${skin}" ${ink}/>
    ${top}${eyes}${ears}
    <path d="M43 61 Q50 67 57 61" fill="none" stroke="#c2185b" stroke-width="3.5" stroke-linecap="round"/>
  </svg>`;
}

// Soru ekranındaki figür kartı
function figureHtml(name) {
  if (!name) return '';
  const i = SPRITES.indexOf(name);
  const art = i >= 0
    ? `<div class="fig-sprite" style="background-position:${(i / (SPRITES.length - 1)) * 100}% 0"></div>`
    : `<div class="fig-avatar">${avatarSvg(name)}</div>`;
  return `<div class="figure">${art}<div class="fig-name">${esc(name)}</div></div>`;
}


const mysteryFigureHtml = () =>
  '<div class="figure"><div class="fig-avatar fig-mystery">?</div><div class="fig-name">GİZEMLİ ÜNLÜ</div></div>';

const OPTION_STYLE = [
  { cls: 'opt0', shape: '▲' },
  { cls: 'opt1', shape: '◆' },
  { cls: 'opt2', shape: '●' },
  { cls: 'opt3', shape: '■' },
];
const MODE_INFO = {
  quiz: { title: '🎤 Bilgi Yarışması', color: 'pink' },
  tabu: { title: '🤐 Magazin Tabu', color: 'blue' },
  manset: {
    title: '📰 Manşet Uydur', color: 'green',
    rules: ['Ekranda <b>yarım bir manşet</b> çıkar, herkes telefonundan sonunu uydurur.', 'Sonra gerçeği sahtelerin arasından bul: <b>+1000</b>.', 'Uydurmana kanan <b>her kişi +500</b>. Takım puanı üye ortalaması.'],
  },
  kac: {
    title: '🙋 Kaç Kişi Bildi?', color: 'red',
    rules: ['Herkes gizlice <b>Evet / Hayır</b> der ve toplam "Evet" sayısını tahmin eder.', 'Takım tahmini, üyelerin tahminlerinin ortalamasıdır. Konuşun!', 'Tam isabet <b>3</b>, bir fark <b>1</b>, daha yakın olan takıma <b>+1</b>.'],
  },
  frekans: {
    title: '📻 Frekans', color: 'ink',
    rules: ['Anlatıcı skaladaki <b>gizli noktayı</b> kendi telefonunda görür ve <b>tek bir örnek</b> söyler.', 'Takımı ibreyi noktaya getirmeye çalışır; rakip karışmaz.', 'Ne kadar yakın, o kadar puan: <b>4, 3 ya da 2</b>. Her takımda en az 2 kişi.'],
  },
};
MODE_INFO.otarz = {
  title: '📮 O Tarz Mı?', color: 'pink',
  rules: ['Ekrana bir <b>dinleyici sorusu</b> düşer. Telefonunda bir <b>persona</b> alırsın (Haldun Bey, Ekrem Emmi, Gevgev Hoca…); beğenmezsen <b>değiştir</b>.', 'Personanın ağzından <b>yaratıcı bir cevap</b> yaz, ya da o derde uyan <b>kilit laflardan</b> birini yapıştır. İkisi birden de olur.', 'Hazır cevaplardan birine dokun ya da kendin yaz. Her oy <b>+500</b>, masanın lafını tutturan <b>+200</b>, günün kelimesi <b>+100</b>, oy alan <b>kendi cümlen +100</b>.', 'Son tur <b>Sezon Finali</b>: puanlar iki katı. Sonunda gecenin <b>En İyiler</b>i gösterilir.', 'O Tarz Mı? podcastinden esinlendi; programla resmi bir bağı yoktur.'],
};
// Kilit laflar: ilk üçü hüküm, gerisi çoğunlukla bölüm adlarından; ipuçları yorumdur
const HUKUM = Object.fromEntries(Object.entries({
  ayril: ['AYRIL', 'Bu işten hayır yok'],
  sapla: ['SAPLA', 'Yürü, ilişkiye gir'],
  ahbab: ['AHBAB-I TENASÜL', 'Adını koymadan takılın'],
  ss: ['SS AL', 'Delili sakla'],
  anneanne: ['ORAYA ANNEANNE GELECEK', 'İş büyüyor, dikkat'],
  rahatla: ['RAHATLA BİRAZ BEBİŞTAY', 'Sakin ol, abartma'],
  carsamba: ['ÇARŞAMBA GİBİSİN', 'Ne başındasın ne sonunda'],
  yoruyom: ['BEN SENİ YORUYO MUYUM YARİM?', 'Kim kimi yoruyor?'],
  neolucam: ['PEKİ AMA BEN NE OLUCAM?', 'Kendini de düşün'],
  nagaptim: ['YA BEN NAĞAPTIĞIMI BİLİYO MUYUM?', 'Kontrol kaçmış'],
  ozutme: ['BANA KENDİNİZİ ÖZÜTMEYİN', 'Fazla yüklenme'],
  hayat: ['HAYAT BAŞIMA GELDİ', 'Olacağı varmış'],
  dogrudur: ['DOĞRUDUR, AYNEN…', 'Geçiştir gitsin'],
  degerli: ['ÇOK DEĞERLİ BİR ŞEY SÖYLEDİN', 'Ciddiye alır gibi yap'],
  konus: ['KONUŞ DELİ', 'Açık açık söyle'],
  boksor: ['BOKSÖR NAPTIN?', 'Sert girdin'],
  pilav: ['ŞİMDİ PİLAVLANMA ZAMANI', 'Keyfine bak'],
  sabir: ['SABRIMIN CANI ARDINDA', 'Taşmak üzere'],
  ayran: ['AYRANI YOK İÇMEYE', 'Para yok, hava çok'],
  bulgur: ['EVDEKİ BULGUR', 'Elindekinden olma'],
  simdi: ['ŞİMDİ DEĞİLSE NE ZAMAN', 'Bas gaza'],
  hepbunu: ['HEP BUNU YAPMAK İSTEMİŞTİM', 'Fırsat bu fırsat'],
  yokdeve: ['YOK DEVE', 'Daha neler'],
  oyleboyle: ['ÖYLE OLDU BÖYLE OLDU', 'Uzun hikâye'],
  azbeyin: ['AZ BEYİN ÇOK ÖFKE', 'Önce bir düşün'],
  sigllik: ['KONTROLLÜ SIĞLIK', 'Derine inme'],
  bilim: ['BİLİMİ SEVEN KAÇSIN', 'Mantık arama'],
  cirmala: ['CIRMALA BENİ', 'Nazlanma, atıl'],
  buyukask: ['BÜYÜK AŞKIM', 'Destan yazılır'],
  ozur: ['ÖZÜR DİLERİZ!', 'Hemen geri adım'],
  dusman: ['DÜŞMANLARIMIZI MUTLU EDECEK', 'Kendi kalene gol'],
  vegan: ['BEN VEGAN BAŞIYAM', 'Prensip meselesi'],
  gelmeyecegim: ['BEN GELMEYECEĞİM', 'Hiç bulaşma'],
  hazir: ['HAZIR HAZIR', 'Eldeyken değerlendir'],
  ozsevgi: ['ÖZ SEVGİ', 'Önce sen'],
  susmak: ['AKTİF SUSMAK', 'Sus ama belli et'],
  kotuyuz: ['ÇOK KÖTÜYÜZ', 'Hep beraber battık'],
  ciley: ['ÇİLEEE', 'Çekilecek dert'],
  tenasul: ['TENASÜLÜ YORMA', 'Değmez'],
  kendinol: ['KENDİN OL', 'Rol yapma'],
  toplumsal: ['TOPLUMSAL DENYOLUK', 'Bu memleket meselesi'],
  riskler: ['ÇEŞİTLİ RİSKLER', 'Gir ama bilerek'],
  atalet: ['ATALET SAVAŞÇISI', 'Hiçbir şey yapma'],
}).map(([key, [label, hint]]) => [key, { label, hint }]));
const PERSONA = Object.fromEntries(Object.entries({
  sef: ['Şef', 'Kendi ağzından, şef gibi cevapla.'],
  haldun: ['Haldun Bey', 'Zengin, yaşlı bir beyefendi gibi cevapla.'],
  ekrem: ['Ekrem Emmi', 'Cahil, fakir, yaşlı bir emmi gibi cevapla.'],
  bonomo: ['Post Bonomo', 'Post Bonomo personasına bürün.'],
  gevgev: ['Gevgev Hoca', 'Lafı uzattıkça uzatan bir hoca ol.'],
  beyhan: ['Beyhan Abi', 'Her derde derman, görmüş geçirmiş abi ol.'],
  kazulet: ['Kazulet Reyiz', 'Kaba saba ama yürekli bir reis ol.'],
  mistik: ['Madam Mıstık', 'Her şeyi fala ve enerjiye bağla.'],
  anneanne: ['Hırslı Anneanne', 'Torunu için her şeyi göze alan anneanne ol.'],
  dayi: ['Agnostik Dayı', 'Hiçbir şeyden emin olmayan dayı ol.'],
  asko: ['Aşko Başkan', '"Aşkom" diye diye toplantı yöneten başkan ol.'],
  doktor: ['Doktor Abla', 'Teşhis koyup reçete yaz.'],
  steril: ['Steril Abi', 'Titiz, mesafeli, her şeyi dezenfekte eden abi ol.'],
  freud: ['Freud Dede', 'Her şeyi çocukluğa bağlayan dede ol.'],
  kerrut: ['Kerrut Teyze', 'Başından her şey geçmiş teyze ol.'],
  saglikli: ['Sağlıklı Teyze', 'Her derde kür ve bitki çayı öner.'],
  tombul: ['Tombul Elf', 'Masal diliyle, iyimser konuş.'],
  caycia: ['Çaycı Abla', 'Herkesin sırrını bilen çaycı ol.'],
  kombici: ['Kombici', 'Her sorunu tesisat arızası gibi anlat.'],
  erdal: ['Yoğurtlu Erdal Abi', 'Çözümü hep yoğurda bağla.'],
  kazim: ['Inspector Kazım', 'Dedektif gibi ipucu topla, şüpheli ilan et.'],
  aybars: ['Ninja Aybars', 'Gizli görev planı yap.'],
  tiktok: ['TikTok Uzmanı', 'Üç saniyede kanca, sonunda "takip et".'],
  motivator: ['Twitter Motivatörü', 'Her cümle bir motivasyon sözü olsun.'],
  antrenor: ['Alaylı Antrenör', 'Soyunma odası konuşması yap.'],
  mantar: ['Yalancı Mantar Doktoru', 'Uydurma bilimle, kendinden emin konuş.'],
  aktivist: ['Agresif Aktivist', 'Meseleyi davaya çevir, slogan at.'],
  pasif: ['Pasif Agresif Kral', '"Yok canım, sen bilirsin" tonunda cevapla.'],
  jack: ['Norveçli Jack', 'Kırık Türkçeyle, sakin bir Kuzeyli ol.'],
  tekzip: ['Magazin Spikeri', 'Flaş haber gibi sun.'],
}).map(([key, [name, hint]]) => [key, { name, hint }]));
const fmtSec = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' sn';
const LOG_ICON = { ok: '✓', taboo: '✗', pass: '↷', time: '⏱' };

// ───────── Rastgele 90'lar ikonları ─────────
// Her açılışta ekrana dağılır; içeriğin arkasında kalır, boşluklardan göz kırpar
const STICKERS = ['tv', 'tamagotchi', 'bilgisayar', 'disket', 'cagri-cihazi', 'walkman', 'paten', 'teyp'];
function scatterStickers() {
  const small = innerWidth < 700;
  const n = small ? 6 : 14;
  const cols = small ? 2 : 7;
  const rows = Math.ceil(n / cols);
  const pool = STICKERS.slice().sort(() => Math.random() - 0.5);
  const rand = (a, b) => a + Math.random() * (b - a);
  const layer = document.createElement('div');
  layer.className = 'sticker-layer';
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    const size = Math.round(small ? rand(38, 60) : rand(56, 100));
    // Izgara + rastgele kaydırma: üst üste binmeden her yere dağılsın (telefonda kenarlara)
    const x = small ? (c === 0 ? rand(0, 10) : rand(90, 100)) : ((c + rand(0.1, 0.9)) / cols) * 100;
    const y = ((r + rand(0.1, 0.9)) / rows) * 100;
    const rot = Math.round(rand(-25, 25));
    const img = document.createElement('img');
    img.src = `/img/stickers/${pool[i % pool.length]}.webp`;
    img.alt = '';
    img.width = size;
    img.style.cssText = `left:calc(${x.toFixed(1)}% - ${size / 2}px);top:calc(${y.toFixed(1)}% - ${size / 2}px);` +
      `--r:${rot}deg;--r2:${rot + Math.round(rand(-10, 10))}deg;--d:${rand(4, 8).toFixed(1)}s;--delay:-${rand(0, 6).toFixed(1)}s`;
    layer.appendChild(img);
  }
  document.body.prepend(layer);
}
scatterStickers();
