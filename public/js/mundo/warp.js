// =====================================================================================
// warp.js — trechos em que a PISTA GIRA: andar na parede e saca-rolha (Parque Sakura)
//
// Ideia: a física inteira continua num "espaço plano" (o mesmo de sempre: pista no chão, x/z + altura). Só na hora de
// DESENHAR é que os trechos marcados em def.warp são girados em volta de um eixo paralelo à pista, que fica R metros
// acima do centro do asfalto (como andar por dentro de um tubo):
//   * roll 80°  = a pista sobe pela parede de fora da curva (o kart fica quase de lado, "colado" na parede);
//   * roll 360° = saca-rolha: a pista dá uma volta inteira em volta do tubo (o kart passa de cabeça para baixo).
// O giro de cada ponto depende só de onde ele está ao longo da pista (u = índice do nó), então tudo que está perto da
// pista naquele trecho gira junto: asfalto, zebras, karts, itens, partículas e a câmera (que acompanha o kart).
// Como a física não muda, bots, itens, colisões e o online continuam funcionando sem saber de nada.
//
// Uso (tracks.js / main.js / kart.js):
//   tr.warp = Warp.create(tr, def)         (null se a pista não tiver def.warp)
//   tr.warp.mapNode(u, p)                  ponto "plano" p de um nó conhecido -> mundo (geometria da pista)
//   tr.warp.locate(p, hint)                acha o trecho girado em volta de p (null = fora: nada muda)
//   tr.warp.pre(game, dt) / post()         antes / depois de desenhar: gira karts, itens, luzes e câmera
//   PBatch.warp = tr.warp                  partículas (fumaça, faíscas, brilhos) são desenhadas já giradas
// =====================================================================================
(function () {
  // smootherstep: começa e termina com velocidade E aceleração zero (a pista não "dá um tranco" ao começar a girar)
  const s5 = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10));
  // saca-rolha: a VELOCIDADE do giro sobe suave (smoothstep) na 1ª fração f, fica constante e desce suave na última fração f.
  // (giro = integral da velocidade; ∫smoothstep = x³ - x⁴/2). Com f = 0,3 o pico é 1,43x a média (o smoothstep puro dava 1,5x
  // e já começava girando com velocidade crescendo em linha reta)
  const rollP = (s, f) => { s = s <= 0 ? 0 : s >= 1 ? 1 : s; const I = x => x * x * x - x * x * x * x / 2;
    const v = s < f ? f * I(s / f) : s > 1 - f ? (1 - f) - f * I((1 - s) / f) : f / 2 + (s - f); return v / (1 - f); };
  const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _a = new THREE.Vector3(), _pv = new THREE.Vector3(), _wk = new THREE.Vector3();

  function create(tr, def) {
    if (!def.warp || !def.warp.length) return null;
    const N = tr.N, S = tr.S, T = tr.T, W = tr.W, hAt = tr.hAt || (() => 0);
    // zona: { a, b (nós), roll (graus), R (altura do eixo), ease (nós da entrada/saída), kind: 'wall' | 'roll' }
    //  'wall': sobe até roll, fica, e volta (entrada e saída de "ease" nós, em smootherstep)
    //  'roll': gira de 0 até roll (360 = volta inteira) ao longo do trecho todo; ease (< 1) = fração em que o giro acelera/freia
    const zones = def.warp.map(z => {
      const o = Object.assign({ R: 30, ease: z.kind === 'roll' ? 0.3 : 16, kind: 'wall' }, z); o.rad = o.roll * Math.PI / 180;
      o.a0 = o.a - 10; o.b0 = o.b + 10;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = o.a0; i <= o.b0; i++) { const p = S[((i % N) + N) % N]; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
      const m = W + 34; o.box = [x0 - m, x1 + m, z0 - m, z1 + m]; return o; });
    const LAT = W + 30;   // além disso (de lado), o ponto não pertence ao trecho girado

    // ângulo (rad) no índice fracionário u
    function theta(u) {
      for (const z of zones) {
        if (u < z.a || u > z.b) continue;
        if (z.kind === 'roll') return z.rad * rollP((u - z.a) / (z.b - z.a), z.ease);
        return z.rad * Math.min(s5((u - z.a) / z.ease), s5((z.b - u) / z.ease));
      }
      return 0;
    }
    const zoneOf = u => { for (const z of zones) if (u >= z.a0 && u <= z.b0) return z; return null; };
    // curvatura da pista (rad/m, sinal do ângulo do kart: + = esquerda), suavizada em ±4 nós
    const KR = new Float32Array(N), K = new Float32Array(N);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, a0 = Math.atan2(T[i].x, T[i].z), a1 = Math.atan2(T[j].x, T[j].z), d = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
      KR[i] = d / (Math.hypot(S[j].x - S[i].x, S[j].z - S[i].z) || 1); }
    for (let i = 0; i < N; i++) { let s = 0; for (let d = -4; d <= 4; d++) s += KR[((i + d) % N + N) % N]; K[i] = s / 9; }
    // eixo (tangente) e pivô no índice fracionário u
    function frame(u, zone, axis, piv) {
      const i = Math.floor(u), f = u - i, a = ((i % N) + N) % N, b = (a + 1) % N;
      axis.set(T[a].x + (T[b].x - T[a].x) * f, 0, T[a].z + (T[b].z - T[a].z) * f).normalize();
      piv.set(S[a].x + (S[b].x - S[a].x) * f, tr.roadBase + hAt(u) + zone.R, S[a].z + (S[b].z - S[a].z) * f);
    }
    // gira p (no lugar) em volta do eixo do nó u; devolve o ângulo usado (0 = não mexeu) e deixa o giro em _q
    function rotAt(u, p) {
      const th = theta(u); if (th === 0) { _q.identity(); return 0; }
      const z = zoneOf(u); frame(u, z, _a, _pv); _q.setFromAxisAngle(_a, th);
      p.sub(_pv).applyQuaternion(_q).add(_pv); return th;
    }
    // nó fracionário mais próximo de p dentro de um trecho (busca local no intervalo da zona)
    function locate(p, hint) {
      for (const z of zones) {
        const bx = z.box; if (p.x < bx[0] || p.x > bx[1] || p.z < bx[2] || p.z > bx[3]) continue;
        let best = 1e18, bi = -1;
        const scan = (lo, hi, st) => { for (let i = Math.max(z.a0, lo); i <= Math.min(z.b0, hi); i += st) { const s = S[((i % N) + N) % N], dx = s.x - p.x, dz = s.z - p.z, q = dx * dx + dz * dz; if (q < best) { best = q; bi = i; } } };
        const h = hint == null ? -1 : (() => { for (const c of [hint, hint - N, hint + N]) if (c >= z.a0 - 30 && c <= z.b0 + 30) return c; return -1; })();
        if (h >= 0) scan(h - 14, h + 14, 1); else { scan(z.a0, z.b0, 3); const c = bi; scan(c - 3, c + 3, 1); }
        if (bi < 0 || best > LAT * LAT * 4) continue;
        // fração no trecho [i, i+1]
        let i = bi; const A = S[((bi % N) + N) % N], tA = T[((bi % N) + N) % N]; if ((p.x - A.x) * tA.x + (p.z - A.z) * tA.z < 0) i = bi - 1;
        const s0 = S[((i % N) + N) % N], s1 = S[(((i + 1) % N) + N) % N], sx = s1.x - s0.x, sz = s1.z - s0.z, sl = sx * sx + sz * sz || 1;
        const f = Math.max(0, Math.min(1, ((p.x - s0.x) * sx + (p.z - s0.z) * sz) / sl)), dist = Math.hypot(p.x - s0.x - sx * f, p.z - s0.z - sz * f);
        if (dist > LAT) continue;
        return i + f;
      }
      return -1;
    }

    const W_ = {
      zones, theta,
      // nó fracionário u -> há giro aqui?
      active: u => theta(u) !== 0,
      // CURVA COMPENSADA: com a pista girada de θ, só cos(θ) da curva aparece como curva para o lado na tela (o resto vira
      // subida/descida no referencial do kart). Sem compensar, numa parede de 80° a curva parecia uma reta e o kart era
      // "puxado" para fora sem motivo visível. Esta é a parte da curva que a própria pista faz pelo kart (rad/m).
      // (curvatura interpolada entre os nós: sem degraus de um nó para o outro)
      bankTurn(u) { const th = theta(u); if (th === 0) return 0; const i0 = Math.floor(u), f = u - i0, a = ((i0 % N) + N) % N, b = (a + 1) % N;
        return (K[a] + (K[b] - K[a]) * f) * (1 - Math.cos(th)); },
      // hover: o kart está num trecho de hover (girado, com folga de alguns nós antes/depois)
      hoverAt(idx) { for (const z of zones) { for (const c of [idx, idx - N, idx + N]) if (c >= z.a - 8 && c <= z.b + 8) return true; } return false; },
      // geometria da pista: ponto plano p no nó (fracionário) u -> mundo (no lugar)
      mapNode(u, p) { rotAt(u, p); return p; },
      // giro (quatérnio) do nó u
      quatAt(u, out) { const th = theta(u); if (th === 0) return out.identity(); const z = zoneOf(u); frame(u, z, _a, _pv); return out.setFromAxisAngle(_a, th); },
      // ponto plano qualquer -> mundo (cópia em out). Devolve o u usado (-1 = fora dos trechos girados)
      world(p, hint, out) { out.copy(p); const u = locate(p, hint); if (u >= 0) rotAt(u, out); return u; },
      locate,
      // partículas (PBatch.put): posição e velocidade giradas; null = fora (nada muda)
      _po: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },
      particle(x, y, z, vx, vy, vz) {
        _v.set(x, y, z); const u = locate(_v, null); if (u < 0) return null;
        if (rotAt(u, _v) === 0) return null; const o = this._po; o.x = _v.x; o.y = _v.y; o.z = _v.z;
        _v.set(vx, vy, vz).applyQuaternion(_q); o.vx = _v.x; o.vy = _v.y; o.vz = _v.z; return o;
      },

      // ---------- antes/depois de desenhar ----------
      _saved: [], _camQ: new THREE.Quaternion(), _qk: new THREE.Quaternion(), _t: 0,
      _save(o) { this._saved.push([o, o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z, o.rotation.order]); },
      // gira um objeto que está no espaço plano (posição + orientação). hint = nó aproximado (ou null)
      _obj(o, hint) {
        const u = locate(o.position, hint); if (u < 0 || theta(u) === 0) return false;
        this._save(o); rotAt(u, o.position); o.quaternion.premultiply(_q); return true;
      },
      pre(game, camera) {
        this._saved.length = 0;
        const now = performance.now(), dt = Math.min(0.1, this._t ? (now - this._t) / 1000 : 0.016); this._t = now;
        const P = game.player;
        // câmera: presa ao referencial do kart (gira junto com a pista em volta dele, com um pouco de atraso suave)
        if (P && P.pos) {
          const u = locate(P.pos, P.idx); this.quatAt(u >= 0 ? u : 0, this._qk); if (u < 0) this._qk.identity();
          const k = 1 - Math.exp(-30 * dt);   // quase sem atraso: com atraso o saca-rolha deixava a tela torta (~25°) e parecia que o kart escorregava
          // mesmo hemisfério: sem isto, perto dos 180°/360° do saca-rolha o slerp ia pelo caminho LONGO e a câmera dava uma volta
          if (this._camQ.dot(this._qk) < 0) this._camQ.set(-this._camQ.x, -this._camQ.y, -this._camQ.z, -this._camQ.w);
          this._camQ.slerp(this._qk, k);
          if (Math.abs(1 - Math.abs(this._camQ.w)) > 1e-6) {
            this._camSave = [camera.position.clone(), camera.quaternion.clone()];
            const wk = _wk.copy(P.pos); if (u >= 0) rotAt(u, wk);
            _v.copy(camera.position).sub(P.pos).applyQuaternion(this._camQ);
            camera.position.copy(wk).add(_v); camera.quaternion.premultiply(this._camQ); camera.updateMatrixWorld();
          } else this._camSave = null;
        }
        // karts
        (game.karts || []).forEach(k => { if (k && k.m && k.m.group && k.m.group.parent) this._obj(k.m.group, k.idx); });
        // itens soltos na pista (bananas, foguetes, tijolos, cacos)
        if (window.Items && Items.group) Items.group.children.forEach(o => this._obj(o, null));
        // faróis dos rivais (luzes soltas na cena)
        (game.kLamps || []).forEach(l => { if (l.k) { this._objPoint(l.L, l.k.idx); this._objPoint(l.L.target, l.k.idx); l.L.target.updateMatrixWorld(); } });
      },
      _objPoint(o, hint) { const u = locate(o.position, hint); if (u < 0 || theta(u) === 0) return; this._save(o); rotAt(u, o.position); },
      post(camera) {
        for (const s of this._saved) { const o = s[0]; o.position.set(s[1], s[2], s[3]); o.rotation.set(s[4], s[5], s[6], s[7]); }
        this._saved.length = 0;
        if (this._camSave) { camera.position.copy(this._camSave[0]); camera.quaternion.copy(this._camSave[1]); this._camSave = null; }
        camera.updateMatrixWorld();   // o resto do quadro (partículas, culling) usa a câmera no espaço plano
      }
    };
    return W_;
  }
  window.Warp = { create };
})();
