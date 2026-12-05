// =====================================================================================
// dragao.js — dragão chinês de festival (balão/lanterna em forma de serpente) que voa ondulando
//
// Usado no Parque Sakura (voando em volta da curva compensada e enrolado na Torre do Dragão, no meio da Espiral do Dragão)
// e no pódio do parque.
// O corpo é uma fila de gomos (InstancedMesh) que seguem um CAMINHO dado por quem usa: a cada quadro, pose(path, t)
// pede a posição de cada gomo (s = 0 na cabeça ... 1 na ponta do rabo) e orienta cada gomo para o seguinte, então
// qualquer trajetória (círculo no céu, hélice em volta de um tubo) vira um dragão serpenteando.
//
//   const d = Dragao.create({ segs: 40, len: 150, r: 3.2, top: 0xd8261c, belly: 0xffc84a, fin: 0xffc21a })
//   scene.add(d.group); d.pose((s, t, out, up) => { out.set(...); up && up.set(0, 1, 0); }, t)
//   d.mats = materiais com brilho próprio (à noite o dragão acende como uma lanterna de papel)
// Nada é alocado em pose(): vetores e matrizes são reaproveitados.
// =====================================================================================
(function () {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _up = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _ax = new THREE.Vector3();
  const M4 = (x, y, z, rx, ry, rz, sx, sy, sz) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), V(sx || 1, sy || sx || 1, sz || sx || 1));
  // junta peças (geometria + matriz + cor) numa geometria só, com cor por vértice
  function merge(parts) {
    let n = 0; const gs = parts.map(q => { const g = (q.g.index ? q.g.toNonIndexed() : q.g.clone()).applyMatrix4(q.m); n += g.attributes.position.count; return g; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color(); let o = 0;
    gs.forEach((g, k) => { c.set(parts[k].col); const P = g.attributes.position, Nn = g.attributes.normal;
      for (let i = 0; i < P.count; i++, o++) { pos.set([P.getX(i), P.getY(i), P.getZ(i)], o * 3); nor.set([Nn.getX(i), Nn.getY(i), Nn.getZ(i)], o * 3); col.set([c.r, c.g, c.b], o * 3); } g.dispose(); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere(); return g;
  }

  // gomo do corpo: esfera alongada com degradê do dorso para a barriga, placas na barriga, filete dourado entre as duas
  // e um anel mais escuro nas pontas (cada gomo fica marcado, como as escamas grandes de um dragão de festival)
  function bodyGeo(top, belly, fin) {
    const g = new THREE.SphereGeometry(1, 16, 12); g.scale(1, 0.92, 1.45);
    const p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(top), b = new THREE.Color(belly), f = new THREE.Color(fin), t = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i) / 1.45, k = Math.max(0, Math.min(1, (y + 0.15) / 0.8));
      t.copy(b).lerp(a, k);
      if (k > 0.12 && k < 0.3) t.lerp(f, 0.75);                                                   // filete dourado na lateral
      let sh = 1 - 0.28 * Math.pow(Math.abs(z), 6);                                                // anel escuro na emenda dos gomos
      if (k <= 0.12) sh *= 0.84 + 0.16 * Math.abs(Math.cos(z * 4.2));                               // placas da barriga
      else if (k >= 0.3) sh *= 0.9 + 0.1 * Math.cos(Math.atan2(p.getX(i), y) * 9) * Math.cos(z * 7);   // escamas do dorso
      c[i * 3] = t.r * sh; c[i * 3 + 1] = t.g * sh; c[i * 3 + 2] = t.b * sh; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
  }
  // pata: coxa, antebraço, tufo de chama no cotovelo e pé com 3 garras (cor por vértice)
  function legGeo(top, fin, mane) {
    const cyl = new THREE.CylinderGeometry(1, 0.8, 1, 8), cone = new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), sph = new THREE.SphereGeometry(1, 8, 6);
    const parts = [
      { g: cyl, col: top, m: M4(0, -0.42, -0.16, 0.38, 0, 0, 0.3, 0.95, 0.3) },                        // coxa (para trás)
      { g: sph, col: top, m: M4(0, -0.86, -0.32, 0, 0, 0, 0.27) },                                     // cotovelo
      { g: cyl, col: fin, m: M4(0, -1.2, -0.12, -0.55, 0, 0, 0.22, 0.85, 0.22) },                      // antebraço (para a frente)
      { g: cone, col: mane, m: M4(0, -0.88, -0.45, -2.3, 0, 0, 0.16, 0.8, 0.07) },                     // tufo de chama atrás do cotovelo
      { g: sph, col: fin, m: M4(0, -1.55, 0.1, 0, 0, 0, 0.28, 0.18, 0.34) }];                          // pé
    for (let k = -1; k <= 1; k++) parts.push({ g: cone, col: 0xfff4dc, m: M4(k * 0.16, -1.6, 0.32, 1.25, k * 0.35, 0, 0.07, 0.36, 0.07) });   // garras
    return merge(parts);
  }

  // cabeça (olhando para +z, topo para +y): crânio, focinho, mandíbula aberta, chifres, bigodes, juba e barba
  function makeHead(o, mats) {
    const g = new THREE.Group();
    const add = (geo, m, x, y, z, rx, ry, rz, sx, sy, sz) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx || 0, ry || 0, rz || 0); me.scale.set(sx || 1, sy || sx || 1, sz || sx || 1); g.add(me); return me; };
    const sph = new THREE.SphereGeometry(1, 12, 9), cone = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0), cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
    add(sph, mats.top, 0, 0.1, 0, 0, 0, 0, 1.45, 1.2, 1.55);                               // crânio
    add(cyl, mats.top, 0, -0.05, 1.75, Math.PI / 2, 0, 0, 0.95, 2.1, 0.78);                   // focinho
    add(sph, mats.fin, 0, 0.12, 2.85, 0, 0, 0, 0.55, 0.42, 0.42);                            // nariz dourado
    [-1, 1].forEach(s => add(sph, mats.fin, s * 0.36, 0.38, 2.7, 0, 0, 0, 0.2));            // narinas
    add(cyl, mats.belly, 0, -0.95, 1.55, Math.PI / 2 + 0.38, 0, 0, 0.82, 2.0, 0.28);          // mandíbula (boca aberta)
    for (let k = -2; k <= 2; k++) add(cone, mats.tooth, k * 0.28, -0.5, 2.35 - Math.abs(k) * 0.12, Math.PI, 0, 0, 0.09, 0.32, 0.09);   // dentes de cima
    add(cyl, mats.tongue, 0, -0.72, 2.2, Math.PI / 2 + 0.2, 0, 0, 0.2, 1.4, 0.08);           // língua
    for (let k = -1; k <= 1; k += 2) add(cone, mats.tooth, k * 0.42, -0.45, 2.2, Math.PI, 0, 0, 0.12, 0.55, 0.12);   // presas
    for (let k = -1.5; k <= 1.5; k++) add(cone, mats.tooth, k * 0.24, -0.9, 2.15 - Math.abs(k) * 0.12, 0.35, 0, 0, 0.07, 0.26, 0.07);   // dentes de baixo
    add(sph, mats.fin, 0, 0.62, 1.95, 0, 0, 0, 0.32, 0.16, 0.7);                              // crista do focinho
    add(sph, mats.fin, 0, 1.05, 0.55, 0, 0, 0, 0.3, 0.22, 0.3); add(sph, mats.eye, 0, 1.12, 0.62, 0, 0, 0, 0.15);   // joia da testa
    [-1, 1].forEach(s => {
      add(sph, mats.beard, s * 0.76, 0.62, 1.02, 0, 0, 0, 0.42);                             // branco do olho
      add(sph, mats.eye, s * 0.84, 0.64, 1.12, 0, 0, 0, 0.32);                               // olhos (brilham)
      add(sph, mats.pupil, s * 0.95, 0.67, 1.3, 0, 0, 0, 0.14, 0.2, 0.14);
      add(cyl, mats.fin, s * 0.72, 1.0, 1.0, 0.3, 0, s * 0.35, 0.24, 0.85, 0.24);            // sobrancelha
      [0, 1, 2].forEach(j => add(cone, mats.fin, s * (0.8 + j * 0.12), 1.05 + j * 0.05, 0.75 - j * 0.32, -1.3, 0, -s * (0.5 + j * 0.15), 0.09, 0.55, 0.09));   // espinhos da sobrancelha
      add(cone, mats.top, s * 1.05, 0.75, 0.1, -1.6, 0, -s * 0.9, 0.2, 0.75, 0.1);            // orelha
      // chifre curvo de cervo: base inclinada para trás, ponta virando para cima e dois galhos
      const h = add(cyl, mats.fin, s * 0.6, 1.25, -0.55, -1.05, 0, -s * 0.22, 0.2, 1.3, 0.2);
      add(cone, mats.fin, s * 0.76, 1.75, -1.15, -0.55, 0, -s * 0.3, 0.17, 1.6, 0.17).userData.k = h;
      add(cone, mats.fin, s * 0.72, 1.55, -0.85, 0.2, 0, -s * 0.7, 0.11, 0.8, 0.11);
      add(cone, mats.fin, s * 0.85, 2.15, -1.55, -0.1, 0, -s * 0.8, 0.09, 0.6, 0.09);
      // franjas da bochecha (leque de espinhos atrás da mandíbula)
      for (let j = 0; j < 4; j++) add(cone, j % 2 ? mats.fin : mats.mane, s * 1.0, -0.35 - j * 0.12, -0.2 - j * 0.1, -1.9 - j * 0.25, 0, -s * (1.0 + j * 0.15), 0.14, 1.2 - j * 0.15, 0.06);
      // bigodes: tubos que saem do focinho, vão para os lados e caem ondulando
      const crv = new THREE.CatmullRomCurve3([V(s * 0.5, 0.05, 2.6), V(s * 1.5, 0.35, 2.5), V(s * 2.5, -0.1, 1.8), V(s * 3.2, -0.9, 1.0), V(s * 3.5, -1.8, 0.1), V(s * 3.3, -2.5, -0.6)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(crv, 18, 0.07, 5), mats.fin));
      const crv2 = new THREE.CatmullRomCurve3([V(s * 0.45, -1.0, 1.9), V(s * 0.9, -1.6, 1.6), V(s * 1.2, -2.2, 1.0), V(s * 1.0, -2.7, 0.5)]);   // barbilhão da mandíbula
      g.add(new THREE.Mesh(new THREE.TubeGeometry(crv2, 10, 0.05, 4), mats.beard));
    });
    for (let k = 0; k < 9; k++) { const a = (k / 8 - 0.5) * 2.9;                             // juba (2 camadas)
      add(cone, mats.mane, Math.sin(a) * 1.05, 0.35 + Math.cos(a) * 0.65, -0.9, -1.9 + Math.cos(a) * 0.3, 0, -a * 0.9, 0.34, 2.4, 0.2);
      if (k % 2) add(cone, mats.fin, Math.sin(a) * 0.9, 0.45 + Math.cos(a) * 0.55, -0.6, -1.75 + Math.cos(a) * 0.3, 0, -a * 0.8, 0.22, 1.5, 0.12); }
    for (let k = -1; k <= 1; k++) add(cone, mats.beard, k * 0.35, -1.2, 1.0, Math.PI - 0.4, 0, k * 0.25, 0.16, 1.2 + (k ? 0 : 0.5), 0.16);   // barba
    g.scale.setScalar(o.r / 1.1);
    return g;
  }

  function create(o) {
    o = Object.assign({ segs: 36, len: 140, r: 3, top: 0xd8261c, belly: 0xffc84a, fin: 0xffc21a, mane: 0x2fae7a, emissive: 0xff5a1e, glow: 0.2, pearl: true, shadow: false }, o || {});
    const lam = (color, ex) => new THREE.MeshLambertMaterial(Object.assign({ color, emissive: o.emissive, emissiveIntensity: o.glow }, ex || {}));
    const mats = {
      body: lam(0xffffff, { vertexColors: true }), top: lam(o.top), belly: lam(o.belly), fin: lam(o.fin), mane: lam(o.mane), beard: lam(0xfff4dc),
      tooth: new THREE.MeshBasicMaterial({ color: 0xfffaf0 }), tongue: new THREE.MeshBasicMaterial({ color: 0xc81e3a }),
      eye: new THREE.MeshBasicMaterial({ color: 0xfff09a }), pupil: new THREE.MeshBasicMaterial({ color: 0x1a0a00 })
    };
    Object.values(mats).forEach(m => { m.userData.unique = true; });
    const group = new THREE.Group(); group.userData.dynamic = true; group.userData.noOutline = true;
    const K = o.segs;
    const body = new THREE.InstancedMesh(bodyGeo(o.top, o.belly, o.fin), mats.body, K);
    const finG = new THREE.ConeGeometry(0.55, 1.5, 4).translate(0, 0.75, 0); finG.scale(0.4, 1, 1); finG.rotateX(-0.5);   // barbatana das costas (lâmina), inclinada para trás
    const fins = new THREE.InstancedMesh(finG, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: o.emissive, emissiveIntensity: o.glow }), K);
    fins.material.userData.unique = true; mats.finI = fins.material;
    const fc = new THREE.Color(); for (let k = 0; k < K; k++) fins.setColorAt(k, fc.set(k % 3 === 2 ? o.mane : o.fin)); fins.instanceColor.needsUpdate = true;
    // patinhas (4) com garras: coxa, antebraço, tufo de chama e pé de 3 garras; remam devagar
    mats.leg = lam(0xffffff, { vertexColors: true }); mats.leg.userData.unique = true;
    const legs = new THREE.InstancedMesh(legGeo(o.top, o.fin, o.mane), mats.leg, 4), LEG = [0.16, 0.2, 0.5, 0.54];
    [body, fins, legs].forEach(m => { m.frustumCulled = false; m.castShadow = o.shadow; group.add(m); });
    const head = makeHead(o, mats); group.add(head);
    head.traverse(m => { if (m.isMesh) m.castShadow = o.shadow; });
    if (window.GEO && GEO.mergeByMaterial) GEO.mergeByMaterial(head);   // ~45 peças -> uma malha por material (poucas chamadas de desenho)
    // rabo: leque de lâminas em forma de chama (as do meio mais compridas, pontas curvando para cima)
    const tail = new THREE.Group(); group.add(tail);
    const blade = new THREE.ConeGeometry(0.42, 1, 5).translate(0, 0.5, 0); blade.scale(1, 1, 0.35);
    for (let k = -3; k <= 3; k++) { const L = 3.6 - Math.abs(k) * 0.55, c = new THREE.Mesh(blade, k % 2 ? mats.mane : mats.fin);
      c.rotation.set(-Math.PI / 2 - 0.2 - Math.abs(k) * 0.06, 0, k * 0.26); c.scale.set(o.r / 3, L * o.r / 3, o.r / 3); tail.add(c); }
    { const c = new THREE.Mesh(blade, mats.top); c.rotation.set(-Math.PI / 2 + 0.35, 0, 0); c.scale.set(o.r / 4, 2.2 * o.r / 3, o.r / 4); tail.add(c); }
    if (window.GEO && GEO.mergeByMaterial) GEO.mergeByMaterial(tail);
    // pérola em chamas na frente da boca (o dragão "persegue a pérola")
    let pearl = null, pearlGlow = null;
    if (o.pearl) { pearl = new THREE.Mesh(new THREE.SphereGeometry(o.r * 0.55, 14, 10), new THREE.MeshBasicMaterial({ color: 0xfff3d6 })); group.add(pearl);
      if (window.Fx && Fx.glowTex) { pearlGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: Fx.glowTex(), color: 0xffc070, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.7, fog: false })); pearlGlow.scale.setScalar(o.r * 4.5); group.add(pearlGlow); } }

    const P = []; for (let k = 0; k <= K + 1; k++) P.push(V(0, 0, 0));
    const U = []; for (let k = 0; k <= K + 1; k++) U.push(V(0, 1, 0));
    const rad = s => o.r * (s < 0.08 ? 0.82 + s * 2.2 : 1 - 0.78 * Math.pow((s - 0.08) / 0.92, 1.4));   // grosso perto da cabeça, afina no rabo
    const D = {
      group, mats, head, K, len: o.len, P,
      // path(s, t, out, up): s = 0 (cabeça) ... 1 (rabo); up (opcional) = "cima" do dragão naquele ponto
      pose(path, t) {
        for (let k = 0; k <= K + 1; k++) { U[k].set(0, 1, 0); path(Math.min(1.02, k / K), t, P[k], U[k]); }
        for (let k = 0; k < K; k++) {
          const s = k / K, r = rad(s), a = P[k], fw = _f.copy(k ? P[k - 1] : P[0]).sub(P[k + 1]);
          if (fw.lengthSq() < 1e-6) fw.set(0, 0, 1);
          _m.lookAt(_s.set(0, 0, 0), fw.negate(), U[k]); _q.setFromRotationMatrix(_m);
          _m.compose(a, _q, _s.set(r, r, r * 1.08)); body.setMatrixAt(k, _m);
          // barbatana no dorso (gomos pares maiores)
          _up.set(0, r * 0.82, 0).applyQuaternion(_q).add(a);
          _m.compose(_up, _q, _s.set(r * 0.55, r * (k % 2 ? 0.7 : 1.05), r * 0.55)); fins.setMatrixAt(k, _m);
          const li = LEG.findIndex(v => Math.abs(v - s) < 0.5 / K); if (li >= 0) { const sd = li % 2 ? 1 : -1;
            _up.set(sd * r * 0.7, -r * 0.5, 0).applyQuaternion(_q).add(a);
            // abre um pouco para o lado e rema (cada pata num tempo)
            _q2.copy(_q).multiply(_q3.setFromAxisAngle(_ax.set(0, 0, 1), -sd * 0.45)).multiply(_q3.setFromAxisAngle(_ax.set(1, 0, 0), Math.sin(t * 2.6 + li * 1.7) * 0.45));
            _m.compose(_up, _q2, _s.set(r * 0.55, r * 0.6, r * 0.55)); legs.setMatrixAt(li, _m); }
        }
        body.instanceMatrix.needsUpdate = fins.instanceMatrix.needsUpdate = legs.instanceMatrix.needsUpdate = true;
        // cabeça: na frente do 1º gomo, olhando para onde o corpo vai, balançando
        _f.copy(P[0]).sub(P[2]); if (_f.lengthSq() < 1e-6) _f.set(0, 0, 1);
        head.position.copy(P[0]).addScaledVector(_f.normalize(), o.r * 0.9);
        _m.lookAt(_s.set(0, 0, 0), _up.copy(_f).negate(), U[0]); head.quaternion.setFromRotationMatrix(_m);
        head.rotateX(Math.sin(t * 2.1) * 0.12); head.rotateY(Math.sin(t * 1.3) * 0.15);
        if (pearl) { pearl.position.copy(head.position).addScaledVector(_f, o.r * 4.2); pearl.position.y += Math.sin(t * 3) * o.r * 0.3;
          if (pearlGlow) { pearlGlow.position.copy(pearl.position); pearlGlow.material.opacity = 0.55 + 0.25 * Math.sin(t * 7); } }
        _f.copy(P[K - 1]).sub(P[K + 1]); if (_f.lengthSq() < 1e-6) _f.set(0, 0, 1);
        tail.position.copy(P[K]); _m.lookAt(_s.set(0, 0, 0), _f.negate(), U[K]); tail.quaternion.setFromRotationMatrix(_m); tail.rotateZ(Math.sin(t * 2.5) * 0.3);
      },
      // brilho próprio (0..1): 0 = de dia, 1 = noite (lanterna acesa por dentro)
      setGlow(v) { [mats.body, mats.top, mats.belly, mats.fin, mats.mane, mats.beard, mats.finI, mats.leg].forEach(m => m.emissiveIntensity = v); }
    };
    return D;
  }
  window.Dragao = { create };
})();
