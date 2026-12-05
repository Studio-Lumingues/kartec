// =====================================================================================
// parque-fundo.js — FUNDO DISTANTE do Parque Sakura: um panorama pintado (como um PNG recortado) em volta da câmera
//
// Antes, depois das árvores e casas do parque, a grama seguia vazia até sumir na névoa. Agora três faixas pintadas em
// canvas (com fundo transparente) ficam em volta da câmera, logo antes do fim da névoa, e mostram vida lá longe:
//  * MONTANHAS: duas cordilheiras azuladas com neve nos picos e um vulcão grande de cume nevado;
//  * CIDADE: colinas com bairros de casas de telhado curvo, prédios, pagodes, um castelo, uma torre treliçada, uma
//    roda-gigante e bosques. À noite as janelas, as lanternas e as luzes da torre e da roda acendem (textura de luzes);
//  * MATA: a faixa mais perto, cerejeiras e pinheiros em fila com telhados de templo aparecendo entre as copas.
// Cada faixa é um cilindro aberto centrado na câmera (fica sempre "no infinito", como o céu). A cor é misturada com a cor
// da névoa do momento (mais névoa na faixa mais longe e no pé de cada faixa), então o fundo acompanha o dia, o pôr do sol e
// a noite do festival. Não escreve profundidade e não é tocado pelo toon, pelo contorno nem pela sombra.
//   ParqueFundo.build({ tr, add, LO, MID, rnd })   (chamado no fim do parque.js)
// =====================================================================================
(function () {
  // número aleatório com semente (o fundo sai sempre igual)
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // ruído 1D suave que fecha a volta (período P): n(x) com x em [0, P)
  function noise1(seed, P) { const r = rng(seed), v = []; for (let i = 0; i < P; i++) v.push(r());
    return x => { const i = Math.floor(x), f = x - i, a = v[((i % P) + P) % P], b = v[(((i + 1) % P) + P) % P], u = f * f * (3 - 2 * f); return a + (b - a) * u; }; }
  const fbm = (n, x, oct) => { let s = 0, a = 0.5, f = 1, t = 0; for (let k = 0; k < oct; k++) { s += a * n(x * f); t += a; a *= 0.5; f *= 2; } return s / t; };
  const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // ---------- MONTANHAS ----------
  function paintMountains(W, H) {
    const c = cvs(W, H), g = c.getContext('2d'), P = 32, nA = noise1(11, P), nB = noise1(23, P), nS = noise1(5, P * 4);
    const yOf = h => H * (1 - h);
    // cordilheira: perfil h(u) em fração da altura; neve acima de snow (borda de baixo recortada)
    const ridge = (hf, top, bot, snow) => {
      const gr = g.createLinearGradient(0, yOf(0.75), 0, H); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 2) g.lineTo(x, yOf(hf(x / W))); g.lineTo(W, H); g.closePath(); g.fill();
      if (snow) { g.fillStyle = '#f3f1fa'; g.beginPath(); let on = false;
        for (let x = 0; x <= W; x += 2) { const u = x / W, h = hf(u), lim = snow + 0.05 * (nS(u * P * 4) - 0.5);
          if (h > lim) { if (!on) { g.moveTo(x, yOf(lim)); on = true; } g.lineTo(x, yOf(h)); }
          else if (on) { g.lineTo(x, yOf(lim)); g.closePath(); on = false; } }
        if (on) { g.lineTo(W, yOf(snow)); g.closePath(); } g.fill();
        // sombra azulada do lado de lá dos picos (a luz vem da esquerda)
        g.fillStyle = 'rgba(120,130,175,0.35)'; g.beginPath(); on = false;
        for (let x = 2; x <= W; x += 2) { const u = x / W, h = hf(u), d = h - hf((x - 6) / W), lim = snow + 0.05 * (nS(u * P * 4) - 0.5);
          if (h > lim && d < 0) { if (!on) { g.moveTo(x, yOf(lim)); on = true; } g.lineTo(x, yOf(h)); } else if (on) { g.lineTo(x, yOf(lim)); g.closePath(); on = false; } }
        if (on) g.closePath(); g.fill(); }
    };
    const back = u => 0.2 + 0.5 * Math.pow(fbm(nA, u * P, 5), 1.7) + 0.12 * Math.pow(Math.abs(Math.sin(u * Math.PI * 7)), 6);
    ridge(back, '#a7b0d4', '#b9c0dc', 0.5);
    // vulcão (um só, bem alto): encostas côncavas, cratera achatada e manto de neve com a borda de baixo em dentes
    const v0 = 0.31, vw = 0.075, vp = 0.94, volc = u => { let d = Math.abs(u - v0); d = Math.min(d, 1 - d); return d < vw ? Math.min(vp * 0.975, vp * Math.pow(1 - d / vw, 1.7)) : 0; };
    ridge(u => Math.max(0.02, volc(u)), '#9aa5cd', '#aeb7d8', 0.6);
    const front = u => 0.08 + 0.3 * Math.pow(fbm(nB, u * P + 7, 4), 1.4);
    ridge(front, '#8b97c0', '#a2acd0', 0);
    return c;
  }

  // ---------- CIDADE NAS COLINAS ----------
  function paintCity(W, H, LT) {
    const c = cvs(W, H), g = c.getContext('2d'), lc = LT ? cvs(W / 2, H / 2) : null, lg = lc && lc.getContext('2d'), r = rng(77);
    const P = 24, nH = noise1(31, P), yOf = h => H * (1 - h);
    const hill = u => 0.16 + 0.16 * fbm(nH, u * P, 4);
    const lamp = (x, y, s, col) => { if (!lg) return; lg.fillStyle = col || '#ffc46a'; lg.fillRect(x / 2 - s / 4, y / 2 - s / 4, Math.max(1, s / 2), Math.max(1, s / 2)); };
    // colinas (verde acinzentado, mais escuro embaixo)
    { const gr = g.createLinearGradient(0, yOf(0.34), 0, H); gr.addColorStop(0, '#7f9a72'); gr.addColorStop(1, '#5e7a58'); g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 3) g.lineTo(x, yOf(hill(x / W))); g.lineTo(W, H); g.closePath(); g.fill(); }
    // bosques: cerejeira = bola rosa; pinheiro = triângulo verde-escuro
    const puff = (x, y, rr, col, dark) => { g.fillStyle = dark; g.beginPath(); g.arc(x + rr * 0.15, y + rr * 0.12, rr, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, rr * 0.92, 0, 7); g.fill(); };
    const pine = (x, y, h) => { g.fillStyle = '#3e6450'; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + h * 0.32, y); g.lineTo(x - h * 0.32, y); g.closePath(); g.fill(); };
    const grove = (x0, x1, st) => { for (let x = x0; x < x1; x += (st || 3) + r() * (st || 3) * 1.6) { const y = yOf(hill(x / W)) + 2;
      if (r() < 0.55) puff(x, y - 4 - r() * 3, 4 + r() * 4, r() < 0.5 ? '#eab0c2' : '#e39ab1', '#c97c96'); else pine(x, y + 1, 9 + r() * 9); } };
    // telhado curvo japonês (beirais virados para cima) por cima de um retângulo
    const roof = (x, y, w, h, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x - w * 0.62, y + h * 0.15); g.quadraticCurveTo(x - w * 0.4, y + h * 0.35, x - w * 0.32, y - h * 0.55);
      g.lineTo(x + w * 0.32, y - h * 0.55); g.quadraticCurveTo(x + w * 0.4, y + h * 0.35, x + w * 0.62, y + h * 0.15); g.closePath(); g.fill(); };
    const house = (x, base, w, h, wall, rc) => { g.fillStyle = wall; g.fillRect(x - w / 2, base - h, w, h); roof(x, base - h, w, Math.max(4, w * 0.32), rc);
      for (let k = 0; k < Math.floor(w / 5); k++) if (r() < 0.6) { const wx = x - w / 2 + 2 + k * 5 + r(), wy = base - h * (0.35 + r() * 0.4); g.fillStyle = 'rgba(70,60,80,.35)'; g.fillRect(wx, wy, 2, 2); if (r() < 0.75) lamp(wx + 1, wy + 1, 2.4); } };
    const tower = (x, base, w, h) => { const gr = g.createLinearGradient(0, base - h, 0, base); gr.addColorStop(0, '#e3d6c6'); gr.addColorStop(1, '#bfae9e'); g.fillStyle = gr; g.fillRect(x - w / 2, base - h, w, h);
      if (r() < 0.6) roof(x, base - h, w * 1.1, 5, '#46445a'); else { g.fillStyle = '#5a5668'; g.fillRect(x - w / 2 - 1, base - h - 3, w + 2, 3); }
      for (let yy = base - h + 6; yy < base - 4; yy += 5) for (let xx = x - w / 2 + 2; xx < x + w / 2 - 2; xx += 4) { g.fillStyle = 'rgba(90,86,110,.45)'; g.fillRect(xx, yy, 2, 2); if (r() < 0.55) lamp(xx + 1, yy + 1, 2.4, r() < 0.2 ? '#ffe7b0' : '#ffc46a'); }
      if (r() < 0.5) lamp(x, base - h - 4, 3.5, '#ff5a4a'); };
    const pagoda = (x, base, s) => { let y = base, w = 15 * s; g.fillStyle = '#b6463b'; g.fillRect(x - w * 0.32, y - 6 * s, w * 0.64, 6 * s);
      for (let k = 0; k < 5; k++) { const bh = 5.5 * s; g.fillStyle = k % 2 ? '#e9dfcf' : '#b6463b'; g.fillRect(x - w * 0.3, y - bh, w * 0.6, bh); roof(x, y - bh, w, 5 * s, '#3c3a4c'); lamp(x - w * 0.42, y - bh + 1, 2.6); lamp(x + w * 0.42, y - bh + 1, 2.6); y -= bh + 3 * s; w *= 0.84; }
      g.fillStyle = '#c99a3c'; g.fillRect(x - 0.8 * s, y - 12 * s, 1.6 * s, 12 * s); };
    const castle = (x, base) => { g.fillStyle = '#9a948a'; g.beginPath(); g.moveTo(x - 46, base); g.lineTo(x - 36, base - 18); g.lineTo(x + 36, base - 18); g.lineTo(x + 46, base); g.closePath(); g.fill();   // muralha de pedra
      let y = base - 18, w = 60; for (let k = 0; k < 4; k++) { const bh = k ? 10 : 13; g.fillStyle = '#f1ece2'; g.fillRect(x - w * 0.36, y - bh, w * 0.72, bh);
        for (let q = -2; q <= 2; q++) { g.fillStyle = 'rgba(60,60,70,.4)'; g.fillRect(x + q * w * 0.12 - 1, y - bh * 0.6, 2, 3); lamp(x + q * w * 0.12, y - bh * 0.5, 2.6); }
        roof(x, y - bh, w, 8, '#4d6a68'); g.fillStyle = '#d8b04a'; g.fillRect(x - w * 0.3, y - bh - 4.6, w * 0.6, 1.2); y -= bh + 5; w *= 0.78; }
      g.fillStyle = '#d8b04a'; g.fillRect(x - 6, y - 3, 3, 3); g.fillRect(x + 3, y - 3, 3, 3); };
    const lattice = (x, base, h) => { g.strokeStyle = '#d0453a'; g.lineWidth = 2; const tw = h * 0.16;
      g.beginPath(); g.moveTo(x - tw, base); g.lineTo(x - 1, base - h); g.moveTo(x + tw, base); g.lineTo(x + 1, base - h); g.stroke();
      g.lineWidth = 1; for (let k = 1; k < 12; k++) { const t = k / 12, yy = base - h * t, ww = tw * (1 - t) + 1; g.strokeStyle = k % 2 ? '#f2eee8' : '#d0453a'; g.beginPath(); g.moveTo(x - ww, yy); g.lineTo(x + ww, yy - h / 12); g.moveTo(x + ww, yy); g.lineTo(x - ww, yy - h / 12); g.stroke(); }
      g.fillStyle = '#d0453a'; g.fillRect(x - tw * 0.55, base - h * 0.45, tw * 1.1, 3); g.fillRect(x - tw * 0.32, base - h * 0.72, tw * 0.64, 3);
      for (let k = 0; k < 7; k++) lamp(x, base - h * (0.2 + k * 0.12), 3, k % 2 ? '#ff6a50' : '#ffd890'); lamp(x, base - h - 2, 4.5, '#ff4a3a'); };
    const wheel = (x, base, R) => { const cy = base - R - 6; g.strokeStyle = '#efe6e0'; g.lineWidth = 1.6; g.beginPath(); g.arc(x, cy, R, 0, 7); g.stroke();
      g.lineWidth = 0.8; for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; g.beginPath(); g.moveTo(x, cy); g.lineTo(x + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke();
        g.fillStyle = ['#e2492f', '#f2a23a', '#f0a7bd', '#5aa7a0'][k % 4]; g.fillRect(x + Math.cos(a) * R - 1.5, cy + Math.sin(a) * R, 3, 3); lamp(x + Math.cos(a) * R, cy + Math.sin(a) * R, 3, k % 2 ? '#ff8ab0' : '#ffd070'); }
      g.lineWidth = 2; g.strokeStyle = '#e8ded6'; g.beginPath(); g.moveTo(x - R * 0.5, base); g.lineTo(x, cy); g.lineTo(x + R * 0.5, base); g.stroke(); };
    const torii = (x, base, s) => { g.fillStyle = '#c8392e'; g.fillRect(x - 6 * s, base - 11 * s, 1.6 * s, 11 * s); g.fillRect(x + 4.4 * s, base - 11 * s, 1.6 * s, 11 * s);
      g.fillRect(x - 7 * s, base - 8.5 * s, 14 * s, 1.2 * s); g.fillStyle = '#2b2327'; g.fillRect(x - 8.5 * s, base - 12.4 * s, 17 * s, 1.6 * s); };
    // bairros espalhados na volta toda, com bosques entre eles; marcos (uma vez cada) em pontos fixos
    const marks = [[0.12, x => castle(x, yOf(hill(x / W)) + 3)], [0.47, x => pagoda(x, yOf(hill(x / W)) + 2, 1.15)], [0.64, x => lattice(x, yOf(hill(x / W)) + 2, H * 0.5)],
      [0.83, x => pagoda(x, yOf(hill(x / W)) + 2, 0.95)], [0.905, x => wheel(x, yOf(hill(x / W)) + 2, 26)], [0.25, x => torii(x, yOf(hill(x / W)) + 1, 1.2)], [0.71, x => torii(x, yOf(hill(x / W)) + 1, 1)]];
    let x = 0; while (x < W) { const len = 120 + r() * 260, gap = 40 + r() * 120;
      grove(x, x + gap);
      for (let xx = x + gap; xx < x + gap + len; xx += 7 + r() * 9) { const base = yOf(hill(xx / W)) + 3, u = r();
        if (u < 0.06) tower(xx, base, 9 + r() * 7, 30 + r() * 40);
        else house(xx, base, 9 + r() * 12, 7 + r() * 12, r() < 0.7 ? '#e2d7c4' : '#cdbfae', r() < 0.6 ? '#46445a' : '#5b4a44'); }
      x += gap + len; }
    marks.forEach(([u, f]) => f(u * W));
    grove(0, W, 16);   // algumas árvores na frente dos bairros (a cidade não fica "colada" na linha das colinas)
    return { c, lc };
  }

  // ---------- MATA DA FRENTE ----------
  function paintForest(W, H, LT) {
    const c = cvs(W, H), g = c.getContext('2d'), lc = LT ? cvs(W / 2, H / 2) : null, lg = lc && lc.getContext('2d'), r = rng(303), P = 40, n = noise1(91, P), yOf = h => H * (1 - h);
    const top = u => 0.4 + 0.28 * fbm(n, u * P, 3);
    // massa da mata (para não ficar buraco entre as copas)
    g.fillStyle = '#4f7354'; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 4) g.lineTo(x, yOf(top(x / W) - 0.12)); g.lineTo(W, H); g.closePath(); g.fill();
    // telhados de templo aparecendo entre as copas
    for (let k = 0; k < 22; k++) { const x = r() * W, y = yOf(top(x / W) - 0.05), w = 22 + r() * 26;
      g.fillStyle = '#3d3b4d'; g.beginPath(); g.moveTo(x - w * 0.6, y + 6); g.quadraticCurveTo(x - w * 0.42, y + 2, x - w * 0.3, y - 9); g.lineTo(x + w * 0.3, y - 9); g.quadraticCurveTo(x + w * 0.42, y + 2, x + w * 0.6, y + 6); g.closePath(); g.fill();
      g.fillStyle = '#c8a24a'; g.fillRect(x - w * 0.28, y - 10, w * 0.56, 1.5); if (lg) { lg.fillStyle = '#ffb860'; lg.fillRect((x - w * 0.4) / 2, (y + 7) / 2, 1, 1); lg.fillRect((x + w * 0.4) / 2, (y + 7) / 2, 1, 1); } }
    // copas: pinheiros escuros atrás, cerejeiras na frente (bolas com sombra embaixo e luz em cima)
    for (let x = 0; x < W; x += 4 + r() * 6) { const y = yOf(top(x / W)), h = 18 + r() * 20; g.fillStyle = r() < 0.5 ? '#3a5f48' : '#456b50';
      g.beginPath(); g.moveTo(x, y - h * 0.55); g.lineTo(x + h * 0.3, y + h * 0.45); g.lineTo(x - h * 0.3, y + h * 0.45); g.closePath(); g.fill(); }
    for (let x = 0; x < W; x += 5 + r() * 8) { const y = yOf(top(x / W) - 0.06) + r() * 6, rr = 8 + r() * 9, pink = r() < 0.72;
      const base = pink ? (r() < 0.5 ? '#eaa9bd' : '#e295ad') : '#6f9a5a', dark = pink ? '#c47892' : '#4f7a45', hi = pink ? '#f8d3de' : '#8fb874';
      g.fillStyle = dark; g.beginPath(); g.arc(x + 1.5, y + 2.5, rr, 0, 7); g.fill(); g.fillStyle = base; g.beginPath(); g.arc(x, y, rr * 0.93, 0, 7); g.fill();
      g.fillStyle = hi; g.beginPath(); g.arc(x - rr * 0.3, y - rr * 0.35, rr * 0.38, 0, 7); g.fill();
      if (lg && r() < 0.08) { lg.fillStyle = '#ffb35a'; lg.fillRect(x / 2, (y + rr) / 2, 1, 1); } }
    // pé da faixa (sombra da mata)
    const gr = g.createLinearGradient(0, yOf(0.3), 0, H); gr.addColorStop(0, 'rgba(60,90,64,0)'); gr.addColorStop(1, 'rgba(60,90,64,1)'); g.fillStyle = gr; g.fillRect(0, yOf(0.3), W, H);
    return { c, lc };
  }

  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const FS = `uniform sampler2D map; uniform sampler2D lmap; uniform vec3 uFog; uniform vec3 uTint; uniform float uHaze; uniform float uFoot; uniform float uNight; uniform float uHasL;
    varying vec2 vUv;
    void main(){ vec4 t = texture2D(map, vUv); if (t.a < 0.03) discard;
      float h = uHaze + (1.0 - uHaze) * uFoot * (1.0 - smoothstep(0.0, 0.4, vUv.y));   // pé de cada faixa mais enevoado: emenda no chão da névoa
      vec3 c = mix(t.rgb * uTint, uFog, h);
      if (uHasL > 0.5) c += texture2D(lmap, vUv).rgb * uNight * (1.0 - 0.5 * h) * 1.5;
      gl_FragColor = vec4(c, t.a); }`;

  function build(ctx) {
    const { tr, add, LO, MID } = ctx;
    const tex = (c, aniso) => { const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = aniso ? ((window.TX && TX.aniso) || 4) : 1; return t; };
    // pinta sempre em 4096 x 256 (os tamanhos dos desenhos são em pixels dessa grade); no gráfico baixo reduz pela metade
    const half = c => { if (!LO || !c) return c; const h = cvs(c.width / 2, c.height / 2); h.getContext('2d').drawImage(c, 0, 0, h.width, h.height); return h; };
    const WB = 4096, HB = 256, city = paintCity(WB, HB, true), forest = paintForest(WB, HB, !LO), mts = half(paintMountains(WB, HB));
    city.c = half(city.c); city.lc = half(city.lc); forest.c = half(forest.c); forest.lc = half(forest.lc);
    // [canvas, canvas de luzes, raio (fração do fim da névoa), altura (m, a ~1300 m), névoa própria, névoa no pé]. As alturas
    // são exageradas de propósito (uma casa de verdade a 1,3 km teria 1 ou 2 pixels): é um cenário pintado, para ser visto
    const L = [[mts, null, 0.985, 400, 0.5, 0.5], [city.c, city.lc, 0.95, 210, 0.3, 0.6], [forest.c, forest.lc, 0.915, 72, 0.18, 0.65]];
    const layers = L.map(([c, lc, rk, Hm, haze, foot], k) => {
      const U = { map: { value: tex(c, true) }, lmap: { value: lc ? tex(lc, false) : null }, uFog: { value: new THREE.Color() }, uTint: { value: new THREE.Color(1, 1, 1) },
        uHaze: { value: haze }, uFoot: { value: foot }, uNight: { value: 0 }, uHasL: { value: lc ? 1 : 0 } };
      const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide });
      m.userData.unique = true; m.userData.noToon = true;
      // cilindro de raio 1 e altura 1 (escala a cada quadro); a costura da textura fica virada para um lado diferente em cada faixa
      const g = new THREE.CylinderGeometry(1, 1, 1, LO ? 48 : 96, 1, true); g.translate(0, 0.5, 0);
      const mesh = new THREE.Mesh(g, m); mesh.rotation.y = k * 2.1; mesh.frustumCulled = false; mesh.renderOrder = -1 + k * 0.01;
      mesh.userData.dynamic = true; mesh.userData.noOutline = true; mesh.castShadow = mesh.receiveShadow = false;
      add(mesh); return { mesh, U, rk, Hm };
    });
    const day = new THREE.Color(1, 0.97, 0.95), dusk = new THREE.Color(1, 0.86, 0.8), nite = new THREE.Color(0.42, 0.4, 0.62), tint = new THREE.Color();
    tr.animated.push(() => {
      const cam = window.Fx && Fx.cam, E = window.Env; if (!cam || !E || !E.scene || !E.scene.fog) return;
      const far = E.fogFar || 1400, nf = E.nightF || 0, sunE = E.SUNDIR ? E.SUNDIR.y : 0.5;
      tint.copy(dusk).lerp(day, Math.max(0, Math.min(1, sunE / 0.4))).lerp(nite, nf);
      layers.forEach(o => { const R = Math.min(far * o.rk, cam.far * 0.92);
        o.mesh.position.set(cam.position.x, -o.Hm * 0.05, cam.position.z); o.mesh.scale.set(R, o.Hm * R / 1300, R);   // altura acompanha o raio: o ângulo na tela não muda
        o.U.uFog.value.copy(E.scene.fog.color); o.U.uTint.value.copy(tint); o.U.uNight.value = nf; });
    });
    console.info('[fundo] panorama do parque: montanhas, cidade e mata (' + (LO ? WB / 2 : WB) + ' px)');
    return { layers };
  }
  window.ParqueFundo = { build };
})();
