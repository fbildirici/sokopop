// PeerJS ile oda bağlantısı: büyük ekran "sunucu", telefonlar "istemci".
(function () {
  const PREFIX = 'sokopop-';
  const PID_RE = /^[a-z0-9]{6,40}$/i;
  // WebRTC ölü bağlantıyı geç fark eder; iki taraf da nabız yollayıp sessizliği kendi ölçer
  const PING_MS = 3000;
  const DEAD_MS = 10000;

  // Büyük ekran: odayı açar, gelen bağlantıları yönetir.
  // Oda, sahibi kapatana kadar açık kalır: sunucu bağlantısı koparsa kendini toparlar.
  function hostRoom({ code, handle, onPeers, onStatus }) {
    const conns = new Set();
    let peer, retry, closed = false;

    const onlinePids = () => new Set([...conns].filter(c => c.open && c.pid).map(c => c.pid));

    function open() {
      clearTimeout(retry);
      if (closed) return;
      onStatus('connecting');
      const p = peer = new Peer(PREFIX + code, { debug: 0 });
      let opened = false;
      p.on('open', () => { opened = true; onStatus('open'); });
      p.on('connection', conn => {
        conn.on('data', msg => {
          if (!msg || typeof msg !== 'object') return;
          conn.lastSeen = Date.now();
          if (msg.t === 'hello' && PID_RE.test(msg.pid || '')) {
            conn.pid = msg.pid;
            conns.add(conn);
            onPeers(onlinePids());
          } else if (msg.t === 'act' && conn.pid) {
            const error = handle(msg.a, conn.pid) || null;
            conn.send({ t: 'res', id: msg.id, error });
          }
        });
        const drop = () => { conns.delete(conn); onPeers(onlinePids()); };
        conn.on('close', drop);
        conn.on('error', drop);
      });
      p.on('disconnected', () => {
        if (closed || p.destroyed) return;
        onStatus('connecting');
        try { p.reconnect(); } catch {}
      });
      p.on('error', e => {
        if (closed || p !== peer || e.type === 'peer-unavailable') return;
        // Sayfa yenilendiğinde eski oturum kimliği birkaç saniye meşgul kalabilir
        onStatus(e.type === 'unavailable-id' ? 'busy' : 'error');
        // Oda bir kez açıldıysa yok etme: sinyal sunucusu giderse de telefonlarla doğrudan
        // kurulu oyun bağlantıları çalışmaya devam eder, bekçi sunucuya yeniden bağlanır.
        if (e.type === 'unavailable-id' || !opened) {
          try { p.destroy(); } catch {}
          retry = setTimeout(open, 3000);
        }
      });
    }
    open();

    // Bekçi: uyku, ağ değişimi gibi durumlarda olaylar kaçarsa odayı yeniden aç
    function revive() {
      if (closed) return;
      if (peer.destroyed) open();
      else if (peer.disconnected) { try { peer.reconnect(); } catch {} }
    }
    setInterval(revive, 5000);
    setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const c of conns) {
        if (now - c.lastSeen > DEAD_MS || !c.open) {
          conns.delete(c);
          try { c.close(); } catch {}
          changed = true;
        } else {
          try { c.send({ t: 'ping' }); } catch {}
        }
      }
      if (changed) onPeers(onlinePids());
    }, PING_MS);
    window.addEventListener('online', revive);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) revive(); });

    return {
      broadcast(viewFor) {
        for (const c of conns) if (c.open && c.pid) {
          try { c.send({ t: 'state', s: viewFor(c.pid) }); } catch {}
        }
      },
      // Odayı kalıcı olarak kapatır: bağlı telefonlara haber verir, kodu serbest bırakır
      close() {
        closed = true;
        clearTimeout(retry);
        for (const c of conns) if (c.open) { try { c.send({ t: 'closed' }); } catch {} }
        return new Promise(resolve => setTimeout(() => {
          try { peer.destroy(); } catch {}
          resolve();
        }, 500));
      },
    };
  }

  // Telefon: odaya bağlanır, kopunca kendiliğinden tekrar dener
  function joinRoom({ code, pid, onState, onStatus, onClosed }) {
    const pending = new Map();
    let peer, conn, timer, reqId = 0, stopped = false, lastMsg = 0;

    function schedule(ms = 2500) {
      clearTimeout(timer);
      timer = setTimeout(connect, ms);
    }

    function connect() {
      clearTimeout(timer);
      if (stopped || (conn && conn.open)) return;
      if (!peer || peer.destroyed) return start();
      if (peer.disconnected) { try { peer.reconnect(); } catch {} return schedule(); }
      if (conn) { try { conn.close(); } catch {} }
      onStatus('connecting');
      const c = peer.connect(PREFIX + code, { reliable: true });
      conn = c;
      c.on('open', () => { lastMsg = Date.now(); onStatus('open'); c.send({ t: 'hello', pid }); });
      c.on('data', msg => {
        if (!msg) return;
        lastMsg = Date.now();
        if (msg.t === 'state') onState(msg.s);
        else if (msg.t === 'closed') {
          stopped = true;
          clearTimeout(timer);
          try { peer.destroy(); } catch {}
          onClosed();
        }
        else if (msg.t === 'res' && pending.has(msg.id)) {
          pending.get(msg.id)(msg.error);
          pending.delete(msg.id);
        }
      });
      c.on('close', () => { if (conn === c && !stopped) { onStatus('lost'); schedule(); } });
      c.on('error', () => { if (conn === c && !stopped) { onStatus('lost'); schedule(); } });
      // Açılmayan bağlantıyı bekleme
      setTimeout(() => { if (conn === c && !c.open) schedule(0); }, 8000);
    }

    function start() {
      onStatus('connecting');
      peer = new Peer({ debug: 0 });
      peer.on('open', connect);
      peer.on('disconnected', () => schedule());
      peer.on('error', e => {
        if (stopped) return;
        if (e.type === 'peer-unavailable') onStatus('noroom');
        else onStatus('lost');
        if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
          try { peer.destroy(); } catch {}
        }
        schedule(3000);
      });
    }
    start();

    setInterval(() => {
      if (stopped || !conn || !conn.open) return;
      if (Date.now() - lastMsg > DEAD_MS) {
        const dead = conn;
        conn = null;
        try { dead.close(); } catch {}
        onStatus('lost');
        schedule(0);
      } else {
        try { conn.send({ t: 'ping' }); } catch {}
      }
    }, PING_MS);

    // Telefon arka plandan dönünce hemen yeniden bağlan
    document.addEventListener('visibilitychange', () => {
      if (!stopped && !document.hidden && !(conn && conn.open)) connect();
    });

    return {
      act(a) {
        return new Promise(resolve => {
          if (!conn || !conn.open) return resolve('Bağlantı yok, tekrar deneniyor…');
          const id = ++reqId;
          pending.set(id, resolve);
          conn.send({ t: 'act', id, a });
          setTimeout(() => { if (pending.has(id)) { pending.delete(id); resolve('Yanıt gelmedi'); } }, 6000);
        });
      },
    };
  }

  window.hostRoom = hostRoom;
  window.joinRoom = joinRoom;
})();
