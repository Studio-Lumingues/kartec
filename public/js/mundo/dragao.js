// =====================================================================================
// dragao.js — dragão chinês de festival (balão/lanterna em forma de serpente) que voa ondulando
//
// Usado no Parque Sakura (voando em volta dos trechos de hover e enrolado no Túnel do Dragão) e no pódio do parque.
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
  const _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _up = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion();

  // gomo do corpo: esfera alongada com degradê de cor do dorso para a barriga (cores nos vértices)
  function bodyGeo(top, belly) {
    const g = new THREE.SphereGeometry(1, 12, 8); g.scale(1, 0.92, 1.45);
    const p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(top), b = new THREE.Color(belly), t = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const k = Math.max(0, Math.min(1, (p.getY(i) + 0.15) / 0.8)); t.copy(b).lerp(a, k); c[i * 3] = t.r; c[i * 3 + 1] = t.g; c[i * 3 + 2] = t.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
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
    [-1, 1].forEach(s => {
      add(sph, mats.eye, s * 0.78, 0.62, 1.05, 0, 0, 0, 0.36);                               // olhos (brilham)
      add(sph, mats.pupil, s * 0.92, 0.66, 1.26, 0, 0, 0, 0.14);
      add(cyl, mats.fin, s * 0.7, 1.0, 1.0, 0.3, 0, s * 0.35, 0.22, 0.8, 0.22);              // sobrancelha
      const h = add(cone, mats.fin, s * 0.62, 1.05, -0.4, -1.05, 0, -s * 0.25, 0.26, 2.6, 0.26);   // chifres para trás
      const h2 = add(cone, mats.fin, s * 0.7, 1.55, -1.2, -0.3, 0, -s * 0.5, 0.15, 0.8, 0.15); h2.userData.k = h;   // galho do chifre
      // bigodes: tubos que saem do focinho, vão para os lados e caem
      const crv = new THREE.CatmullRomCurve3([V(s * 0.5, 0.05, 2.55), V(s * 1.6, 0.25, 2.4), V(s * 2.6, -0.3, 1.6), V(s * 3.1, -1.2, 0.6)]);
      const w = new THREE.Mesh(new THREE.TubeGeometry(crv, 12, 0.07, 5), mats.fin); g.add(w);
    });
    for (let k = 0; k < 7; k++) { const a = (k / 6 - 0.5) * 2.6;                            // juba
      add(cone, mats.mane, Math.sin(a) * 1.0, 0.4 + Math.cos(a) * 0.6, -0.9, -1.9 + Math.cos(a) * 0.3, 0, -a * 0.9, 0.34, 2.2, 0.34); }
    for (let k = -1; k <= 1; k++) add(cone, mats.beard, k * 0.35, -1.2, 1.0, Math.PI - 0.4, 0, k * 0.25, 0.16, 1.2, 0.16);   // barba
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
    const body = new THREE.InstancedMesh(bodyGeo(o.top, o.belly), mats.body, K);
    const finG = new THREE.ConeGeometry(0.55, 1.5, 4).translate(0, 0.75, 0); finG.rotateX(-0.5);   // barbatana das costas, inclinada para trás
    const fins = new THREE.InstancedMesh(finG, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: o.emissive, emissiveIntensity: o.glow }), K);
    fins.material.userData.unique = true; mats.finI = fins.material;
    const fc = new THREE.Color(); for (let k = 0; k < K; k++) fins.setColorAt(k, fc.set(k % 3 === 2 ? o.mane : o.fin)); fins.instanceColor.needsUpdate = true;
    // patinhas (4) com garras
    const legG = new THREE.CylinderGeometry(0.28, 0.2, 1.6, 6).translate(0, -0.8, 0);
    const legs = new THREE.InstancedMesh(legG, mats.fin, 4), LEG = [0.16, 0.2, 0.5, 0.54];
    [body, fins, legs].forEach(m => { m.frustumCulled = false; m.castShadow = o.shadow; group.add(m); });
    const head = makeHead(o, mats); group.add(head);
    head.traverse(m => { if (m.isMesh) m.castShadow = o.shadow; });
    if (window.GEO && GEO.mergeByMaterial) GEO.mergeByMaterial(head);   // ~45 peças -> uma malha por material (poucas chamadas de desenho)
    // rabo: leque de cones
    const tail = new THREE.Group(); group.add(tail);
    for (let k = -2; k <= 2; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.4, 3.2, 5).translate(0, 1.6, 0), k % 2 ? mats.mane : mats.fin); c.rotation.set(-Math.PI / 2 - 0.25, 0, k * 0.32); c.scale.setScalar(o.r / 3); tail.add(c); }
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
          const li = LEG.findIndex(v => Math.abs(v - s) < 0.5 / K); if (li >= 0) {
            _up.set((li % 2 ? 1 : -1) * r * 0.7, -r * 0.5, 0).applyQuaternion(_q).add(a);
            _m.compose(_up, _q, _s.set(r * 0.45, r * 0.55, r * 0.45)); legs.setMatrixAt(li, _m); }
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
      setGlow(v) { [mats.body, mats.top, mats.belly, mats.fin, mats.mane, mats.beard, mats.finI].forEach(m => m.emissiveIntensity = v); }
    };
    return D;
  }
  window.Dragao = { create };
})();
