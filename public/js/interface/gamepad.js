// =====================================================================================
// gamepad.js — CONTROLE (gamepad) no jogo inteiro: corrida, menus, garagem, sala online, pausa e pódio
//
//  CORRIDA   analógico esquerdo ou direcional ← → = virar (o analógico vira na medida do quanto você inclina)
//            A ou RT = acelerar · B ou LT = frear e ré · RB = drift (segure enquanto vira; para fora abre o arco)
//            LB ou X = usar o item · Y = olhar para trás · direcional ↑ = grau (moto) · Start ou Select = pausa
//  MENUS     direcional ou analógico = andar entre os botões · A = escolher · B = voltar · Start = confirmar
//            (Correr, Próxima pista, Jogar novamente) · LB / RB = trocar de aba (Configurações, Online, Garagem)
//            ou de pista (Preparar corrida, Sala online) · analógico direito = rolar listas longas
//            Sliders e listas de opções: ← → mudam o valor. Campos de texto: A seleciona (digite no teclado).
//  GARAGEM   direcional = andar pelas cores (a cor já aparece no veículo) · LT / RT = trocar de veículo
//            analógico direito = girar e aproximar o veículo
//
//  Funciona com controles no layout "standard" do navegador (Xbox, PlayStation, Switch Pro e a maioria dos genéricos).
//  Os nomes dos botões na tela seguem o controle conectado (A/B/X/Y, ✕/○/□/△ ou os do Switch, pela posição).
//  MODO CONTROLE (body.padMode): liga ao usar o controle e desliga ao usar teclado ou mouse. Nele as dicas trocam
//  as teclas pelos botões (kbd.p aparece, kbd.k some), o cursor some e o botão em foco ganha o mesmo destaque do
//  teclado (as regras :focus-visible do style.css são copiadas para .padFocus).
//  VIBRAÇÃO nas batidas, pousos, turbos, drift e quando um item te acerta (Configurações › Controles liga e desliga).
//  A entrada da corrida vai para Input.pad (kart.js), que soma com o teclado em Input.read().
// =====================================================================================
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
  // nomes pela POSIÇÃO do botão (no layout standard o de baixo é sempre o 0: A no Xbox, ✕ no PlayStation, B no Switch)
  const NAMES = {
    xbox: { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', BACK: 'View', START: 'Menu', LS: 'L', RS: 'R', UP: '↑', DPAD: '✚' },
    ps:   { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', BACK: 'Create', START: 'Options', LS: 'L', RS: 'R', UP: '↑', DPAD: '✚' },
    nin:  { A: 'B', B: 'A', X: 'Y', Y: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', BACK: '−', START: '+', LS: 'L', RS: 'R', UP: '↑', DPAD: '✚' }
  };
  const FAMILY = { xbox: 'Xbox', ps: 'PlayStation', nin: 'Nintendo Switch' };
  const familyOf = id => /xbox|xinput|045e/i.test(id) ? 'xbox' : /054c|playstation|dualshock|dualsense|^wireless controller/i.test(id) ? 'ps' : /057e|nintendo|switch|pro controller|joy-?con/i.test(id) ? 'nin' : 'xbox';
  const RACE = ['countdown', 'race', 'finish', 'waiting'];
  // mapa da corrida (Configurações › Controles): [botão, botão alternativo, ação]
  const MAP = [['A', 'RT', 'Acelerar'], ['B', 'LT', 'Frear e ré'], ['LS', 'DPAD', 'Virar'], ['RB', null, 'Drift (segure enquanto vira)'],
    ['LB', 'X', 'Usar o item'], ['Y', null, 'Olhar para trás'], ['UP', null, 'Grau (moto)'], ['START', null, 'Pausa']];
  // vibração por evento do kart do jogador: [motor forte, motor fraco, duração em ms]
  const RUMBLE = { bump: [0.55, 0.35, 140], land: [0.3, 0.2, 90], miniTurbo: [0.25, 0.7, 240], boost: [0.15, 0.55, 260], driftStart: [0, 0.22, 70],
    driftLevel: [0.1, 0.35, 70], spinBoost: [0.6, 0.45, 220], trickLand: [0.4, 0.5, 170], hoverOn: [0.1, 0.35, 160], curtain: [0.25, 0.35, 220] };
  const STICK_NAV = 0.55;                 // analógico nos menus: quanto inclinar para andar
  const REPEAT_FIRST = 380, REPEAT = 110; // segurar uma direção no menu: primeira repetição e as seguintes (ms)
  const GUARD = 350;                      // ms depois de trocar de tela em que A/Start não confirmam (evita confirmar sem querer)

  const Pad = {
    idx: -1, fam: 'xbox', prev: null, held: {}, next: {}, guard: 0, ctx: '', lastKey: null, lostAt: 0, spin: false, t: 0,

    // ---------- leitura ----------
    list() { try { return [...(navigator.getGamepads() || [])].filter(g => g && g.connected); } catch (e) { return []; } },
    get() { const g = this.list().find(p => p.index === this.idx); return g || null; },
    names() { return NAMES[this.fam] || NAMES.xbox; },
    label(g) { const n = String(g && g.id || '').replace(/\s*\(.*\)\s*$/, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').trim(); return n || FAMILY[this.fam]; },
    busy(g) { return g.buttons.some(b => b && (b.pressed || b.value > 0.5)) || g.axes.some(a => Math.abs(a) > 0.5); },
    read(g) {
      const bt = g.buttons, ax = g.axes, b = [];
      for (let i = 0; i < 16; i++) { const x = bt[i]; b[i] = !!x && (x.pressed || x.value > 0.5); }
      const tv = i => bt[i] ? (typeof bt[i].value === 'number' ? bt[i].value : (bt[i].pressed ? 1 : 0)) : 0;
      b[BTN.LT] = tv(BTN.LT) > 0.25; b[BTN.RT] = tv(BTN.RT) > 0.25;   // gatilhos: meia pressão já vale
      const dz = window.Settings && Settings.padDead ? Settings.padDead() : 0.15;
      const dead = v => Math.abs(v) < dz ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - dz) / (1 - dz));
      const lx = ax[0] || 0, ly = ax[1] || 0, rx = ax[2] || 0, ry = ax[3] || 0;
      return { b, lx: dead(lx), ly: dead(ly), rx: dead(rx), ry: dead(ry), rawX: lx, rawY: ly };
    },
    edge(st, i) { return st.b[i] && !(this.prev && this.prev[i]); },
    padOn() { return document.body.classList.contains('padMode'); },
    use() {
      if (this.padOn()) return; document.body.classList.add('padMode');
      const a = document.activeElement; if (a && a !== document.body && a.classList) a.classList.add('padFocus');
    },
    setPad(g) { this.idx = g.index; this.prev = null; const f = familyOf(g.id); if (f !== this.fam) { this.fam = f; this.paintGlyphs(); } this.paintSettings(); },

    // ---------- laço (um por quadro) ----------
    loop(now) {
      requestAnimationFrame(t => this.loop(t));
      const dt = Math.min(0.1, Math.max(0, (now - (this.t || now)) / 1000)); this.t = now;
      const pads = this.list(); if (!pads.length) { if (this.idx >= 0) this.idx = -1; this.clearRace(); return; }
      // controle ativo: o último que teve botão apertado ou analógico mexido (dá para trocar de controle no meio do jogo)
      for (const p of pads) if (p.index !== this.idx && this.busy(p)) { this.setPad(p); break; }
      const g = this.get() || pads[0]; if (g.index !== this.idx) this.setPad(g);
      const st = this.read(g);
      if (st.b.some(Boolean) || Math.abs(st.rawX) > 0.5 || Math.abs(st.rawY) > 0.5 || Math.abs(st.rx) > 0.4 || Math.abs(st.ry) > 0.4) this.use();
      const ctx = this.context();
      if (ctx !== this.ctx) { this.ctx = ctx; this.guard = now + GUARD; this.held = {}; this.lastKey = null; this.addHints(); if (ctx && ctx !== 'race') setTimeout(() => this.autoFocus(), 180); }
      if (this.prev) { if (ctx === 'race') this.race(st); else { this.clearRace(); if (ctx) this.menu(st, now, dt); } }
      this.prev = st.b.slice();
    },
    // onde o controle está agindo: 'race' (pilotando), 'cine' (tela da corrida sem pilotar: showcase da pista),
    // o nome da tela (menu, garage, lobby, podium…) ou 'modal:<id>' (janela aberta)
    context() {
      const G = window.Game, U = window.UI; if (!G || !U) return '';
      if (U.modal) return 'modal:' + U.modal;
      const s = document.body.dataset.screen || '';
      return s === 'race' ? (RACE.includes(G.state) ? 'race' : 'cine') : s;
    },

    // ---------- corrida ----------
    race(st) {
      const P = window.Input && Input.pad; if (!P) return; const b = st.b;
      const dpad = (b[BTN.LEFT] ? 1 : 0) - (b[BTN.RIGHT] ? 1 : 0);
      P.up = b[BTN.A] || b[BTN.RT]; P.down = b[BTN.B] || b[BTN.LT]; P.drift = b[BTN.RB]; P.wheelie = b[BTN.UP]; P.look = b[BTN.Y];
      P.steer = dpad || -st.lx;                                                  // + = esquerda (como as teclas A / ←)
      if ((this.edge(st, BTN.LB) || this.edge(st, BTN.X)) && window.Items && Items.on) Items.wantUse = true;
      if ((this.edge(st, BTN.START) || this.edge(st, BTN.BACK)) && window.Pause && Pause.can()) { this.clearRace(); Pause.open(); }
      // item te acertou (o kart roda): vibração forte
      const K = window.Game && Game.player, sp = !!(K && K.spinT > 0); if (sp && !this.spin) this.rumble(1, 0.8, 420); this.spin = sp;
    },
    clearRace() { const P = window.Input && Input.pad; if (!P) return; P.up = P.down = P.drift = P.wheelie = P.look = false; P.steer = 0; },

    // ---------- menus ----------
    menu(st, now, dt) {
      const b = st.b;
      const dirs = { ArrowUp: b[BTN.UP] || st.rawY < -STICK_NAV, ArrowDown: b[BTN.DOWN] || st.rawY > STICK_NAV, ArrowLeft: b[BTN.LEFT] || st.rawX < -STICK_NAV, ArrowRight: b[BTN.RIGHT] || st.rawX > STICK_NAV };
      for (const k in dirs) {
        if (!dirs[k]) { this.held[k] = false; continue; }
        if (!this.held[k] || now >= this.next[k]) { this.dir(k); this.next[k] = now + (this.held[k] ? REPEAT : REPEAT_FIRST); this.held[k] = true; }
      }
      const ok = now >= this.guard;
      if (this.edge(st, BTN.A) && ok) this.activate();
      if (this.edge(st, BTN.B)) this.key('Escape');
      if (this.edge(st, BTN.START) && ok) this.key('Enter');
      if (this.edge(st, BTN.LB)) this.shoulder(-1); if (this.edge(st, BTN.RB)) this.shoulder(1);
      if (this.edge(st, BTN.LT)) this.trigger(-1); if (this.edge(st, BTN.RT)) this.trigger(1);
      this.stick(st, dt);
      this.keepFocus(now);
    },
    scope() { const U = window.UI; return U && U.navScope ? U.navScope() : null; },
    // tecla "de mentira" (Esc, Enter): tudo o que funciona no teclado funciona no controle
    key(code) {
      const t = document.activeElement && document.activeElement !== document.body ? document.activeElement : document.body;
      t.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
      t.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true, cancelable: true }));   // solta na hora (nada fica "preso" no Input)
    },
    dir(code) {
      const a = document.activeElement, h = code === 'ArrowLeft' ? -1 : code === 'ArrowRight' ? 1 : 0, U = window.UI;
      if (h && a && a.type === 'range') {                                        // slider: ← → mudam o valor
        const step = +a.step || 1, v = Math.max(+a.min, Math.min(+a.max, +a.value + h * step));
        if (v !== +a.value) { a.value = v; a.dispatchEvent(new Event('input', { bubbles: true })); a.dispatchEvent(new Event('change', { bubbles: true })); }
        return;
      }
      if (h && a && a.tagName === 'SELECT') { this.cycle(a, h, false); return; }  // lista de opções: ← → trocam
      if (this.scope()) { U.navMove(code); return; }
      this.key(code);                                                            // abertura e telas sem botões
    },
    cycle(sel, d, wrap) {
      const o = [...sel.options], n = o.length; if (!n) return; let i = sel.selectedIndex;
      for (let k = 0; k < n; k++) { let j = i + d; if (wrap) j = (j + n) % n; else if (j < 0 || j >= n) return; i = j; if (!o[i].disabled) break; }
      if (o[i].disabled || i === sel.selectedIndex) return;
      sel.selectedIndex = i; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true }));
    },
    activate() {
      const U = window.UI, a = document.activeElement, scope = this.scope();
      if (scope && a && a !== document.body && scope.contains(a)) {
        if (a.tagName === 'SELECT') return this.cycle(a, 1, true);
        if (a.type === 'range') return;
        if (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') { if (a.select) a.select(); return; }   // campo de texto: pronto para digitar
        const k = U.focusKey(a); a.click(); if (!a.isConnected) setTimeout(() => U.refocus(k), 0); return;
      }
      // nada em foco: na garagem e na sala, A só acende o botão principal (sem sair da tela); no resto vale como Enter
      if (scope && !U.modal && /^(garage|lobby)$/.test(document.body.dataset.screen)) { this.focusDefault(scope); return; }
      this.key('Enter');
    },
    // LB / RB: abas da janela (Configurações, Online) ou da garagem; na preparação e na sala, a pista
    shoulder(d) {
      const scope = this.scope(); if (!scope) return;
      const tl = scope.querySelector('[role="tablist"]');
      if (tl) {
        const tabs = [...tl.querySelectorAll('button:not([disabled])')].filter(x => x.getClientRects().length); if (!tabs.length) return;
        const i = tabs.findIndex(x => x.classList.contains('on')), n = tabs[((i < 0 ? 0 : i) + d + tabs.length) % tabs.length], inTabs = tl.contains(document.activeElement);
        n.click(); if (inTabs || !scope.contains(document.activeElement)) n.focus({ preventScroll: true }); return;
      }
      const cards = [...scope.querySelectorAll('#trackList .trackCard')].filter(c => c.tabIndex >= 0 && c.getClientRects().length);
      if (cards.length) { const i = cards.findIndex(c => c.classList.contains('on')), n = cards[Math.max(0, Math.min(cards.length - 1, (i < 0 ? 0 : i) + d))]; if (n && !n.classList.contains('on')) { n.click(); n.focus({ preventScroll: true }); } return; }
      const arrow = scope.querySelector(d < 0 ? '#lobbyTrackPrev' : '#lobbyTrackNext'); if (arrow && arrow.getClientRects().length) arrow.click();
    },
    // LT / RT: na garagem, troca o veículo (o carrossel das setas grandes)
    trigger(d) {
      if (document.body.dataset.screen !== 'garage' || (window.UI && UI.modal) || !window.Garage) return;
      Garage.go(d); Garage.press(d < 0 ? 'gPrev' : 'gNext');
    },
    // analógico direito: gira/aproxima o veículo na garagem; nas janelas, rola a lista
    stick(st, dt) {
      const rx = st.rx, ry = st.ry; if (!rx && !ry) return;
      if (document.body.dataset.screen === 'garage' && !window.UI.modal && window.Showroom) {
        const S = Showroom; S.userYaw = (S.userYaw || 0) + rx * 3 * dt; S.spinV = 0; S.idle = 0;
        if (ry && S.setZoom && S.zoom) S.setZoom(S.zoom[S.focus] * Math.exp(ry * 1.4 * dt)); return;
      }
      if (ry) { const el = this.scroller(); if (el) el.scrollTop += ry * 900 * dt; }
    },
    scroller() {
      const ok = x => { const cs = getComputedStyle(x); return /(auto|scroll)/.test(cs.overflowY) && x.scrollHeight > x.clientHeight + 2; };
      for (let e = document.activeElement; e && e !== document.body; e = e.parentElement) if (ok(e)) return e;
      const scope = this.scope(); if (!scope) return null; if (ok(scope)) return scope;
      for (const x of scope.querySelectorAll('div, section, ul, ol')) if (ok(x)) return x;
      return null;
    },
    // listas que se refazem sozinhas (salas online a cada 4 s, chips da garagem): o foco volta para o mesmo item
    keepFocus(now) {
      if (!this.padOn()) return; const a = document.activeElement, U = window.UI;
      if (a && a !== document.body) { this.lastKey = U.focusKey(a); this.lostAt = 0; return; }
      if (!this.lastKey) return; if (!this.lostAt) this.lostAt = now;
      if (now - this.lostAt < 1500) { if (U.refocus(this.lastKey)) this.lostAt = 0; } else this.lastKey = null;
    },
    // tela nova no modo controle: acende o botão principal (para o A já fazer sentido e o destaque aparecer)
    autoFocus() {
      if (!this.padOn() || this.ctx === 'race') return; const scope = this.scope(); if (!scope) return;
      const a = document.activeElement; if (a && a !== document.body && scope.contains(a)) return;
      this.focusDefault(scope);
    },
    // botão principal da tela: garagem = a cor atual (ou a 1ª); janelas e telas = a ação principal
    focusDefault(scope) {
      const vis = el => el && el.getClientRects().length && !el.closest('[hidden]') && !el.disabled;
      const order = document.body.dataset.screen === 'garage' && !(window.UI && UI.modal)
        ? ['#garageBody .gSwatch.on', '#garageBody .gChoice.on', '#garageBody .gSwatch', '#garageBody button', '#garageTabs .on']
        : ['.cta:not([hidden])', '.modeTile', 'button'];
      for (const sel of order) { const f = [...scope.querySelectorAll(sel)].find(vis); if (f) { f.focus({ preventScroll: true }); return true; } }
      return false;
    },

    // ---------- vibração ----------
    rumble(strong, weak, ms, force) {
      if (!force && !this.padOn()) return;                                        // jogando no teclado: o controle parado não treme
      if (window.Settings && Settings.padRumble && !Settings.padRumble()) return;
      const g = this.get() || this.list()[0]; if (!g) return;
      try {
        const a = g.vibrationActuator;
        if (a && a.playEffect) { const p = a.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak }); if (p && p.catch) p.catch(() => { }); }
        else if (g.hapticActuators && g.hapticActuators[0] && g.hapticActuators[0].pulse) g.hapticActuators[0].pulse(Math.max(strong, weak), ms);
      } catch (e) { }
    },

    // ---------- nomes dos botões na tela ----------
    glyph(b, cls) { return '<kbd class="' + (cls || 'pg') + '" data-b="' + b + '">' + esc(this.names()[b] || b) + '</kbd>'; },
    paintGlyphs() {
      document.body.dataset.pad = this.fam; const N = this.names();
      document.querySelectorAll('kbd[data-b]').forEach(k => { const n = N[k.dataset.b]; if (n && k.textContent !== n) k.textContent = n; });
    },
    paintSettings() {
      const st = $('padStatus'), mp = $('padMap'); if (!st || !mp) return;
      const g = this.get() || this.list()[0];
      st.classList.toggle('on', !!g);
      st.innerHTML = g ? '<b>Conectado:</b> ' + esc(this.label(g)) + ' <small>(' + FAMILY[this.fam] + ')</small>'
        : 'Nenhum controle conectado. Ligue um controle (USB ou Bluetooth) e aperte qualquer botão.';
      const G = (b, alt) => this.glyph(b) + (alt ? this.glyph(alt) : '');
      mp.innerHTML = '<h5>Na corrida</h5>' + MAP.map(([b, alt, t]) => '<div class="padRow"><span class="padKeys">' + G(b, alt) + '</span><span>' + t + '</span></div>').join('') +
        '<h5>Nos menus</h5>' +
        [['DPAD', 'LS', 'Andar entre os botões'], ['A', null, 'Escolher'], ['B', null, 'Voltar'], ['START', null, 'Confirmar (Correr, Próxima, Jogar de novo)'],
          ['LB', 'RB', 'Trocar de aba ou de pista'], ['LT', 'RT', 'Trocar de veículo (garagem)'], ['RS', null, 'Rolar listas · girar o veículo na garagem']]
          .map(([b, alt, t]) => '<div class="padRow"><span class="padKeys">' + G(b, alt) + '</span><span>' + t + '</span></div>').join('');
    },
    toast(msg) { if (window.UI && UI.toast) UI.toast(msg, 2200); },

    // ---------- destaque do botão em foco no modo controle ----------
    // as regras de :focus-visible do style.css ganham uma cópia com .padFocus (o navegador não mostra o anel de foco
    // quando quem mexe é o controle, porque para ele a última interação foi o mouse)
    mirrorFocus() {
      const fix = list => {
        for (let i = list.length - 1; i >= 0; i--) {
          const r = list[i];
          if (r.cssRules && !r.selectorText) { try { fix(r.cssRules); } catch (e) { } continue; }   // @media / @supports
          if (r.selectorText && r.selectorText.indexOf(':focus-visible') >= 0) {
            const host = r.parentRule || r.parentStyleSheet;
            try { host.insertRule(r.cssText.replace(/:focus-visible/g, '.padFocus'), i + 1); } catch (e) { }
          }
        }
      };
      [...document.styleSheets].forEach(sh => { try { if (sh.href && new URL(sh.href).origin !== location.origin) return; fix(sh.cssRules); } catch (e) { } });
    },
    // dicas de LB/RB nas abas e LT/RT nas setas da garagem (só aparecem no modo controle)
    addHints() {
      let added = false;
      document.querySelectorAll('[role="tablist"]').forEach(tl => {                // a garagem monta as abas depois (quando o piloto 3D carrega)
        const bs = tl.querySelectorAll('button:not([disabled])'); if (bs.length < 2 || tl.dataset.padHints) return; tl.dataset.padHints = '1'; added = true;
        const l = document.createElement('kbd'), r = document.createElement('kbd');
        l.className = 'p tabKey l'; l.dataset.b = 'LB'; r.className = 'p tabKey r'; r.dataset.b = 'RB'; l.setAttribute('aria-hidden', 'true'); r.setAttribute('aria-hidden', 'true');
        bs[0].appendChild(l); bs[bs.length - 1].appendChild(r);
      });
      if (added) this.paintGlyphs();
    },

    init() {
      if (!navigator.getGamepads) return;
      this.mirrorFocus(); this.addHints(); this.paintGlyphs();
      // o foco ganha o destaque de controle só no modo controle
      document.addEventListener('focusin', e => { if (this.padOn() && e.target && e.target.classList) e.target.classList.add('padFocus'); });
      document.addEventListener('focusout', e => { if (e.target && e.target.classList) e.target.classList.remove('padFocus'); });
      new MutationObserver(() => { if (!this.padOn()) document.querySelectorAll('.padFocus').forEach(e => e.classList.remove('padFocus')); })
        .observe(document.body, { attributes: true, attributeFilter: ['class'] });
      // mexeu o mouse de verdade: sai do modo controle (o cursor volta)
      addEventListener('mousemove', e => { if (this.padOn() && Math.abs(e.movementX) + Math.abs(e.movementY) > 6) document.body.classList.remove('padMode'); }, { passive: true });
      addEventListener('gamepadconnected', e => {
        const g = e.gamepad; if (!this.get()) this.setPad(g);
        this.toast('Controle conectado: ' + this.label(g)); this.paintSettings();
      });
      addEventListener('gamepaddisconnected', e => {
        const was = e.gamepad.index === this.idx;
        if (was) { this.idx = -1; this.prev = null; const o = this.list().find(p => p.index !== e.gamepad.index); if (o) this.setPad(o); }
        this.toast('Controle desconectado'); this.paintSettings();
        if (was && this.idx < 0) {                                                 // era o controle em uso e não sobrou outro
          this.clearRace(); document.body.classList.remove('padMode');
          if (window.Pause && Pause.can() && !(window.Game && Game.online) && !(window.UI && UI.modal)) Pause.open();   // corrida offline: pausa sozinha
        }
      });
      // vibração nos eventos do kart do jogador (main.js chama Game.onKartEvent na hora, então dá para envolver)
      if (window.Game && typeof Game.onKartEvent === 'function') {
        const orig = Game.onKartEvent;
        // turbo e níveis do drift: quanto maior o nível, mais forte e mais longa a vibração
        Game.onKartEvent = function (ev, isPlayer, arg) { if (isPlayer && RUMBLE[ev]) { const r = RUMBLE[ev], lv = (ev === 'miniTurbo' || ev === 'driftLevel') ? Math.max(1, Math.min(3, arg || 1)) : 1, m = 0.7 + 0.3 * lv;
          Pad.rumble(Math.min(1, r[0] * m), Math.min(1, r[1] * m), r[2] * (0.8 + 0.2 * lv)); } return orig.apply(this, arguments); };
      }
      requestAnimationFrame(t => this.loop(t));
    }
  };
  window.Pad = Pad;
  Pad.init();
})();
