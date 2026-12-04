// =====================================================================================
// parque-vila.js — PARQUE SAKURA: a cidade em volta do parque (chamado pelo parque.js)
//
// Deixa o mapa mais vivo com construções e movimento de tema asiático:
//  * CASTELO com base de pedra, três andares de telhados curvos, ornamentos dourados e fosso (no miolo do circuito);
//  * TEMPLO: salão principal de telhado duplo sobre plataforma, portão, sino, incensário, torii e caminho de lanternas;
//  * VILA de casinhas (machiya) de parede caiada, madeira escura e telhado de telha, com janelas de papel que acendem à noite;
//  * PRÉDIOS do bairro: torres de vários andares com beirais em cada piso e placas verticais coloridas;
//  * FLORESTA DE BAMBU densa nos dois lados de uma reta (dá para atravessar um corredor de bambu) e um bosque grande;
//  * PÚBLICO nas beiras da pista (balança e pula quando os karts passam) e garças voando em bando.
// Tudo instanciado ou juntado por material (geometria parada vira poucos desenhos depois do GEO.mergeByMaterial).
// =====================================================================================
(function () {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  function build(A) {
    const { tr, add, S, T, N, W, CB, side, rnd, LO, MID, C, M, lam, mergeColored, M4, reserve, isFree, distTrack, inCutArea, spot, faceTrack, lanternAt, stoneLantern, elevated, wrapI, inside, bigFree } = A;
    const vcol = lam(0xffffff, { vertexColors: true });
    const P = [];   // peças da construção atual (mergeColored)
    const box = (w, h, d, col, x, y, z, ry, rx, rz) => P.push({ g: new THREE.BoxGeometry(w, h, d), col, m: M4(x, y + h / 2, z, rx || 0, ry || 0, rz || 0) });
    const cyl = (r0, r1, h, col, x, y, z, seg) => P.push({ g: new THREE.CylinderGeometry(r0, r1, h, seg || 10), col, m: M4(x, y + h / 2, z) });
    // telhado de quatro águas com a curva japonesa (côncavo, beiral largo). w x d na base, h de altura, topo = fração tp da base
    const hipGeo = (tp) => { const g = new THREE.CylinderGeometry(tp, 1, 1, 4, 4, false, Math.PI / 4), p = g.attributes.position;
      for (let v = 0; v < p.count; v++) { const f = p.getY(v) + 0.5, lin = 1 - (1 - tp) * f, want = tp + (1 - tp) * Math.pow(1 - f, 1.9), k = lin > 1e-4 ? want / lin : 1;
        p.setX(v, p.getX(v) * k); p.setZ(v, p.getZ(v) * k); if (f < 0.01) p.setY(v, p.getY(v) + 0.08); }
      g.computeVertexNormals(); return g; };
    const HIP = [hipGeo(0.08), hipGeo(0.3)];
    const hip = (w, d, h, col, x, y, z, ry, flat) => P.push({ g: HIP[flat ? 1 : 0], col, m: M4(x, y + h / 2, z, 0, ry || 0, 0, w / 1.414, h, d / 1.414) });
    // telhado de duas águas (prisma triangular deitado ao longo de x): len x meia-largura hw, altura h, base em y
    const PRISM = new THREE.CylinderGeometry(1, 1, 1, 3, 1, false, Math.PI / 2).rotateZ(Math.PI / 2);
    const gable = (len, hw, h, col, x, y, z, ry) => { const sy = h / 1.5; P.push({ g: PRISM, col, m: M4(x, y + 0.5 * sy, z, 0, ry || 0, 0, len, sy, hw / 0.866) }); };
    const flush = (cast) => { if (!P.length) return null; const m = new THREE.Mesh(mergeColored(P.splice(0)), vcol); m.castShadow = cast !== false; m.receiveShadow = true; add(m); return m; };
    // papel das janelas (shoji): acende à noite
    const shoji = lam(0xf3e6cc, { emissive: 0xffb25a, emissiveIntensity: 0 }); shoji.userData.unique = true; tr.nightMats.push({ m: shoji, min: 0.05, max: 0.9 });
    const ROOF = 0x3b3f4e, ROOF2 = 0x4a4d5c, PLA = 0xf1e9dc, WOOD = 0x5b3a29, WOODL = 0x8b5e3c, STONE = 0xa9a294, RED = C.red, GOLD = C.gold;

    // ======================================================================
    // CASTELO (miolo do circuito, no ponto mais longe da pista)
    // ======================================================================
    { const q = bigFree(58, true);
      if (q) { const { x, z } = q, ry = Math.atan2(S[q.i].x - x, S[q.i].z - z), sc = Math.min(1.25, Math.max(0.8, (q.d - 40) / 70)), g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(sc);
        // fosso com muro de pedra
        const MO = 34;
        [[0, MO, 2 * MO + 8, 6], [0, -MO, 2 * MO + 8, 6], [MO, 0, 6, 2 * MO - 4], [-MO, 0, 6, 2 * MO - 4]].forEach(([px, pz, w, d]) => box(w, 0.25, d, 0x3f7f86, px, -0.05, pz));
        [[0, MO + 4, 2 * MO + 16, 2], [0, -MO - 4, 2 * MO + 16, 2], [MO + 4, 0, 2, 2 * MO + 8], [-MO - 4, 0, 2, 2 * MO + 8]].forEach(([px, pz, w, d]) => box(w, 1.6, d, STONE, px, 0, pz));
        // ponte vermelha sobre o fosso (frente)
        box(6, 0.5, 12, RED, 0, 1.0, MO + 1); [-1, 1].forEach(s => box(0.4, 1.1, 12, RED, s * 3, 1.5, MO + 1));
        // base de pedra inclinada
        P.push({ g: new THREE.CylinderGeometry(19, 25, 11, 4, 1, false, Math.PI / 4), col: STONE, m: M4(0, 5.5, 0, 0, 0, 0, 1, 1, 0.82) });
        // andares (corpo caiado, faixa de madeira escura, telhado curvo, frontões)
        let y = 11, w = 26, d = 21;
        [[8, 1], [6.5, 1], [5.5, 0]].forEach(([hb, chid], k) => {
          box(w, hb, d, PLA, 0, y, 0); box(w + 0.3, 1.1, d + 0.3, 0x2b2327, 0, y + hb * 0.45, 0);
          for (let s = -1; s <= 1; s += 2) for (let j = -2; j <= 2; j++) box(1.6, 1.4, 0.3, 0x2b2327, j * w / 6, y + hb * 0.55, s * (d / 2 + 0.1));
          y += hb; hip(w + 7, d + 7, k === 2 ? 6 : 3.4, ROOF, 0, y - 0.4, 0, 0, k !== 2);
          if (chid) gable(5.5, 3.2, 3.2, ROOF2, 0, y + 0.2, d / 2 + 1.6, Math.PI / 2);   // frontão triangular na frente
          box(w + 7.6, 0.35, d + 7.6, PLA, 0, y - 0.6, 0);
          y += k === 2 ? 5.6 : 2.6; w *= 0.74; d *= 0.74; });
        // shachi dourados nas pontas da cumeeira
        [-1, 1].forEach(s => { P.push({ g: new THREE.ConeGeometry(0.9, 2.6, 6), col: GOLD, m: M4(s * 4, y - 0.6, 0, 0, 0, s * 0.5) }); });
        cyl(0.25, 0.25, 4, GOLD, 0, y - 1.5, 0, 6);
        const m = new THREE.Mesh(mergeColored(P.splice(0)), vcol); m.castShadow = true; m.receiveShadow = true; g.add(m); add(g);
        tr.landmarks = (tr.landmarks || []).concat([{ id: 'castelo', x, z, i: q.i }]); reserve(x, z, (MO + 10) * sc); tr.obstacles.push({ x, z, r: 25 * sc }); tr.blockers.push({ x, y: 20 * sc, z, r: 26 * sc });
        // lanternas na frente do castelo e bandeiras nos cantos
        [-1, 1].forEach(s => { const lx = s * 6 * sc, lz = (MO + 10) * sc, c = Math.cos(ry), sn = Math.sin(ry); stoneLantern({ x: x + lx * c + lz * sn, z: z - lx * sn + lz * c }); });
      } }

    // ======================================================================
    // TEMPLO: plataforma, salão de telhado duplo, portão, sino, incensário, torii e caminho com lanternas
    // ======================================================================
    function temple(q, ry) {
      const { x, z } = q, g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
      // plataforma e escadaria
      box(36, 1.6, 26, STONE, 0, 0, -6); box(14, 0.5, 4, STONE, 0, 0, 8.6); box(14, 1.0, 2.4, STONE, 0, 0, 7.6);
      // salão: pilares vermelhos, paredes de madeira, portas de papel
      for (let i = -3; i <= 3; i++) [-1, 1].forEach(s => cyl(0.55, 0.55, 8, RED, i * 4.6, 1.6, -6 + s * 9.5, 10));
      box(27, 7, 17, WOODL, 0, 1.6, -6.5); for (let i = -2; i <= 2; i++) box(3.4, 5, 0.3, 0xf3e6cc, i * 5, 2.2, 2.2);
      box(30, 0.6, 21, RED, 0, 9.4, -6);
      hip(38, 29, 5.5, ROOF, 0, 9.8, -6, 0, true); box(22, 4.2, 12, WOODL, 0, 14.6, -6); hip(28, 18, 6, ROOF, 0, 18.4, -6);
      box(16, 0.8, 1.2, GOLD, 0, 24.0, -6);
      // portão (sanmon) na frente
      [-1, 1].forEach(s => [-1, 1].forEach(t => cyl(0.5, 0.5, 7, RED, s * 4.5, 0, 24 + t * 2, 8)));
      box(11, 1.4, 6, RED, 0, 7, 24); hip(15, 9, 3.2, ROOF, 0, 8.2, 24, 0, true);
      // caminho de pedra até o portão
      box(5, 0.12, 22, 0xcfc6b4, 0, 0, 14.5);
      // incensário de bronze e pavilhão do sino
      cyl(1.6, 1.2, 1.6, 0x6b5a3a, 0, 0, 15, 8); cyl(1.9, 1.9, 0.3, 0x6b5a3a, 0, 1.6, 15, 8); hip(3.4, 3.4, 1.6, 0x4a3c28, 0, 3.2, 15); [-1, 1].forEach(s => cyl(0.12, 0.12, 1.6, 0x6b5a3a, s * 1.2, 1.7, 15, 6));
      [-1, 1].forEach(s => [-1, 1].forEach(t => cyl(0.35, 0.35, 6, RED, 20 + s * 2.4, 0, -14 + t * 2.4, 8)));
      hip(8, 8, 3, ROOF, 20, 6, -14, 0, true); cyl(1.2, 1.5, 2.8, 0x6b5a3a, 20, 2.6, -14, 12);
      const m = new THREE.Mesh(mergeColored(P.splice(0)), vcol); m.castShadow = true; m.receiveShadow = true; g.add(m); add(g);
      // fumaça do incenso (fios subindo devagar)
      const wp = (lx, lz) => { const c = Math.cos(ry), sn = Math.sin(ry); return { x: x + lx * c + lz * sn, z: z - lx * sn + lz * c }; };
      const inc = wp(0, 15);
      if (window.Fx && !LO) { let acc = 0; tr.animated.push((t, dt) => { acc += dt; if (acc < 0.45) return; acc = 0; const cam = Fx.cam; if (!cam || Math.hypot(cam.position.x - inc.x, cam.position.z - inc.z) > 260) return;
        Fx.puff('smoke', inc.x + (Math.random() - 0.5) * 0.6, 3.6, inc.z + (Math.random() - 0.5) * 0.6, 0.3, 1.2, 0.2, 0xe8e2d8, 0.5, 2.6, 2.4, 0.25, 0.3); }); }
      // lanternas de pedra ao longo do caminho e lanternas de papel no beiral
      for (let k = 0; k < 3; k++) [-1, 1].forEach(s => stoneLantern(wp(s * 4.2, 29 + k * 4)));
      [-1, 1].forEach(s => { const p = wp(s * 9, 3.5); lanternAt(p.x, 7.6, p.z, 1.3); });
      reserve(x, z, 30); tr.obstacles.push({ x: wp(0, -6).x, z: wp(0, -6).z, r: 15 }, { x: wp(0, 24).x, z: wp(0, 24).z, r: 4.5 }, { x: wp(20, -14).x, z: wp(20, -14).z, r: 3 });
      tr.blockers.push({ x, y: 12, z, r: 18 });
      return wp(0, 42);   // ponto da entrada (onde vai o torii)
    }
    { const q = bigFree(32, false, W + CB + 75) || bigFree(32, true, W + CB + 75);
      if (q) { tr.landmarks = (tr.landmarks || []).concat([{ id: 'templo', x: q.x, z: q.z, i: q.i }]); const ry = Math.atan2(S[q.i].x - q.x, S[q.i].z - q.z), e = temple(q, ry), g = new THREE.Group(); g.position.set(e.x, 0, e.z); g.rotation.y = ry;
        [-1, 1].forEach(s => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 11, 12), M.red); m.position.set(s * 5.5, 5.5, 0); m.castShadow = true; g.add(m); });
        const top = new THREE.Mesh(new THREE.BoxGeometry(16, 0.9, 1.6), M.ink); top.position.y = 11.4; g.add(top); const nk = new THREE.Mesh(new THREE.BoxGeometry(13, 0.7, 1), M.red); nk.position.y = 9.2; g.add(nk);
        add(g); reserve(e.x, e.z, 7); } }

    // ======================================================================
    // VILA de casinhas (machiya): 4 modelos instanciados + janelas de papel (acendem à noite)
    // ======================================================================
    const houses = [];
    { const mk = (w, d, h, two, roofCol) => {
        box(w, 0.4, d, STONE, 0, 0, 0); box(w, h, d, PLA, 0, 0.4, 0);
        [-1, 1].forEach(s => { box(0.35, h, 0.35, WOOD, s * (w / 2 - 0.1), 0.4, d / 2); box(0.35, h, 0.35, WOOD, s * (w / 2 - 0.1), 0.4, -d / 2); });
        box(w + 0.1, 0.35, d + 0.1, WOOD, 0, 0.4 + h * 0.55, 0); box(w * 0.4, h * 0.6, 0.12, WOOD, -w * 0.18, 0.4, d / 2 + 0.02);   // porta de madeira
        box(w * 0.36, 0.7, 0.06, 0x2f4f7f, -w * 0.18, 0.4 + h * 0.62, d / 2 + 0.12);   // noren (cortina) azul
        let top = 0.4 + h;
        gable(w + 2, d / 2 + 1.1, 2.6, roofCol, 0, top - 0.2, 0);
        if (two) { box(w * 0.8, h * 0.8, d * 0.7, PLA, 0, top + 0.6, -d * 0.1); box(w * 0.8 + 0.1, 0.3, d * 0.7 + 0.1, WOOD, 0, top + 0.6 + h * 0.4, -d * 0.1); gable(w * 0.8 + 1.6, d * 0.35 + 0.9, 2.2, roofCol, 0, top + 0.5 + h * 0.8, -d * 0.1); }
        const g = mergeColored(P.splice(0)); return { g, w, d, h, two }; };
      const models = [mk(9, 7, 3.6, false, ROOF), mk(8, 7, 3.4, true, ROOF2), mk(11, 7.5, 3.8, false, 0x6b4a3a), mk(7.5, 6.5, 3.4, true, ROOF)];
      const lists = models.map(() => []);
      // fileiras de casas de frente para a pista, em ruas paralelas a ela
      const rows = [[0, 60, 1, 52], [0, 60, 1, 70], [458, 543, 1, 48], [458, 543, 1, 66], [679, 731, 1, 50], [787, 847, -1, 48], [787, 847, -1, 66], [186, 237, 1, 60], [312, 365, -1, 70]];
      rows.forEach(([a, b, sd, dd], ri) => { for (let i = a; i <= b; i += 4) { const k = wrapI(i); if (rnd() < 0.2) continue; const v = Math.floor(rnd() * models.length), md = models[v], r = Math.max(md.w, md.d) * 0.62;
        const p = side(k, sd * (W + dd + (rnd() - 0.5) * 3), 0); if (distTrack(p.x, p.z) < W + CB + 14 || !isFree(p.x, p.z, r) || inCutArea(p.x, p.z)) continue;
        lists[v].push({ x: p.x, z: p.z, ry: faceTrack(p, k) }); houses.push({ x: p.x, z: p.z, ry: faceTrack(p, k), md }); reserve(p.x, p.z, r); tr.obstacles.push({ x: p.x, z: p.z, r: r * 0.8 }); } });
      const d = new THREE.Object3D();
      models.forEach((md, v) => { const L = lists[v]; if (!L.length) return; const im = new THREE.InstancedMesh(md.g, vcol, L.length);
        L.forEach((o, k) => { d.position.set(o.x, 0, o.z); d.rotation.set(0, o.ry, 0); d.updateMatrix(); im.setMatrixAt(k, d.matrix); }); im.castShadow = true; im.receiveShadow = true; add(im); });
      // janelas de papel (duas por casa, na frente) e lanterna na porta de algumas
      const win = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.1), shoji, houses.length * 2); let n = 0;
      houses.forEach((o, k) => { const md = o.md, c = Math.cos(o.ry), sn = Math.sin(o.ry);
        const put = (LX, LY, LZ, w, h) => { d.position.set(o.x + LX * c + LZ * sn, LY, o.z - LX * sn + LZ * c); d.rotation.set(0, o.ry, 0); d.scale.set(w, h, 1); d.updateMatrix(); win.setMatrixAt(n++, d.matrix); };
        put(md.w * 0.22, 0.4 + md.h * 0.45, md.d / 2 + 0.06, 1.8, 1.3);                                         // térreo, ao lado da porta
        if (md.two) put(0, 0.4 + md.h + 0.6 + md.h * 0.4, md.d * 0.25 + 0.06, 2.2, 1.1);                         // andar de cima
        if (k % 3 === 0) { const LX = md.w * 0.06, LZ = md.d / 2 + 0.7; lanternAt(o.x + LX * c + LZ * sn, 2.9, o.z - LX * sn + LZ * c, 0.6, false, null, k % 2 ? 0xf3ead8 : 0xe2492f); } });
      win.count = n; add(win); }

    // ======================================================================
    // PRÉDIOS do bairro: torres com beiral em cada andar e placas verticais (skyline atrás da vila)
    // ======================================================================
    { const mk = (w, floors, wall, sign) => { const fh = 3.6; box(w, 0.6, w, STONE, 0, 0, 0);
        for (let f = 0; f < floors; f++) { const y = 0.6 + f * fh, ww = w - f * 0.25; box(ww, fh - 0.5, ww, wall, 0, y, 0);
          for (let s = -1; s <= 1; s += 2) for (let j = -1; j <= 1; j++) { WIN.push({ g: new THREE.BoxGeometry(ww * 0.22, fh * 0.45, 0.12), col: 0xffffff, m: M4(j * ww * 0.3, y + fh * 0.2 + fh * 0.225, s * ww / 2) });
            WIN.push({ g: new THREE.BoxGeometry(0.12, fh * 0.45, ww * 0.22), col: 0xffffff, m: M4(s * ww / 2, y + fh * 0.2 + fh * 0.225, j * ww * 0.3) }); }
          hip(ww + 2.4, ww + 2.4, 0.9, ROOF, 0, y + fh - 0.6, 0, 0, true); }
        const top = 0.6 + floors * 3.6; hip(w + 1, w + 1, 3.4, ROOF, 0, top - 0.3, 0); cyl(0.2, 0.25, 2.4, GOLD, 0, top + 2.6, 0, 6);
        box(1.6, floors * 2.2, 0.35, sign, w / 2 + 0.2, 2.5, w / 2 - 1.2); box(1.8, 0.4, 0.45, GOLD, w / 2 + 0.2, 2.3 + floors * 2.2, w / 2 - 1.2);
        // letreiro de NEON na lâmina da placa: contorno + "caracteres" dos dois lados (acende forte à noite, vira brilho no bloom)
        { const sx = w / 2 + 0.2, sz = w / 2 - 1.2, sh = floors * 2.2;
          [-0.86, 0.86].forEach(o => NEON.push({ g: new THREE.BoxGeometry(0.14, sh, 0.5), col: 0xffffff, m: M4(sx + o, 2.5 + sh / 2, sz) }));
          for (let y = 3.3; y < 2.5 + sh - 0.8; y += 1.5) [-1, 1].forEach(f => { NEON.push({ g: new THREE.BoxGeometry(0.9, 0.12, 0.06), col: 0xffffff, m: M4(sx, y + 0.5, sz + f * 0.2) }, { g: new THREE.BoxGeometry(0.12, 0.9, 0.06), col: 0xffffff, m: M4(sx + (y % 3 > 1.5 ? 0.18 : -0.18), y + 0.3, sz + f * 0.2) }); });
          // faixa de neon no beiral do último andar
          const ww = w - (floors - 1) * 0.25 + 2.5, ty = 0.6 + floors * 3.6 - 0.75;
          [[0, ww / 2], [0, -ww / 2], [ww / 2, 0], [-ww / 2, 0]].forEach(([x, z]) => NEON.push({ g: new THREE.BoxGeometry(x ? 0.12 : ww, 0.14, x ? ww : 0.12), col: 0xffffff, m: M4(x, ty, z) })); }
        return { g: mergeColored(P.splice(0)), win: mergeColored(WIN.splice(0)), neon: mergeColored(NEON.splice(0)) }; };
      const WIN = [], winM = lam(0x4a4250, { emissive: 0xffc070, emissiveIntensity: 0, vertexColors: true }); winM.userData.unique = true; tr.nightMats.push({ m: winM, min: 0, max: 1.0 });
      // neon: uma cor por modelo de prédio (rosa, ciano, âmbar, violeta) — como as placas de rua de uma cidade em festa
      const NEON = [], neonM = [0xff3d9a, 0x35e0ff, 0xffa22e, 0xb05cff].map(c => { const m = new THREE.MeshLambertMaterial({ color: 0x1a1418, emissive: c, emissiveIntensity: 0.1 }); m.userData.unique = true; tr.nightMats.push({ m, min: 0.1, max: 1.8 }); return m; });
      const models = [mk(10, 6, 0xd9c7a8, 0xc0392b), mk(9, 8, 0xb6503d, 0xd9a441), mk(12, 5, 0xe8dcc6, 0x2f4f7f), mk(8, 9, 0xc98b5a, 0xc0392b)], lists = models.map(() => []);
      for (let n = 0, tries = 0; n < (LO ? 14 : 30) && tries < 600; tries++) { const i = Math.floor(rnd() * N), sd = rnd() < 0.5 ? -1 : 1, p = side(i, sd * (W + 110 + rnd() * 90), 0);
        if (distTrack(p.x, p.z) < W + 95 || !isFree(p.x, p.z, 10) || inCutArea(p.x, p.z)) continue;
        lists[n % models.length].push({ x: p.x, z: p.z, ry: faceTrack(p, i) }); reserve(p.x, p.z, 10); tr.blockers.push({ x: p.x, y: 14, z: p.z, r: 8 }); n++; }
      const d = new THREE.Object3D();
      models.forEach((md, v) => { const L = lists[v]; if (!L.length) return; const im = new THREE.InstancedMesh(md.g, vcol, L.length), iw = new THREE.InstancedMesh(md.win, winM, L.length), ineon = new THREE.InstancedMesh(md.neon, neonM[v % neonM.length], L.length);   // janelas e neon: acendem à noite
        L.forEach((o, k) => { d.position.set(o.x, 0, o.z); d.rotation.set(0, o.ry, 0); d.updateMatrix(); im.setMatrixAt(k, d.matrix); iw.setMatrixAt(k, d.matrix); ineon.setMatrixAt(k, d.matrix); }); im.castShadow = true; add(im); add(iw); add(ineon); }); }

    // ======================================================================
    // FLORESTA DE BAMBU: corredor denso numa reta (dos dois lados) + bosque grande
    // ======================================================================
    { const parts = []; for (let k = 0; k < 7; k++) { const x = (rnd() - 0.5) * 3.4, z = (rnd() - 0.5) * 3.4, h = 15 + rnd() * 8, lean = (rnd() - 0.5) * 0.1;
        parts.push({ g: new THREE.CylinderGeometry(0.17, 0.22, h, 6), col: k % 3 ? C.bamboo : 0x9cb85c, m: M4(x, h / 2, z, lean, 0, (rnd() - 0.5) * 0.1) });
        for (let j = 0; j < 3; j++) parts.push({ g: new THREE.CylinderGeometry(0.25, 0.25, 0.14, 5, 1, true), col: 0x6f8f3e, m: M4(x + lean * h * (0.3 + j * 0.2), h * (0.3 + j * 0.2), z) });   // nós do colmo
        [[0, 1.6], [0.9, 1.2], [-0.8, 1.1]].forEach(([o, r], j) => parts.push({ g: new THREE.IcosahedronGeometry(r * 1.4, 0), col: [0x7ea84a, 0x8fb954, 0x6c9a40][j], m: M4(x + o, h - 1 - j * 1.6, z + o * 0.5, 0, 0, 0, 1, 1.7, 1) })); }
      const geo = mergeColored(parts), list = [];
      const put = (x, z) => { if (distTrack(x, z) < W + CB + 7 || !isFree(x, z, 2.4) || inCutArea(x, z) || (tr.inWater && tr.inWater({ x, y: 0, z }))) return; list.push({ x, z }); reserve(x, z, 1.8); };
      // corredor: reta da direita (nós 118-158), dos dois lados, até ~40 m da pista
      const dens = LO ? 0.45 : MID ? 0.75 : 1;
      for (let i = 112; i <= 160; i += 1.4) [-1, 1].forEach(sd => { for (let dd = W + CB + 8; dd < W + CB + 46; dd += 4.6) if (rnd() < 0.8 * dens) { const p = side(Math.round(i), sd * (dd + (rnd() - 0.5) * 2.5), 0); put(p.x + (rnd() - 0.5) * 2, p.z + (rnd() - 0.5) * 2); } });
      // bosque grande no miolo (perto do castelo) e outro do lado de fora
      [bigFree(30, true), bigFree(30, false, W + CB + 40)].forEach(c => { if (!c) return; for (let k = 0; k < 110 * dens; k++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 38; put(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r); } });
      const im = new THREE.InstancedMesh(geo, lam(0xffffff, { vertexColors: true }), list.length), d = new THREE.Object3D();
      list.forEach((p, k) => { d.position.set(p.x, 0, p.z); d.rotation.set(0, rnd() * 6.283, 0); d.scale.setScalar(0.85 + rnd() * 0.35); d.updateMatrix(); im.setMatrixAt(k, d.matrix); tr.blockers.push({ x: p.x, y: 9, z: p.z, r: 2.4 }); });
      im.castShadow = true; add(im);
      console.info('[parque] bambus da floresta: ' + list.length); }

    // ======================================================================
    // PÚBLICO na beira da pista: kimonos coloridos, balança e pula quando um kart passa perto
    // ======================================================================
    const crowd = [];
    { const spots = [[4, 26, 1], [36, 60, -1], [96, 116, 1], [164, 186, 1], [458, 487, -1], [497, 519, 1], [681, 707, -1], [789, 817, 1], [827, 859, -1]];
      spots.forEach(([a, b, sd]) => { for (let i = a; i <= b; i += 1) { if (rnd() < 0.45) continue; const k = wrapI(i); if (elevated(k)) continue;
        const dd = W + CB + 5.2 + rnd() * 5, p = side(k, sd * dd, 0); if (inCutArea(p.x, p.z) || !isFree(p.x, p.z, 0.7)) continue;
        crowd.push({ x: p.x, z: p.z, ry: faceTrack(p, k) + (rnd() - 0.5) * 0.6, ph: rnd() * 6.283, s: 0.85 + rnd() * 0.3, i: k, c: [0xc0392b, 0x2f4f7f, 0xe9a23b, 0xf0a7bd, 0x5aa7a0, 0xf3ead8, 0x8c5aa8][Math.floor(rnd() * 7)], jump: 0 }); } });
      // um "grupinho" vira um obstáculo só (o kart não atravessa as pessoas)
      for (let k = 0; k < crowd.length; k += 4) tr.obstacles.push({ x: crowd[k].x, z: crowd[k].z, r: 1.2 });
      if (crowd.length) {
        const bodyG = mergeColored([{ g: new THREE.CylinderGeometry(0.28, 0.55, 1.45, 8), col: 0xffffff, m: M4(0, 0.72, 0) }, { g: new THREE.BoxGeometry(0.75, 0.16, 0.5), col: 0xd8c7a0, m: M4(0, 0.95, 0) },
          { g: new THREE.CylinderGeometry(0.1, 0.12, 0.7, 5), col: 0xffffff, m: M4(0.42, 1.05, 0.12, 0.5, 0, -0.5) }, { g: new THREE.CylinderGeometry(0.1, 0.12, 0.7, 5), col: 0xffffff, m: M4(-0.42, 1.05, 0.12, 0.5, 0, 0.5) }]);
        const headG = mergeColored([{ g: new THREE.SphereGeometry(0.27, 10, 8), col: 0xf1c9a5, m: M4(0, 1.72, 0) }, { g: new THREE.SphereGeometry(0.29, 10, 6, 0, 6.283, 0, 1.6), col: 0x2b2327, m: M4(0, 1.75, -0.03) }, { g: new THREE.SphereGeometry(0.13, 6, 5), col: 0x2b2327, m: M4(0, 2.0, -0.12) }]);
        const body = new THREE.InstancedMesh(bodyG, lam(0xffffff, { vertexColors: true }), crowd.length), head = new THREE.InstancedMesh(headG, lam(0xffffff, { vertexColors: true }), crowd.length);
        body.userData.dynamic = head.userData.dynamic = true; body.castShadow = true; const cc = new THREE.Color();
        crowd.forEach((o, k) => body.setColorAt(k, cc.set(o.c)));
        const d = new THREE.Object3D(), Gm = () => window.Game;
        let acc = 0;
        const step = (t, dt) => { acc += dt; const G = Gm(), ks = (G && G.karts) || [], cam = window.Fx && Fx.cam;
          crowd.forEach((o, k) => { // quem tem kart passando perto pula (torcida)
            if (acc > 0.2) for (const kt of ks) { if (kt && kt.pos && Math.abs(kt.idx - o.i) < 6 && Math.hypot(kt.pos.x - o.x, kt.pos.z - o.z) < 34) { o.jump = Math.max(o.jump, 1); break; } }
            o.jump = Math.max(0, o.jump - dt * 0.8);
            const hop = o.jump > 0 ? Math.abs(Math.sin(t * 9 + o.ph)) * 0.45 * o.jump : 0, bob = Math.sin(t * 2.2 + o.ph) * 0.04;
            d.position.set(o.x, hop + bob, o.z); d.rotation.set(0, o.ry + Math.sin(t * 0.8 + o.ph) * 0.15, Math.sin(t * 1.7 + o.ph) * 0.04); d.scale.setScalar(o.s); d.updateMatrix(); body.setMatrixAt(k, d.matrix); head.setMatrixAt(k, d.matrix); });
          if (acc > 0.2) acc = 0;
          body.instanceMatrix.needsUpdate = true; head.instanceMatrix.needsUpdate = true; };
        step(0, 0); add(body); add(head); tr.animated.push(step);
      } }

    // ======================================================================
    // GARÇAS voando em bando (asas batendo, círculos largos no céu)
    // ======================================================================
    { const bodyG = mergeColored([{ g: new THREE.SphereGeometry(0.6, 8, 6), col: 0xf6f2ea, m: M4(0, 0, 0, 0, 0, 0, 0.7, 0.6, 2.0) }, { g: new THREE.CylinderGeometry(0.1, 0.16, 1.6, 5), col: 0xf6f2ea, m: M4(0, 0.5, 1.6, 0.9, 0, 0) },
          { g: new THREE.SphereGeometry(0.22, 6, 5), col: 0xc0392b, m: M4(0, 1.0, 2.2) }, { g: new THREE.ConeGeometry(0.07, 0.6, 4), col: 0x2b2327, m: M4(0, 0.95, 2.6, Math.PI / 2, 0, 0) },
          { g: new THREE.CylinderGeometry(0.04, 0.04, 1.6, 4), col: 0x2b2327, m: M4(0, -0.1, -1.8, Math.PI / 2, 0, 0) }]);
      const wingG = mergeColored([{ g: new THREE.BoxGeometry(2.6, 0.08, 1.1), col: 0xf6f2ea, m: M4(1.3, 0, 0) }, { g: new THREE.BoxGeometry(0.8, 0.09, 1.1), col: 0x2b2327, m: M4(2.6, 0, -0.05) }]);
      const mat = lam(0xffffff, { vertexColors: true }), birds = [];
      for (let f = 0; f < (LO ? 2 : 3); f++) { const c = S[Math.floor(rnd() * N)], R = 160 + rnd() * 160, H = 55 + rnd() * 25, sp = (0.05 + rnd() * 0.03) * (rnd() < 0.5 ? -1 : 1), a0 = rnd() * 6.283;
        for (let k = 0; k < 5; k++) { const g = new THREE.Group(); g.userData.dynamic = true; const b = new THREE.Mesh(bodyG, mat); g.add(b);
          const wl = new THREE.Mesh(wingG, mat), wr = new THREE.Mesh(wingG, mat); wr.scale.x = -1; wl.position.set(0.3, 0.15, 0.2); wr.position.set(-0.3, 0.15, 0.2); g.add(wl, wr); add(g);
          birds.push({ g, wl, wr, c, R: R + (k % 2 ? 6 : -6) * Math.ceil(k / 2), H: H + k * 1.5, sp, a: a0 - Math.ceil(k / 2) * 0.04 * Math.sign(sp), ph: rnd() * 6 }); } }
      tr.animated.push((t, dt) => birds.forEach(b => { b.a += b.sp * dt; const x = b.c.x + Math.cos(b.a) * b.R, z = b.c.z + Math.sin(b.a) * b.R;
        b.g.position.set(x, b.H + Math.sin(t * 0.6 + b.ph) * 2, z); b.g.rotation.set(0, Math.atan2(-Math.sin(b.a) * Math.sign(b.sp), Math.cos(b.a) * Math.sign(b.sp)), -0.18 * Math.sign(b.sp));
        const fl = Math.sin(t * 4.2 + b.ph) * 0.55; b.wl.rotation.z = fl; b.wr.rotation.z = -fl; })); }

    return { crowd: crowd.length, houses: houses.length };
  }
  window.ParqueVila = { build };
})();
