// =====================================================================================
// drift.js — SISTEMA DE DRIFT: derrapagem controlada com turbo em 3 níveis (jogador, bots e karts online)
//
// O drift existe na física, não só na animação: o kart tem dois ângulos, o BICO (k.ang, para onde ele aponta) e o RUMO
// (k.mvAng, para onde ele anda). Fora do drift os dois andam quase juntos. No drift eles se separam: o rumo segue um arco
// controlado pelo direcional e o bico vai para dentro da curva (ângulo de derrapagem), com inércia de giro de verdade.
// O modelo 3D e as colisões usam o bico; o movimento e a câmera usam o rumo, então a derrapagem aparece na tela.
//
// Módulos (cada um cuida só da sua parte; Kart.update chama nesta ordem):
//   Drift.Input  — começa / segura / solta (botão de drift + direcional) e cancelamentos (batida, item, água, respawn)
//   Drift.Grip   — aderência dos pneus: cai aos poucos durante o drift e volta aos poucos depois de soltar
//   Drift.Angle  — ângulo de derrapagem (bico x rumo): o direcional abre ou fecha, com mola (peso e inércia)
//   Drift.Path   — trajetória: arco do drift (raio pelo direcional) e a perda de velocidade
//   Drift.Charge — energia: duração × controle × estabilidade × curva de verdade -> níveis 1, 2 e 3
//   Drift.Boost  — impulso ao soltar: alvo de velocidade e duração por nível, entregue aos poucos (sem tranco)
//   Drift.Fx     — faíscas, chamas e raios nas rodas com a cor da carga, e o estouro do turbo (Kart.driftFx chama)
// Sons e câmera reagem aos eventos 'driftStart', 'driftLevel' e 'miniTurbo' (main.js, audio.js, gamepad.js).
// Ajustes finos em CFG.DRIFT (config.js); os raios do arco em CFG.PHYS.DRIFT_R_*.
// =====================================================================================
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  const D = () => CFG.DRIFT, PH = () => CFG.PHYS;
  const relOf = k => clamp((k.driftSteer || 0) * (k.driftDir || 0), -1, 1);   // direcional no drift: +1 = para dentro, -1 = para fora

  // estado do drift no kart (place / respawn)
  function reset(k) {
    k.drifting = false; k._dOn = false; k.driftDir = 0; k.driftT = 0; k.driftSteer = 0; k.driftCD = 0; k.mtCool = 0;
    k.dGrip = 1; k.slipW = 0; k.dEnergy = 0; k.dLevel = 0; k.dRot = 0; k.dWob = 0; k.dSteerPrev = null; k.mt = null;
  }

  // ---------------- ENTRADA ----------------
  function start(k, dir, steer) {
    const A = D().ANGLE, moto = !!(k.m && k.m.moto);
    k.drifting = true; k._dOn = true; k.driftDir = dir; k.driftSteer = steer; k.driftT = 0;
    k.dEnergy = 0; k.dLevel = 0; k.dRot = 0; k.dWob = 0; k.dSteerPrev = null;
    // salto e transferência de peso: pulinho (a carroceria estica e sobe), "chute" de giro na traseira (o bico vira para
    // dentro com inércia) e o peso jogando para fora da curva (o kart rola para fora; a moto deita para dentro)
    k.hopT = D().HOP; k.squash = -0.14; k.driftBurst = true;
    k.slipW = dir * A.KICK;   // (a mola do drift anterior não conta)
    k.dRollV = (k.dRollV || 0) + dir * (moto ? 2.4 : -1.8);
    k.events('driftStart', k, dir);
  }
  function release(k) {
    const lv = k.dLevel || 0, moto = !!(k.m && k.m.moto);
    k.drifting = false; k._dOn = false; k.driftCD = D().COOLDOWN;
    k.dRollV = (k.dRollV || 0) - (k.driftDir || 0) * (moto ? 1.4 : -1.2);   // soltou: o peso volta para o outro lado
    if (lv > 0 && !k.finished) Boost.fire(k, lv);
    k.dEnergy = 0; k.dLevel = 0;
  }
  // encerrado por fora (batida, item, respawn): sem turbo, a carga se perde
  function cancel(k) { k.drifting = false; k._dOn = false; k.dEnergy = 0; k.dLevel = 0; k.driftCD = Math.max(k.driftCD || 0, D().COOLDOWN); }

  const Input = {
    // o drift só começa com o botão segurado E o direcional para um lado (em reta o botão é ignorado), no chão,
    // com velocidade, fora d'água e depois do intervalo da soltura anterior
    canStart(k, i) {
      const c = D();
      return i.want && Math.abs(i.steer) > c.STEER_MIN && !k.drifting && !k.air && k.speed > c.MIN_SPEED && !i.wet && !(k.driftCD > 0);
    },
    // i = { want (botão de drift valendo), steer (direcional bruto, -1..1, + = esquerda), wet }
    step(k, dt, i) {
      if (k.driftCD > 0) k.driftCD -= dt;
      if (k.mtCool > 0) k.mtCool -= dt;
      if (k._dOn && !k.drifting) cancel(k);
      if (this.canStart(k, i)) start(k, Math.sign(i.steer), i.steer);
      else if (k.drifting && (!i.want || k.speed < D().KEEP_SPEED || i.wet)) release(k);
    }
  };

  // ---------------- ADERÊNCIA ----------------
  const Grip = {
    // k.dGrip: 1 = pneus colados. No drift cai até GRIP_MIN aos poucos; depois de soltar volta aos poucos.
    step(k, dt) {
      const c = D(), g = k.dGrip == null ? 1 : k.dGrip;
      k.dGrip = k.drifting ? g + (c.GRIP_MIN - g) * Math.min(1, c.GRIP_LOSS * dt) : g + (1 - g) * Math.min(1, c.GRIP_BACK * dt);
      if (k.dGrip > 0.999) k.dGrip = 1;
    },
    // 0 = aderência cheia, 1 = o mínimo do drift
    loss(k) { const c = D(); return clamp((1 - (k.dGrip == null ? 1 : k.dGrip)) / (1 - c.GRIP_MIN), 0, 1); },
    // fora do drift o volante gira o bico. Na recuperação (aderência < 1) ele gira o rumo junto: o volante não perde
    // força depois de soltar (antes a "pegada" puxava de volta metade de cada virada e o kart saía reto nos S).
    turn(k, d, surf) { k.ang += d; if ((k.dGrip == null ? 1 : k.dGrip) < 1) k.mvAng += d * Math.min(1, surf); },
    // fora do drift: o rumo segue o bico (aderência normal x piso x recuperação). Logo depois de um drift o bico também
    // volta para o rumo (a traseira "pega" de novo): só a derrapagem que sobrou se desfaz, fechando um pouco a curva, sem estalo.
    align(k, dt, surf) {
      const dA = wrapA(k.ang - k.mvAng), g = k.dGrip == null ? 1 : k.dGrip;
      if (g >= 1 && surf >= 0.99 && Math.abs(dA) <= 0.08) { k.mvAng = k.ang; return; }
      const kv = 9 * surf * surf * g * g, ck = g < 1 ? D().CATCH : 0, t = Math.min(1, kv * (1 + ck) * dt);   // CATCH 1 = meio a meio
      k.mvAng += dA * t / (1 + ck); k.ang -= dA * t * ck / (1 + ck);
    }
  };

  // ---------------- ÂNGULO DE DERRAPAGEM ----------------
  const Angle = {
    // alvo (rad, + = bico à esquerda do rumo): para dentro abre mais, neutro no meio, para fora quase reto.
    // Cresce junto com a perda de aderência (na entrada a traseira solta aos poucos).
    target(k) {
      const A = D().ANGLE, rel = relOf(k);
      const base = rel >= 0 ? A.MID + (A.IN - A.MID) * rel : A.MID + (A.MID - A.OUT) * rel;
      return (k.driftDir || 0) * base * (A.START + (1 - A.START) * Grip.loss(k));
    },
    // mola de giro: o bico persegue o alvo com inércia (passa um pouco do ponto e assenta). b0 = ângulo no começo do
    // quadro, ANTES do rumo girar: o bico gira junto com o rumo e a mola só cuida da diferença (sem ficar para trás na
    // curva). Batidas e empurrões que giraram o kart entram no b0 e a mola desfaz aos poucos.
    step(k, dt, b0) {
      const A = D().ANGLE, tgt = this.target(k); let b = b0 == null ? wrapA(k.ang - k.mvAng) : b0, w = k.slipW || 0;
      const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
      for (let i = 0; i < n; i++) { w += ((tgt - b) * A.K - w * A.DAMP) * h; b += w * h; }
      if (Math.abs(b) > A.MAX) { b = Math.sign(b) * A.MAX; w = 0; }
      k.slipW = w; k.ang = k.mvAng + b;
    },
    // ângulo físico atual (bico x rumo)
    now(k) { return wrapA(k.ang - k.mvAng); }
  };

  // ---------------- TRAJETÓRIA ----------------
  const Path = {
    // direcional no drift: fechar responde normal; abrir (para fora) responde rápido, é a correção do piloto
    steer(k, steer, dt) {
      const P = PH(), opening = (steer - k.driftSteer) * k.driftDir < 0;
      k.driftSteer += (steer - k.driftSteer) * Math.min(1, ((opening ? P.DRIFT_STEER_OUT : P.DRIFT_STEER) || 7) * dt);
    },
    // giro do rumo (rad/s, + = esquerda). Arco: para dentro DRIFT_R_IN, neutro DRIFT_R_MID, para fora DRIFT_R_OUT (a conta
    // para fora é na curvatura: meio direcional abre metade), limitado pelo giro máximo da classe (DRIFT_TURN_MAX).
    // Na entrada passa do giro normal para o arco em ENTRY segundos.
    turn(k, normalTurn) {
      const P = PH(), rel = relOf(k), v = Math.abs(k.speed);
      const Rd = rel >= 0 ? P.DRIFT_R_MID - rel * (P.DRIFT_R_MID - P.DRIFT_R_IN) : 1 / (1 / P.DRIFT_R_MID + rel * (1 / P.DRIFT_R_MID - 1 / P.DRIFT_R_OUT));
      const arc = k.driftDir * Math.min(P.DRIFT_TURN_MAX || 1.5, v / Rd);
      return normalTurn + (arc - normalTurn) * sstep(0, D().ENTRY, k.driftT);
    },
    // atrito da derrapagem: fechando o arco (para dentro) perde menos (drift bem feito é recompensado)
    drag(k, dt) { k.speed -= PH().MAX * D().DRAG * (relOf(k) > 0.3 ? 0.75 : 1) * dt; }
  };

  // ---------------- ENERGIA ----------------
  const Charge = {
    // velocidade de carga: controle (para dentro carrega mais, para fora menos), estabilidade (ziguezague atrasa),
    // curva de verdade (em reta quase nada), velocidade, piso, e mais devagar logo depois de um turbo
    rate(k, o) {
      const c = D().CHARGE, rel = relOf(k);
      const ctrl = rel >= 0 ? 1 + c.IN * rel : 1 + c.OUT * rel;
      const stab = 1 - c.WOB_K * clamp((k.dWob || 0) / c.WOBBLE, 0, 1);
      const curve = 0.1 + 0.9 * (o.corner == null ? 1 : o.corner);
      const spd = clamp(Math.abs(k.speed) / (PH().MAX * 0.5), 0.3, 1);
      return ctrl * stab * curve * spd * (o.off ? 0.3 : 1) * (k.mtCool > 0 ? c.COOL_K : 1) * (k.boostT > 0 ? 0.5 : 1) * (o.grip < 1 ? 1.1 : 1) * (k.hopT > 0 ? 0 : 1);
    },
    step(k, dt, o, w) {
      const ds = k.dSteerPrev == null ? 0 : Math.abs(o.steer - k.dSteerPrev) / Math.max(dt, 1e-3); k.dSteerPrev = o.steer;
      k.dWob = (k.dWob || 0) + (ds - (k.dWob || 0)) * Math.min(1, 5 * dt);
      k.dEnergy = (k.dEnergy || 0) + dt * this.rate(k, o);
      k.dRot = (k.dRot || 0) + Math.abs(w * dt * o.spF);
      const lv = this.level(k);
      if (lv > (k.dLevel || 0)) { k.dLevel = lv; k.events('driftLevel', k, lv); }
    },
    // nível pela energia E pelo giro acumulado (anti-abuso: só curva de verdade vira turbo)
    level(k) {
      const c = D().CHARGE, e = k.dEnergy || 0, r = k.dRot || 0; let l = 0;
      for (let i = 0; i < 3; i++) if (e >= c.LV[i] && r >= c.ROT[i]) l = i + 1;
      return l;
    },
    // barra 0..3 do HUD: cada seção enche de um nível ao seguinte (não passa do nível que o giro já liberou)
    bar(k) {
      const L = D().CHARGE.LV, e = k.dEnergy || 0, lv = k.dLevel || 0;
      if (lv >= 3) return 3;
      const a = lv ? L[lv - 1] : 0; return lv + clamp((e - a) / (L[lv] - a), 0, 0.999);
    },
    // quanto falta para o próximo nível (0..1): a cor das faíscas vai mudando antes do estouro do nível novo
    frac(k) { return (k.dLevel || 0) >= 3 ? 1 : this.bar(k) - (k.dLevel || 0); }
  };

  // ---------------- IMPULSO ----------------
  const Boost = {
    NAMES: ['', 'Mini-Turbo', 'Super Mini-Turbo', 'Ultra Mini-Turbo'],
    // alvo = máxima + SHARE do caminho até o turbo cheio (BOOST_TOP x máxima); bot mais lento ganha na mesma proporção
    fire(k, lv) {
      const B = D().BOOST[lv]; if (!B) return;
      const P = PH(), base = P.MAX * Math.min(1, k.topScale || 1), top = base * (P.BOOST_TOP || 1.5);
      k.mt = { lv, t: 0, dur: B.DUR, ramp: B.RAMP, pull: B.PULL, target: base + (top - base) * B.SHARE };
      k.boostT = Math.max(k.boostT || 0, B.DUR); k.boostTint = lv; k.mtCool = D().CHARGE.COOL; k.mtFx = lv;
      k.events('miniTurbo', k, lv);
    },
    // entrega suave: o empurrão entra em RAMP segundos e puxa a velocidade até o alvo do nível enquanto dura
    step(k, dt) {
      const m = k.mt; if (!m) return;
      m.t += dt; if (m.t >= m.dur || k.finished) { k.mt = null; return; }
      if (k.speed > 0 && k.speed < m.target) k.speed += (m.target - k.speed) * Math.min(1, m.pull * sstep(0, m.ramp, m.t) * dt);
    },
    // só o turbo do drift ativo? (plataforma ou item por cima liberam o teto e a entrada suave)
    alone(k) { const m = k.mt; return !!m && (k.boostT || 0) <= m.dur - m.t + 0.05; },
    // teto da força de turbo comum enquanto só o turbo do drift está ativo
    top(k, def) { return this.alone(k) ? Math.min(def, k.mt.target) : def; },
    // a força de turbo comum também entra aos poucos (RAMP), junto com o puxão do nível: arrancada sem tranco
    ramp(k) { return this.alone(k) ? sstep(0, k.mt.ramp, k.mt.t) : 1; },
    // 0..1: força restante do turbo do drift (efeitos de vento e chama)
    amount(k) { const m = k.mt; return m ? 1 - m.t / m.dur : 0; }
  };

  // um quadro de física do drift (Kart.update chama no lugar do giro normal): mexe no rumo, no bico e na velocidade.
  // o = { steer (direcional já suavizado), turn (giro normal deste quadro), spF (fator da velocidade, -1..1), air,
  //       corner (0..1, quanto a pista curva aqui), grip (aderência do piso), off (fora da pista, sem ser terra batida) }
  function physics(k, dt, o) {
    const b0 = wrapA(k.ang - k.mvAng);
    Path.steer(k, o.steer, dt);
    let w = Path.turn(k, o.turn); if (o.air) w *= 0.35;   // no ar: pouco controle, a carga espera o pouso
    k.mvAng += w * dt * o.spF;
    Angle.step(k, dt, b0);
    k.driftT += dt;
    if (!o.air) { Path.drag(k, dt); Charge.step(k, dt, o, w); }
  }

  // ---------------- EFEITOS VISUAIS ----------------
  // cores por nível: carregando (branco-dourado), Mini-Turbo (azul), Super (laranja), Ultra (roxo)
  const COL = [0xfff2b0, 0x4aa8ff, 0xff8a1a, 0xc65cff], RAY = [0xfff6c0, 0x5ab8ff, 0xff9a3a, 0xd47aff], CORE = [0xffffff, 0x7cc8ff, 0xffb860, 0xe6a6ff];
  const _ca = new THREE.Color(), _cb = new THREE.Color(), _w = new THREE.Vector3();
  const mix = (a, b, t) => _ca.set(a).lerp(_cb.set(b), t).getHex();
  const Fxd = {
    COL, RAY, CORE,
    // cor atual da carga: mistura com a do próximo nível nos últimos 45% do caminho (mudança gradual) — o estouro do
    // nível novo fecha a transição
    color(k, pal) { pal = pal || COL; const lv = Math.min(3, k.dLevel || 0); return lv >= 3 ? pal[3] : mix(pal[lv], pal[lv + 1], sstep(0.55, 1, Charge.frac(k)) * 0.75); },
    // estouro do turbo ao soltar (jogador e bots): raios e faíscas na cor do nível, clarão, onda de choque no Ultra
    release(k, lv, near) {
      const g = k.m.group, R = k.m.rear, wheels = k.m.moto ? [0] : [-1, 1], col = COL[lv], rc = RAY[lv];
      const fx = Math.sin(k.mvAng), fz = Math.cos(k.mvAng);
      k.pitchV -= 2.4 + lv * 0.7;   // o bico empina com o empurrão
      if (!near) return;
      const nR = 10 + lv * 4, L0 = 3.8 + lv * 0.9;
      wheels.forEach(s => { for (let q = 0; q < nR; q++) { const a = q / nR * 6.2832;
          Fx.ray(k, s * R.x, 0.3, R.z, Math.cos(a), Math.sin(a) * 0.6 + 0.4, -0.5 + Math.random() * 0.4, L0 + Math.random() * 3, 0.4 + lv * 0.04, rc, 0.22 + lv * 0.02); }
        Fx.rayCore(k, s * R.x, 0.3, R.z, 5 + lv, 0xffffff, 0.24); });
      wheels.forEach(s => { const w = g.localToWorld(_w.set(s * R.x, 0.3, R.z)), x = w.x, y = w.y, z = w.z;
        Fx.puff('glow', x, y + 0.2, z, -fx * 3, 0.6, -fz * 3, col, 2.8 + lv * 0.6, 0.8, 0.28, 0.95);
        for (let q = 0; q < 8 + lv * 4; q++) { const a = q / (8 + lv * 4) * 6.2832; Fx.spark(x, y, z, Math.cos(a) * 7 - fx * 6, 2 + Math.random() * 4, Math.sin(a) * 7 - fz * 6, q % 3 ? col : 0xffffff, 0.3, 0.45); } });
      // jato de raios para trás (o "rastro" da arrancada), mais comprido a cada nível
      for (let q = 0; q < 4 + lv * 3; q++) Fx.ray(k, (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.8, R.z - 0.3, (Math.random() - 0.5) * 0.25, (Math.random() - 0.3) * 0.2, -1, 5 + lv * 2.2 + Math.random() * 3, 0.26, rc, 0.3);
      if (lv >= 3) { const x = k.pos.x, y = k.pos.y + 0.15, z = k.pos.z;   // Ultra: anel de faíscas rente ao chão + clarão
        Fx.puff('glow', x, y + 0.4, z, 0, 0.2, 0, col, 3, 8.5, 0.32, 0.8);
        for (let q = 0; q < 30; q++) { const a = q / 30 * 6.2832, v = 11 + Math.random() * 3; Fx.spark(x + Math.cos(a) * 0.8, y, z + Math.sin(a) * 0.8, Math.cos(a) * v - fx * 4, 0.8 + Math.random(), Math.sin(a) * v - fz * 4, q % 3 ? col : 0xffffff, 0.3, 0.45, k.pos.y + 0.04); } }
    },
    // durante o drift: estouro de fumaça na entrada, faíscas contínuas (por segundo, não por quadro) que mudam de cor com
    // a carga, explosão de faíscas a cada nível novo, raios de luz e chama colada nas rodas com carga
    step(k, dt, near) {
      if (k.mtFx) { const lv = k.mtFx; k.mtFx = 0; this.release(k, lv, near); }
      if (!k.drifting) { k.lvlPrev = 0; k.sparkAcc = 0; k.driftBurst = false; return; }
      if (!near || k.air) return;
      const g = k.m.group, R = k.m.rear, wheels = k.m.moto ? [0] : [-1, 1];
      const fx = Math.sin(k.mvAng), fz = Math.cos(k.mvAng), lx = Math.cos(k.ang), lz = -Math.sin(k.ang);   // frente do movimento e "esquerda" do kart
      const lv = Math.min(3, k.dLevel || 0), col = this.color(k), out = -k.driftDir, bar = k.remote ? lv : Charge.bar(k);
      // entrada: nuvem de fumaça forte nas rodas de trás
      if (k.driftBurst) { k.driftBurst = false; const dark = 1 - 0.6 * (window.Env ? Env.nightF : 0), tint = _ca.set(0xeef0f4).multiplyScalar(dark).getHex();
        wheels.forEach(s => { const w = g.localToWorld(_w.set(s * R.x, 0.2, R.z)), x = w.x, y = w.y, z = w.z;
          for (let q = 0; q < 3; q++) Fx.puff('smoke', x + (Math.random() - 0.5) * 0.6, y + 0.2, z + (Math.random() - 0.5) * 0.6, lx * out * (2 + q) - fx * 2, 1 + Math.random(), lz * out * (2 + q) - fz * 2, tint, 0.9, 4.2, 0.95, 0.7, 0.9); }); }
      // subiu de nível: explosão de faíscas da cor nova + clarão + estrela de raios
      if (lv > (k.lvlPrev || 0)) { const c = COL[lv], rc = RAY[lv];
        wheels.forEach(s => { const w = g.localToWorld(_w.set(s * R.x, 0.25, R.z)), x = w.x, y = w.y, z = w.z;
          Fx.puff('glow', x, y + 0.2, z, 0, 0.5, 0, c, 2.6 + lv * 0.4, 0.6, 0.22, 0.95);
          for (let q = 0; q < 8 + lv * 3; q++) { const a = Math.random() * 6.2832, v = 4 + Math.random() * 4; Fx.spark(x, y, z, Math.cos(a) * v, 3 + Math.random() * 4, Math.sin(a) * v, q % 4 ? c : 0xffffff, 0.28, 0.4); }
          for (let q = 0; q < 10 + lv * 2; q++) { const a = q / (10 + lv * 2) * 6.2832 + Math.random() * 0.4;
            Fx.ray(k, s * R.x, 0.3, R.z, Math.cos(a) * 0.8 + out * 0.4, Math.sin(a) * 0.5 + 0.55, -0.3 + Math.sin(a * 1.7) * 0.6, 3.6 + lv * 0.5 + Math.random() * 2.5, 0.42, rc, 0.2); }
          Fx.rayCore(k, s * R.x, 0.3, R.z, 4.4 + lv * 0.6, 0xffffff, 0.18); });
        if (!k.remote) k.squash = Math.max(k.squash || 0, 0.04 + lv * 0.02); }   // cada nível "assenta" a carroceria
      k.lvlPrev = lv;
      // faíscas contínuas: jorram para trás e para fora da curva; mais, maiores e mais longas conforme a carga sobe
      k.sparkAcc += dt * (16 + bar * 14);
      let n = 0; while (k.sparkAcc >= 1 && n++ < 6) { k.sparkAcc -= 1;
        wheels.forEach(s => { const w = g.localToWorld(_w.set(s * R.x, 0.18, R.z)), b = 3 + Math.random() * 5, o = 1.5 + Math.random() * 3;
          Fx.spark(w.x, w.y, w.z, -fx * b + lx * out * o, 2 + Math.random() * 3.5, -fz * b + lz * out * o, col, 0.2 + Math.min(0.1, bar * 0.03), 0.32 + bar * 0.06, k.pos.y + 0.04); }); }
      if (k.sparkAcc > 1) k.sparkAcc = 1;
      if (lv <= 0) return;
      // RAIOS DE LUZ: com carga, feixes finos disparam das rodas (para cima, para fora e para trás), com núcleo de luz em
      // estrela colado na roda e brilhos em losango voando. Cada nível: mais raios, mais longos.
      const RC = this.color(k, RAY), CC = this.color(k, CORE);
      k.rayAcc = (k.rayAcc || 0) + dt * (28 + lv * 14);
      while (k.rayAcc >= 1) { k.rayAcc -= 1; wheels.forEach(s => {
        Fx.ray(k, s * R.x, 0.25, R.z, out * (0.2 + Math.random()) + (Math.random() - 0.5) * 0.9, -0.15 + Math.random() * 1.1, -0.2 - Math.random() * 0.9 + (Math.random() - 0.5) * 0.6,
          1.6 + lv * 0.8 + Math.random() * (1 + lv), 0.22 + lv * 0.08, RC, 0.09 + Math.random() * 0.08); }); }
      k.coreCD = (k.coreCD || 0) - dt;
      if (k.coreCD <= 0) { k.coreCD = 0.04; wheels.forEach(s => Fx.rayCore(k, s * R.x, 0.25, R.z, 2 + lv * 0.7, CC, 0.09)); }
      k.glintAcc = (k.glintAcc || 0) + dt * (6 + lv * 12);
      while (k.glintAcc >= 1) { k.glintAcc -= 1; const sw = wheels[Math.floor(Math.random() * wheels.length)], w = g.localToWorld(_w.set(sw * R.x, 0.3, R.z));
        Fx.glint(w.x, w.y, w.z, -fx * (2 + Math.random() * 4) + lx * out * (1 + Math.random() * 4), 1.5 + Math.random() * 3, -fz * (2 + Math.random() * 4) + lz * out * (1 + Math.random() * 4), CC, 0.16 + Math.random() * 0.1, 0.35); }
      // brilho colado nas rodas, pulsando (a "chama" do drift), e o leque de chama colorida para trás e para fora
      k.glowCD -= dt;
      if (k.glowCD <= 0) { k.glowCD = 0.03; const pul = 1 + 0.18 * Math.sin((k.fxT || 0) * (34 + lv * 6));
        wheels.forEach(s => { const w = g.localToWorld(_w.set(s * R.x, 0.22, R.z)); Fx.puff('glow', w.x, w.y, w.z, -fx * 2, 0.3, -fz * 2, col, (1.1 + lv * 0.55) * pul, 0.4, 0.12, 1.0); }); }
      k.fanAcc = (k.fanAcc || 0) + dt * (14 + lv * 10);
      while (k.fanAcc >= 1) { k.fanAcc -= 1; wheels.forEach(s => { const w = g.localToWorld(_w.set(s * R.x, 0.2, R.z)), b = 3 + Math.random() * 3, o = 1 + Math.random() * 2.5;
        Fx.flame(w.x, w.y, w.z, -fx * b + lx * out * o, 0.4 + Math.random() * 0.8, -fz * b + lz * out * o, 0.38 + lv * 0.12, 0.2, lv, true); }); }
    }
  };

  window.Drift = { Input, Grip, Angle, Path, Charge, Boost, Fx: Fxd, physics, reset, cancel, start, release };
})();
