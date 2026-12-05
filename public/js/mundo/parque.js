// =====================================================================================
// parque.js — PARQUE SAKURA: parque temático com tema asiático (config.js: theme 'parque')
//
// Chamado pelo tracks.js no lugar do buildClassic (recebe as ferramentas do construtor em ctx). Monta:
//  * os dois ATALHOS DE SALTO (def.skycuts): rampa na beira da pista -> ponte vermelha sobre o lago de carpas /
//    passarela sobre o jardim zen. Quem pula com embalo e reto cai no deque; quem pula fraco cai na água/areia;
//  * os trechos de HOVER (def.warp, girados pelo warp.js): elevado com pilares, a curva compensada e a ESPIRAL DO DRAGÃO
//    (2º hover: uma volta inteira que sobe em volta da TORRE DO DRAGÃO e cruza por cima da própria pista; os pilares que
//    cairiam em cima da pista de baixo não são postos), linhas de luz e os pilares-pula-pula (def.bumpers) que dão turbo;
//  * cenário: portais torii sobre a pista, lanternas de papel (poucos cordões perto da largada e da rua do festival),
//    pagodes, cerejeiras, bambus, roda-gigante, barraquinhas, lanternas de pedra, bandeiras nobori, koinobori, guarda-sóis
//    de papel, carpas no lago e pétalas caindo. Cores quentes, sem exagero.
//  * a cidade em volta (castelo, templo, vila, prédios, floresta de bambu e garças) fica no parque-vila.js e o FUNDO DISTANTE
//    (panorama pintado de montanhas, cidade e mata, como um PNG em volta da câmera) no parque-fundo.js.
// Devolve { terrain, waterTest } (o chão fora do asfalto e a água), como o buildClassic.
// =====================================================================================
(function () {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const sstep = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const C = {
    red: 0xc0392b, redDark: 0x8c2a22, gold: 0xd9a441, ink: 0x2b2327, wood: 0x8b5e3c, plank: 0xb98a5e, stone: 0xb9ae9c,
    tile: 0x3e3b4a, plaster: 0xf1e6d6, water: 0x2f7f86, sand: 0xe6d3b0, bamboo: 0x86a64e, trunk: 0x5a3d30,
    sakura: [0xf6c3d1, 0xf0a7bd, 0xfad5df, 0xe993ad, 0xf8cdb8]
  };

  // junta geometrias (sem índice) com cor por vértice: [{ g, col, m (Matrix4) }]
  function mergeColored(parts) {
    let n = 0; const gs = parts.map(p => { let g = p.g.index ? p.g.toNonIndexed() : p.g.clone(); if (p.m) g.applyMatrix4(p.m); n += g.attributes.position.count; return g; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color(); let o = 0;
    gs.forEach((g, k) => { const P = g.attributes.position, Nn = g.attributes.normal; c.set(parts[k].col);
      for (let i = 0; i < P.count; i++, o++) { pos[o * 3] = P.getX(i); pos[o * 3 + 1] = P.getY(i); pos[o * 3 + 2] = P.getZ(i);
        nor[o * 3] = Nn.getX(i); nor[o * 3 + 1] = Nn.getY(i); nor[o * 3 + 2] = Nn.getZ(i);
        const v = parts[k].shade ? parts[k].shade(P.getY(i)) : 1; col[o * 3] = c.r * v; col[o * 3 + 1] = c.g * v; col[o * 3 + 2] = c.b * v; } g.dispose(); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere(); return g;
  }
  const M4 = (x, y, z, rx, ry, rz, sx, sy, sz) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), V3(sx || 1, sy || sx || 1, sz || sx || 1));

  function build(ctx) {
    const { tr, def, S, T, W, N, CB, side, hAt, rnd, LO, MID, LACC } = ctx;
    // InstancedMesh no three r128: o corte pela câmera usa só a esfera do modelo base (na origem). Sem corrigir, lanternas,
    // árvores e casas espalhadas pelo mapa sumiam conforme a câmera virava. Aqui a esfera passa a cobrir todas as instâncias
    // (as que se mexem a cada quadro, como carpas e público, simplesmente não são cortadas).
    const sharedG = new Set();
    const fitInstanced = im => { if (im.userData.dynamic) { im.frustumCulled = false; return; } if (!im.count) return;
      let g = im.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      const bx = new THREE.Box3(), m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); let rs = 1;
      for (let k = 0; k < im.count; k++) { im.getMatrixAt(k, m); m.decompose(p, q, sc); bx.expandByPoint(p); rs = Math.max(rs, sc.x, sc.y, sc.z); }
      const sph = bx.getBoundingSphere(new THREE.Sphere()); sph.radius += (g.boundingSphere.radius + g.boundingSphere.center.length()) * rs;
      if (sharedG.has(g)) { const g2 = new THREE.BufferGeometry(); for (const k in g.attributes) g2.setAttribute(k, g.attributes[k]); if (g.index) g2.setIndex(g.index); im.geometry = g = g2; }
      sharedG.add(g); g.boundingSphere = sph; };
    // malhas instanciadas paradas do parque (cerejeiras, bambus, casas, prédios, lanternas...) viram blocos de ~140 m com
    // culling (GEO.chunkInstanced): só o que está na frente da câmera / na área da sombra é desenhado
    const add = o => { if (o.isInstancedMesh) { if (o.userData.dynamic || !window.GEO || !GEO.chunkInstanced) fitInstanced(o); else o = GEO.chunkInstanced(o, 140); } return ctx.add(o); };
    const WP = tr.warp, roadY = i => tr.roadBase + hAt(i), wrapI = i => ((i % N) + N) % N;
    // ponto plano no nó FRACIONÁRIO u (lateral lat, h acima do asfalto): como side(), mas interpolando entre os nós
    const flatAt = (u, lat, h, out) => { const i = Math.floor(u), f = u - i, a = wrapI(i), b = wrapI(i + 1);
      const tx = T[a].x + (T[b].x - T[a].x) * f, tz = T[a].z + (T[b].z - T[a].z) * f, tl = Math.hypot(tx, tz) || 1;
      return (out || V3(0, 0, 0)).set(S[a].x + (S[b].x - S[a].x) * f + tz / tl * lat, roadY(u) + h, S[a].z + (S[b].z - S[a].z) * f - tx / tl * lat); };
    const lam = (color, o) => new THREE.MeshLambertMaterial(Object.assign({ color }, o || {}));
    const M = {
      red: lam(C.red), redDark: lam(C.redDark), gold: new THREE.MeshPhongMaterial({ color: C.gold, shininess: 60, specular: 0x6a5020 }), ink: lam(C.ink), wood: lam(C.wood),
      stone: lam(C.stone), tile: lam(C.tile), plaster: lam(C.plaster), vcol: lam(0xffffff, { vertexColors: true }),
      plank: lam(0xbdb8c4, { map: TX.get('wood', 1, 1) }), sand: lam(0xffffff, { map: TX.get('sand', 8, 8) }),
      glow: new THREE.MeshBasicMaterial({ color: 0xffb04a }), glowSoft: new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.85 }),
      lantern: lam(0xe2492f, { emissive: 0xff7a2a, emissiveIntensity: 0.25 }),
      lanternI: lam(0xffffff, { emissive: 0xff7a2a, emissiveIntensity: 0.25 }),   // lanternas de papel instanciadas (cor por instância)
      // cor por vértice para malhas instanciadas SEM cor por instância (o r128 não recompila o shader se a mesma
      // material for usada com e sem instanceColor: por isso não dá para dividir com as cerejeiras)
      vcolI: lam(0xffffff, { vertexColors: true })
    };
    M.glow.userData.unique = true; M.lantern.userData.unique = true; M.lanternI.userData.unique = true;
    tr.nightMats.push({ m: M.lantern, min: 0.25, max: 1.15 }, { m: M.lanternI, min: 0.25, max: 1.15 });
    tr.dustColor = 0xd9b98a;

    // ---------- chão ----------
    ctx.groundPlane('grass', 7, 0.16, 0);   // grama um pouco mais quente que a do Clássico

    // ---------- utilidades de lugar ----------
    const distTrack = (x, z) => { let b = 1e18; for (let i = 0; i < N; i += 2) { const dx = S[i].x - x, dz = S[i].z - z, q = dx * dx + dz * dz; if (q < b) b = q; } return Math.sqrt(b); };
    const reserved = [], lanterns = [], stones = [], LCOL = [0xe2492f, 0xe2492f, 0xe2492f, 0xf3ead8, 0xf0b040];   // LCOL: cores das lanternas de papel   // círculos ocupados por construções (cenário não nasce em cima)
    const reserve = (x, z, r) => { reserved.push({ x, z, r }); };
    const isFree = (x, z, r) => reserved.every(o => Math.hypot(o.x - x, o.z - z) > o.r + r);

    // ======================================================================
    // ATALHOS DE SALTO (def.skycuts)
    // ======================================================================
    const cuts = (def.skycuts || []).map(sc => {
      const r = def.ramps[sc.ramp], ri = r[0], lat = r[1], len = r[3];
      const dir = V3(T[ri].x, 0, T[ri].z).normalize(), per = V3(dir.z, 0, -dir.x), o = side(ri, lat, 0).addScaledVector(dir, len);
      const near = (x, z) => { let b = 1e18, bi = ri; for (let k = ri - 6; k < ri + 175; k++) { const s = S[wrapI(k)], dx = s.x - x, dz = s.z - z, q = dx * dx + dz * dz; if (q < b) { b = q; bi = k; } } return { d: Math.sqrt(b), i: wrapI(bi) }; };
      const hw = sc.hw || 6, step = 2; let s0 = -1, s1 = -1, sE = -1;
      for (let s = 0; s < 460; s += step) { const q = near(o.x + dir.x * s, o.z + dir.z * s), clear = q.d > W + CB + hw + 4;
        if (clear && s0 < 0 && s > 8) s0 = s;
        if (s0 >= 0 && s1 < 0 && !clear) s1 = s - step;
        if (s1 >= 0 && q.d <= W + CB - 2) { sE = s; break; } }
      if (s0 < 0 || s1 < 0 || sE < 0) { console.warn('[parque] atalho ' + sc.ramp + ' sem espaço', s0, s1, sE); return null; }
      s0 = Math.max(s0, sc.start || 0);   // deque mais longe da rampa = salto mais exigente
      const endI = near(o.x + dir.x * sE, o.z + dir.z * sE).i, Hd = sc.H || 5.5, arch = sc.kind === 'bridge' ? 1.4 : 0.5, yEnd = roadY(endI);
      const hAtS = s => s < s0 || s > sE ? null : s <= s1 ? Hd + arch * Math.sin(Math.PI * (s - s0) / Math.max(1, s1 - s0)) : Hd + (yEnd - Hd) * sstep((s - s1) / (sE - s1));
      // lago/jardim: elipse ao longo do deque que começa ANTES dele (quem pula fraco bate na cabeceira e cai na água/areia).
      // Afina (eb) e encurta as pontas (sA/sB) até a borda ficar longe do asfalto
      let sA = s0 - 26, sB = s1 + 6, eb = 30, cx = 0, cz = 0, ea = 0;
      const place = () => { ea = (sB - sA) / 2; cx = o.x + dir.x * (sA + sB) / 2; cz = o.z + dir.z * (sA + sB) / 2; };
      const bad = () => { let f = 0; for (let k = 0; k < 64; k++) { const a = k / 64 * 6.283, x = cx + dir.x * Math.cos(a) * ea + per.x * Math.sin(a) * eb, z = cz + dir.z * Math.cos(a) * ea + per.z * Math.sin(a) * eb;
        if (distTrack(x, z) < W + CB + 5) f |= Math.cos(a) < -0.3 ? 1 : Math.cos(a) > 0.3 ? 2 : 4; } return f; };
      place();
      for (let it = 0, f; it < 80 && (f = bad()); it++) { if (f & 4 || eb > 18) eb = Math.max(hw + 6, eb * 0.94); if (f & 1) sA = Math.min(s0 - 4, sA + 2); if (f & 2) sB = Math.max(s1 - 10, sB - 2); place(); }
      const cut = { sc, kind: sc.kind, ri, o, dir, per, hw, s0, s1, sE, hAtS, cx, cz, ea, eb,
        box: (() => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; [[0, -40], [0, 40], [sE, -40], [sE, 40]].forEach(([s, l]) => { const x = o.x + dir.x * s + per.x * l, z = o.z + dir.z * s + per.z * l; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }); return [x0, x1, z0, z1]; })() };
      cut.local = (x, z) => { const dx = x - o.x, dz = z - o.z; return [dx * dir.x + dz * dir.z, dx * per.x + dz * per.z]; };
      cut.ell = (x, z) => { const dx = x - cx, dz = z - cz, a = (dx * dir.x + dz * dir.z) / ea, b = (dx * per.x + dz * per.z) / eb; return Math.sqrt(a * a + b * b); };
      console.info('[parque] atalho ' + sc.kind + ': deque ' + s0 + '–' + s1 + ' m, volta à pista em ' + sE + ' m (nó ' + endI + '); lago ' + sA + '–' + sB + ' m x ' + (2 * eb).toFixed(0) + ' m');
      reserve(cx, cz, Math.max(ea, eb) + 6);
      return cut;
    }).filter(Boolean);
    tr.skycuts = cuts;
    // chão do atalho no ponto (null = fora do deque)
    const pathAt = (x, z) => { for (const c of cuts) { const b = c.box; if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue;
        const [s, l] = c.local(x, z); if (Math.abs(l) <= c.hw) { const h = c.hAtS(s); if (h !== null) return h; } }
      return null; };
    tr.pavedAt = p => { const h = pathAt(p.x, p.z); return h !== null && (p.y === undefined || p.y > h - 1.2); };
    const inCutArea = (x, z) => cuts.some(c => { const b = c.box; return x >= b[0] && x <= b[1] && z >= b[2] && z <= b[3] && (c.ell(x, z) < 1.25 || Math.abs(c.local(x, z)[1]) < c.hw + 8); });

    // ---------- chão e água (física) ----------
    const POND_D = 0.8;
    const pondDepth = (x, z) => { for (const c of cuts) { if (c.kind !== 'bridge') continue; const e = c.ell(x, z); if (e < 1) return POND_D * sstep((1 - e) / 0.18); } return 0; };
    const terrain = (x, z) => { const h = pathAt(x, z); if (h !== null) return h; return -pondDepth(x, z); };
    const waterTest = p => (p.y === undefined || p.y < 0.4) && pondDepth(p.x, p.z) > 0.2;
    // areia do jardim zen: fora da pista, mas sem bloquear (o kart anda devagar, como na grama)
    tr.sandAt = (x, z) => cuts.some(c => c.kind === 'walk' && c.ell(x, z) < 1);

    // ---------- paredes: elevado e trechos de hover têm guarda-corpo; atalhos ficam livres ----------
    { const base = tr.wallAt;
      tr.wallAt = (bi, lat) => { const i = wrapI(bi);
        if ((WP && WP.hoverAt(i)) || hAt(i) > 0.8) return W + CB - 1.2;              // guarda-corpo do elevado
        const x = S[i].x + T[i].z * lat, z = S[i].z - T[i].x * lat; if (inCutArea(x, z)) return 1e9;
        return base(bi, lat); }; }

    // ======================================================================
    // GEOMETRIA AO LONGO DA PISTA (varre um perfil pelos nós; gira junto nos trechos de hover)
    // ======================================================================
    // cross: [[lateral, altura acima do asfalto], ...]; nós i0..i1 (podem passar de N); o.step = nós por passo
    function sweep(i0, i1, cross, mat, o) {
      o = o || {}; const st = o.step || 1, pos = [], uv = [], idx = [], nc = cross.length, ul = [0];
      for (let k = 1; k < nc; k++) ul.push(ul[k - 1] + Math.hypot(cross[k][0] - cross[k - 1][0], cross[k][1] - cross[k - 1][1]));
      let rows = 0;
      for (let i = i0; i <= i1; i += st) { const k = wrapI(i);
        for (let c = 0; c < nc; c++) { const p = side(k, cross[c][0], roadY(k) + cross[c][1]); if (WP) WP.mapNode(k, p); pos.push(p.x, p.y, p.z); uv.push(ul[c] / (o.uS || 4), LACC[k] / (o.vS || 4)); }
        rows++; }
      for (let r = 0; r < rows - 1; r++) for (let c = 0; c < nc - 1; c++) { const a = r * nc + c, b = a + nc; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.castShadow = !!o.cast; m.receiveShadow = true; return add(m);
    }
    // trechos contínuos de nós que satisfazem f (lista de [a, b])
    const runs = f => { const out = []; let a = -1; for (let i = 0; i <= N; i++) { const on = i < N && f(i); if (on && a < 0) a = i; if (!on && a >= 0) { out.push([a, i - 1]); a = -1; } } return out; };
    const elevated = i => hAt(i) > 0.35 || (WP && WP.active(i));
    const RL = W + CB + 0.2;   // guarda-corpo logo depois da zebra
    runs(elevated).forEach(([a, b]) => {
      const a0 = a - 1, b0 = b + 1;
      sweep(a0, b0, [[-RL - 0.6, 0.0], [-RL - 0.6, -1.9], [RL + 0.6, -1.9], [RL + 0.6, 0.0]], M.redDark, { step: 1 });        // laje do elevado
      [-1, 1].forEach(sd => sweep(a0, b0, [[sd * RL, 0], [sd * RL, 1.15], [sd * (RL + 0.6), 1.15], [sd * (RL + 0.6), 0]], M.red, { step: 1, cast: true }));   // mureta
      [-1, 1].forEach(sd => sweep(a0, b0, [[sd * (RL + 0.05), 1.15], [sd * (RL + 0.05), 1.35], [sd * (RL + 0.55), 1.35], [sd * (RL + 0.55), 1.15]], M.gold, { step: 1 }));   // friso dourado
    });
    // linhas de luz nos trechos de hover (bordas do asfalto)
    if (WP) WP.zones.forEach(z => { [-1, 1].forEach(sd => sweep(z.a - 14, z.b + 14, [[sd * (W - 1.2), 0.07], [sd * (W - 0.4), 0.07]], M.glow, { step: 1 })); });

    // ---------- pilares do elevado ----------
    { const geo = new THREE.CylinderGeometry(1, 1.15, 1, 10), baseG = new THREE.BoxGeometry(1, 1, 1), ringG = new THREE.TorusGeometry(1, 0.12, 5, 16), wp = V3(0, 0, 0);
      // a pé do pilar cairia em cima de OUTRO trecho da pista (a Espiral do Dragão passa por cima da reta de entrada)?
      const onRoad = (x, z, i) => { for (let j = 0; j < N; j++) { const d = Math.abs(((j - i) % N + N + N / 2) % N - N / 2); if (d < 40) continue;
        if (Math.hypot(S[j].x - x, S[j].z - z) < W + CB + 3) return true; } return false; };
      // pilar laqueado: base de pedra, anéis dourados, capitel dourado e mísula (bloco que segura a laje)
      const pillar = (x, z, top, r) => { const m = new THREE.Mesh(geo, M.redDark); m.position.set(x, top / 2, z); m.scale.set(r, top, r); m.castShadow = true; add(m);
        const b = new THREE.Mesh(baseG, M.stone); b.position.set(x, 0.55, z); b.scale.set(r * 2.6, 1.1, r * 2.6); add(b);
        [1.6, top - 1.6].forEach(y => { if (y < 2) return; const q = new THREE.Mesh(ringG, M.gold); q.position.set(x, y, z); q.rotation.x = Math.PI / 2; q.scale.setScalar(r * 1.08); add(q); });
        const cap = new THREE.Mesh(geo, M.gold); cap.position.set(x, top - 0.4, z); cap.scale.set(r * 1.25, 0.8, r * 1.25); add(cap);
        const br = new THREE.Mesh(baseG, M.red); br.position.set(x, top - 1.05, z); br.scale.set(r * 2.4, 0.5, r * 2.4); add(br); };
      for (let i = 0; i < N; i += 11) { if (!elevated(i)) continue;
        if (WP && WP.active(i)) {
          const z = WP.zones.find(q => i >= q.a && i <= q.b); if (z && (z.tunnel || (z.kind === 'ride' && Math.abs(WP.theta(i)) > 0.5))) continue;   // parede em pé: quem segura são os arcobotantes
          wp.copy(side(i, 0, roadY(i) - 1.9)); WP.mapNode(i, wp); if (wp.y > 2 && !onRoad(wp.x, wp.z, i)) pillar(wp.x, wp.z, wp.y, 1.6);
        } else { const y = roadY(i) - 1.9; if (y > 0.6) { const ps = [-1, 1].map(sd => side(i, sd * (W - 4), 0)); if (ps.some(p => onRoad(p.x, p.z, i))) continue;
          ps.forEach(p => pillar(p.x, p.z, y, 1.15));
          if (y > 4) { const m = new THREE.Mesh(baseG, M.red), p = side(i, 0, y - 1.0); m.position.copy(p); m.scale.set(2 * (W - 4), 1.2, 1.3); m.rotation.y = Math.atan2(T[i].x, T[i].z); m.castShadow = true; add(m); } } } } }   // viga entre os dois pilares

    // ======================================================================
    // WALLRIDE (def.warp kind 'ride'; a antiga Muralha do Dragão, hoje nenhuma pista usa): a pista vira uma parede de ~70°. Atrás dela: placas de escamas
    // laqueadas (costas da parede), pilares na borda de baixo e ARCOBOTANTES (escoras inclinadas) até a parte alta.
    // O dragão deitado na crista, as setas de luz no asfalto e os balões ficam no parque-festa.js
    // ======================================================================
    if (WP) WP.zones.filter(z => z.kind === 'ride').forEach(z => {
      const hs = Math.sign(z.rad);   // lado que sobe (+1 = +lat)
      // escamas: vermelho laqueado com borda dourada (canvas próprio, repete a cada 12 m)
      const scaleM = lam(0xffffff, { map: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
        g.fillStyle = '#5e1914'; g.fillRect(0, 0, 128, 128);
        for (let row = 9; row >= -2; row--) for (let col = -1; col <= 4; col++) { const x = col * 32 + (row & 1 ? 16 : 0), y = row * 16;
          const gr = g.createRadialGradient(x, y + 9, 2, x, y + 2, 19); gr.addColorStop(0, '#e2553a'); gr.addColorStop(0.7, '#b23324'); gr.addColorStop(1, '#7a2219');
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, 18, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#e9b04a'; g.lineWidth = 2.2; g.beginPath(); g.arc(x, y, 17, 0.15, Math.PI - 0.15); g.stroke(); }
        const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = (window.TX && TX.aniso) || 4; return t; })(), side: THREE.DoubleSide });
      sweep(z.a - 4, z.b + 4, [[-RL - 0.6, -1.96], [RL + 0.6, -1.96]], scaleM, { step: 1, uS: 12, vS: 12 });
      // friso dourado na crista (lado de cima) e na borda de baixo da laje
      [-1, 1].forEach(sd => sweep(z.a - 4, z.b + 4, [[sd * (RL + 0.62), -0.4], [sd * (RL + 0.62), -1.5]], M.gold, { step: 1 }));
      const strutG = new THREE.CylinderGeometry(1, 1.2, 1, 10), collarG = new THREE.CylinderGeometry(1, 1, 1, 10), footG = new THREE.BoxGeometry(1, 1, 1), up = V3(0, 1, 0), dv = V3(0, 0, 0);
      const strut = (A, B, r) => { const m = new THREE.Mesh(strutG, M.redDark); m.position.copy(A).add(B).multiplyScalar(0.5); m.scale.set(r, A.distanceTo(B), r);
        m.quaternion.setFromUnitVectors(up, dv.copy(A).sub(B).normalize()); m.castShadow = true; add(m);
        const c = new THREE.Mesh(collarG, M.gold); c.position.copy(A).addScaledVector(dv, -0.8); c.quaternion.copy(m.quaternion); c.scale.set(r * 1.45, 1.4, r * 1.45); add(c);
        const f = new THREE.Mesh(footG, M.stone); f.position.set(B.x, 0.7, B.z); f.scale.set(r * 3.4, 1.4, r * 3.4); f.rotation.y = Math.atan2(dv.x, dv.z); add(f); };   // sem obstáculo: no espaço plano da física isso é o meio da pista
      const A = V3(0, 0, 0), B = V3(0, 0, 0), prev = [null, null];
      const beam = (P, Q, r) => { const m = new THREE.Mesh(collarG, M.red); m.position.copy(P).add(Q).multiplyScalar(0.5); m.scale.set(r, P.distanceTo(Q), r);
        m.quaternion.setFromUnitVectors(up, dv.copy(Q).sub(P).normalize()); add(m); };
      for (let i = z.a + 3; i <= z.b - 3; i += 9) { const th = Math.abs(WP.theta(i)); if (th < 0.5) { prev[0] = prev[1] = null; continue; } const k = wrapI(i), bx = hs * T[k].z, bz = -hs * T[k].x;   // (bx, bz): para trás da parede
        // pilar embaixo da borda de baixo
        flatAt(i, -hs * (RL + 0.2), -1.9, A); WP.mapNode(i, A); if (A.y > 2) { B.set(A.x, 0, A.z); strut(A, B, 1.4); }
        // escora do meio e escora da parte alta (inclinadas para trás, presas nas costas da parede), ligadas às do quadro
        // anterior por vigas na metade da altura (vira uma treliça vermelha atrás da muralha)
        [[0.05, 5, 1.6], [0.72, 13, 1.35]].forEach(([f, back, r], j) => { flatAt(i, hs * RL * f, -1.96, A); WP.mapNode(i, A); if (A.y < 6) return;
          A.addScaledVector(dv.set(bx, 0, bz), 0.3); B.set(A.x + bx * back * th / 1.25, 0, A.z + bz * back * th / 1.25); strut(A, B, r);
          const mid = A.clone().lerp(B, 0.45); if (prev[j]) beam(prev[j], mid, 0.55); prev[j] = mid; }); }
    });

    // pilares-pula-pula: base dourada, corpo laqueado, anel e luz no topo. Bateu = turbo (kart.js > spinBoost)
    const bumpers = [];
    { const body = new THREE.CylinderGeometry(1.45, 1.6, 2.6, 16), base = new THREE.CylinderGeometry(1.9, 2.0, 0.5, 16), ring = new THREE.TorusGeometry(1.55, 0.18, 6, 20), top = new THREE.SphereGeometry(1.05, 14, 10);
      const topM = new THREE.MeshBasicMaterial({ color: 0xffc070 }); topM.userData.unique = true;
      (def.bumpers || []).forEach(([i, lat]) => { const k = wrapI(i), flat = side(k, lat, roadY(k));
        const g = new THREE.Group(); g.userData.dynamic = true; g.position.copy(flat); g.rotation.y = Math.atan2(T[k].x, T[k].z);
        const inner = new THREE.Group(); g.add(inner);
        const b0 = new THREE.Mesh(base, M.gold); b0.position.y = 0.25; inner.add(b0);
        const b1 = new THREE.Mesh(body, M.red); b1.position.y = 1.8; b1.castShadow = true; inner.add(b1);
        [1.0, 2.6].forEach(y => { const rr = new THREE.Mesh(ring, M.gold); rr.rotation.x = Math.PI / 2; rr.position.y = y; inner.add(rr); });
        const t = new THREE.Mesh(top, topM); t.position.y = 3.4; t.scale.set(1, 0.8, 1); inner.add(t);
        if (WP) { const q = WP.quatAt(k, new THREE.Quaternion()); WP.mapNode(k, g.position); g.quaternion.premultiply(q); }
        add(g); const ob = { x: flat.x, z: flat.z, y: roadY(k), r: 1.7, bumper: true, flash: 0, inner, topM }; tr.obstacles.push(ob); bumpers.push(ob);
        const gl = ctx.glowSpr(0xffa040, 9, 0.5); const gp = side(k, lat, roadY(k) + 3.4); if (WP) WP.mapNode(k, gp); gl.position.copy(gp); ob.glow = gl; });
      if (bumpers.length) tr.animated.push((t, dt) => bumpers.forEach((b, n) => { b.flash = Math.max(0, b.flash - dt * 2.5);
        const s = 1 + 0.35 * b.flash * Math.sin(b.flash * 18) + 0.03 * Math.sin(t * 4 + n); b.inner.scale.set(s, 1 + 0.2 * b.flash, s);
        b.topM.color.setRGB(1, 0.62 + 0.38 * b.flash, 0.3 + 0.7 * b.flash); b.glow.material.opacity = 0.45 + 0.5 * b.flash; b.glow.scale.setScalar(9 + 8 * b.flash); })); }

    // ======================================================================
    // LANTERNAS DE PAPEL (instanciadas) + brilho à noite
    // ======================================================================
    // c = cor do papel (vermelho, branco ou dourado); q = giro (lanternas presas na pista girada)
    function lanternAt(x, y, z, s, glowBig, q, c) { lanterns.push({ x, y, z, s, q, c: c || LCOL[lanterns.length % LCOL.length] }); const gl = ctx.glowSpr(0xffa050, 8, 0.4); gl.position.set(x, y, z); gl.userData.lampScale = (glowBig ? 0.5 : 0.32) * s; tr.lamps.push(gl); }
    // fileiras de lanternas penduradas entre postes, nos dois lados da pista
    const dI = (a, b) => Math.abs(((a - b) % N + N + N / 2) % N - N / 2);
    const TORII = [96, 499, 906, 1024], nearTorii = i => TORII.some(t => dI(i, t) < 3);
    // poucos cordões (antes eram ~130 varais pela pista inteira): só na rua das barraquinhas. Na largada ficou só UM cordão
    // atravessando a pista (as duas fileiras de varais dos lados da largada saíram: era lanterna demais na tela)
    const OVER = [50, 526, 958];   // cordões de lanternas atravessando a pista (postes altos no lugar dos da fileira)
    const lanternRow = (a, b, every, sides) => { const posts = [];
      for (let i = a; i <= b; i += every) { const k = wrapI(i); if (elevated(k) || nearTorii(k) || OVER.includes(k)) continue; (sides || [-1, 1]).forEach(sd => { const p = side(k, sd * (W + CB + 3.2), 0); if (inCutArea(p.x, p.z)) return; posts.push({ p, sd, i }); }); }
      const geo = new THREE.CylinderGeometry(0.22, 0.28, 1, 6);
      posts.forEach(q => { const m = new THREE.Mesh(geo, M.ink); m.position.set(q.p.x, 4, q.p.z); m.scale.set(1, 8, 1); add(m); tr.obstacles.push({ x: q.p.x, z: q.p.z, r: 0.4 }); });
      for (let n = 0; n < posts.length; n++) { const A = posts[n], B = posts.find(q => q.sd === A.sd && q.i === A.i + every); if (!B) continue;
        const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(V3(A.p.x + (B.p.x - A.p.x) * t, 7.8 - Math.sin(Math.PI * t) * 1.6, A.p.z + (B.p.z - A.p.z) * t)); }
        const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.05, 4, false), M.ink); add(cord);
        [0.25, 0.5, 0.75].forEach(t => { const p = pts[Math.round(t * 12)]; lanternAt(p.x, p.y - 1.0, p.z, 0.9); }); } };
    lanternRow(868, 920, 9, [1]);

    // ======================================================================
    // PORTAIS TORII sobre a pista
    // ======================================================================
    function torii(i, scale) {
      const k = wrapI(i), sp = W + CB + 3.6, Hh = 17 * scale, g = new THREE.Group(); g.position.copy(side(k, 0, 0)); g.rotation.y = Math.atan2(T[k].x, T[k].z);   // local x = lateral da pista (side)
      const post = new THREE.CylinderGeometry(1.15, 1.45, Hh, 14);
      [-1, 1].forEach(sd => { const m = new THREE.Mesh(post, M.red); m.position.set(sd * sp, Hh / 2, 0); m.castShadow = true; g.add(m);
        const ft = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 1.6, 14), M.ink); ft.position.set(sd * sp, 0.8, 0); g.add(ft);
        const p = side(k, sd * sp, 0); tr.obstacles.push({ x: p.x, z: p.z, r: 1.5 }); });
      // kasagi (viga de cima, pontas viradas para cima) e shimaki
      const L = sp * 2 + 9, kas = new THREE.BoxGeometry(L, 1.3, 2.4, 24, 1, 1), kp = kas.attributes.position;
      for (let v = 0; v < kp.count; v++) { const x = kp.getX(v) / (L / 2); kp.setY(v, kp.getY(v) + Math.pow(Math.abs(x), 3) * 1.6); } kas.computeVertexNormals();
      const top = new THREE.Mesh(kas, M.ink); top.position.y = Hh + 1.5; top.castShadow = true; g.add(top);
      const shim = new THREE.Mesh(new THREE.BoxGeometry(L - 3, 1.0, 1.9), M.red); shim.position.y = Hh + 0.4; g.add(shim);
      const nuki = new THREE.Mesh(new THREE.BoxGeometry(sp * 2 + 4, 0.9, 1.4), M.red); nuki.position.y = Hh - 3.2; g.add(nuki);
      const gaku = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 0.5), M.gold); gaku.position.set(0, Hh - 1.2, 0); g.add(gaku);
      add(g); reserve(S[k].x, S[k].z, 4);
    }
    TORII.forEach((i, n) => torii(i, n % 2 ? 1 : 1.12));

    // ======================================================================
    // PONTE VERMELHA (lago de carpas) e PASSARELA (jardim zen) dos atalhos
    // ======================================================================
    cuts.forEach(c => {
      const pts = [], st = 2;
      for (let s = c.s0; s <= c.sE + 0.01; s += st) pts.push(s);
      const P = (s, l, y) => V3(c.o.x + c.dir.x * s + c.per.x * l, y, c.o.z + c.dir.z * s + c.per.z * l);
      const ribbon = (cross, mat, cast) => { const pos = [], uv = [], idx = [], nc = cross.length;
        pts.forEach((s, r) => { const h = c.hAtS(s); cross.forEach((q, k) => { const p = P(s, q[0], h + q[1]); pos.push(p.x, p.y, p.z); uv.push(k / (nc - 1) * c.hw / 2, s / 3); }); });
        for (let r = 0; r < pts.length - 1; r++) for (let k = 0; k < nc - 1; k++) { const a = r * nc + k, b = a + nc; idx.push(a, b, a + 1, a + 1, b, b + 1); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
        const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = !!cast; add(m); };
      const hw = c.hw, bridge = c.kind === 'bridge';
      ribbon([[-hw, 0.02], [hw, 0.02]], M.plank);                                                     // tábuas
      ribbon([[-hw - 0.4, 0.1], [-hw - 0.4, -0.9], [hw + 0.4, -0.9], [hw + 0.4, 0.1]], bridge ? M.red : M.wood, true);   // viga lateral
      // guarda-corpo baixo (só visual: dá para cair!) com postes e capitéis dourados
      [-1, 1].forEach(sd => ribbon([[sd * (hw + 0.1), 1.0], [sd * (hw + 0.1), 1.25], [sd * (hw + 0.5), 1.25], [sd * (hw + 0.5), 1.0]], bridge ? M.red : M.wood));
      const post = new THREE.CylinderGeometry(0.2, 0.22, 1.25, 6), cap = new THREE.SphereGeometry(0.32, 8, 6);
      for (let s = c.s0; s <= c.sE; s += 4) { const h = c.hAtS(s); [-1, 1].forEach(sd => { const p = P(s, sd * (hw + 0.3), h + 0.62); const m = new THREE.Mesh(post, bridge ? M.red : M.wood); m.position.copy(p); add(m);
        if (bridge && Math.round(s / 4) % 3 === 0) { const q = new THREE.Mesh(cap, M.gold); q.position.copy(p).y += 0.8; add(q); } }); }
      // pilares até o chão/fundo do lago
      const pil = new THREE.CylinderGeometry(0.45, 0.55, 1, 8);
      for (let s = c.s0 + 3; s <= c.sE - 4; s += 9) { const h = c.hAtS(s); if (h < 1) continue; [-1, 1].forEach(sd => { const p = P(s, sd * (hw - 0.8), 0); const m = new THREE.Mesh(pil, bridge ? M.redDark : M.wood); m.position.set(p.x, (h - 0.9 - 1) / 2, p.z); m.scale.set(1, h + 0.1, 1); add(m); }); }
      // lanternas de pedra na entrada do deque e um pequeno torii na passarela
      [-1, 1].forEach(sd => { stoneLantern(P(c.s0 - 6, sd * (hw + 4), 0)); stoneLantern(P(c.s1 + 2, sd * (hw + 4), 0)); });
      if (!bridge) { const g = new THREE.Group(), mid = (c.s0 + c.s1) / 2, h = c.hAtS(mid); g.position.copy(P(mid, 0, h)); g.rotation.y = Math.atan2(c.dir.x, c.dir.z);
        const pg = new THREE.CylinderGeometry(0.4, 0.45, 7, 10); [-1, 1].forEach(sd => { const m = new THREE.Mesh(pg, M.red); m.position.set(sd * (hw + 1), 3.5, 0); g.add(m); });
        const tb = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 5, 0.6, 1.1), M.ink); tb.position.y = 7.3; g.add(tb); const tb2 = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 3, 0.4, 0.7), M.red); tb2.position.y = 6.2; g.add(tb2); add(g); }
      // lago (água + borda de pedra + vitórias-régias + carpas) ou jardim zen (areia rastelada + pedras)
      if (bridge) {
        const wg = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), wm = new THREE.MeshPhongMaterial({ color: C.water, shininess: 90, specular: 0x8fb8b0, transparent: true, opacity: 0.8, depthWrite: false });
        wm.userData.noToon = true; const w = new THREE.Mesh(wg, wm); w.position.set(c.cx, 0.09, c.cz); w.scale.set(c.ea, 1, c.eb); w.rotation.y = Math.atan2(c.dir.z, c.dir.x) * -1; w.receiveShadow = true; add(w);
        const bed = new THREE.Mesh(wg, lam(0x2a4a40)); bed.position.set(c.cx, -POND_D + 0.05, c.cz); bed.scale.set(c.ea, 1, c.eb); bed.rotation.y = w.rotation.y; add(bed);
        const rock = new THREE.DodecahedronGeometry(1, 0);
        for (let k = 0; k < 64; k++) { const a = k / 64 * 6.283, rr = 1.02 + rnd() * 0.05, x = c.cx + c.dir.x * Math.cos(a) * c.ea * rr + c.per.x * Math.sin(a) * c.eb * rr, z = c.cz + c.dir.z * Math.cos(a) * c.ea * rr + c.per.z * Math.sin(a) * c.eb * rr;
          const m = new THREE.Mesh(rock, M.stone); m.position.set(x, 0.1, z); m.scale.set(1.2 + rnd() * 1.4, 0.6 + rnd() * 0.6, 1.2 + rnd() * 1.4); m.rotation.y = rnd() * 6; add(m); }
        const pad = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), padM = lam(0x5f8f3c);
        for (let k = 0; k < 26; k++) { const a = rnd() * 6.283, rr = 0.3 + rnd() * 0.6, x = c.cx + c.dir.x * Math.cos(a) * c.ea * rr + c.per.x * Math.sin(a) * c.eb * rr, z = c.cz + c.dir.z * Math.cos(a) * c.ea * rr + c.per.z * Math.sin(a) * c.eb * rr;
          if (Math.abs(c.local(x, z)[1]) < hw + 2) continue; const m = new THREE.Mesh(pad, padM); m.position.set(x, 0.13, z); m.scale.setScalar(0.7 + rnd() * 0.8); add(m); }
        // carpas: nadam em círculos devagar
        const koiG = mergeColored([{ g: new THREE.SphereGeometry(0.35, 8, 6), col: 0xffffff, m: M4(0, 0, 0, 0, 0, 0, 1, 0.55, 2.4) }, { g: new THREE.ConeGeometry(0.3, 0.6, 6), col: 0xffffff, m: M4(0, 0, -0.95, -Math.PI / 2, 0, 0) }]);
        const koi = new THREE.InstancedMesh(koiG, lam(0xffffff, { vertexColors: true }), 14), kd = new THREE.Object3D(), kcol = [0xff7a2a, 0xf4f0e8, 0xffb03a, 0xe6452a]; koi.userData.dynamic = true;
        const fish = []; for (let k = 0; k < 14; k++) { fish.push({ a: rnd() * 6.283, r: 0.35 + rnd() * 0.5, sp: (0.08 + rnd() * 0.1) * (rnd() < 0.5 ? -1 : 1), ph: rnd() * 6 }); koi.setColorAt(k, new THREE.Color(kcol[k % 4])); }
        add(koi);
        tr.animated.push((t, dt) => { fish.forEach((f, k) => { f.a += f.sp * dt; const x = c.cx + c.dir.x * Math.cos(f.a) * c.ea * f.r + c.per.x * Math.sin(f.a) * c.eb * f.r, z = c.cz + c.dir.z * Math.cos(f.a) * c.ea * f.r + c.per.z * Math.sin(f.a) * c.eb * f.r;
          const dx = -c.dir.x * Math.sin(f.a) * c.ea + c.per.x * Math.cos(f.a) * c.eb, dz = -c.dir.z * Math.sin(f.a) * c.ea + c.per.z * Math.cos(f.a) * c.eb, sg = Math.sign(f.sp);
          kd.position.set(x, 0.04, z); kd.rotation.set(0, Math.atan2(dx * sg, dz * sg) + Math.sin(t * 6 + f.ph) * 0.15, 0); kd.updateMatrix(); koi.setMatrixAt(k, kd.matrix); }); koi.instanceMatrix.needsUpdate = true; });
        tr.minimap.push({ type: 'pond', poly: Array.from({ length: 40 }, (_, k) => { const a = k / 40 * 6.283; return [c.cx + c.dir.x * Math.cos(a) * c.ea + c.per.x * Math.sin(a) * c.eb, c.cz + c.dir.z * Math.cos(a) * c.ea + c.per.z * Math.sin(a) * c.eb]; }) });
      } else {
        const sg = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), sand = new THREE.Mesh(sg, M.sand); sand.position.set(c.cx, 0.12, c.cz); sand.scale.set(c.ea, 1, c.eb); sand.rotation.y = -Math.atan2(c.dir.z, c.dir.x); sand.receiveShadow = true; add(sand);
        // anéis rastelados em volta das pedras
        const rockG = new THREE.DodecahedronGeometry(1, 1), ringG = new THREE.RingGeometry(1, 1.12, 32).rotateX(-Math.PI / 2), lineM = lam(0xd3bd96);
        for (let k = 0; k < 7; k++) { const a = rnd() * 6.283, rr = 0.25 + rnd() * 0.55, x = c.cx + c.dir.x * Math.cos(a) * c.ea * rr + c.per.x * Math.sin(a) * c.eb * rr, z = c.cz + c.dir.z * Math.cos(a) * c.ea * rr + c.per.z * Math.sin(a) * c.eb * rr;
          if (Math.abs(c.local(x, z)[1]) < hw + 3) continue; const s = 1.4 + rnd() * 1.8;
          const m = new THREE.Mesh(rockG, lam(0x8d8a86)); m.position.set(x, s * 0.35, z); m.scale.set(s, s * 0.8, s * 1.1); m.rotation.y = rnd() * 6; m.castShadow = true; add(m); tr.obstacles.push({ x, z, r: s * 0.9 });
          for (let q = 1; q <= 3; q++) { const r = new THREE.Mesh(ringG, lineM); r.position.set(x, 0.16, z); r.scale.setScalar(s * (1 + q * 0.7)); add(r); } }
      }
    });
    // lanterna de pedra (tōrō)
    // lanterna de pedra (tōrō) sextavada: base, haste com anel, plataforma, caixa de luz com janelas que acendem, telhado de
    // beiral curvo e joia (hōju) em cima. Só guarda o lugar aqui: todas viram 2 malhas instanciadas no fim
    function stoneLantern(p) { stones.push({ x: p.x, z: p.z, ry: rnd() * 6.283 }); tr.obstacles.push({ x: p.x, z: p.z, r: 0.8 });
      const gl = ctx.glowSpr(0xffa050, 5, 0.35); gl.position.set(p.x, 2.85, p.z); gl.userData.lampScale = 0.22; tr.lamps.push(gl); }

    // ======================================================================
    // PAGODES, RODA-GIGANTE, BARRACAS
    // ======================================================================
    function pagoda(x, z, tiers, s, rotY) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY || 0; g.scale.setScalar(s);
      const base = new THREE.Mesh(new THREE.BoxGeometry(14, 1.6, 14), M.stone); base.position.y = 0.8; g.add(base);
      let y = 1.6, w = 10;
      for (let k = 0; k < tiers; k++) {
        const hb = k === 0 ? 5 : 3.2, body = new THREE.Mesh(new THREE.BoxGeometry(w, hb, w), k % 2 ? M.plaster : M.red); body.position.y = y + hb / 2; body.castShadow = true; g.add(body);
        const bal = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.35, w + 0.6), M.redDark); bal.position.y = y + hb * 0.35; g.add(bal);
        y += hb;
        // telhado com beirais virados para cima
        const rg = new THREE.CylinderGeometry(w * 0.42, w * 1.05, 2.2, 4, 1, false, Math.PI / 4), rp = rg.attributes.position;
        for (let v = 0; v < rp.count; v++) if (rp.getY(v) < 0) rp.setY(v, rp.getY(v) + 0.7); rg.computeVertexNormals();
        const roof = new THREE.Mesh(rg, M.tile); roof.position.y = y + 1.0; roof.castShadow = true; g.add(roof);
        const eave = new THREE.Mesh(new THREE.BoxGeometry(w * 1.5, 0.25, w * 1.5), M.gold); eave.position.y = y + 0.05; g.add(eave);
        y += 2.2; w *= 0.82;
      }
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 7, 8), M.gold); spire.position.y = y + 3.5; g.add(spire);
      for (let k = 0; k < 5; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.7 - k * 0.08, 0.12, 6, 14), M.gold); r.rotation.x = Math.PI / 2; r.position.y = y + 1.2 + k * 1.1; g.add(r); }
      add(g); reserve(x, z, 12 * s); tr.blockers.push({ x, y: y * s * 0.5, z, r: 9 * s });
      // lanternas nos cantos do primeiro andar
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => { const c = Math.cos(rotY || 0), sn = Math.sin(rotY || 0), lx = a * 6.5 * s, lz = b * 6.5 * s; lanternAt(x + lx * c + lz * sn, 6.4 * s, z - lx * sn + lz * c, 1.1); });
    }
    function ferris(x, z, rotY) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; add(g);
      const R = 34, hub = R + 8, wheel = new THREE.Group(); wheel.position.y = hub; wheel.userData.dynamic = true; g.add(wheel);
      [-1.6, 1.6].forEach(zz => { const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.6, 6, 72), M.red); rim.position.z = zz; wheel.add(rim);
        const rim2 = new THREE.Mesh(new THREE.TorusGeometry(R * 0.55, 0.35, 6, 48), M.gold); rim2.position.z = zz; wheel.add(rim2); });
      const spoke = new THREE.BoxGeometry(0.35, R, 0.35);
      for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; [-1.6, 1.6].forEach(zz => { const m = new THREE.Mesh(spoke, M.plaster); m.position.set(Math.sin(a) * R / 2, Math.cos(a) * R / 2, zz); m.rotation.z = -a; wheel.add(m); }); }
      const hubM = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 5, 16), M.gold); hubM.rotation.x = Math.PI / 2; wheel.add(hubM);
      const cabs = [], cabG = new THREE.BoxGeometry(3, 3.2, 2.6), roofG = new THREE.ConeGeometry(2.4, 1.4, 4), cols = [0xe2492f, 0xf2a23a, 0xf0a7bd, 0x5aa7a0, 0xf4e3c8];
      for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, cab = new THREE.Group(); cab.position.set(Math.sin(a) * R, Math.cos(a) * R, 0);
        const box = new THREE.Mesh(cabG, lam(cols[k % cols.length])); box.position.y = -2.2; cab.add(box); const rf = new THREE.Mesh(roofG, M.tile); rf.position.y = -0.1; rf.rotation.y = Math.PI / 4; cab.add(rf); wheel.add(cab); cabs.push(cab); }
      const leg = new THREE.CylinderGeometry(0.8, 1.2, 1, 8);
      [-1, 1].forEach(sz => [-1, 1].forEach(sx => { const a = V3(sx * 16, 0, sz * 6), b = V3(0, hub, sz * 3), m = new THREE.Mesh(leg, M.plaster), L = a.distanceTo(b);
        m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize()); g.add(m); }));
      const lights = []; for (let k = 0; k < 32; k++) { const a = k / 32 * 6.283, gl = ctx.glowSpr(k % 2 ? 0xffc070 : 0xff7aa0, 4, 0.5); gl.userData.lampScale = 0.25; tr.lamps.push(gl); lights.push({ gl, a }); }
      const _p = V3(0, 0, 0);
      tr.animated.push((t, dt) => { wheel.rotation.z = -t * 0.05; cabs.forEach(c => { c.rotation.z = -wheel.rotation.z; });
        lights.forEach(L => { _p.set(Math.sin(L.a) * R, Math.cos(L.a) * R, 2.3).applyAxisAngle(V3(0, 0, 1), wheel.rotation.z); _p.y += hub; _p.applyAxisAngle(V3(0, 1, 0), rotY); L.gl.position.set(x + _p.x, _p.y, z + _p.z); }); });
      reserve(x, z, 26); tr.blockers.push({ x, y: hub, z, r: R });
    }
    // barraquinha (yatai): balcão com saia colorida, toldo listrado de duas águas, cortina noren de 3 abas, placa e
    // tigelas no balcão
    function stall(x, z, rotY, col) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY;
      const box = (w, h, d, m, px, py, pz, rx) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(px, py, pz); if (rx) o.rotation.x = rx; g.add(o); return o; };
      const cm = lam(col), cream = lam(0xf3ece0);
      box(6, 1.3, 2.6, M.wood, 0, 0.65, 0); box(6.4, 0.16, 3.0, M.plank, 0, 1.38, 0.05); box(6.1, 1.0, 0.06, cm, 0, 0.7, 1.33);
      [-2.85, 2.85].forEach(px => [-1.2, 1.2].forEach(pz => box(0.22, 3.9, 0.22, M.wood, px, 1.95, pz)));
      for (let k = 0; k < 7; k++) { const m = k % 2 ? cream : cm, px = -3.0 + k; box(1.0, 0.16, 2.1, m, px, 4.05, 0.85, 0.42); box(1.0, 0.16, 2.1, m, px, 4.05, -0.85, -0.42); }   // toldo listrado
      box(7.1, 0.22, 0.22, M.redDark, 0, 4.48, 0);                                                                           // cumeeira
      [-1.95, 0, 1.95].forEach(px => { box(1.85, 0.95, 0.05, cream, px, 3.05, 1.72); box(1.85, 0.16, 0.06, cm, px, 2.66, 1.73); });   // noren
      box(2.6, 0.75, 0.14, M.red, 0, 5.05, 0); box(2.8, 0.12, 0.18, M.gold, 0, 5.47, 0);                                      // placa
      const bowl = new THREE.CylinderGeometry(0.32, 0.2, 0.22, 10), bm = [M.red, M.gold, cream];
      for (let k = 0; k < 4; k++) { const o = new THREE.Mesh(bowl, bm[k % 3]); o.position.set(-2.1 + k * 1.4, 1.57, 0.6); g.add(o); }
      lanternAt(x + Math.sin(rotY) * 2.2, 3, z + Math.cos(rotY) * 2.2, 0.8);
      add(g); reserve(x, z, 5); tr.obstacles.push({ x, z, r: 3.2 });
    }
    // lugares: procura pontos longe da pista ao lado de um nó (sd = lado; d = distância do eixo)
    const spot = (i, sd, d, r) => { const p = side(wrapI(i), sd * d, 0); return distTrack(p.x, p.z) > W + CB + r && isFree(p.x, p.z, r) && !inCutArea(p.x, p.z) ? p : null; };
    const faceTrack = (p, i) => { const s = S[wrapI(i)]; return Math.atan2(s.x - p.x, s.z - p.z); };
    { const q = spot(36, 1, W + 95, 30) || spot(20, 1, W + 120, 30); if (q) ferris(q.x, q.z, faceTrack(q, 36) + Math.PI / 2); }
    [[312, -1, 110, 5, 1.25], [556, 1, 90, 4, 1.05], [996, 1, 95, 3, 1], [150, 1, 90, 3, 0.9]].forEach(([i, sd, d, tiers, sc]) => { const q = spot(i, sd, W + d, 16 * sc) || spot(i, sd, W + d + 40, 16 * sc); if (q) pagoda(q.x, q.z, tiers, sc, faceTrack(q, i)); });
    for (let k = 0; k < 6; k++) { const i = 6 + k * 9, q = spot(i, 1, W + CB + 16, 4); if (q) stall(q.x, q.z, faceTrack(q, i), [0xd8432f, 0xe9a23b, 0x3f7f86][k % 3]); }
    // TORRE DO DRAGÃO: pagode de 7 andares (~85 m) no meio da Espiral do Dragão, num terraço redondo de pedra com lanternas. Fica no
    // ponto do miolo da volta mais longe da pista; o dragão gigante enrolado nela (e a pérola no topo) ficam no parque-festa.js
    { const zs = WP && WP.zones.find(z => z.spiral);
      if (zs) { let cx = 0, cz = 0, n = 0; for (let i = zs.a; i <= zs.b; i++) { const s = S[wrapI(i)]; cx += s.x; cz += s.z; n++; } cx /= n; cz /= n;
        let best = { x: cx, z: cz, d: distTrack(cx, cz) };
        for (let dx = -40; dx <= 40; dx += 4) for (let dz = -40; dz <= 40; dz += 4) { const d = distTrack(cx + dx, cz + dz); if (d > best.d) best = { x: cx + dx, z: cz + dz, d }; }
        const ry = Math.atan2(S[wrapI(zs.a)].x - best.x, S[wrapI(zs.a)].z - best.z), sc = 1.75;
        // terraço: dois degraus redondos de pedra (y = centro de cada degrau) com friso dourado
        [[27, 0.6, 0.3], [22, 1.2, 0.9]].forEach(([r, h, y]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.6, h, 40), M.stone); m.position.set(best.x, y, best.z); m.receiveShadow = true; add(m); });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(22.2, 0.35, 6, 64), M.gold); ring.rotation.x = Math.PI / 2; ring.position.set(best.x, 1.52, best.z); add(ring);
        pagoda(best.x, best.z, 7, sc, ry);
        for (let k = 0; k < 8; k++) { const a = ry + k / 8 * Math.PI * 2 + Math.PI / 8; stoneLantern(V3(best.x + Math.sin(a) * 29.5, 0, best.z + Math.cos(a) * 29.5)); }
        tr.dragonTower = { x: best.x, z: best.z, H: 48 * sc, clear: best.d - W - CB };
        reserve(best.x, best.z, 30);
        console.info('[parque] torre do dragão a ' + best.d.toFixed(0) + ' m da pista'); } }


    // ======================================================================
    // MAIS LANTERNAS E DETALHES DO FESTIVAL
    // ======================================================================
    // lanternas no guarda-corpo do elevado: poste curto na mureta com a lanterna em cima (giram junto nos trechos de hover)
    { const postG = new THREE.CylinderGeometry(0.14, 0.18, 2.4, 6);
      runs(elevated).forEach(([a, b]) => { for (let i = a + 5; i <= b - 3; i += 15) { const k = wrapI(i), zr = WP && WP.zones.find(q => q.kind === 'ride' && i >= q.a - 4 && i <= q.b + 4);
        [-1, 1].forEach(sd => { if (zr && sd === Math.sign(zr.rad)) return;   // crista da muralha: lá fica o dragão
          const q = WP ? WP.quatAt(k, new THREE.Quaternion()) : new THREE.Quaternion();
          const pm = side(k, sd * (RL + 0.3), roadY(k) + 1.35 + 1.2), pl = side(k, sd * (RL + 0.3), roadY(k) + 1.35 + 2.4 + 0.8);
          if (WP) { WP.mapNode(k, pm); WP.mapNode(k, pl); }
          const m = new THREE.Mesh(postG, M.ink); m.position.copy(pm); m.quaternion.copy(q); add(m);
          lanternAt(pl.x, pl.y, pl.z, 0.75, false, q, (i / 15 | 0) % 3 === 0 ? 0xf3ead8 : 0xe2492f); }); } }); }
    // cordões de lanternas atravessando a pista: postes vermelhos altos dos dois lados, lanternas vermelhas e brancas
    { const tallG = new THREE.CylinderGeometry(0.28, 0.34, 1, 8), capG = new THREE.SphereGeometry(0.5, 8, 6);
      OVER.forEach(i => { const k = wrapI(i); if (elevated(k) || nearTorii(k)) return;
        const sp = W + CB + 3.2, A = side(k, -sp, 0), B = side(k, sp, 0), H = 12.5; if (inCutArea(A.x, A.z) || inCutArea(B.x, B.z)) return;
        [A, B].forEach(P => { const m = new THREE.Mesh(tallG, M.red); m.position.set(P.x, H / 2, P.z); m.scale.set(1, H, 1); m.castShadow = true; add(m);
          const c = new THREE.Mesh(capG, M.gold); c.position.set(P.x, H + 0.3, P.z); add(c); tr.obstacles.push({ x: P.x, z: P.z, r: 0.5 }); });
        const yAt = t => H - 0.4 - Math.sin(Math.PI * t) * 2.2, pts = [];
        for (let j = 0; j <= 16; j++) { const t = j / 16; pts.push(V3(A.x + (B.x - A.x) * t, yAt(t), A.z + (B.z - A.z) * t)); }
        add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.06, 4, false), M.ink));
        for (let j = 1; j <= 5; j++) { const t = j / 6; lanternAt(A.x + (B.x - A.x) * t, yAt(t) - 1.1, A.z + (B.z - A.z) * t, 1.0, false, null, j % 2 ? 0xe2492f : 0xf3ead8); } }); }
    // mais lanternas de pedra na beira da pista (fora dos trechos elevados)
    for (let i = 4, n = 0; i < N; i += 21, n++) { const k = wrapI(i); if (elevated(k) || (WP && WP.hoverAt(k))) continue;
      const q = spot(k, n % 2 ? 1 : -1, W + CB + 8.5, 2.5); if (q) { stoneLantern(q); reserve(q.x, q.z, 2.5); } }
    // mais barraquinhas do festival
    [[482, -1], [495, -1], [883, 1], [894, 1], [1016, -1], [1028, -1]].forEach(([i, sd], k) => { const q = spot(i, sd, W + CB + 16, 4); if (q) stall(q.x, q.z, faceTrack(q, i), [0xd8432f, 0xe9a23b, 0x3f7f86][k % 3]); });

    // bandeiras NOBORI (faixas verticais de pano) em fila na beira das retas
    { const mk = (cloth, band) => mergeColored([
        { g: new THREE.CylinderGeometry(0.09, 0.11, 7.6, 6), col: C.ink, m: M4(0, 3.8, 0) },
        { g: new THREE.BoxGeometry(0.06, 0.06, 1.5), col: C.ink, m: M4(0, 7.3, 0.75) },
        { g: new THREE.BoxGeometry(0.05, 5.0, 1.4), col: cloth, m: M4(0, 4.75, 0.8) },
        { g: new THREE.BoxGeometry(0.07, 0.7, 1.42), col: band, m: M4(0, 6.6, 0.8) },
        { g: new THREE.CircleGeometry(0.42, 12), col: band, m: M4(0.04, 4.4, 0.8, 0, Math.PI / 2, 0) },
        { g: new THREE.CircleGeometry(0.42, 12), col: band, m: M4(-0.04, 4.4, 0.8, 0, -Math.PI / 2, 0) }]);
      const vars = [mk(0xc0392b, 0xf3ead8), mk(0xf3ead8, 0xc0392b), mk(0x2f4f7f, 0xd9a441), mk(0xd9a441, 0x8c2a22)], lists = vars.map(() => []);
      [[64, 118, 1], [124, 152, -1], [164, 246, -1], [468, 546, 1], [860, 912, -1], [966, 1000, 1]].forEach(([a, b, sd]) => { for (let i = a; i <= b; i += 4) { const k = wrapI(i); if (elevated(k) || nearTorii(k)) continue;
        const p = side(k, sd * (W + CB + 6), 0); if (inCutArea(p.x, p.z) || !isFree(p.x, p.z, 0.6)) continue;
        lists[(i >> 2) % vars.length].push({ p, ry: Math.atan2(T[k].x, T[k].z) }); reserve(p.x, p.z, 1); } });
      const mat = lam(0xffffff, { vertexColors: true }), d = new THREE.Object3D();
      vars.forEach((g, v) => { const L = lists[v]; if (!L.length) return; const im = new THREE.InstancedMesh(g, mat, L.length);
        L.forEach((o, k) => { d.position.copy(o.p); d.rotation.set(0, o.ry, 0); d.updateMatrix(); im.setMatrixAt(k, d.matrix); }); im.castShadow = true; add(im); }); }

    // KOINOBORI: mastro alto com carpas de pano (preta, vermelha e azul) que balançam com o vento
    { const carp = (col, s) => { const g = mergeColored([
          { g: new THREE.CylinderGeometry(0.85, 0.3, 4.6, 12, 1, true), col, m: M4(2.6, 0, 0, 0, 0, Math.PI / 2) },
          { g: new THREE.CylinderGeometry(0.88, 0.88, 0.35, 12, 1, true), col: 0xf3ead8, m: M4(0.4, 0, 0, 0, 0, Math.PI / 2) },
          { g: new THREE.CylinderGeometry(0.62, 0.62, 0.25, 12, 1, true), col: 0xd9a441, m: M4(2.6, 0, 0, 0, 0, Math.PI / 2) },
          { g: new THREE.ConeGeometry(0.75, 1.3, 6), col, m: M4(5.3, 0, 0, 0, 0, Math.PI / 2, 1, 1, 0.3) },
          { g: new THREE.SphereGeometry(0.24, 8, 6), col: 0xffffff, m: M4(0.8, 0.35, 0.62) }, { g: new THREE.SphereGeometry(0.24, 8, 6), col: 0xffffff, m: M4(0.8, 0.35, -0.62) },
          { g: new THREE.SphereGeometry(0.12, 6, 4), col: C.ink, m: M4(0.72, 0.38, 0.8) }, { g: new THREE.SphereGeometry(0.12, 6, 4), col: C.ink, m: M4(0.72, 0.38, -0.8) }]);
        g.scale(s, s, s); return g; };
      const geos = [carp(0x2b2327, 1.25), carp(0xd8432f, 1.0), carp(0x3f6fb0, 0.85)], mat = lam(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), fish = [];
      [[40, -1], [212, 1], [519, -1], [900, -1], [982, 1]].forEach(([i, sd], n) => { const q = spot(i, sd, W + CB + 22, 5) || spot(i, sd, W + CB + 34, 5); if (!q) return;
        const H = 16, pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, H, 8), M.wood); pole.position.set(q.x, H / 2, q.z); pole.castShadow = true; add(pole);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), M.gold); ball.position.set(q.x, H + 0.4, q.z); add(ball);
        [-1, 1].forEach(sg => { const v = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.8), M.gold); v.position.set(q.x, H - 0.6, q.z); v.rotation.y = sg * 0.8; add(v); });
        geos.forEach((g, j) => { const m = new THREE.Mesh(g, mat); m.position.set(q.x, H - 2.2 - j * 2.6, q.z); m.userData.dynamic = true; m.castShadow = true; add(m); fish.push({ m, ph: n * 1.7 + j * 0.9 }); });
        reserve(q.x, q.z, 3); tr.obstacles.push({ x: q.x, z: q.z, r: 0.5 }); });
      if (fish.length) tr.animated.push(t => fish.forEach(f => { f.m.rotation.set(Math.sin(t * 3.1 + f.ph) * 0.18, 0.6 + Math.sin(t * 0.45 + f.ph) * 0.35, -0.12 + Math.sin(t * 2.3 + f.ph) * 0.1); })); }

    // guarda-sóis de papel (wagasa) com banco de chá coberto de pano vermelho
    function wagasa(x, z, ry, col) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, 1.3), lam(0xc0392b)); top.position.y = 0.85; top.castShadow = true; g.add(top);
      [-1.4, 1.4].forEach(px => [-0.5, 0.5].forEach(pz => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.75, 0.16), M.wood); l.position.set(px, 0.37, pz); g.add(l); }));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 6), M.wood); pole.position.set(0, 2.2, -0.9); pole.rotation.x = 0.08; g.add(pole);
      const can = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.0, 16, 1, true), lam(col, { side: THREE.DoubleSide })); can.position.set(0, 4.5, -0.72); can.rotation.x = 0.08; can.castShadow = true; g.add(can);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.05, 4, 24), M.ink); rim.rotation.x = Math.PI / 2 + 0.08; rim.position.set(0, 4.03, -0.76); g.add(rim);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 4), M.gold); tip.position.set(0, 5.04, -0.68); g.add(tip);
      add(g); reserve(x, z, 3.2); tr.obstacles.push({ x, z, r: 1.8 });
    }
    [[22, 1], [58, 1], [138, -1], [475, -1], [507, -1], [888, 1], [992, -1], [1022, -1]].forEach(([i, sd], k) => { const q = spot(i, sd, W + CB + 26, 3.5); if (q) wagasa(q.x, q.z, faceTrack(q, i), [0xc0392b, 0xe9a23b, 0xd8432f, 0x3f6fb0][k % 4]); });
    // em volta do lago e do jardim zen
    cuts.forEach(c => { for (let k = 0; k < 4; k++) { const a = 0.6 + k * 1.55, rr = 1.32, x = c.cx + c.dir.x * Math.cos(a) * c.ea * rr + c.per.x * Math.sin(a) * c.eb * rr, z = c.cz + c.dir.z * Math.cos(a) * c.ea * rr + c.per.z * Math.sin(a) * c.eb * rr;
      if (distTrack(x, z) > W + CB + 6 && isFree(x, z, 3.5)) wagasa(x, z, Math.atan2(c.cx - x, c.cz - z), k % 2 ? 0xc0392b : 0xe9a23b); } });

    // pétalas de cerejeira caindo em volta da câmera (somem nos trechos de hover, onde a câmera é girada)
    if (!LO) { const n = MID ? 160 : 260, im = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.26, 0.18), new THREE.MeshBasicMaterial({ color: 0xf9c9d6, side: THREE.DoubleSide }), n), d = new THREE.Object3D(), B = 70, P = [];
      im.userData.dynamic = true; im.frustumCulled = false; im.material.userData.unique = true; im.material.userData.noToon = true;
      for (let k = 0; k < n; k++) P.push({ x: (rnd() - 0.5) * B, y: rnd() * 24 - 8, z: (rnd() - 0.5) * B, ph: rnd() * 6.283, sp: 1.1 + rnd() * 1.3 });
      const wrap = (v, c, b, lo) => c + ((((v - c - lo) % b) + b) % b) + lo;
      add(im);
      tr.animated.push((t, dt) => { const cam = window.Fx && Fx.cam, pl = window.Game && Game.player; if (!cam) return;
        im.visible = !(pl && pl.hoverT > 0.02); if (!im.visible) return;
        const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
        P.forEach((p, k) => { p.y -= p.sp * dt; p.x += (1.5 + Math.sin(t * 0.7 + p.ph)) * dt; p.z += Math.cos(t * 0.9 + p.ph) * 0.8 * dt;
          p.x = wrap(p.x, cx, B, -B / 2); p.z = wrap(p.z, cz, B, -B / 2); p.y = wrap(p.y, cy, 24, -8);
          const q = (p.x - cx) * (p.x - cx) + (p.y - cy) * (p.y - cy) + (p.z - cz) * (p.z - cz);   // colada na lente: ficaria enorme
          d.position.set(p.x, p.y, p.z); d.rotation.set(t * p.sp + p.ph, p.ph + t * 0.5, Math.sin(t * 2 + p.ph)); d.scale.setScalar(q < 49 ? 0 : 1); d.updateMatrix(); im.setMatrixAt(k, d.matrix); });
        im.instanceMatrix.needsUpdate = true; }); }

    // ======================================================================
    // CIDADE EM VOLTA DO PARQUE: castelo, templo, vila, prédios, floresta de bambu, público e garças (parque-vila.js)
    // ======================================================================
    // bigFree(r, dentro, minD): centro livre de raio r (dentro = no miolo do circuito). No miolo escolhe o ponto mais longe
    // da pista; fora, o mais perto que ainda respeite minD (fica à vista de quem corre). Devolve { x, z, d, i (nó mais perto) }
    { const grid = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; S.forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); });
      const near = (x, z) => { let b = 1e18, bi = 0; for (let i = 0; i < N; i += 2) { const dx = S[i].x - x, dz = S[i].z - z, q = dx * dx + dz * dz; if (q < b) { b = q; bi = i; } } return { d: Math.sqrt(b), i: bi }; };
      for (let x = x0 - 220; x <= x1 + 220; x += 12) for (let z = z0 - 220; z <= z1 + 220; z += 12) { const n = near(x, z); if (n.d < W + 30 || n.d > 260) continue; grid.push({ x, z, d: n.d, i: n.i, in: ctx.inside(x, z) }); }
      const bigFree = (r, wantIn, minD) => { const lo = minD || W + CB + r + 12; let best = null, bs = -1e18;
        for (const c of grid) { if (c.in !== wantIn || c.d < lo || (!wantIn && c.d > lo + 120) || !isFree(c.x, c.z, r) || inCutArea(c.x, c.z) || (WP && WP.locate(c, null) >= 0)) continue;
          const sc = wantIn ? c.d : -c.d + rnd() * 25; if (sc > bs) { bs = sc; best = c; } }
        return best; };
      if (window.ParqueVila) { const r = ParqueVila.build({ tr, add, S, T, N, W, CB, side, rnd, LO, MID, C, M, lam, mergeColored, M4, reserve, isFree, distTrack, inCutArea, spot, faceTrack, lanternAt, stoneLantern, elevated, wrapI, inside: ctx.inside, bigFree });
        console.info('[parque] vila: ' + r.houses + ' casas'); } }

    // ======================================================================
    // CEREJEIRAS e BAMBUS (instanciados)
    // ======================================================================
    // cerejeira arredondada (js/mundo/sakura.js): tronco curvo com galhos e copa em nuvens de flores, 3 formas diferentes
    { const VARS = window.SakuraTree ? [0, 1, 2].map(v => SakuraTree.geometry(v, { lite: LO || MID })) : null;
      const list = [];
      const tryPut = (x, z, s) => { if (distTrack(x, z) < W + CB + 9 || !isFree(x, z, 3.5 * s) || inCutArea(x, z)) return false; list.push({ x, z, s }); return true; };
      const target = LO ? 80 : MID ? 140 : 200;
      for (let n = 0, tries = 0; n < target && tries < target * 12; tries++) { const i = Math.floor(rnd() * N), sd = rnd() < 0.5 ? -1 : 1, d = W + CB + 10 + Math.pow(rnd(), 1.6) * 110, p = side(i, sd * d, 0);
        if (tryPut(p.x + (rnd() - 0.5) * 8, p.z + (rnd() - 0.5) * 8, 0.8 + rnd() * 0.6)) n++; }
      cuts.forEach(c => { for (let k = 0; k < 14; k++) { const a = rnd() * 6.283, rr = 1.12 + rnd() * 0.35; tryPut(c.cx + c.dir.x * Math.cos(a) * c.ea * rr + c.per.x * Math.sin(a) * c.eb * rr, c.cz + c.dir.z * Math.cos(a) * c.ea * rr + c.per.z * Math.sin(a) * c.eb * rr, 0.9 + rnd() * 0.4); } });
      const d = new THREE.Object3D(), cc = new THREE.Color(), byVar = (VARS || [null]).map(() => []);
      list.forEach((o, k) => { byVar[k % byVar.length].push(o); tr.blockers.push({ x: o.x, y: 6 * o.s, z: o.z, r: 3.4 * o.s }); reserve(o.x, o.z, 2.2 * o.s); });
      byVar.forEach((L, v) => { if (!L.length || !VARS) return; const im = new THREE.InstancedMesh(VARS[v], M.vcol, L.length);
        L.forEach((o, k) => { d.position.set(o.x, 0, o.z); d.rotation.set(0, rnd() * 6.283, 0); d.scale.setScalar(o.s * 0.92); d.updateMatrix(); im.setMatrixAt(k, d.matrix);
          im.setColorAt(k, cc.setHSL(0.96 + rnd() * 0.05, 0.35 + rnd() * 0.35, 0.94 + rnd() * 0.06)); });   // tom de cada árvore (multiplica a cor por vértice)
        im.castShadow = true; im.receiveShadow = true; add(im); });
      // pétalas caídas no chão em volta das cerejeiras
      const petal = new THREE.CircleGeometry(0.5, 5).rotateX(-Math.PI / 2), pm = new THREE.MeshLambertMaterial({ color: 0xf7c9d6, transparent: true, opacity: 0.85, depthWrite: false });
      const np = Math.min(1500, list.length * 7), pim = new THREE.InstancedMesh(petal, pm, np); let q = 0;
      list.forEach(o => { for (let k = 0; k < 7 && q < np; k++, q++) { const a = rnd() * 6.283, r = rnd() * 4.5 * o.s; d.position.set(o.x + Math.cos(a) * r, 0.05 + rnd() * 0.02, o.z + Math.sin(a) * r); d.rotation.set(0, rnd() * 6, 0); d.scale.setScalar(0.6 + rnd() * 1.4); d.updateMatrix(); pim.setMatrixAt(q, d.matrix); } });
      pim.count = q; pim.renderOrder = -1; add(pim); }
    // bambus em moitas
    { const parts = []; for (let k = 0; k < 9; k++) { const x = (rnd() - 0.5) * 4, z = (rnd() - 0.5) * 4, h = 9 + rnd() * 6;
        parts.push({ g: new THREE.CylinderGeometry(0.16, 0.2, h, 6), col: C.bamboo, m: M4(x, h / 2, z, (rnd() - 0.5) * 0.08, 0, (rnd() - 0.5) * 0.08) });
        parts.push({ g: new THREE.ConeGeometry(1.2, 2.6, 6), col: 0x6f9a3e, m: M4(x, h - 0.6, z, Math.PI, 0, 0) }); }
      const geo = mergeColored(parts), list = [];
      for (let n = 0, tries = 0; n < (LO ? 25 : 55) && tries < 900; tries++) { const i = Math.floor(rnd() * N), sd = rnd() < 0.5 ? -1 : 1, p = side(i, sd * (W + CB + 14 + rnd() * 70), 0);
        if (distTrack(p.x, p.z) > W + CB + 11 && isFree(p.x, p.z, 4) && !inCutArea(p.x, p.z)) { list.push(p); reserve(p.x, p.z, 3); n++; } }
      const im = new THREE.InstancedMesh(geo, lam(0xffffff, { vertexColors: true }), list.length), d = new THREE.Object3D();   // material próprio: sem instanceColor (o r128 não recompila ao trocar)
      list.forEach((p, k) => { d.position.copy(p); d.rotation.set(0, rnd() * 6, 0); d.scale.setScalar(0.85 + rnd() * 0.4); d.updateMatrix(); im.setMatrixAt(k, d.matrix); tr.blockers.push({ x: p.x, y: 7, z: p.z, r: 3 }); });
      im.castShadow = true; add(im); }

    // fundo distante: panorama pintado de montanhas, cidade e mata em volta da câmera (js/mundo/parque-fundo.js)
    if (window.ParqueFundo) ParqueFundo.build({ tr, add, LO, MID, rnd });
    // festival nos trechos de hover: portais do dragão, dragões voadores, balões-lanterna e fogos (js/mundo/parque-festa.js)
    if (window.ParqueFesta) { const r = ParqueFesta.build({ tr, add, S, T, N, W, CB, side, rnd, LO, MID, lanternAt, distTrack, wrapI, roadY, glowSpr: ctx.glowSpr }); tr.festa = r; }
    // lanternas de papel (todas em 2 malhas instanciadas): corpo torneado de chōchin com costelas de bambu marcadas (cor por
    // vértice x cor do papel por instância) + ferragens (tampas pretas, alça, cordão e borla dourada)
    if (lanterns.length) {
      const prof = []; for (let k = 0; k <= 14; k++) { const t = k / 14; prof.push(new THREE.Vector2(0.4 + 0.38 * Math.pow(Math.sin(Math.PI * t), 0.8), -0.95 + t * 1.9)); }
      const body = new THREE.LatheGeometry(prof, 16), bp = body.attributes.position, bc = new Float32Array(bp.count * 3);
      for (let v = 0; v < bp.count; v++) { const j = v % prof.length, c = j % 2 ? 0.74 : 1; bc[v * 3] = bc[v * 3 + 1] = bc[v * 3 + 2] = c; }
      body.setAttribute('color', new THREE.BufferAttribute(bc, 3)); M.lanternI.vertexColors = true;
      const hw = mergeColored([{ g: new THREE.CylinderGeometry(0.44, 0.46, 0.2, 12), col: C.ink, m: M4(0, 1.0, 0) }, { g: new THREE.CylinderGeometry(0.46, 0.44, 0.2, 12), col: C.ink, m: M4(0, -1.0, 0) },
        { g: new THREE.TorusGeometry(0.16, 0.04, 4, 10), col: C.ink, m: M4(0, 1.22, 0) }, { g: new THREE.CylinderGeometry(0.03, 0.03, 0.3, 4), col: 0xc0392b, m: M4(0, -1.25, 0) },
        { g: new THREE.SphereGeometry(0.08, 6, 4), col: C.gold, m: M4(0, -1.42, 0) }, { g: new THREE.ConeGeometry(0.13, 0.55, 8), col: C.gold, m: M4(0, -1.72, 0, Math.PI, 0, 0) }]);
      const im = new THREE.InstancedMesh(body, M.lanternI, lanterns.length), ic = new THREE.InstancedMesh(hw, M.vcolI, lanterns.length), d = new THREE.Object3D(), cc = new THREE.Color();
      lanterns.forEach((l, k) => { d.position.set(l.x, l.y, l.z); if (l.q) d.quaternion.copy(l.q); else d.quaternion.identity(); d.scale.setScalar(l.s); d.updateMatrix(); im.setMatrixAt(k, d.matrix); ic.setMatrixAt(k, d.matrix); im.setColorAt(k, cc.set(l.c)); });
      add(im); add(ic); }
    // lanternas de pedra (tōrō), também instanciadas: pedra (cor por vértice) + janelas da caixa de luz (acendem à noite)
    if (stones.length) {
      const hex = (rt, rb, h) => new THREE.CylinderGeometry(rt, rb, h, 6), roof = new THREE.CylinderGeometry(0.14, 1.0, 0.5, 6), rp = roof.attributes.position;
      for (let v = 0; v < rp.count; v++) if (rp.getY(v) < 0) rp.setY(v, rp.getY(v) + 0.08); roof.computeVertexNormals();
      const st = C.stone, st2 = 0xa09684, parts = [{ g: hex(0.72, 0.82, 0.42), col: st2, m: M4(0, 0.21, 0) }, { g: hex(0.5, 0.62, 0.22), col: st, m: M4(0, 0.53, 0) },
        { g: new THREE.CylinderGeometry(0.22, 0.27, 1.45, 10), col: st, m: M4(0, 1.36, 0) }, { g: new THREE.TorusGeometry(0.25, 0.06, 5, 12), col: st2, m: M4(0, 1.36, 0, Math.PI / 2, 0, 0) },
        { g: hex(0.6, 0.42, 0.3), col: st, m: M4(0, 2.22, 0) }, { g: hex(0.46, 0.46, 0.14), col: st2, m: M4(0, 2.43, 0) }, { g: hex(0.46, 0.46, 0.14), col: st2, m: M4(0, 3.13, 0) },
        { g: roof, col: st2, m: M4(0, 3.45, 0) }, { g: hex(0.2, 0.26, 0.14), col: st, m: M4(0, 3.76, 0) },
        { g: new THREE.SphereGeometry(0.2, 10, 8), col: st, m: M4(0, 3.98, 0, 0, 0, 0, 1, 1.1, 1) }, { g: new THREE.ConeGeometry(0.11, 0.26, 8), col: st, m: M4(0, 4.27, 0) }];
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; parts.push({ g: new THREE.ConeGeometry(0.08, 0.32, 5), col: st2, m: M4(Math.sin(a) * 0.98, 3.3, Math.cos(a) * 0.98, Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9) }); }   // pontas do beiral (nos cantos) viradas para cima
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; parts.push({ g: new THREE.BoxGeometry(0.12, 0.56, 0.12), col: st, m: M4(Math.sin(a) * 0.41, 2.78, Math.cos(a) * 0.41, 0, a, 0) }); }   // colunas da caixa de luz
      const sg = mergeColored(parts), lg = hex(0.36, 0.36, 0.56);   // miolo aceso, visto entre as colunas
      const is = new THREE.InstancedMesh(sg, M.vcolI, stones.length), il = new THREE.InstancedMesh(lg, M.lantern, stones.length), d = new THREE.Object3D();
      stones.forEach((o, k) => { d.position.set(o.x, 0, o.z); d.rotation.set(0, o.ry, 0); d.updateMatrix(); is.setMatrixAt(k, d.matrix); d.position.y = 2.78; d.updateMatrix(); il.setMatrixAt(k, d.matrix); });
      is.castShadow = true; add(is); add(il); }

    // obstáculos do chão (postes, barracas, casas, lanternas de pedra...) só seguram quem está perto do chão: a Espiral do
    // Dragão passa por cima do parque. Os pilares-pula-pula usam a altura do próprio asfalto (o.y, tracks.js > obstacleHit)
    tr.obstacles.forEach(o => { if (!o.bumper && o.lowOnly === undefined && o.y === undefined) o.lowOnly = 6; });

    // cenário (scenery.js) não nasce em cima de construções, atalhos e trechos girados
    const zoneNear = (x, z) => !!(WP && WP.zones.some(q => { const b = q.box; return x > b[0] - 30 && x < b[1] + 30 && z > b[2] - 30 && z < b[3] + 30; }) && WP.locate({ x, z }, null) >= 0);
    tr.clearAt = (x, z) => inCutArea(x, z) || !isFree(x, z, 3) || zoneNear(x, z);

    return { terrain: (x, z) => terrain(x, z), waterTest };
  }

  window.ParqueSakura = { build };
})();
