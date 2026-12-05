// =====================================================================================
// sakura.js — CEREJEIRA (sakura) do Parque Sakura e do pódio do festival
//
// Antes a copa era feita de icosaedros deformados com normais "chapadas": cada face aparecia (copa de poliedro).
// Agora a árvore é arredondada e cheia:
//  * tronco curvo que afina e abre em 3 ou 4 galhos (tubos com normais suaves, raiz um pouco mais larga);
//  * copa em "nuvens" de flores: bolhas com relevo de couve-flor (ruído 3D em duas escalas), base achatada e bolhinhas
//    por cima e nas bordas, que quebram a silhueta. Normais suaves e sem costura (os vértices repetidos da esfera somam
//    as normais), então a luz do toon desenha curvas macias em vez de facetas;
//  * cor por vértice: rosa mais fundo embaixo e por dentro, quase branco no topo, manchas de flor; tronco marrom
//    escurecendo na base.
//
// Uso: SakuraTree.geometry(variante, { lite }) -> BufferGeometry indexada (position, normal, color), pronta para
// InstancedMesh com material de cor por vértice. Variantes 0..2 (formas diferentes); lite = menos polígonos.
// Altura total ~11 m, copa com ~12 m de largura (escala 1), igual à cerejeira antiga.
// =====================================================================================
(function () {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  const n3 = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let fx = x - i, fy = y - j, fz = z - k;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz); const L = (a, b, t) => a + (b - a) * t;
    return L(L(L(h3(i, j, k), h3(i + 1, j, k), fx), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), fx), fy),
      L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), fx), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), fx), fy), fz); };
  const sm = (a, b, t) => { t = Math.max(0, Math.min(1, (t - a) / (b - a))); return t * t * (3 - 2 * t); };

  // normais suaves sem costura: vértices no mesmo lugar (costura e polos da esfera, emenda do tubo) somam as normais
  function weld(g) {
    g.computeVertexNormals(); const P = g.attributes.position, Nn = g.attributes.normal, map = new Map();
    for (let i = 0; i < P.count; i++) { const key = Math.round(P.getX(i) * 400) + ',' + Math.round(P.getY(i) * 400) + ',' + Math.round(P.getZ(i) * 400);
      let a = map.get(key); if (!a) map.set(key, a = [0, 0, 0, []]); a[0] += Nn.getX(i); a[1] += Nn.getY(i); a[2] += Nn.getZ(i); a[3].push(i); }
    map.forEach(a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; a[3].forEach(i => Nn.setXYZ(i, a[0] / l, a[1] / l, a[2] / l)); });
    return g;
  }
  // tubo que afina ao longo de uma curva (r(t): raio em 0..1). Sem tampas: a base fica no chão e a ponta dentro da copa
  function tube(pts, rf, rad, seg) {
    const c = new THREE.CatmullRomCurve3(pts), fr = c.computeFrenetFrames(seg, false), pos = [], idx = [], C = rad + 1;
    for (let i = 0; i <= seg; i++) { const t = i / seg, p = c.getPointAt(t), r = rf(t), N = fr.normals[i], B = fr.binormals[i];
      for (let j = 0; j <= rad; j++) { const a = j / rad * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
        pos.push(p.x + r * (cs * N.x + sn * B.x), p.y + r * (cs * N.y + sn * B.y), p.z + r * (cs * N.z + sn * B.z)); } }
    // virado para fora: confere a ordem dos vértices pela direção do 1º anel
    const T0 = fr.tangents[0], N0 = fr.normals[0], B0 = fr.binormals[0], out = new THREE.Vector3().crossVectors(N0, B0).dot(T0) > 0;
    for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * C + j, b = a + C;
      if (out) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    weld(g);
    // conferência: a normal do 1º vértice tem que apontar para fora do eixo (se não, inverte tudo)
    const P = g.attributes.position, Nn = g.attributes.normal, p0 = c.getPointAt(0);
    if ((P.getX(0) - p0.x) * Nn.getX(0) + (P.getY(0) - p0.y) * Nn.getY(0) + (P.getZ(0) - p0.z) * Nn.getZ(0) < 0) {
      const I = g.index.array; for (let k = 0; k < I.length; k += 3) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; } weld(g); }
    return g;
  }
  // bolha de flores: esfera com calombos (couve-flor), base achatada; (cx, cy, cz) só entra no ruído (cada bolha é diferente)
  function blob(r, flat, seed, ws, hs) {
    const g = new THREE.SphereGeometry(1, ws, hs), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const big = n3(x * 1.7 + seed, y * 1.7 - seed * 0.6, z * 1.7 + seed * 1.3), small = n3(x * 3.6 - seed, y * 3.6 + seed, z * 3.6 + 2.7);
      const k = 0.84 + 0.3 * big + 0.12 * small;
      P.setXYZ(i, x * k * r, (y < 0 ? y * flat : y) * k * r, z * k * r); }
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    return weld(g);
  }

  // (sem cache entre pistas: a pista descartada libera as geometrias da GPU e o jogo pode soltar os arrays da RAM)
  function geometry(variant, opts) {
    const lite = !!(opts && opts.lite), v = ((variant | 0) % 3 + 3) % 3;
    let sd = 977 + v * 4111; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const WS = lite ? 9 : 12, HS = lite ? 6 : 9, parts = [];
    // ---------- tronco e galhos ----------
    const la = rnd() * Math.PI * 2, lean = 0.35 + rnd() * 0.4, cl = Math.cos(la), sl = Math.sin(la);
    const top = V3(cl * lean, 3.5 + rnd() * 0.5, sl * lean);
    parts.push({ g: tube([V3(0, -0.2, 0), V3(-cl * lean * 0.25, 1.3, -sl * lean * 0.25), V3(cl * lean * 0.45, 2.5, sl * lean * 0.45), top],
      t => 0.36 + 0.24 * (1 - t) + 0.22 * Math.pow(1 - Math.min(1, t * 5), 2), lite ? 7 : 10, lite ? 5 : 8), wood: true });
    const nL = v === 1 ? 4 : 3, ends = [];
    for (let k = 0; k < nL; k++) { const a = la + 0.9 + k / nL * Math.PI * 2 + (rnd() - 0.5) * 0.7, out = 2.1 + rnd() * 1.0, up = 1.4 + rnd() * 1.6;
      const end = V3(top.x + Math.cos(a) * out, top.y + up, top.z + Math.sin(a) * out);
      const mid = V3(top.x + Math.cos(a) * out * 0.42, top.y + up * 0.62, top.z + Math.sin(a) * out * 0.42);
      parts.push({ g: tube([V3(top.x, top.y - 0.4, top.z), mid, end], t => 0.3 - 0.19 * t, lite ? 5 : 7, lite ? 3 : 5), wood: true });
      ends.push(end); }
    // ---------- copa ----------
    const blobs = [];
    ends.forEach((e, k) => blobs.push({ c: V3(e.x, e.y + 0.6, e.z), r: 2.0 + rnd() * 0.5 }));
    // entre dois galhos, um pouco mais alto: enche a copa e deixa o topo em domo (sem "tampa" chata)
    ends.forEach((e, k) => { const f = ends[(k + 1) % ends.length]; if (rnd() < 0.35) return;
      blobs.push({ c: V3((e.x + f.x) * 0.5 * 0.8 + top.x * 0.2, Math.max(e.y, f.y) + 1.3, (e.z + f.z) * 0.5 * 0.8 + top.z * 0.2), r: 1.8 + rnd() * 0.4 }); });
    blobs.push({ c: V3(top.x * 0.7, top.y + 4.0, top.z * 0.7), r: 2.5 + rnd() * 0.3 });          // miolo alto
    // bolhinhas: por cima e nas bordas das bolhas grandes (silhueta recortada, cara de cacho de flores)
    const big = blobs.slice();
    big.forEach(b => { const n = lite ? 1 : 2; for (let k = 0; k < n; k++) { const a = rnd() * Math.PI * 2, el = 0.15 + rnd() * 0.9, d = b.r * 0.78;
      blobs.push({ c: V3(b.c.x + Math.cos(a) * Math.cos(el) * d, b.c.y + Math.sin(el) * d * 0.8, b.c.z + Math.sin(a) * Math.cos(el) * d), r: b.r * (0.4 + rnd() * 0.14), small: true }); } });
    let ymin = 1e9, ymax = -1e9; blobs.forEach(b => { ymin = Math.min(ymin, b.c.y - b.r * 0.7); ymax = Math.max(ymax, b.c.y + b.r); });
    blobs.forEach((b, k) => { const g = blob(b.r, 0.68, k * 3.7 + v * 11.3, b.small ? Math.max(7, WS - 4) : WS, b.small ? Math.max(5, HS - 3) : HS);
      g.translate(b.c.x, b.c.y, b.c.z); parts.push({ g, crown: true }); });
    // ---------- junta tudo (indexado) com cor por vértice ----------
    let nv = 0, ni = 0; parts.forEach(p => { nv += p.g.attributes.position.count; ni += p.g.index.count; });
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = nv < 65535 ? new Uint16Array(ni) : new Uint32Array(ni);
    const pinkLo = new THREE.Color(0xd9708f), pink = new THREE.Color(0xf0a3ba), pinkHi = new THREE.Color(0xf9cfdc), white = new THREE.Color(0xfff0f4);
    const bark = new THREE.Color(0x5e3c30), barkLo = new THREE.Color(0x3a2620), c = new THREE.Color();
    let o = 0, oi = 0;
    parts.forEach(p => { const P = p.g.attributes.position, Nn = p.g.attributes.normal, I = p.g.index.array, base = o;
      for (let i = 0; i < P.count; i++, o++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z; nor[o * 3] = Nn.getX(i); nor[o * 3 + 1] = Nn.getY(i); nor[o * 3 + 2] = Nn.getZ(i);
        if (p.wood) { c.copy(barkLo).lerp(bark, sm(-0.2, 2.2, y)); const s = 0.9 + 0.2 * n3(x * 2.1, y * 0.7, z * 2.1); c.multiplyScalar(s); }
        else {
          // altura relativa na copa + quanto a normal olha para cima: topo claro, barriga funda; manchas de flor (ruído)
          const hy = sm(ymin, ymax, y), upN = Nn.getY(i) * 0.5 + 0.5, blot = n3(x * 0.9 + 3.1, y * 0.9, z * 0.9 - 1.7), fleck = n3(x * 4.2, y * 4.2, z * 4.2);
          c.copy(pinkLo).lerp(pink, sm(0.0, 0.55, hy * 0.6 + upN * 0.5)).lerp(pinkHi, sm(0.5, 1.0, hy * 0.55 + upN * 0.55) * 0.7);
          c.lerp(white, sm(0.66, 0.92, blot) * 0.22 + sm(0.8, 0.96, fleck) * 0.2);
          if (blot < 0.3) c.lerp(pinkLo, (0.3 - blot) * 0.8);
        }
        col[o * 3] = c.r; col[o * 3 + 1] = c.g; col[o * 3 + 2] = c.b; }
      for (let k = 0; k < I.length; k++) idx[oi++] = I[k] + base;
      p.g.dispose(); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    g.userData.tris = ni / 3;
    return g;
  }

  window.SakuraTree = { geometry };
})();
