// =====================================================================================
// parque-festa.js — o FESTIVAL do Parque Sakura nos trechos de hover (chamado no fim do parque.js)
//
//  * PORTAIS DO DRAGÃO no 1º hover: arcos laqueados com pérola dourada, presos na pista girada. Passar por dentro acende
//    o arco, dá um empurrão de turbo (para todos, bots também) e, se foi você, solta um fogo de artifício em cima do portal.
//  * ESPIRAL DO DRAGÃO (2º hover, zona com spiral: 1): um dragão de jade gigante fica enrolado na Torre do Dragão (pagode do
//    parque.js no meio da volta), subindo e descendo em hélice devagar, e uma pérola dourada brilha no topo da torre.
//  * DRAGÕES VOADORES (dragao.js): dois dragões de festival dão voltas por cima da curva de 150° (um persegue a pérola).
//    À noite acendem como lanternas.
//  * BALÕES-LANTERNA gigantes: na curva compensada, girados junto com a pista (quem anda inclinado os vê "em pé" ao lado);
//    na espiral, em pé no céu do lado de fora da volta. LANTERNAS DO CÉU sobem do parque.
//  * (wallride 'ride', hoje sem uso: setas douradas na parede e o dragão deitado na crista, como na antiga Muralha do Dragão)
//  * FOGOS DE ARTIFÍCIO (fogos.js): de vez em quando (mais à noite), em cada volta sua, na última volta e uma chuva final
//    quando você cruza a chegada.
// =====================================================================================
(function () {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const s5 = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10));

  function build(ctx) {
    const { tr, add, S, T, N, W, CB, side, rnd, LO, MID, lanternAt, distTrack, wrapI, roadY, glowSpr } = ctx;
    const WP = tr.warp; if (!WP) return {};
    const G = () => window.Game;
    const night = () => (window.Env && Env.nightF) || 0;
    const sfx = (fn, ...a) => { try { const X = window.UI && UI.Sfx; if (X && X[fn]) X[fn](...a); } catch (e) { } };
    const lam = (color, o) => new THREE.MeshLambertMaterial(Object.assign({ color }, o || {}));
    const wall = WP.zones.find(z => (z.kind === 'wall' || z.kind === 'bank') && !z.spiral), ride = WP.zones.find(z => z.kind === 'ride'), spiral = WP.zones.find(z => z.spiral);
    const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = V3(0, 0, 0), _a = V3(0, 0, 0), _o = new THREE.Object3D();
    const sstep = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
    // ponto plano no nó fracionário u (lateral lat, h acima do asfalto)
    const flatAt = (u, lat, h, out) => { const i = Math.floor(u), f = u - i, a = wrapI(i), b = wrapI(i + 1);
      const tx = T[a].x + (T[b].x - T[a].x) * f, tz = T[a].z + (T[b].z - T[a].z) * f, tl = Math.hypot(tx, tz) || 1;
      return out.set(S[a].x + (S[b].x - S[a].x) * f + tz / tl * lat, roadY(u) + h, S[a].z + (S[b].z - S[a].z) * f - tx / tl * lat); };
    const glows = [];   // materiais com brilho noturno próprio

    // ======================================================================
    // FOGOS
    // ======================================================================
    const F = window.Fogos ? Fogos.create({ add: o => add(o), remove() { } }, { max: LO ? 700 : MID ? 1500 : 2400, size: LO ? 3.2 : 2.6 }) : null;
    // pontos de lançamento: gramado do parque, longe da pista (o morteiro fica escondido no chão)
    const sites = [];
    for (let k = 0; k < 60 && sites.length < 16; k++) { const i = wrapI(Math.floor(k / 60 * N + rnd() * 10)), sd = k % 2 ? 1 : -1, d = W + CB + 60 + rnd() * 90, p = side(i, sd * d, 0);
      if (distTrack(p.x, p.z) > W + 45 && (!WP.locate || WP.locate(p, null) < 0)) sites.push({ x: p.x, z: p.z, i }); }
    const near = (x, z, maxD) => { let best = null, bd = maxD * maxD; for (const s of sites) { const d = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z); if (d < bd) { bd = d; best = s; } } return best; };
    const pickAround = (x, z, maxD) => { const c = sites.filter(s => Math.hypot(s.x - x, s.z - z) < maxD); return c.length ? c[(Math.random() * c.length) | 0] : null; };
    const TYPES = ['sakura', 'sakura', 'peony', 'chrys', 'ring', 'willow', 'kamuro', 'crackle'];
    const PALS = ['sakura', 'gold', 'red', 'jade', 'violet', 'sky', 'mix'];
    function launch(s, o) { if (!F || !s) return; o = o || {};
      F.shell(s.x + (Math.random() - 0.5) * 12, 0.5, s.z + (Math.random() - 0.5) * 12, { h: o.h || 75 + Math.random() * 45, type: o.type || TYPES[(Math.random() * TYPES.length) | 0],
        colors: Fogos.PAL[o.pal || PALS[(Math.random() * PALS.length) | 0]], scale: o.scale || (0.9 + Math.random() * 0.5) }); }
    const queue = [];   // salvas programadas: { t, fn }
    function volley(n, spread, o) { const cam = window.Fx && Fx.cam; if (!cam) return;
      for (let k = 0; k < n; k++) queue.push({ t: k * spread + Math.random() * spread * 0.5, fn: () => launch(pickAround(cam.position.x, cam.position.z, 420) || near(cam.position.x, cam.position.z, 1e5), o) }); }

    // ======================================================================
    // PORTAIS DO DRAGÃO (1º hover)
    // ======================================================================
    const gates = [];
    if (wall) {
      const Wg = W + CB + 2.6, H = 7.5;
      const redM = lam(0xc8281e), goldM = new THREE.MeshPhongMaterial({ color: 0xf2b53a, shininess: 70, specular: 0x7a5a20 }), darkM = lam(0x2a1a14);
      const pil = new THREE.CylinderGeometry(1.05, 1.25, H, 12), plinth = new THREE.BoxGeometry(3.4, 1.6, 3.4), cap = new THREE.CylinderGeometry(1.6, 1.3, 1.1, 12);
      const arch = new THREE.TorusGeometry(Wg, 1.05, 8, 40, Math.PI), archG = new THREE.TorusGeometry(Wg - 1.5, 0.35, 6, 40, Math.PI), archD = new THREE.TorusGeometry(Wg + 1.1, 0.3, 6, 40, Math.PI);
      const lightG = new THREE.TorusGeometry(Wg - 2.7, 0.42, 6, 48, Math.PI), pearlG = new THREE.SphereGeometry(2.1, 16, 12), flameG = new THREE.ConeGeometry(0.9, 2.6, 6).translate(0, 1.3, 0);
      const nodes = [wall.a + 30, wall.a + 56, wall.a + 82, wall.a + 106].filter(i => i < wall.b - 10);
      nodes.forEach((i, n) => {
        const k = wrapI(i), g = new THREE.Group(); g.position.copy(side(k, 0, roadY(k))); g.rotation.y = Math.atan2(T[k].x, T[k].z);
        [-1, 1].forEach(sd => {
          const p = new THREE.Mesh(pil, redM); p.position.set(sd * Wg, H / 2, 0); p.castShadow = true; g.add(p);
          const b = new THREE.Mesh(plinth, goldM); b.position.set(sd * Wg, 0.8, 0); g.add(b);
          const c = new THREE.Mesh(cap, goldM); c.position.set(sd * Wg, H + 0.2, 0); g.add(c);
          const f = new THREE.Mesh(flameG, goldM); f.position.set(sd * Wg, H + 0.8, 0); f.scale.set(1, 1, 0.5); g.add(f);
        });
        const AY = H + 0.6, SY = 0.36;   // o arco é meia rosca achatada em cima dos pilares
        [[arch, redM], [archG, goldM], [archD, goldM]].forEach(([geo, m]) => { const a = new THREE.Mesh(geo, m); a.position.y = AY; a.scale.set(1, SY, 1); g.add(a); });
        // parte que muda a cada quadro (pérola e aro de luz) num grupo à parte: o resto entra no lote estático
        const gd = new THREE.Group(); gd.userData.dynamic = true; gd.userData.noOutline = true;
        const pm = new THREE.MeshBasicMaterial({ color: 0xfff0c0 }); pm.userData.unique = true;
        const pearl = new THREE.Mesh(pearlG, pm); pearl.position.y = AY + Wg * SY + 2.6; gd.add(pearl);
        const lm = new THREE.MeshBasicMaterial({ color: 0xffc050, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }); lm.userData.unique = true;
        const light = new THREE.Mesh(lightG, lm); light.position.y = AY; light.scale.set(1, SY, 1); gd.add(light);
        WP.quatAt(k, _q); WP.mapNode(k, g.position); g.quaternion.premultiply(_q); gd.position.copy(g.position); gd.quaternion.copy(g.quaternion); add(g); add(gd);
        // lanternas penduradas no arco (já no mundo girado)
        [-0.55, 0, 0.55].forEach((a, j) => { const lx = Math.sin(a) * (Wg - 4), ly = AY + Math.cos(a) * (Wg - 4) * SY - 3.2;
          _p.set(lx, ly, 0).applyQuaternion(g.quaternion).add(g.position); lanternAt(_p.x, _p.y, _p.z, j === 1 ? 1.7 : 1.3, j === 1, g.quaternion, j === 1 ? 0xf0b040 : 0xe2492f); });
        const gl = glowSpr(0xffc060, 14, 0.5); _p.set(0, pearl.position.y, 0).applyQuaternion(g.quaternion).add(g.position); gl.position.copy(_p);
        gates.push({ i: k, g, pearl, light, lm, pm, gl, flash: 0, ph: n * 1.3 });
      });
    }
    // setas da muralha: um "V" dourado por fileira, pintado no asfalto da parede (cada vértice segue a pista girada)
    const arrows = [];
    if (ride) {
      const pos = [], col = [], idx = [], P = V3(0, 0, 0), cw = 8, cd = 1.7, ct = 0.75;   // meia largura (m), profundidade e espessura (nós)
      const vtx = (u, lat) => { flatAt(u, lat, 0.1, P); WP.mapNode(u, P); pos.push(P.x, P.y, P.z); col.push(1, 0.8, 0.3); return pos.length / 3 - 1; };
      for (let u0 = ride.a + 7, r = 0; u0 <= ride.b - 9; u0 += 5.5, r++) { const v0 = pos.length / 3;
        [-1, 1].forEach(sd => { let pa = -1, pb = -1; for (let q = 0; q <= 4; q++) { const t = q / 4, lat = sd * cw * (1 - t), uu = u0 + cd * t, a1 = vtx(uu, lat), b1 = vtx(uu + ct, lat);
          if (pa >= 0) idx.push(pa, a1, pb, pb, a1, b1); pa = a1; pb = b1; } });
        arrows.push({ i: wrapI(Math.round(u0 + cd)), v0, v1: pos.length / 3, flash: 0 }); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      g.computeBoundingSphere();
      const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      m.userData.unique = true; m.userData.noToon = true;
      const mesh = new THREE.Mesh(g, m); mesh.userData.dynamic = true; mesh.userData.noOutline = true; mesh.renderOrder = 2; add(mesh); arrows.attr = g.attributes.color;
    }

    // ======================================================================
    // DRAGÕES VOADORES
    // ======================================================================
    const dragons = []; let towerPearl = null;
    if (window.Dragao) {
      // centro da curva de 150° do 1º hover (lado de dentro): centroide do arco + raio
      if (wall) {
        let cx = 0, cz = 0, n = 0; for (let i = wall.a + 20; i <= wall.b - 10; i++) { const s = S[wrapI(i)]; cx += s.x; cz += s.z; n++; } cx /= n; cz /= n;
        const mid = S[wrapI((wall.a + wall.b) >> 1)], dx = cx - mid.x, dz = cz - mid.z, dl = Math.hypot(dx, dz) || 1, C0 = V3(mid.x + dx / dl * 110, 0, mid.z + dz / dl * 110);
        const mk = (o, Rc, Y, w, ph) => { const d = Dragao.create(o); add(d.group); glows.push(d);
          d.path = (s, t, out) => { const a = ph + t * w - s * (d.len / Rc) * Math.sign(w), r = Rc + 9 * Math.sin(2 * a + t * 0.3);
            out.set(C0.x + Math.cos(a) * r, Y + 7 * Math.sin(a * 3 + t * 0.7) + 3.2 * Math.sin(s * 14 - t * 2.4), C0.z + Math.sin(a) * r); };
          dragons.push(d); };
        mk({ segs: LO ? 26 : 40, len: 150, r: 3.4, top: 0xd52a1e, belly: 0xffcf5a, fin: 0xffc21a, mane: 0x2fae7a }, 95, 66, 0.11, 0);
        if (!LO) mk({ segs: 34, len: 125, r: 3.0, top: 0xe8a81a, belly: 0xfff0b8, fin: 0xd8261c, mane: 0xd8261c, pearl: false }, 122, 80, 0.11, Math.PI * 0.85);
      }
      // ESPIRAL DO DRAGÃO: dragão de jade gigante enrolado na Torre do Dragão. A cabeça dá a volta devagar (~5 m/s) e o corpo vem
      // atrás na mesma circunferência; a altura é uma onda lenta ao longo do corpo (período de ~90 s), então ele sobe e desce em
      // hélice em volta da torre, sempre à vista de quem está na volta
      const TW = tr.dragonTower;
      if (spiral && TW) {
        const Rc = Math.max(28, Math.min(40, TW.clear - 20)), len = LO ? 220 : 300, top = TW.H - 18;
        const d = Dragao.create({ segs: LO ? 48 : 72, len, r: 4.8, top: 0x1f9a6a, belly: 0xf6e3a0, fin: 0xffc21a, mane: 0xd8261c });
        add(d.group); glows.push(d);
        d.path = (s, t, out, up) => { const a = t * 0.16 - s * len / Rc, r = Rc + 2.2 * Math.sin(s * 9 + t * 0.8);
          const y = 10 + (top - 10) * (0.5 + 0.5 * Math.sin(t * 0.07 - s * 2.4)) + 2.4 * Math.sin(s * 12 - t * 1.6);
          out.set(TW.x + Math.cos(a) * r, y, TW.z + Math.sin(a) * r); if (up) up.set(0, 1, 0); };
        dragons.push(d);
        // pérola dourada no topo da torre (pulsa devagar e brilha mais à noite)
        const pm = new THREE.MeshBasicMaterial({ color: 0xfff0c0 }); pm.userData.unique = true;
        const pearl = new THREE.Mesh(new THREE.SphereGeometry(3, 18, 14), pm); pearl.position.set(TW.x, TW.H + 2.8, TW.z); pearl.userData.dynamic = true; pearl.userData.noOutline = true; add(pearl);
        const gl = glowSpr(0xffc060, 26, 0.5); gl.position.copy(pearl.position); towerPearl = { pearl, gl };
      }
      // dragão de jade deitado na crista da muralha (logo depois do guarda-corpo de cima), ondulando devagar. Perto da saída
      // o pescoço desce para o meio da pista e a cabeça fica por cima dela, olhando para a frente (os karts passam por baixo)
      if (ride) {
        const hs = Math.sign(ride.rad), uH = ride.b - 9, uT = ride.a + 6, span = uH - uT, len = span * 3.9, r = 3.4;
        const d = Dragao.create({ segs: LO ? 40 : 60, len, r, top: 0x1f9a6a, belly: 0xf6e3a0, fin: 0xffc21a, mane: 0xd8261c });
        add(d.group); glows.push(d);
        const crest = hs * (W + CB + 0.8 + r * 0.75), neck = Math.min(0.22, 36 / len);
        d.path = (s, t, out, up) => { const u = uH - s * span, ph = s * 34 - t * 1.7;
          let lat = crest + hs * 1.1 * Math.sin(ph), h = 1.5 + r * 0.3 + 1.5 * Math.cos(ph);
          if (s < neck) { const e = sstep(1 - s / neck); lat *= 1 - e; h += e * 17; }
          flatAt(u, lat, h, out); WP.mapNode(u, out);
          if (up) up.set(0, 1, 0).applyQuaternion(WP.quatAt(u, _q2)); };
        dragons.push(d);
      }
    }

    // ======================================================================
    // BALÕES-LANTERNA (girados com a pista) e LANTERNAS DO CÉU
    // ======================================================================
    const balloons = [];
    { const spots = [];
      if (wall) for (let i = wall.a + 16; i < wall.b - 8; i += 22) spots.push([i, (spots.length % 2 ? 1 : -1), 20 + (spots.length % 3) * 5]);
      // muralha: em pé no céu do lado aberto (para onde a parede olha), na altura do meio da parede
      if (ride) for (let i = ride.a + 10, j = 0; i < ride.b - 6; i += 17, j++) spots.push([i, -Math.sign(ride.rad), 22 + (j % 3) * 7, W + CB + 26 + (j % 2) * 16]);
      // espiral: em pé no céu do lado de fora da volta (o lado que a curva compensada levanta), acima da altura da pista
      if (spiral) for (let i = spiral.a + 14, j = 0; i < spiral.b - 10; i += 26, j++) spots.push([i, Math.sign(spiral.rad), 24 + (j % 3) * 8, W + CB + 30 + (j % 2) * 18]);
      const n = spots.length;
      if (n) {
        const bodyG = new THREE.SphereGeometry(1, 16, 12); bodyG.scale(1, 1.18, 1);
        const ribG = new THREE.TorusGeometry(1.002, 0.025, 4, 32); ribG.rotateY(0);
        const capG = new THREE.CylinderGeometry(0.42, 0.52, 0.3, 12), tasG = new THREE.ConeGeometry(0.16, 1.1, 6).translate(0, -0.55, 0);
        const bm = lam(0xffffff, { emissive: 0xff7a2a, emissiveIntensity: 0.3 }), gm = lam(0xf2b53a), rm = lam(0x3a1a10);
        bm.userData.unique = true; glows.push({ setGlow: v => { bm.emissiveIntensity = 0.3 + v; } });
        const ib = new THREE.InstancedMesh(bodyG, bm, n), ic = new THREE.InstancedMesh(capG, gm, n * 2), it = new THREE.InstancedMesh(tasG, gm, n), ir = new THREE.InstancedMesh(ribG, rm, n * 3);
        [ib, ic, it, ir].forEach(m => { m.userData.dynamic = true; m.frustumCulled = false; add(m); });
        const col = new THREE.Color(), COLS = [0xe8402c, 0xe8402c, 0xf0b040, 0xf6efe0];
        spots.forEach(([i, sd, h, out], j) => { const k = wrapI(i), base = side(k, sd * (out || W + CB + 16), roadY(k) + h), q = new THREE.Quaternion();
          if (!out) { WP.quatAt(k, q); WP.mapNode(k, base); } ib.setColorAt(j, col.set(COLS[j % COLS.length]));
          const gl = glowSpr(0xffa050, 16, 0.35); balloons.push({ base, q, r: 5 + (j % 3), ph: j * 1.7, gl }); });
        ib.instanceColor.needsUpdate = true;
        const up = V3(0, 0, 0);
        balloons.step = t => { balloons.forEach((b, j) => { const r = b.r, bob = Math.sin(t * 0.8 + b.ph) * 1.4;
          up.set(0, 1, 0).applyQuaternion(b.q); _p.copy(b.base).addScaledVector(up, bob);
          _o.position.copy(_p); _o.quaternion.copy(b.q); _o.rotateY(t * 0.15 + b.ph); _o.rotateZ(Math.sin(t * 0.6 + b.ph) * 0.06); _o.scale.setScalar(r); _o.updateMatrix(); ib.setMatrixAt(j, _o.matrix);
          for (let c = 0; c < 3; c++) { _o.scale.set(r, r * 1.18, r); _o.rotateY(Math.PI / 3); _o.updateMatrix(); ir.setMatrixAt(j * 3 + c, _o.matrix); }
          _o.scale.setScalar(r); [1, -1].forEach((sg, c) => { _a.set(0, sg * r * 1.16, 0).applyQuaternion(_o.quaternion).add(_p); _o.position.copy(_a); _o.updateMatrix(); ic.setMatrixAt(j * 2 + c, _o.matrix); });
          _a.set(0, -r * 1.3, 0).applyQuaternion(_o.quaternion).add(_p); _o.position.copy(_a); _o.scale.setScalar(r * 0.9); _o.updateMatrix(); it.setMatrixAt(j, _o.matrix);
          b.gl.position.copy(_p); b.gl.material.opacity = 0.18 + 0.5 * night(); });
          ib.instanceMatrix.needsUpdate = ic.instanceMatrix.needsUpdate = it.instanceMatrix.needsUpdate = ir.instanceMatrix.needsUpdate = true; };
      }
    }
    // lanternas do céu: sobem devagar dos gramados perto dos hovers e somem lá no alto
    const sky = [];
    if (!LO) {
      const n = MID ? 50 : 90, g = new THREE.CylinderGeometry(0.62, 0.44, 1.05, 8, 1, true), m = new THREE.MeshBasicMaterial({ color: 0xffb050, side: THREE.DoubleSide }); m.userData.unique = true;
      const im = new THREE.InstancedMesh(g, m, n); im.userData.dynamic = true; im.frustumCulled = false; add(im);
      const centers = WP.zones.map(z => S[wrapI((z.a + z.b) >> 1)]);
      const reset = (L, first) => { const c = centers[(Math.random() * centers.length) | 0], a = Math.random() * 6.283, r = 60 + Math.random() * 170;
        L.x = c.x + Math.cos(a) * r; L.z = c.z + Math.sin(a) * r; L.y = first ? Math.random() * 150 : 0; L.v = 1.6 + Math.random() * 1.4; L.ph = Math.random() * 6.283; L.s = 0.9 + Math.random() * 0.7; };
      for (let k = 0; k < n; k++) { const L = {}; reset(L, true); sky.push(L); }
      const day = new THREE.Color(0xf2c7a0), nt = new THREE.Color(0xffa83a);
      sky.step = (t, dt) => { m.color.copy(day).lerp(nt, night());
        sky.forEach((L, k) => { L.y += L.v * dt; L.x += Math.sin(t * 0.2 + L.ph) * dt * 1.2 + dt * 0.8; if (L.y > 170) reset(L, false);
          const s = L.s * (L.y < 3 ? L.y / 3 : 1) * (L.y > 150 ? (170 - L.y) / 20 : 1);
          _o.position.set(L.x, L.y + 1, L.z); _o.rotation.set(0, L.ph + t * 0.3, Math.sin(t + L.ph) * 0.08); _o.scale.setScalar(Math.max(0.01, s)); _o.updateMatrix(); im.setMatrixAt(k, _o.matrix); });
        im.instanceMatrix.needsUpdate = true; };
    }

    // ======================================================================
    // A CADA QUADRO
    // ======================================================================
    let fwT = 3, lapSeen = -1, finSeen = false;
    const prev = new Map();
    // cruzou o nó g indo para a frente entre a e b?
    const crossed = (a, b, g) => { const d = (b - a + N) % N; if (d === 0 || d > 30) return false; const dg = (g - a + N) % N; return dg > 0 && dg <= d; };
    tr.animated.push((t, dt) => {
      dt = Math.min(dt || 0.016, 0.1);
      const game = G(), P = game && game.player, racing = game && (game.state === 'race' || game.state === 'finish'), nf = night();
      // ---- portais e anéis ----
      if (game && game.karts) game.karts.forEach(k => { if (!k || k.idx == null) return; const a = prev.has(k) ? prev.get(k) : k.idx; prev.set(k, k.idx);
        gates.forEach(g => { if (!crossed(a, k.idx, g.i)) return; const n = tr.nearest ? tr.nearest(k.pos, k.idx) : null; if (n && Math.abs(n.lat) > W + CB + 2) return;
          if (racing && !k.finished) { const Pm = CFG.PHYS; k.boostT = Math.max(k.boostT || 0, 0.4); k.boostTint = 0; void Pm; }
          if (k === P) { g.flash = 1; sfx('spark', 2); sfx('boost'); const s = near(S[g.i].x, S[g.i].z, 400); launch(s, { type: 'sakura', pal: 'sakura', h: 80 + Math.random() * 20 }); } else g.flash = Math.max(g.flash, 0.4); });
        if (k === P) arrows.forEach((r, j) => { if (crossed(a, k.idx, r.i)) { r.flash = 1; sfx('tone', 600 + j * 45, 900 + j * 45, 0.1, 'sine', 0.025); } }); });
      gates.forEach(g => { g.flash = Math.max(0, g.flash - dt * 1.4); const pulse = 0.5 + 0.5 * Math.sin(t * 3 + g.ph);
        g.lm.opacity = 0.35 + 0.25 * pulse + 0.6 * g.flash; g.lm.color.setRGB(1, 0.72 + 0.28 * g.flash, 0.3 + 0.7 * g.flash);
        const ps = 1 + 0.08 * pulse + 0.6 * g.flash; g.pearl.scale.setScalar(ps); g.pearl.rotation.y = t;
        g.gl.material.opacity = 0.35 + 0.35 * nf + 0.6 * g.flash; g.gl.scale.setScalar(14 + 18 * g.flash); });
      // setas: luz que corre para a frente + piscada clara quando você passa
      if (arrows.attr) { const ca = arrows.attr.array;
        const dim = 1 - 0.3 * nf;   // à noite o brilho (bloom) já espalha a luz: cor um pouco mais baixa para não ofuscar
        arrows.forEach((r, j) => { r.flash = Math.max(0, r.flash - dt * 1.6); const wave = Math.pow(Math.max(0, Math.sin(t * 5 - j * 0.75)), 3), e = Math.min(1, 0.35 + 0.15 * nf + 0.45 * wave + 0.8 * r.flash);
          const cr = (0.62 + 0.38 * e) * dim, cg = (0.36 + 0.5 * e + 0.1 * r.flash) * dim, cb = (0.1 + 0.2 * e + 0.3 * r.flash) * dim;
          for (let v = r.v0; v < r.v1; v++) { ca[v * 3] = cr; ca[v * 3 + 1] = cg; ca[v * 3 + 2] = cb; } });
        arrows.attr.needsUpdate = true; }
      // ---- dragões, balões, lanternas do céu (só perto da câmera: longe ninguém vê o detalhe) ----
      const cam = window.Fx && Fx.cam;
      dragons.forEach(d => { d.pose(d.path, t); });
      if (towerPearl) { const ps = 1 + 0.06 * Math.sin(t * 1.7); towerPearl.pearl.scale.setScalar(ps); towerPearl.gl.material.opacity = 0.3 + 0.45 * nf + 0.1 * Math.sin(t * 1.7); towerPearl.gl.scale.setScalar(26 + 12 * nf); }
      glows.forEach(d => d.setGlow && d.setGlow(0.12 + 0.75 * nf));
      if (balloons.step) balloons.step(t);
      if (sky.step) sky.step(t, dt);
      // ---- fogos ----
      if (!F) return;
      if (cam && racing) {
        // noite de festival: céu cheio (às vezes em dupla/trinca, maiores); de dia, de vez em quando
        fwT -= dt; if (fwT <= 0) { const big = nf > 0.5; fwT = big ? 0.9 + Math.random() * 1.6 : 3.5 + Math.random() * 4;
          const n = big ? (Math.random() < 0.35 ? (Math.random() < 0.4 ? 3 : 2) : 1) : 1;
          for (let j = 0; j < n; j++) queue.push({ t: j * 0.18, fn: () => launch(pickAround(cam.position.x, cam.position.z, 450), big ? { scale: 1.1 + Math.random() * 0.6 } : null) }); }
        if (P && P.lap !== lapSeen) { if (lapSeen >= 0 && P.lap > lapSeen && !P.finished) { const last = P.lap === CFG.LAPS; volley(last ? 9 : 5, last ? 0.32 : 0.4, last ? { type: 'kamuro' } : null); if (last) volley(4, 0.5, { type: 'sakura', pal: 'sakura' }); } lapSeen = P.lap; }
        if (P && P.finished && !finSeen) { finSeen = true; volley(26, 0.22); volley(6, 0.6, { type: 'willow', h: 120 }); }
      }
      for (let k = queue.length - 1; k >= 0; k--) { queue[k].t -= dt; if (queue[k].t <= 0) { const q = queue.splice(k, 1)[0]; q.fn(); } }
      if (F.points && F.points.material) { const m = F.points.material; if (m._s0 == null) m._s0 = m.size; m.size = m._s0 * (1 + 0.35 * nf); }   // fagulhas mais gordas à noite (mais brilho)
      F.step(dt, cam ? cam.position : null);
    });
    return { fogos: F, gates, dragons, arrows };
  }
  window.ParqueFesta = { build };
})();
