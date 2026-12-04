// =====================================================================================
// fogos.js — fogos de artifício (um único THREE.Points com todas as fagulhas)
//
//   const F = Fogos.create(scene, { max: 2400 })
//   F.shell(x, y, z, { h: 90, type: 'sakura', colors: [0xff8fb8, 0xffffff] })   rojão sobe de (x,y,z) e estoura a ~h m
//   F.burst(x, y, z, type, colors, scale)                                        estouro direto, sem rojão
//   F.step(dt, camPos)                                                           física + som (o estouro soa conforme a distância)
//
// Tipos de estouro: 'peony' (bola), 'chrys' (crisântemo: fagulhas com rastro), 'willow' (salgueiro dourado que cai devagar),
// 'ring' (anel), 'sakura' (flor de cerejeira de 5 pétalas), 'crackle' (chuva de estalinhos brancos), 'kamuro' (coroa dourada).
// Mistura ADITIVA: a "transparência" de cada fagulha é só a cor indo para o preto (o PointsMaterial não tem alfa por ponto),
// e fagulha morta = cor preta (não aparece). Nada é alocado por quadro.
// =====================================================================================
(function () {
  const TAU = Math.PI * 2;
  const PAL = {
    sakura: [0xff8fb8, 0xffc6dc, 0xffffff], gold: [0xffc040, 0xffe08a], red: [0xff3a2a, 0xffb040], jade: [0x4affb0, 0xffffff],
    violet: [0xb070ff, 0xff8fe0], sky: [0x60d8ff, 0xffffff], mix: [0xff3a2a, 0xffc040, 0x60d8ff, 0xff8fb8, 0x7aff6a, 0xb070ff]
  };
  const sfx = (fn, ...a) => { try { const S = window.UI && UI.Sfx; if (S && S[fn]) S[fn](...a); } catch (e) { } };

  function create(scene, opt) {
    opt = Object.assign({ max: 2400, size: 2.6, sound: true, far: 900 }, opt || {});
    const M = opt.max;
    const pos = new Float32Array(M * 3), col = new Float32Array(M * 3);
    const vel = new Float32Array(M * 3), base = new Float32Array(M * 3), life = new Float32Array(M), L0 = new Float32Array(M);
    const kind = new Uint8Array(M), drag = new Float32Array(M), grav = new Float32Array(M), trailT = new Float32Array(M), tw = new Float32Array(M);
    const fuse = [];   // rojões: { i, h, type, colors, scale }
    for (let i = 0; i < M; i++) pos[i * 3 + 1] = -9999;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({ size: opt.size, map: window.Fx && Fx.glowTex ? Fx.glowTex() : null, vertexColors: true, sizeAttenuation: true,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    mat.userData.unique = true;
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 3; pts.userData.dynamic = true; pts.userData.noToon = true; pts.userData.noOutline = true; scene.add(pts);
    let head = 0, alive = 0;
    const c = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();
    // pega uma fagulha livre (circular: se acabar, reaproveita a mais antiga)
    function take() { for (let n = 0; n < M; n++) { const i = head; head = (head + 1) % M; if (life[i] <= 0) return i; } const i = head; head = (head + 1) % M; return i; }
    function spawn(x, y, z, vx, vy, vz, color, l, k, dr, g) {
      const i = take(); pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
      c.set(color); base[i * 3] = c.r; base[i * 3 + 1] = c.g; base[i * 3 + 2] = c.b; life[i] = L0[i] = l; kind[i] = k; drag[i] = dr; grav[i] = g; trailT[i] = 0; tw[i] = Math.random() * 10; return i;
    }
    const pick = cs => cs[(Math.random() * cs.length) | 0];
    // direção aleatória na esfera
    const rndDir = v => { const u = Math.random() * 2 - 1, a = Math.random() * TAU, s = Math.sqrt(1 - u * u); return v.set(Math.cos(a) * s, u, Math.sin(a) * s); };

    // clarão colorido: cada estouro perto da câmera soma um pouco da sua cor aqui (F.flash.col * F.flash.k); quem usa
    // (Env, pódio) pinta a luz ambiente com isso -> a cena pisca na cor dos fogos sem criar luzes novas
    const flash = { col: new THREE.Color(0, 0, 0), k: 0 }, _fc = new THREE.Color();
    function burst(x, y, z, type, colors, scale) {
      const cs = colors || PAL.mix, S = scale || 1, Q = opt.max < 1200 ? 0.5 : 1;
      { const cam = opt.cam || (window.Fx && Fx.cam), d = cam ? Math.hypot(x - cam.position.x, y - cam.position.y, z - cam.position.z) : 300, w = Math.max(0, 1 - d / (opt.flashR || 650)) * Math.min(1.4, S);
        if (w > 0) { _fc.set(type === 'willow' || type === 'kamuro' ? 0xffb050 : type === 'crackle' ? 0xffffff : cs[0]); flash.col.lerp(_fc, Math.min(1, w / (flash.k + w + 1e-3))); flash.k = Math.min(1.2, flash.k + 0.45 * w); } }
      const star = (vx, vy, vz, colr, l, k, dr, g) => spawn(x, y, z, vx * S, vy * S, vz * S, colr, l, k, dr, g);
      // brilho do estouro (uma fagulha grande e curta no centro)
      spawn(x, y, z, 0, 0, 0, 0xfff4e0, 0.18, 5, 0, 0);
      if (type === 'sakura') {
        // flor de 5 pétalas num plano quase de frente para a câmera (opt.cam) + miolo dourado
        const cam = opt.cam || (window.Fx && Fx.cam); _n.set(0, 0, 1); if (cam) _n.set(cam.position.x - x, 0, cam.position.z - z).normalize();
        _a.set(-_n.z, 0, _n.x); _b.set(0, 1, 0); const rot = Math.random() * TAU, n = (90 * Q) | 0;
        for (let k = 0; k < n; k++) { const a = k / n * TAU, r = Math.pow(Math.abs(Math.cos(2.5 * (a + rot))), 0.6) * (0.85 + Math.random() * 0.15);
          const v = 22 * r, cx = Math.cos(a) * v, cy = Math.sin(a) * v;
          star(_a.x * cx + _b.x * cy + _n.x * (Math.random() - 0.5) * 3, _a.y * cx + _b.y * cy, _a.z * cx + _b.z * cy + _n.z * (Math.random() - 0.5) * 3, r > 0.7 ? cs[0] : pick(cs), 1.9 + Math.random() * 0.4, 1, 1.5, 4); }
        for (let k = 0; k < 24 * Q; k++) { rndDir(_a).multiplyScalar(4 + Math.random() * 2); star(_a.x, _a.y, _a.z, 0xffd070, 1.4, 1, 1.5, 4); }
      } else if (type === 'ring') {
        rndDir(_n); _a.set(_n.y, -_n.x, 0); if (_a.lengthSq() < 0.01) _a.set(1, 0, 0); _a.normalize(); _b.crossVectors(_n, _a);
        const n = (70 * Q) | 0, cl = pick(cs);
        for (let k = 0; k < n; k++) { const a = k / n * TAU, v = 21; star((_a.x * Math.cos(a) + _b.x * Math.sin(a)) * v, (_a.y * Math.cos(a) + _b.y * Math.sin(a)) * v, (_a.z * Math.cos(a) + _b.z * Math.sin(a)) * v, cl, 1.8, 1, 1.4, 4); }
        for (let k = 0; k < 30 * Q; k++) { rndDir(_a).multiplyScalar(7); star(_a.x, _a.y, _a.z, pick(cs), 1.3, 3, 1.6, 5); }
      } else if (type === 'willow' || type === 'kamuro') {
        const n = ((type === 'kamuro' ? 80 : 70) * Q) | 0;
        for (let k = 0; k < n; k++) { rndDir(_a).multiplyScalar(type === 'kamuro' ? 20 : 16 + Math.random() * 3); star(_a.x, _a.y + 3, _a.z, type === 'kamuro' ? 0xffcf6a : 0xffb84a, 3.4 + Math.random() * 0.8, 2, 2.2, 3.2); }
      } else if (type === 'crackle') {
        for (let k = 0; k < 120 * Q; k++) { rndDir(_a).multiplyScalar(6 + Math.random() * 16); star(_a.x, _a.y, _a.z, 0xffffff, 0.8 + Math.random() * 1.0, 3, 1.8, 6); }
      } else {   // 'peony' / 'chrys'
        const n = (110 * Q) | 0, ch = type === 'chrys', c1 = pick(cs), c2 = pick(cs);
        for (let k = 0; k < n; k++) { rndDir(_a).multiplyScalar(19 + Math.random() * 4); star(_a.x, _a.y, _a.z, k % 3 ? c1 : c2, 1.7 + Math.random() * 0.5, ch ? 2 : 1, 1.3, 5); }
      }
    }
    // rojão: uma fagulha que sobe deixando rastro e estoura no topo
    function shell(x, y, z, o) {
      o = o || {}; const h = o.h || 80, vy = Math.sqrt(2 * 9 * h) * 1.15;
      const i = spawn(x, y, z, (Math.random() - 0.5) * 3, vy, (Math.random() - 0.5) * 3, 0xffd9a0, 6, 4, 0.15, 9);
      fuse.push({ i, type: o.type || pick(['peony', 'chrys', 'sakura', 'ring', 'willow', 'kamuro', 'crackle']), colors: o.colors || PAL[pick(['sakura', 'gold', 'red', 'jade', 'violet', 'sky', 'mix'])], scale: o.scale || 1 });
      if (opt.sound && o.sound !== false) launchSnd.push({ x, y, z });
    }
    const launchSnd = [], boomSnd = [];
    function snd(list, camPos, fn) {
      while (list.length) { const p = list.pop(); if (!camPos) continue; const d = Math.hypot(p.x - camPos.x, p.y - camPos.y, p.z - camPos.z); if (d > opt.far) continue; fn(Math.max(0.02, 1 - d / opt.far)); }
    }

    const F = {
      points: pts, PAL, burst, shell, flash,
      get alive() { return alive; },
      clear() { for (let i = 0; i < M; i++) { life[i] = 0; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; pos[i * 3 + 1] = -9999; } fuse.length = 0; geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true; },
      step(dt, camPos) {
        dt = Math.min(dt, 0.05); flash.k *= Math.exp(-3.2 * dt);
        // rojões: estoura quando para de subir
        for (let k = fuse.length - 1; k >= 0; k--) { const f = fuse[k], i = f.i;
          if (life[i] <= 0 || kind[i] !== 4) { fuse.splice(k, 1); continue; }
          if (vel[i * 3 + 1] < 4) { life[i] = 0; burst(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], f.type, f.colors, f.scale); fuse.splice(k, 1);
            if (opt.sound) boomSnd.push({ x: pos[i * 3], y: pos[i * 3 + 1], z: pos[i * 3 + 2] }); } }
        alive = 0;
        for (let i = 0; i < M; i++) {
          if (life[i] <= 0) { if (col[i * 3] || col[i * 3 + 1] || col[i * 3 + 2]) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; pos[i * 3 + 1] = -9999; } continue; }
          alive++; life[i] -= dt; const j = i * 3, k = kind[i];
          const dd = Math.max(0, 1 - drag[i] * dt); vel[j] *= dd; vel[j + 1] = vel[j + 1] * dd - grav[i] * dt; vel[j + 2] *= dd;
          pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
          const t = Math.max(0, life[i] / L0[i]);   // 1 -> 0
          let b;
          if (k === 4) b = 1;                                                          // rojão subindo
          else if (k === 5) b = t * 3;                                                 // clarão do estouro
          else if (k === 6) b = t * 0.5;                                               // rastro
          else if (k === 3) b = (Math.sin((tw[i] += dt * 40)) > 0.2 ? 1 : 0.1) * Math.min(1, t * 2);   // estalinho piscando
          else b = t > 0.85 ? 1.6 - (t - 0.85) * 4 : Math.pow(t / 0.85, 0.7) * (t < 0.25 && k === 1 ? (Math.sin((tw[i] += dt * 30)) > 0 ? 1 : 0.35) : 1);
          // logo depois do estouro a fagulha nasce quase branca e vai ganhando a cor
          const wht = k <= 2 ? Math.max(0, (t - 0.8) * 3) : 0;
          col[j] = (base[j] + (1 - base[j]) * wht) * b; col[j + 1] = (base[j + 1] + (1 - base[j + 1]) * wht) * b; col[j + 2] = (base[j + 2] + (1 - base[j + 2]) * wht) * b;
          // rastro: rojão, crisântemo e salgueiro soltam fagulhas paradas que somem rápido
          if ((k === 4 || k === 2) && (trailT[i] -= dt) <= 0) { trailT[i] = k === 4 ? 0.025 : 0.06;
            const ti = spawn(pos[j], pos[j + 1], pos[j + 2], vel[j] * 0.05, vel[j + 1] * 0.05 - 0.5, vel[j + 2] * 0.05, k === 4 ? 0xffb060 : 0, k === 4 ? 0.45 : 0.9, 6, 2, 1.2);
            if (k === 2) { base[ti * 3] = base[j] * 0.9; base[ti * 3 + 1] = base[j + 1] * 0.7; base[ti * 3 + 2] = base[j + 2] * 0.5; } }
          if (life[i] <= 0) { col[j] = col[j + 1] = col[j + 2] = 0; pos[j + 1] = -9999; }
        }
        geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
        snd(launchSnd, camPos, v => sfx('tone', 500, 1400, 0.35, 'sine', 0.025 * v));
        snd(boomSnd, camPos, v => sfx('noise', 0.5, 2000, 200, 0.03 + 0.12 * v));
      },
      dispose() { scene.remove(pts); geo.dispose(); mat.dispose(); }
    };
    return F;
  }
  window.Fogos = { create, PAL };
})();
