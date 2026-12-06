// =====================================================================================
// main.js — inicialização do Three.js, ambiente (céu, ciclo dia/noite, sombras, lens flare),
// câmeras, gerenciador de estados e laço principal.
// Fluxo: boot (carrega o piloto) -> intro (abertura + logo) -> menu <-> garagem
//        menu -> modal "Preparar corrida" -> largada -> corrida -> chegada -> (rodada da Copa) -> pódio
// =====================================================================================
(function () {
  const $ = id => document.getElementById(id);
  const sm = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

  // ---------------- renderizador e câmera ----------------
  // sem MSAA na tela quando o pós-efeito está ligado: a cena é desenhada numa textura e o FXAA faz o antisserrilhado;
  // o MSAA da tela só recebia o quadro final e gastava ~4x a memória da tela à toa (dezenas a centenas de MB em telas grandes)
  const renderer = new THREE.WebGLRenderer({ antialias: (CFG.GFX || {}).POSTFX === false, powerPreference: 'high-performance' });
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;   // PCF simples: bem mais leve que o Soft
  document.body.prepend(renderer.domElement);
  // névoa esférica: usa a distância real até a câmera (e não só a profundidade da tela), então virar a câmera não
  // revela nem esconde nada nas laterais — o "muro" de névoa fica sempre à mesma distância, como no Minecraft
  THREE.ShaderChunk.fog_vertex = THREE.ShaderChunk.fog_vertex.replace('fogDepth = - mvPosition.z;', 'fogDepth = length( mvPosition.xyz );');
  // sombras: na borda da área coberta pelo mapa de sombra elas desaparecem num degradê, em vez de surgir/cortar de repente
  (function () { const C = THREE.ShaderChunk, k = 'shadowmap_pars_fragment', src = C[k] || '', i = src.indexOf('float getShadow('), j = src.indexOf('return shadow;', i);
    if (i >= 0 && j > i) C[k] = src.slice(0, j) + 'vec2 shE = abs( shadowCoord.xy * 2.0 - 1.0 ); shadow = mix( shadow, 1.0, smoothstep( 0.62, 0.97, max( shE.x, shE.y ) ) );\n\t\t' + src.slice(j); })();
  // memória de vídeo esgotada: o navegador derruba o contexto WebGL. Em vez de tela preta, baixa a qualidade e recarrega.
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); console.warn('[WebGL] contexto perdido (memória de vídeo?)');
    try { if (window.Settings && Settings.s) { const g = Settings.s.gfx, low = ['massinha', 'low'].includes(g.preset) ? 'massinha' : 'low'; Settings.applyPreset(low); Settings.save(); } } catch (err) { }
    try { if (window.UI && UI.toast) UI.toast('Faltou memória de vídeo: baixando a qualidade e recarregando…', 4000); } catch (err) { }
    setTimeout(() => location.reload(), 1500); }, false);
  TX.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  KartMats.initEnv(renderer);                     // reflexo de estúdio para a pintura e os cromados
  const CAMC = Object.assign({ FOV: 53, DIST: 13.5, HEIGHT: 6.5, TILT: 3 }, CFG.CAMERA || {});   // câmera "lente tele" (config.js)
  const camera = new THREE.PerspectiveCamera(CAMC.FOV, innerWidth / innerHeight, 0.5, CFG.CAMERA_FAR || 2300);   // plano próximo curto: kart colado na câmera não é "cortado"
  // acabamento da imagem da corrida (contorno de tinta, brilho, cor, FXAA): js/mundo/postfx.js; CFG.GFX ajusta; modo leve desliga
  const G0 = CFG.GFX || {};
  const postFX = window.PostFX && G0.POSTFX !== false ? PostFX.create(renderer, { ao: G0.AO, ink: G0.INK, bloom: G0.BLOOM, sat: G0.SAT, con: G0.CONTRAST, vig: G0.VIGNETTE, scatter: G0.SCATTER, rays: G0.RAYS, sharpen: G0.SHARPEN, dof: G0.DOF, dofLens: G0.DOF_LENS }) : null;

  // ---------------- memória: utilidades (guia de performance) ----------------
  // textura que o three.js consegue reenviar sozinho se for descartada (imagem, canvas, bitmap ou dados);
  // texturas de render target (reflexo, mapa de ambiente) NÃO: descartar uma delas apagaria o conteúdo
  const reuploadable = t => { if (t && t.isCompressedTexture) return !!(t.mipmaps && t.mipmaps.length && t.mipmaps[0] && t.mipmaps[0].data);   // KTX2: reenviada a partir dos mipmaps
    const im = t && t.isTexture && t.image; if (!im || Array.isArray(im)) return false;
    return (typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement) || (typeof HTMLCanvasElement !== 'undefined' && im instanceof HTMLCanvasElement) ||
      (typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap) || (typeof OffscreenCanvas !== 'undefined' && im instanceof OffscreenCanvas) || !!im.data; };
  const matTextures = (m, fn) => { for (const k in m) { const v = m[k]; if (v && v.isTexture) fn(v); }
    if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture) fn(v); } };
  const eachMat = (o, fn) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; ms.forEach(m => m && fn(m)); };
  // HIBERNAR: libera da GPU as geometrias e texturas de uma cena que não está na tela (vitrine, pódio). Nada é destruído no
  // JavaScript: quando a cena volta a ser desenhada, o three.js reenvia tudo sozinho. O que a cena da corrida também usa fica.
  function hibernate(scene, keepScene) {
    if (!scene) return 0;
    const keepG = new Set(), keepT = new Set(), seen = new Set(); let n = 0;
    if (keepScene) keepScene.traverse(o => { if (o.geometry) keepG.add(o.geometry); eachMat(o, m => matTextures(m, t => keepT.add(t))); });
    scene.traverse(o => {
      const g = o.geometry;
      if (g && !keepG.has(g) && !seen.has(g) && !o.isInstancedMesh) { let ok = true; for (const k in g.attributes) if (!g.attributes[k].array) ok = false;
        if (ok) { seen.add(g); g.dispose(); n++; } }
      eachMat(o, m => matTextures(m, t => { if (!keepT.has(t) && !seen.has(t) && reuploadable(t)) { seen.add(t); t.dispose(); n++; } }));
    });
    return n;
  }
  // geometria parada da pista: depois de enviada para a GPU, o array do JavaScript é solto (cada vértice deixa de existir em
  // dobro). Só para as malhas juntadas pelo mergeByMaterial: ninguém lê esses vértices depois (colisão usa as funções da pista).
  function freeAfterUpload() { this.array = null; }
  function gpuOnly(meshes) {
    let bytes = 0;
    (meshes || []).forEach(m => { const g = m.geometry; if (!g || g.userData.gpuOnly) return; g.userData.gpuOnly = true;
      m.raycast = () => { };   // sem vértices na RAM não há o que testar (nenhum código do jogo faz raycast na pista)
      if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox();
      for (const k in g.attributes) { const a = g.attributes[k]; bytes += a.array.byteLength; a.onUpload(freeAfterUpload); }
      if (g.index) { bytes += g.index.array.byteLength; g.index.onUpload(freeAfterUpload); } });
    return bytes;
  }

  // ---------------- contornos dos personagens/karts: roxo escuro -> preto ----------------
  // Os contornos (toon) são malhas "de costas" com cor escura. Procura nas cenas ativas, de tempos em tempos, materiais de
  // contorno roxo-escuros e troca para preto (cada material só é verificado uma vez; céu/cenário claros não são tocados).
  const INK = new THREE.Color(0x0c0c0e), _hsl = {};
  function inkFix(root) {
    if (!root) return;
    root.traverse(o => {
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      ms.forEach(m => {
        if (!m || m.__ink) return; m.__ink = true;
        const cands = [m.color, m.uniforms && m.uniforms.color && m.uniforms.color.value, m.uniforms && m.uniforms.uColor && m.uniforms.uColor.value,
          m.uniforms && m.uniforms.outlineColor && m.uniforms.outlineColor.value, m.uniforms && m.uniforms.uOutline && m.uniforms.uOutline.value];
        cands.forEach(c => { if (!c || !c.isColor) return; c.getHSL(_hsl);
          const purple = _hsl.h > 0.6 && _hsl.h < 0.9 && _hsl.s > 0.12 && _hsl.l < 0.3;   // roxo/azul-arroxeado bem escuro (cor de contorno)
          if (purple) c.copy(INK); });
      });
    });
  }
  let _inkT = 0;
  function inkFixTick(dt) {
    if ((_inkT -= dt) > 0) return; _inkT = 1;
    try { inkFix(Game.scene); if (window.Showroom) inkFix(Showroom.scene); if (window.Intro) inkFix(Intro.scene); if (window.Podium) inkFix(Podium.scene); } catch (e) { }
  }

  // ---------------- atravessar a cortina d'água da cachoeira: a tela fica branca por um instante ----------------
  function waterFlash() {
    let v = document.getElementById('waterFlash');
    if (!v) { v = document.createElement('div'); v.id = 'waterFlash'; v.style.cssText = 'position:fixed;inset:0;z-index:5;pointer-events:none;opacity:0;background:radial-gradient(circle,rgba(235,248,255,.92),rgba(190,228,255,.78));transition:opacity .35s ease-out'; document.body.appendChild(v); }
    v.style.transition = 'none'; v.style.opacity = '1'; void v.offsetWidth; v.style.transition = 'opacity .35s ease-out'; v.style.opacity = '0';
  }

  // ---------------- tela preta para voltar ao menu principal ----------------
  // escurece (fade in), troca a cena por baixo, espera alguns quadros (o menu monta e desenha tudo) e clareia (fade out)
  function blackFade(fn) {
    let v = document.getElementById('blackFade');
    if (!v) { v = document.createElement('div'); v.id = 'blackFade'; document.body.appendChild(v); }
    if (v.classList.contains('on')) { try { fn(); } catch (e) { console.error(e); } return; }
    void v.offsetWidth; v.classList.add('on');
    setTimeout(() => {
      try { fn(); } catch (e) { console.error(e); }
      let n = 0; const wait = () => { if (++n < 15) requestAnimationFrame(wait); else setTimeout(() => v.classList.remove('on'), 200); };
      requestAnimationFrame(wait);
    }, 450);
  }

  // ---------------- barras de cinema da largada ----------------
  // Duas faixas pretas presas à câmera (no 3D, não no HTML) para a fadinha poder ficar POR CIMA delas:
  // as barras são desenhadas sobre a cena (sem teste de profundidade) e a fadinha é desenhada depois (renderOrder maior).
  // Entram deslizando no começo da contagem (o HUD some) e saem no "já" (o HUD volta).
  const Cine = {
    on: false, k: 0, bars: null, H: 0.12,   // H = altura de cada barra (fração da tela)
    build(cam) {
      if (this.bars) return;
      const m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 1, depthTest: false, depthWrite: false, fog: false });   // transparente: desenhada DEPOIS da fumaça/efeitos (ficam por baixo das barras)
      this.bars = [1, -1].map(sg => { const b = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); b.renderOrder = 900; b.frustumCulled = false; b.visible = false; b.userData.sg = sg; b.userData.noOutline = true; cam.add(b); return b; });
    },
    show() { this.on = true; document.body.classList.add('cine'); },
    hide(now) { this.on = false; document.body.classList.remove('cine'); if (now) { this.k = 0; if (this.bars) this.apply(camera); } },
    step(dt, cam) {
      if (!this.bars) return;
      const tgt = this.on ? 1 : 0; if (this.k === tgt && !this.on && !this.bars[0].visible) return;
      this.k += (tgt - this.k) * (1 - Math.exp(-(this.on ? 5 : 6) * dt)); if (Math.abs(tgt - this.k) < 0.002) this.k = tgt;
      this.apply(cam);
      // fadinha sempre por cima das barras
      const F = UI.Fairy && UI.Fairy.rig;
      if (F && UI.Fairy.fig && !F.userData.cineRO) { F.userData.cineRO = true;   // uma vez, quando o modelo da fadinha já chegou
        F.traverse(o => { o.renderOrder = 1000 + (o.renderOrder || 0);
          (o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []).forEach(mt => { if (!mt.transparent) { mt.transparent = true; mt.needsUpdate = true; } }); }); }
    },
    apply(cam) {
      const d = Math.max(cam.near * 1.2, 0.6), hh = Math.tan(cam.fov * Math.PI / 360) * d, hw = hh * cam.aspect, bh = 2 * hh * this.H;
      const e = this.k * this.k * (3 - 2 * this.k);   // suave
      this.bars.forEach(b => { b.visible = this.k > 0.001; b.scale.set(hw * 2.2, bh, 1); b.position.set(0, b.userData.sg * (hh - bh / 2 + (1 - e) * bh * 1.05), -d); });
    }
  };
  // velocímetro 3D (js/interface/speedo3d.js): objeto 3D preso no canto inferior direito, desenhado por cima da corrida
  let speedo3d = null;
  try { if (window.Speedo3D) speedo3d = Speedo3D.create(renderer, { el: '#speedo3d', unit: 'km/h', max: 203, camera }); else console.warn('[velocímetro 3D] js/interface/speedo3d.js não carregou'); }
  catch (e) { console.error('[velocímetro 3D]', e); }
  // ---------------- minimapa: sem painel/moldura, sem grama e sem água ----------------
  // O ui.js desenha o minimapa com um painel (quadrado arredondado + moldura) e o miolo verde. Depois de cada
  // redesenho, este passo (olhando só os pixels, sem máscara guardada, então a seta nunca é apagada):
  //   1. apaga o verde grande (grama) e o azul da água (rio e lago);
  //   2. acha os "blocos" de pixels sólidos: o que encosta na borda do canvas (a moldura do quadrado) é apagado;
  //      sobra a pista, o rio, os pontos e a seta. Tudo que está longe deles (névoa do painel) também some;
  //   3. a pista (branca), os pontos e a seta ficam como estão; só o contorno roxo-escuro vira cinza.
  // A transparência de 50% é do CSS (#mini { opacity: .5 }).
  const glassMinimap = (() => {
    let A = null;   // buffers reaproveitados entre chamadas
    const isGreen = (d, i, k) => d[i + 3] > 40 && d[i + 1] > 100 && d[i + 1] - d[i] > k && d[i + 1] - d[i + 2] > k;
    const EDGE = 8;
    // água: azul forte (rio e lago); o branco levemente azulado da pista não entra
    const isWater = (d, i, k) => d[i + 3] > 0 && d[i + 2] > 140 && d[i + 2] - d[i] > k && d[i + 2] >= d[i + 1];
    // agora roda UMA vez por pista, no mapa-base em alta resolução (ui.js: Mini.build); o jogo só recorta e aplica o fade
    return function (c) {
      const g = c.getContext('2d'); if (!g) return;
      const W = c.width, H = c.height, N = W * H, S = W + 1; let img;
      try { img = g.getImageData(0, 0, W, H); } catch (e) { return; }
      const d = img.data;
      if (!A || A.n !== N) A = { n: N, green: new Uint8Array(N), mask: new Uint8Array(N), integ: new Int32Array(S * (H + 1)), vis: new Uint8Array(N), keep: new Uint8Array(N), frm: new Uint8Array(N), q: new Int32Array(N) };
      const { green, mask, integ, vis, keep, frm, q } = A;
      // 1) grama: verde em área grande (janela 7x7 com pelo menos 28 pixels verdes); pontinho verde isolado fica
      for (let p = 0; p < N; p++) green[p] = isGreen(d, p * 4, 14) ? 1 : 0;
      for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += green[y * W + x]; integ[(y + 1) * S + x + 1] = integ[y * S + x + 1] + row; } }
      const R = 3, MIN = 28;
      for (let y = 0; y < H; y++) {
        const y0 = Math.max(0, y - R), y1 = Math.min(H - 1, y + R);
        for (let x = 0; x < W; x++) {
          const p = y * W + x; mask[p] = 0; if (!green[p]) continue;
          const x0 = Math.max(0, x - R), x1 = Math.min(W - 1, x + R);
          if (integ[(y1 + 1) * S + x1 + 1] - integ[y0 * S + x1 + 1] - integ[(y1 + 1) * S + x0] + integ[y0 * S + x0] >= MIN) mask[p] = 1;
        }
      }
      for (let pass = 0; pass < 2; pass++) {   // franja esverdeada na borda da grama
        const add = [];
        for (let p = 0; p < N; p++) {
          if (mask[p]) continue; const x = p % W;
          if (((x > 0 && mask[p - 1]) || (x < W - 1 && mask[p + 1]) || (p >= W && mask[p - W]) || (p < N - W && mask[p + W])) && isGreen(d, p * 4, 5)) add.push(p);
        }
        for (let k = 0; k < add.length; k++) mask[add[k]] = 1;
      }
      for (let p = 0; p < N; p++) if (mask[p]) d[p * 4 + 3] = 0;
      // água: azul forte some; 1 passe em volta pega a suavização da borda
      for (let p = 0; p < N; p++) mask[p] = isWater(d, p * 4, 45) ? 1 : 0;
      {
        const add = [];
        for (let p = 0; p < N; p++) {
          if (mask[p]) continue; const x = p % W;
          if (((x > 0 && mask[p - 1]) || (x < W - 1 && mask[p + 1]) || (p >= W && mask[p - W]) || (p < N - W && mask[p + W])) && isWater(d, p * 4, 30)) add.push(p);
        }
        for (let k = 0; k < add.length; k++) mask[add[k]] = 1;
      }
      for (let p = 0; p < N; p++) if (mask[p]) d[p * 4 + 3] = 0;
      // 2) blocos de pixels sólidos: quem chega perto da borda do canvas (ou cobre quase tudo) é a moldura do quadrado
      vis.fill(0); keep.fill(0); frm.fill(0);
      for (let s = 0; s < N; s++) {
        if (vis[s] || d[s * 4 + 3] < 128) continue;
        let h = 0, t = 0, x0 = W, y0 = H, x1 = 0, y1 = 0; q[t++] = s; vis[s] = 1;
        while (h < t) {
          const p = q[h++], x = p % W, y = (p / W) | 0;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          if (x > 0 && !vis[p - 1] && d[(p - 1) * 4 + 3] >= 128) { vis[p - 1] = 1; q[t++] = p - 1; }
          if (x < W - 1 && !vis[p + 1] && d[(p + 1) * 4 + 3] >= 128) { vis[p + 1] = 1; q[t++] = p + 1; }
          if (y > 0 && !vis[p - W] && d[(p - W) * 4 + 3] >= 128) { vis[p - W] = 1; q[t++] = p - W; }
          if (y < H - 1 && !vis[p + W] && d[(p + W) * 4 + 3] >= 128) { vis[p + W] = 1; q[t++] = p + W; }
        }
        const isFrame = x0 < EDGE || y0 < EDGE || x1 > W - 1 - EDGE || y1 > H - 1 - EDGE || (x1 - x0) * (y1 - y0) > 0.7 * N;
        const arr = isFrame ? frm : keep;
        for (let k = 0; k < t; k++) arr[q[k]] = 1;
      }
      // contorno suave da pista: 2 passes de 1 px em volta do que ficou
      for (let pass = 0; pass < 2; pass++) {
        const add = [];
        for (let p = 0; p < N; p++) {
          if (keep[p] || frm[p] || d[p * 4 + 3] === 0) continue; const x = p % W;
          if ((x > 0 && keep[p - 1]) || (x < W - 1 && keep[p + 1]) || (p >= W && keep[p - W]) || (p < N - W && keep[p + W])) add.push(p);
        }
        for (let k = 0; k < add.length; k++) keep[add[k]] = 1;
      }
      // 3) apaga o que sobrou longe da pista (névoa do painel)
      for (let p = 0; p < N; p++) {
        const i = p * 4;
        if (!keep[p]) { d[i + 3] = 0; continue; }
        const r = d[i], gg = d[i + 1], b = d[i + 2];
        if (Math.max(r, gg, b) < 150 && b - gg > 8) d[i] = d[i + 1] = d[i + 2] = (r + gg + b) / 3 * 0.6;   // contorno roxo-escuro vira cinza escuro
      }
      g.putImageData(img, 0, 0);
    };
  })();
  window.glassBase = glassMinimap;

  // barra de turbo 3D (centro inferior): 3 seções que enchem no drift
  let boostBar = null;
  try { if (window.Speedo3D && Speedo3D.createBoostBar) boostBar = Speedo3D.createBoostBar(renderer, { el: '#boost3d' }); } catch (e) { console.error('[barra de turbo]', e); }
  // A carga do drift, os 3 níveis e os turbos (força e duração) são do próprio kart: js/jogo/drift.js e CFG.DRIFT.
  // Aqui só a câmera reage: ZOOM = câmera mais perto a cada nível novo (1º = 15%, 2º = 32%; o 3º volta ao normal) e, ao
  // soltar, ela recua um pouco (KICK por nível: a arrancada "deixa a câmera para trás").
  const BOOST = { TOP_KMH: 203, ZOOM: [1, 1.15, 1.32, 1], KICK: [0, 0.9, 1.4, 2.0], SHAKE: [0, 0.08, 0.14, 0.24] };
  const kmhK = () => CFG.PHYS.KMH || CFG.KMH || 3.6;                    // km/h por m/s (config.js: PHYS.KMH = 2.6)
  // classes de velocidade (config.js): 203 km/h é o turbo cheio do KARTEC!; nas outras classes o turbo cheio fica na mesma
  // proporção da máxima (1,5x), em km/h de verdade (Calmo: ~120 km/h)
  const boostTop = () => { const B = CFG.PHYS.BASE || CFG.PHYS, ref = (B.MAX || 52) * (B.KMH || 2.6); return Math.max(CFG.PHYS.MAX, CFG.PHYS.MAX * BOOST.TOP_KMH / ref); };
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); console.warn('contexto WebGL perdido — aguardando restauração'); });
  // sem menu do botão direito em lugar nenhum do jogo (canvas, botões, painéis, modais); captura = vale antes de qualquer outro
  document.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); }, true);
  // F12 e atalhos das ferramentas de desenvolvedor não abrem sem querer durante o jogo
  addEventListener('keydown', e => {
    const k = e.code, ctrl = e.ctrlKey || e.metaKey;
    if (k === 'F12' || (ctrl && e.shiftKey && (k === 'KeyI' || k === 'KeyJ' || k === 'KeyC')) || (ctrl && e.altKey && (k === 'KeyI' || k === 'KeyJ' || k === 'KeyC')) || (ctrl && k === 'KeyU')) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // ================================ AMBIENTE ================================
  const dnC = h => new THREE.Color(h);
  // paleta de céu "de festa": dia azul-piscina, entardecer rosa/laranja, noite roxa (nunca preta)
  const DN = SkyKit.DN, dnMix = SkyKit.dnMix;   // paleta do céu (js/mundo/sky.js): igual no jogo e no lobby
  const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color(), _c4 = new THREE.Color(), TUN_LIGHT = new THREE.Color(0xffe6bf);
  // tons quentes (pistas com def.warm): misturados por cima da paleta do dia, então a noite continua noite
  // noite de FESTIVAL (def.festa, 0..1): céu índigo-violeta, horizonte/névoa âmbar (cidade iluminada), lua grande e quente,
  // luz ambiente violeta/âmbar e um "grade" de cor no postfx (mais bloom, mais saturação, luz âmbar e sombra violeta)
  const FESTA = { top: new THREE.Color(0x150a38), mid: new THREE.Color(0x4a1a5e), hor: new THREE.Color(0x9a4436), hS: new THREE.Color(0x7a4cb0), hG: new THREE.Color(0x4a2030),
    moonL: new THREE.Color(0xffb27a), moon: new THREE.Color(0xffeccc), moonG: new THREE.Color(0xff8a4a), halo: new THREE.Color(0xff9a5a) }, _moonD = new THREE.Vector3();
  const WARM = { top: new THREE.Color(0x8fb4e0), mid: new THREE.Color(0xf3c9a4), hor: new THREE.Color(0xf6d2ae), sun: new THREE.Color(0xffc68a), hS: new THREE.Color(0xffe0c0), hG: new THREE.Color(0x8a6a48) };

  const _sL = new THREE.Vector3(), _sF = new THREE.Vector3(), _sC = new THREE.Vector3(), _sR = new THREE.Vector3(), _sU = new THREE.Vector3();
  const Env = {
    // SHOWCASE (cutscene): sem as otimizações de corrida. Sombra num raio grande (320 m) com mapa 4096, névoa/visão no
    // máximo e plano de corte longe. on = false devolve tudo como estava.
    cinema(on) {
      const sun = this.sun, sc = window.Game && Game.scene; if (!sun) return;
      if (on && !this._cin) {
        this._cin = { fogFar: this.fogFar, far: camera.far, map: sun.shadow.mapSize.x, nb: sun.shadow.normalBias, cam: Object.assign({}, { l: sun.shadow.camera.left, r: sun.shadow.camera.right, t: sun.shadow.camera.top, b: sun.shadow.camera.bottom, n: sun.shadow.camera.near, f: sun.shadow.camera.far }) };
        const MS = Math.min(4096, renderer.capabilities.maxTextureSize || 4096), SB = 320;
        this.sbox = SB; this.smap = MS; this.soff = 700;
        sun.shadow.mapSize.set(MS, MS); Object.assign(sun.shadow.camera, { left: -SB, right: SB, top: SB, bottom: -SB, near: 1, far: 1500 }); sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.normalBias = 0.12; if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }   // recria o mapa no tamanho novo
        this.fogFar = Math.max(this.fogFar, this.baseFogFar * 1.15);
        camera.far = Math.max(camera.far, CFG.CAMERA_FAR || 2300); camera.updateProjectionMatrix();
        if (sc && sc.fog) { sc.fog.far = this.fogFar; sc.fog.near = this.fogFar * this.fogNearK; }
      } else if (!on && this._cin) {
        const C = this._cin; this._cin = null; this.sbox = this.smap = this.soff = 0;
        sun.shadow.mapSize.set(C.map, C.map); Object.assign(sun.shadow.camera, { left: C.cam.l, right: C.cam.r, top: C.cam.t, bottom: C.cam.b, near: C.cam.n, far: C.cam.f }); sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.normalBias = C.nb; if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
        this.fogFar = C.fogFar; camera.far = C.far; camera.updateProjectionMatrix();
        if (sc && sc.fog) { sc.fog.far = this.fogFar; sc.fog.near = this.fogFar * this.fogNearK; }
      }
    },
    dayT: 0.35, nightF: 0, SUNDIR: new THREE.Vector3(0.4, 0.7, 0.3).normalize(),
    build(scene, def) {
      this.scene = scene; this.def = def; this.dayT = def.time;
      this.baseFogFar = def.fogFar || 820; this.fogFar = this.baseFogFar * (window.Settings ? Settings.viewMul() : 1);   // distância de visão (configurações)
      const FG = CFG.FOG || {}; this.fogNearK = FG.NEAR_K || 0.4;
      scene.fog = new THREE.Fog(0xdbe9f8, this.fogFar * this.fogNearK, this.fogFar); scene.background = new THREE.Color(0xdbe9f8);
      // tudo além da névoa nem é processado: o plano de corte da câmera fica logo depois dela (o céu é desenhado dentro desse raio)
      camera.far = Math.min(CFG.CAMERA_FAR || 2300, Math.max(this.fogFar + 700, 1600)); camera.updateProjectionMatrix();   // folga: montanhas grandes não são cortadas pelo plano de corte
      const SK = this.skyK = Math.min(1, camera.far * 0.85 / 1400);
      this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6a9a4a, 0.8); scene.add(this.hemi);
      const sun = this.sun = new THREE.DirectionalLight(0xffe2b0, 0.95); scene.add(sun, sun.target);
      const SB = CFG.PERF.SHADOW_BOX; sun.castShadow = true; sun.shadow.mapSize.set(CFG.PERF.SHADOW_MAP, CFG.PERF.SHADOW_MAP);
      Object.assign(sun.shadow.camera, { left: -SB, right: SB, top: SB, bottom: -SB, near: 10, far: 480 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 1.6;   // borda um pouco mais macia
      // céu em shader (antes: gradiente pintado num canvas 4x256, com faixas visíveis e sem reagir ao sol).
      // Mesmas cores e mesmas alturas do gradiente antigo, só que contínuo por pixel; perto do sol o céu clareia e esquenta
      // (dispersão), com um halo largo no horizonte. O postfx.js aplica a MESMA conta na névoa, então o horizonte casa.
      // céu, estrelas, sol/lua, cordilheira e nuvens: js/mundo/sky.js (o MESMO céu é usado no lobby/garagem)
      Object.assign(this, SkyKit.build(scene, SK));
      this.paintT = 0; this.occ = []; this.flOcc = 1; this.flT = 0; this.flVis = 0;
    },
    paintSky() { const U = this.skyU; U.uTop.value.copy(_c1); U.uMid.value.copy(_c2); U.uHor.value.copy(_c3); },   // céu em shader: só atualiza as cores
    step(dt, focus, track, karts) {
      const a0 = this.dayT * 6.2832, e0 = -Math.cos(a0);
      this.dayT = (this.dayT + dt / 240 * (e0 < -0.15 ? (this.def && this.def.festa ? 0.35 : 2) : 1)) % 1;   // 4 min por dia; a noite passa 2x mais rápido (no festival ela dura bem mais)
      const a = this.dayT * 6.2832; this.SUNDIR.set(Math.sin(a) * 0.85, -Math.cos(a), 0.45).normalize();
      const e = this.SUNDIR.y; this.nightF = sm((0.08 - e) / 0.28);
      dnMix(DN.top, e, _c1); dnMix(DN.mid, e, _c2); dnMix(DN.hor, e, _c3);
      // pista com tom próprio (def.warm, 0..1): céu e névoa puxam um pouco para pêssego/dourado (sem exagero)
      const WM = ((this.def && this.def.warm) || 0) * (1 - 0.85 * this.nightF); if (WM) { _c1.lerp(WARM.top, WM * 0.35); _c2.lerp(WARM.mid, WM * 0.5); _c3.lerp(WARM.hor, WM * 0.55); }
      const FE = (this.def && this.def.festa) || 0, FN = FE * this.nightF; this.festaN = FN;
      if (FN) { _c1.lerp(FESTA.top, FN * 0.85); _c2.lerp(FESTA.mid, FN * 0.8); _c3.lerp(FESTA.hor, FN * 0.75); }
      this.paintSky();
      this.scene.fog.color.copy(_c3); this.scene.background.copy(_c3);
      const sunI = 0.95 * sm((e + 0.02) / 0.32), moonI = 0.32 * sm((-e - 0.02) / 0.25), sun = this.sun;
      // área de sombra: centrada um pouco À FRENTE da câmera (é onde se olha) e presa à grade de texels do mapa de sombra,
      // para as bordas das sombras não tremerem enquanto o kart anda
      { const SB = this.sbox || CFG.PERF.SHADOW_BOX, Ld = _sL.copy(this.SUNDIR); if (sunI < moonI) Ld.negate();
        _sF.set(0, 0, -1).applyQuaternion(camera.quaternion); _sF.y = 0; if (_sF.lengthSq() < 1e-4) _sF.set(0, 0, 1); _sF.normalize();
        const c = _sC.copy(focus).addScaledVector(_sF, this.sbox ? 0 : SB * 0.4);   // showcase: caixa grande centrada no que a câmera mira
        _sR.set(0, 1, 0).cross(Ld); if (_sR.lengthSq() < 1e-6) _sR.set(1, 0, 0); _sR.normalize(); _sU.copy(Ld).cross(_sR);
        const tx = 2 * SB / (this.smap || CFG.PERF.SHADOW_MAP), a = Math.round(c.dot(_sR) / tx) * tx, b = Math.round(c.dot(_sU) / tx) * tx, z = c.dot(Ld);
        c.copy(_sR).multiplyScalar(a).addScaledVector(_sU, b).addScaledVector(Ld, z);
        sun.target.position.copy(c); sun.position.copy(c).addScaledVector(Ld, this.soff || 220); }
      if (sunI >= moonI) { sun.intensity = sunI; dnMix(DN.sun, e, sun.color); if (WM) sun.color.lerp(WARM.sun, WM * 0.4); }
      else { sun.intensity = moonI * (1 + 0.1 * FN); sun.color.set(0x9db4ff); if (FN) sun.color.lerp(FESTA.moonL, FN * 0.8); }
      // dentro do túnel a luz do céu cai (suave nas bocas) e os faróis acendem
      const P0 = window.Game && Game.player, shade = track && track.shadeAt && P0 ? track.shadeAt(focus, P0.idx) : 0; this.shade = shade;
      sun.intensity *= 1 - 0.6 * shade;
      // a sombra do sol fica SEMPRE ligada. Antes ela desligava ao anoitecer (intensidade < 0,08): mudar castShadow
      // muda o número de luzes com sombra, o que obriga o Three.js a recompilar o shader de TODOS os materiais
      // -> era o congelamento na virada do dia para a noite (e na entrada do túnel ao entardecer).
      // Com a luz fraca a sombra já some sozinha (ela só escurece a parte que essa luz ilumina).
      this.hemi.intensity = (0.32 + 0.48 * sm((e + 0.15) / 0.45)) * (1 - 0.45 * shade); dnMix(DN.hS, e, this.hemi.color); dnMix(DN.hG, e, this.hemi.groundColor);
      if (WM) { this.hemi.color.lerp(WARM.hS, WM * 0.35); this.hemi.groundColor.lerp(WARM.hG, WM * 0.3); }
      if (FN) { this.hemi.color.lerp(FESTA.hS, FN * 0.7); this.hemi.groundColor.lerp(FESTA.hG, FN * 0.65); this.hemi.intensity *= 1 - 0.3 * FN; }
      // fogos perto da câmera pintam a luz ambiente com a cor do estouro (sem luz nova = sem recompilar shader)
      { const FL = track && track.festa && track.festa.fogos && track.festa.fogos.flash; this.fwFlash = 0;
        if (FL && FL.k > 0.01) { const k = Math.min(1, FL.k) * (0.35 + 0.65 * this.nightF); this.fwFlash = k; this.hemi.color.lerp(FL.col, Math.min(0.55, k * 0.6)); this.hemi.intensity += 0.45 * k; } }
      // dentro do túnel: as luminárias do teto viram uma luz ambiente quente e moderada (nem breu à noite, nem clarão de dia)
      if (shade > 0.01) { this.hemi.intensity = Math.max(this.hemi.intensity, 0.55 * shade); this.hemi.color.lerp(TUN_LIGHT, 0.7 * shade); }
      dnMix(DN.tint, e, _c4); this.mountains.material.color.copy(_c4); dnMix(DN.cloud, e, this.cloudM.color);
      const cp = camera.position;
      this.sky.position.copy(cp); this.stars.position.copy(cp); this.stars.material.opacity = this.nightF * 0.95; this.stars.rotation.y = this.dayT * 1.2;
      this.mountains.position.set(cp.x * 0.9, 60, cp.z * 0.9);
      const sv = sm((e + 0.12) / 0.2); this.sunGlow.material.opacity = 0.8 * sv; this.sunCore.material.opacity = sv; dnMix(DN.sun, e, this.sunGlow.material.color);
      this.sunGlow.position.copy(cp).addScaledVector(this.SUNDIR, 1300 * this.skyK); this.sunCore.position.copy(this.sunGlow.position);
      // dispersão do sol (céu + névoa do postfx) e raios de sol: some à noite e dentro do túnel
      { const k = sv * (1 - this.nightF * 0.85) * (1 - (this.shade || 0)); this.skyU.uSun.value.copy(this.SUNDIR); this.skyU.uSunCol.value.copy(this.sunGlow.material.color).multiplyScalar(k);
        if (postFX) { const S = postFX.sky; S.dir.copy(this.SUNDIR); S.col.copy(this.skyU.uSunCol.value); S.fogN = this.scene.fog.near; S.fogF = this.scene.fog.far; } }
      // festival: lua baixa (sempre ~20° acima do horizonte, atravessando o céu durante a noite), grande e alaranjada
      if (this._moonS == null) { this._moonS = this.moon.scale.x; this._moonGS = this.moonGlow.scale.x; }
      if (FE) _moonD.set(-this.SUNDIR.x, 0.36, -this.SUNDIR.z).normalize(); else _moonD.copy(this.SUNDIR).negate();
      this.moon.position.copy(cp).addScaledVector(_moonD, 1250 * this.skyK); this.moonGlow.position.copy(this.moon.position);
      this.moon.scale.setScalar(this._moonS * (1 + 1.4 * FE)); this.moonGlow.scale.setScalar(this._moonGS * (1 + 1.1 * FE));
      this.moon.material.color.set(0xffffff).lerp(FESTA.moon, FE); this.moonGlow.material.color.set(0x9db4ff).lerp(FESTA.moonG, FE);
      const mv = sm((-e + 0.12) / 0.2); this.moon.material.opacity = mv; this.moonGlow.material.opacity = (0.35 + 0.3 * FE) * mv;
      // halo âmbar em volta da lua no céu e na névoa (a dispersão do sol "vira" a da lua quando o sol já se pôs)
      if (FE && e < -0.12) { const k = FE * sm((-e - 0.12) / 0.15); this.skyU.uSun.value.copy(_moonD); this.skyU.uSunCol.value.copy(FESTA.halo).multiplyScalar(0.9 * k);
        if (postFX) { postFX.sky.dir.copy(_moonD); postFX.sky.col.copy(FESTA.halo).multiplyScalar(0.55 * k); } }
      // grade de cor do postfx (0 fora das pistas de festival e de dia)
      if (postFX && postFX.grade) { const GR = postFX.grade, fl = this.fwFlash || 0;
        GR.bloom = 1.6 * FN + 0.8 * fl * FE; GR.thr = 0.3 * FN; GR.sat = 0.2 * FN; GR.con = 0.05 * FN;
        GR.hi.set(0.05, 0.018, -0.03).multiplyScalar(FN); GR.lo.set(0.03, -0.012, 0.05).multiplyScalar(FN); }
      { const U = this.cloudU; this.cloudOff.x += dt * 18; this.cloudOff.y += dt * 7; this.cloudT += dt; U.uT.value = this.cloudT;   // vento + nuvens se transformando
        this.cloudLayer.position.set(cp.x, cp.y + 300, cp.z); U.uR.value = Math.min(2200, Math.sqrt(Math.max(1e4, camera.far * camera.far * 0.9 - 540 * 540))); U.uCam.value.copy(cp); U.uSun.value.copy(this.SUNDIR);
        U.uLit.value.copy(this.cloudM.color); U.uShade.value.copy(this.cloudM.color).multiplyScalar(0.74).lerp(this.hemi.color, 0.25);
        U.uSunCol.value.copy(this.sunGlow.material.color).multiplyScalar(sv); U.uFog.value.copy(this.scene.fog.color); }
      // luzes da pista e janelas acendem à noite
      if (track) {
        { const FB = 1 + 0.4 * FN; track.lamps.forEach(h => { const k = h.userData.lampScale || 1, o = h.userData.lampOpacity || 1; h.material.opacity = Math.min(1, (0.3 + 0.7 * this.nightF) * o * FB); h.scale.setScalar(k * (9 + 10 * this.nightF) * FB); }); }   // halos do túnel usam escala reduzida
        track.nightMats.forEach(n => n.m.emissiveIntensity = (n.min || 0) + (n.max - (n.min || 0)) * this.nightF);
      }
      (karts || []).forEach(k => k.setNight(Math.max(this.nightF, track && track.shadeAt ? track.shadeAt(k.pos, k.idx) : 0)));
      UI.clock(this.dayT, this.nightF);
      this.flare(dt);
    },
    // ---- lens flare: camadas HTML na linha sol -> centro da tela ----
    initFlare() {
      const FLD = this.FLD = [
        [0, 340, 'radial-gradient(circle,rgba(255,250,225,.75) 0%,rgba(255,226,160,.28) 25%,rgba(255,200,120,0) 62%)'],
        [0, 620, 'linear-gradient(90deg,rgba(255,220,160,0),rgba(255,236,190,.45) 50%,rgba(255,220,160,0))', 'streak'],
        [0.32, 46, 'radial-gradient(circle,rgba(160,255,200,.32),rgba(160,255,200,0) 70%)', 'hex'],
        [0.62, 96, 'radial-gradient(circle,rgba(255,170,110,.20),rgba(255,170,110,.08) 60%,rgba(255,170,110,0) 72%)'],
        [0.95, 24, 'radial-gradient(circle,rgba(255,255,255,.55),rgba(255,255,255,0) 70%)'],
        [1.25, 70, 'radial-gradient(circle,rgba(120,180,255,.24),rgba(120,180,255,0) 70%)', 'hex'],
        [1.5, 170, 'radial-gradient(circle,rgba(255,255,255,0) 58%,rgba(200,230,255,.22) 64%,rgba(255,255,255,0) 70%)'],
        [1.85, 60, 'radial-gradient(circle,rgba(255,120,240,.22),rgba(255,120,240,0) 70%)', 'hex']];
      const el = $('flare');
      this.flDivs = FLD.map(f => { const d = document.createElement('div'); d.style.width = f[1] + 'px'; d.style.height = (f[3] === 'streak' ? 7 : f[1]) + 'px'; d.style.background = f[2];
        if (f[3] === 'hex') { d.style.borderRadius = '0'; d.style.clipPath = 'polygon(25% 5%,75% 5%,100% 50%,75% 95%,25% 95%,0 50%)'; } if (f[3] === 'streak') d.style.borderRadius = '4px'; el.appendChild(d); return d; });
    },
    // o sol é bloqueado por esferas aproximadas (árvores, prédios, montanhas): teste barato, sem raycast em malhas
    setBlockers(list) { this.occ = list || []; },
    flare(dt) {
      if (!this.flDivs) return;
      const sp = camera.position.clone().addScaledVector(this.SUNDIR, 1000), ndc = sp.project(camera);
      const inView = ndc.z < 1 && Math.abs(ndc.x) < 1.25 && Math.abs(ndc.y) < 1.25;
      this.flT -= dt;
      if (inView && this.flT <= 0) { this.flT = 0.12; const o = camera.position, d = this.SUNDIR; let hit = 0;
        for (const b of this.occ) { const ox = b.x - o.x, oy = b.y - o.y, oz = b.z - o.z, t = ox * d.x + oy * d.y + oz * d.z; if (ox * ox + oy * oy + oz * oz < b.r * b.r) { hit = 1; break; } if (t < 0 || t > 900) continue; if (ox * ox + oy * oy + oz * oz - t * t < b.r * b.r) { hit = 1; break; } }
        this.flOcc = 1 - hit; }
      const edge = Math.max(0, 1 - Math.max(Math.abs(ndc.x), Math.abs(ndc.y)) * 0.8);
      const target = inView && (Game.state === 'race' || Game.state === 'countdown' || Game.state === 'finish') ? this.flOcc * edge * sm((this.SUNDIR.y - 0.03) / 0.12) * (1 - this.nightF) : 0;
      this.flVis += (target - this.flVis) * Math.min(1, 8 * dt);
      if (this.flVis < 0.01) { this.flDivs.forEach(d => d.style.opacity = 0); return; }
      const W_ = innerWidth, H_ = innerHeight, sx = (ndc.x * 0.5 + 0.5) * W_, sy = (-ndc.y * 0.5 + 0.5) * H_, cx = W_ / 2, cy = H_ / 2;
      this.FLD.forEach((f, k) => { const d = this.flDivs[k], x = sx + (cx - sx) * f[0], y = sy + (cy - sy) * f[0]; d.style.transform = 'translate(' + (x - f[1] / 2) + 'px,' + (y - (f[3] === 'streak' ? 3.5 : f[1] / 2)) + 'px)'; d.style.opacity = this.flVis; });
    },
    hideFlare() { if (this.flDivs) this.flDivs.forEach(d => d.style.opacity = 0); }
  };
  window.Env = Env;

  // ================================ JOGO ================================
  // ================================ PRINT DA PISTA (F9) ================================
  // Na corrida, F9 tira uma print só do 3D (sem HUD, que é HTML por cima), recorta no formato do cartão (5:3) e baixa
  // como <id da pista>.webp. Basta colocar o arquivo em assets/tracks/ (config.js: preview) para virar a imagem do cartão.
  const Shot = {
    want: false,
    take(cv, def) {
      this.want = false;
      try {
        const W = 1200, H = 720, sw = cv.width, sh = cv.height, k = Math.min(sw / W, sh / H), cw = W * k, ch = H * k;
        const out = document.createElement('canvas'); out.width = W; out.height = H;
        out.getContext('2d').drawImage(cv, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
        const name = ((def && def.id) || 'pista') + '.webp';
        out.toBlob(b => {
          if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name;
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
          if (window.UI && UI.toast) UI.toast('Print salva: ' + name + ' (coloque em assets/tracks/)', 2600);
        }, 'image/webp', 0.9);
      } catch (e) { console.warn('[print]', e); }
    }
  };
  addEventListener('keydown', e => {
    if (e.code !== 'F9' || e.repeat) return;
    if (!window.Game || !Game.scene || !/race|countdown|finish|showcase/.test(Game.state)) return;   // só com a pista na tela
    e.preventDefault(); Shot.want = true;
  });

  const Game = window.Game = {
    state: 'boot', scene: null, track: null, player: null, bot: null, ai: null, race: null,
    spec: null, trackIdx: 0, mode: 'cup', diff: 'normal', speedCls: 'regular', cup: null,
    cam: { ang: 0, zoom: 1, yaw: 0, pitch: 0, drag: false, shake: 0 },

    // monta o mundo da pista (descarta o anterior)
    load(trackIdx, opts) {
      // índice de pista inexistente (ex.: sala online criada por uma versão antiga, com Cidade/Praia): usa a 1ª pista
      if (!CFG.TRACKS[trackIdx]) { console.warn('[pista] índice ' + trackIdx + ' não existe mais; usando a pista 0'); trackIdx = 0; this.curTrack = 0; }
      this.dispose();
      const def = CFG.TRACKS[trackIdx], scene = this.scene = new THREE.Scene();
      // classe de velocidade da corrida (Calmo, Regular, Veloz, KARTEC!): refaz a física antes de criar karts, bots e itens
      { const cls = CFG.setSpeedClass(this.speedCls); console.info('[velocidade] ' + cls.label + ' (' + Math.round(CFG.PHYS.MAX * CFG.PHYS.KMH) + ' km/h)'); }
      Env.build(scene, def);
      const root = new THREE.Group(); scene.add(root);
      // visual cartum: dentro de Toon.during os materiais da pista viram toon (pisos ficam Lambert, mais leve)
      this.track = Toon.during(() => Tracks.build(def, root));
      this.propStats = Props.build(this.track, def, root);            // cones, pneus e balões de brinquedo
      // agrupa toda a geometria parada por material: de ~1.300 para algumas dezenas de chamadas de desenho
      // blocos de 400 m (eram 120): a câmera via ~90 blocos por material até a névoa -> ~500 chamadas de desenho só de pista e
      // terreno, e o jogo ficava preso na CPU (mesmo FPS no baixo e no ultra). Com 400 m são ~11x menos chamadas; a placa de
      // vídeo desenha alguns triângulos a mais nas bordas, o que ela aguenta com folga.
      const st = GEO.mergeByMaterial(root, { cell: 400 }); this.mergeStats = st; this._cullT = 0;
      st.cpuFreedMB = gpuOnly(st.meshes) / 1048576;   // arrays dos vértices soltos da RAM assim que vão para a GPU   // blocos de 120 m: o que está fora da câmera/sombra não é desenhado
      // preenchimento do mundo até o horizonte (instanciado, em blocos com culling por câmera e por distância)
      const dens = window.Settings ? Settings.sceneryDensity() * (this.lite && Settings.autoPerf() ? 0.6 : 1) : (this.lite ? CFG.FILL.LITE_DENSITY : CFG.FILL.DENSITY);
      this.fill = Toon.during(() => Scenery.build(this.track, def, root, { density: dens }));
      // culling de verdade nas malhas instanciadas paradas (no r128 elas nasciam com frustumCulled = false e eram
      // desenhadas inteiras em todo quadro, até atrás da câmera e na sombra): kart.js > GEO.cullInstanced
      if (GEO.cullInstanced) this.instCulled = GEO.cullInstanced(root, 1);
      Fx.init(scene);
      if (window.PBatch) PBatch.warp = this.track.warp || null;          // partículas desenhadas já giradas nos trechos de parede/saca-rolha
      if (window.Items) Items.build(scene, this.track, def, { enabled: true });   // caixas de item (solo e online; no online os eventos vão pela rede)
      scene.add(camera); Fx.cam = camera; UI.Fairy.build(camera); Cine.build(camera); Cine.hide(true);
      if (opts && opts.online) {
        // ONLINE: os rivais são os outros jogadores (karts de rede: só animam o estado recebido; sem IA)
        const grid = opts.online, me = grid.find(g => g.id === Net.id) || grid[0], others = grid.filter(g => g !== me);
        this.player = new Kart(scene, Object.assign({}, this.spec), { name: 'Você', player: true, events: (ev, k, a) => this.onKartEvent(ev, true, a) });
        this.player.mapColor = this.spec.color; this.player.netId = Net.id;
        this.rivals = others.map(g => { const k = new Kart(scene, Object.assign({}, g.spec), { name: g.name, events: ev => this.onKartEvent(ev, false) }); k.netId = g.id; k.remote = true; k.mapColor = g.spec.color; k.m.group.add(nameTag(g.name, g.spec.color)); return k; });
        this.karts = [this.player].concat(this.rivals); this.ais = []; this.ai = null; this.bot = this.rivals[0] || null; this.botSpecs = this.rivals.map(k => k.spec);
        this.botColor = this.rivals[0] ? this.rivals[0].mapColor : '#2a5ce8';
        const si = def.startIdx, G = this.track.grid;
        [me].concat(others).forEach((g, i) => { const k = this.karts[i], gg = G[g.slot % G.length]; k.place(this.track, si + gg[0], gg[1]); k.draftS = { t: 0, cool: 0 }; });
        this.karts.forEach(k => k.startProg = k.progress); this.botStartProg = 0;
      } else {
      // dificuldade dos rivais
      const D = CFG.DIFFICULTY[this.diff]; CFG.BOT.SKILL = D.skill; CFG.BOT.RUBBER_MAX = D.rubberMax;
      // 7 rivais com cores diferentes da sua; o visual de cada um é mantido durante a Copa
      const nR = Math.max(1, (CFG.RACERS || 2) - 1), cols = this.rivalColors(this.spec.color, nR);
      this.botColor = cols[0];
      if (!this.botSpecs || this.botSpecs.length !== nR || this.botSpecs.some((b, i) => b.color !== cols[i])) this.botSpecs = cols.map(c => Custom.rivalFor(this.spec, c));
      this.player = new Kart(scene, Object.assign({}, this.spec), { name: 'Você', player: true, events: (ev, k, a) => this.onKartEvent(ev, true, a) });
      this.player.mapColor = this.spec.color;
      this.rivals = this.botSpecs.map((sp, i) => { const R = CFG.RIVALS[i] || { name: 'Rival ' + (i + 1), top: 0.96 };
        const k = new Kart(scene, Object.assign({}, sp), { name: R.name, events: ev => this.onKartEvent(ev, false) }); k.skill = R.top; k.mapColor = sp.color; return k; });
      this.karts = [this.player].concat(this.rivals);
      this.bot = this.rivals[0]; this.botSpec = this.botSpecs[0];                 // compatibilidade com código antigo
      this.ais = this.rivals.map(k => new Bot(k, this.track)); this.ai = this.ais[0];
      // grid de 8 vagas (config em metros): o jogador larga em CFG.PLAYER_SLOT
      const si = def.startIdx, G = this.track.grid, ps = Math.min(CFG.PLAYER_SLOT || 0, G.length - 1); let gi = 0;
      this.karts.forEach(k => { const slot = k === this.player ? ps : (gi === ps ? ++gi : gi); if (k !== this.player) gi++; const g = G[slot % G.length]; k.place(this.track, si + g[0], g[1]); k.draftS = { t: 0, cool: 0 }; });
      this.karts.forEach(k => k.startProg = k.progress);
      this.botStartProg = this.bot.progress;
      }
      UI.Mini.build(this.track, { player: this.spec.color, bot: this.botColor });
      Env.setBlockers(this.track.blockers);
      this.cam.ang = this.player.ang; this.cam.yaw = 0; this.cam.pitch = 0;
      document.body.classList.toggle('moto', !!(this.player.m && this.player.m.moto));
      this.wrongT = 0;
      if (this.lite) this.setLite(true);
      if (window.Items && Items.warm) try { Items.warm(this.karts); } catch (e) { console.warn('[itens] aquecer', e); }   // modelos dos itens entram na pré-compilação
      this.buildKartLamps(scene);   // luzes de verdade dos faróis dos rivais (antes da pré-compilação: o nº de luzes não muda depois)
      // níveis de detalhe dos rivais (models/lod.js): calculados agora, atrás da cortina; a troca é feita no kartCull
      if (window.KartLOD) try { const r = KartLOD.prepare(this.karts.map(k => k.m)); if (r) console.info('[lod] ' + r.parts + ' peças em ' + r.ms.toFixed(0) + ' ms; triângulos por nível: ' + [r.tri0, r.tri1, r.tri2].map(x => (x / 1000).toFixed(0) + ' mil').join(' / ')); } catch (e) { console.warn('[lod]', e); }
      this.precompile(scene);
      if (window.Items && Items.parkWarm) Items.parkWarm();   // fantasmas do giro já compilados: saem de dentro dos karts
      // vitrine e pódio não aparecem durante a corrida: saem da GPU (voltam sozinhos quando forem desenhados de novo)
      try { const n = hibernate(window.Showroom && Showroom.scene, scene) + hibernate(window.Podium && Podium.scene, scene);
        console.info('[memória] pista montada: ' + (st.cpuFreedMB || 0).toFixed(1) + ' MB de vértices só na GPU; ' + n + ' recursos da vitrine/pódio liberados da GPU'); } catch (e) { console.warn('[memória] hibernar', e); }
    },
    // compila agora (atrás da cortina) os shaders de tudo que a pista pode mostrar, inclusive o que está escondido
    // (faróis, chamas do turbo, blocos distantes do cenário, contornos): nada compila depois, no meio da corrida
    precompile(scene) {
      try {
        const hidden = []; scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
        renderer.compile(scene, camera);
        // 2ª versão dos shaders: sem os holofotes (veja spotGate). Os dois conjuntos ficam prontos, então trocar de um
        // para o outro no meio da corrida (anoitecer, túnel) não compila nada
        const sp = this.spots = []; scene.traverse(o => { if (o.isSpotLight && !o.castShadow) sp.push(o); });
        if (sp.length) { sp.forEach(L => { L.visible = false; }); renderer.compile(scene, camera); sp.forEach(L => { L.visible = true; }); }
        hidden.forEach(o => { o.visible = false; });
        this._spotOn = true; this._spotT = performance.now();
      } catch (e) { console.warn('[pré-compilação]', e); }
    },
    // HOLOFOTES SÓ QUANDO ACESOS. Faróis dos rivais, o seu farol e os postes (até 10 SpotLights no Circuito Clássico)
    // entram na conta de luz de TODO pixel e vértice iluminado da cena, mesmo com intensidade 0. De dia (e fora dos túneis)
    // estão todos apagados: aí eles saem da cena de luz (visible = false) e os shaders sem holofote (pré-compilados) assumem.
    // Acendem no mesmo quadro em que alguma intensidade passa de 0 (a luz nasce do zero, sem salto); apagam 2 s depois
    // de tudo zerar. Visual idêntico, só sem a conta inútil.
    spotGate() {
      const sp = this.spots; if (!sp || !sp.length) return;
      let any = false; for (let i = 0; i < sp.length; i++) if (sp[i].intensity > 1e-4 && sp[i].parent) { any = true; break; }
      const now = performance.now(); if (any) this._spotT = now;
      const on = any || now - (this._spotT || 0) < 2000;
      if (on !== this._spotOn) { this._spotOn = on; for (let i = 0; i < sp.length; i++) sp[i].visible = on; }
    },
    dispose() {
      if (!this.scene) return;
      this.scene.remove(camera); if (window.PBatch) PBatch.warp = null;
      if (window.Items) Items.dispose();                              // tira caixas/itens da cena antes de limpar geometrias
      (this.karts || []).forEach(k => k && !k._handedOff && k.m.pilot && k.m.pilot.dispose());
      if (this.fill) { this.fill.dispose(); this.fill = null; }
      if (this.track && this.track.dispose) this.track.dispose();      // texturas de reflexo/refração da água da pista (render targets)
      const keep = new Set([Fx.glowTex(), Fx.softTex(), Fx.puffTex(), Fx.starTex(), Toon.gradient()].concat(window.Smoke ? Smoke.textures() : []));   // texturas da fumaça são reaproveitadas entre corridas
      if (this.player) this.player.m.group.traverse(o => { if (o.material && o.material.map) keep.add(o.material.map); });
      [Pilot.tpl && Pilot.tpl.map, Pilot.tpl && Pilot.tpl.normalMap, KartMats.tread(false), KartMats.tread(true)].forEach(t => t && keep.add(t));
      // dispose completo: todas as texturas do material (normalMap, alphaMap, uniforms...), não só map/emissiveMap.
      // Texturas de render target (mapa de ambiente dos karts, reflexo) nunca: não dá para reenviá-las.
      const done = new Set();
      this.scene.traverse(o => { if (o.geometry) o.geometry.dispose();
        eachMat(o, m => { matTextures(m, t => { if (!keep.has(t) && !done.has(t) && reuploadable(t)) { done.add(t); t.dispose(); } }); m.dispose(); }); });
      if (this.hideFinishBoard) this.hideFinishBoard();
      this.scene = null; this.track = null; this.player = this.bot = null; this.karts = []; this.rivals = []; this.ais = []; this.spots = null;
    },
    // n cores bem diferentes da cor do jogador (as mais contrastantes primeiro)
    rivalColors(hex, n) {
      const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl);
      const score = h => { const o = {}; new THREE.Color(h).getHSL(o); const dh = Math.min(Math.abs(o.h - hsl.h), 1 - Math.abs(o.h - hsl.h)); return dh * 2 + Math.abs(o.l - hsl.l); };
      const list = CFG.KART_COLORS.map(k => k.hex).filter(h => h.toLowerCase() !== hex.toLowerCase()).sort((a, b) => score(b) - score(a));
      const first = this.botColorFor(hex), out = [first].concat(list.filter(h => h !== first));
      while (out.length < n) out.push(out[out.length % list.length]);
      return out.slice(0, n);
    },
    botColorFor(hex) {
      const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl);
      const opts = CFG.KART_COLORS.map(k => k.hex).filter(h => { const o = {}; new THREE.Color(h).getHSL(o); const dh = Math.min(Math.abs(o.h - hsl.h), 1 - Math.abs(o.h - hsl.h)); return dh > 0.18 || Math.abs(o.l - hsl.l) > 0.3; });
      return opts[0] || '#2a5ce8';
    },
    onKartEvent(ev, isPlayer, arg) {
      if (ev === 'bump' && isPlayer) this.cam.shake = Math.min(0.6, this.cam.shake + 0.35);
      if (ev === 'land' && isPlayer) { const L = (CFG.CAMERA && CFG.CAMERA.FX && CFG.CAMERA.FX.LAND !== undefined) ? CFG.CAMERA.FX.LAND : 1; this.cam.dipV = (this.cam.dipV || 0) - 7 * L; }   // câmera afunda ao cair
      if (!isPlayer) return;
      const S = UI.Sfx;
      if (ev === 'miniTurbo') { if (S.miniTurbo) S.miniTurbo(arg || 1); else S.boost(); this.boostFire(arg || 1); }   // turbo do drift: som e câmera por nível
      else if (ev === 'driftLevel') { if (S.driftLevel) S.driftLevel(arg || 1); }
      else if (ev === 'boost') S.boost();
      else if (ev === 'spinBoost') { S.bump(6); S.boost(); this.cam.shake = Math.min(0.5, (this.cam.shake || 0) + 0.25); }   // batida que dá turbo (hover)
      else if (ev === 'hoverOn') { if (S.tone) try { S.tone(320, 880, 0.35, 'sine', 0.06); S.tone(480, 1320, 0.3, 'triangle', 0.04); } catch (e) { } }
      else if (ev === 'trick') { if (S.trick) S.trick(); }
      else if (ev === 'trickLand') { if (S.trickLand) S.trickLand(); else S.boost(); this.cam.shake = Math.min(0.5, (this.cam.shake || 0) + 0.22); }
      else if (ev === 'curtain') waterFlash();
      else if (ev === 'bump') S.bump(); else if (ev === 'land') S.land(); else if (ev === 'driftStart') S.drift(); else if (ev === 'coin') S.coin();
      else if (ev === 'lap' && this.state === 'race') {
        const l = this.player.lap;
        if (l === CFG.LAPS) { S.finalLap(); } else if (l > 1 && l <= CFG.LAPS) { S.lap(); }   // sem mensagens na tela (só o som)
      }
    },

    // ---------------- fluxo de telas ----------------
    // abertura (depois do carregamento)
    toIntro() {
      this.state = 'intro'; UI.screen('intro');
      Intro.start(Object.assign({}, Custom.spec));
    },
    // menu principal. fromIntro: a logo desliza da abertura para o canto; da corrida: cortina
    toMenu(fromIntro) {
      const go = () => {
        if (this.sc || document.body.classList.contains('showcase')) { this.sc = null; Env.cinema(false); document.body.classList.remove('showcase'); clearTimeout(this._scT); if (this.scUI) { this.scUI.bar.classList.remove('on'); this.scUI.fade.style.opacity = '0'; } }   // saiu no meio do showcase
        this.state = 'menu'; UI.screen('menu'); UI.Fairy.hide(); Cine.hide(true); UI.countNum(''); Env.hideFlare(); Podium.stop(); this.dispose(); this.cup = null;
        $('signal').hidden = true; Showroom.setRig('menu'); UI.menuKart(Custom.spec); if (Intro.karts) Intro.dispose();
        try { hibernate(window.Podium && Podium.scene, Showroom.scene); } catch (e) { }   // pódio fora da tela: sai da GPU
      };
      if (fromIntro === true || this.state === 'garage' || this.state === 'menu') go(); else blackFade(go);   // saindo da corrida/pódio: tela preta (fade in/out)
    },
    // garagem: mesma vitrine 3D, a câmera desliza para o rig da garagem
    toGarage() {
      this.state = 'garage'; UI.screen('garage'); Showroom.setRig('garage'); Garage.enter();
    },
    newGame() {
      this.mode = UI.mode; this.diff = UI.diff; this.speedCls = UI.speedCls || CFG.SPEED_DEFAULT; this.trackIdx = UI.trackIdx; CFG.LAPS = UI.laps;
      if (this.mode === 'cup' && CFG.CUP_ENABLED !== true) this.mode = 'single';   // Copa Kartec: "Em breve" (desativada)
      this.spec = Object.assign({}, Custom.spec); this.botSpec = null;
      UI.transition(() => {
        if (this.mode === 'cup') { this.cup = { round: 0, results: [] }; this.startRace(CFG.CUP.order[0]); }
        else { this.cup = null; this.startRace(this.trackIdx); }
      });
    },
    startRace(trackIdx) {
      this.hideFinishBoard();
      const td = CFG.TRACKS[trackIdx]; if (td && td.laps && !this.online) CFG.LAPS = td.laps;   // Vale da Cascata: 1 volta (~7 min)
      this.curTrack = trackIdx; this.load(trackIdx);
      UI.screen('race'); this.cd = { t: 0, step: 0, early: false };
      this.race = { time: 0, endT: 0, position: k => this.racePos(k) };
      UI.countNum(''); UI.cupInfo('');   // sem "Copa Kartec · x/3" no HUD
      if (!this.online && CFG.SHOWCASE !== false) this.startShowcase(td); else this.beginCountdown();
    },
    // contagem regressiva (depois do showcase da pista)
    beginCountdown() {
      this.state = 'countdown'; this.cd = { t: 0, step: 0, early: false };
      $('signal').hidden = false; UI.Fairy.show(); Cine.show();
      PL.request();   // sem o nome da pista na tela: a largada fica livre para a Fatecxie
      $('help').classList.remove('fade'); clearTimeout(this._hf); this._hf = setTimeout(() => $('help').classList.add('fade'), 9000);
    },
    // ---------------- SHOWCASE DA PISTA (antes da contagem) ----------------
    // Câmera fechada (FOV baixo, cara de lente tele) passando por alguns cantos do mapa, com corte suave (piscada preta)
    // entre as tomadas e uma faixa preta translúcida embaixo com o nome da pista. Não dá para pular (o jogador sempre vê o mapa).
    // Tomadas: 4 pontos fixos do alto (trecho, panorama, reta, grid de largada); só o shake suave mexe a câmera.
    // syncLeft (online): segundos até o fim da pré-visualização pelo relógio do servidor (todos veem a mesma tomada juntos)
    startShowcase(def, syncLeft) {
      const tr = this.track, N = tr.N, si = def.startIdx || 0, ds = (tr.length || N * 4) / N, P = this.player;
      const wrap = i => ((Math.round(i) % N) + N) % N;
      // posição e direção INTERPOLADAS entre os nós da pista (antes arredondava para o nó: a câmera andava aos pulinhos)
      const _s = { x: 0, y: 0, z: 0 }, _t = { x: 0, y: 0, z: 0 };
      const lerpN = (arr, i, out) => { const u = ((i % N) + N) % N, a = Math.floor(u), f = u - a, A = arr[a], B = arr[(a + 1) % N];
        out.x = A.x + (B.x - A.x) * f; out.y = (A.y || 0) + ((B.y || 0) - (A.y || 0)) * f; out.z = A.z + (B.z - A.z) * f; return out; };
      const S = i => ({ ...lerpN(tr.S, i, _s) }), T = i => { const t = lerpN(tr.T, i, _t), l = Math.hypot(t.x, t.z) || 1; return { x: t.x / l, y: 0, z: t.z / l }; };
      const gy = (x, z, y0) => { let h = tr.heightAt ? tr.heightAt(x, z) : 0; if (!isFinite(h)) h = y0 || 0; return h; };
      const roadY = i => { if (tr.hAt) return (tr.roadBase || 0) + tr.hAt(((i % N) + N) % N); const p = S(i); return gy(p.x, p.z, p.y || 0); };   // altura do asfalto (relevo + pontes)
      const side = (i, o) => { const p = S(i), t = T(i); return [p.x + t.z * o, p.z - t.x * o]; };   // ponto ao lado da pista (o > 0: um lado; < 0: o outro)
      const bestSide = (i, o) => { const a = side(i, o), b = side(i, -o); return gy(a[0], a[1]) <= gy(b[0], b[1]) ? 1 : -1; };   // lado mais baixo (câmera não entra no morro)
      const m = n => n / ds;                                                               // metros -> nós da pista
      const V = (x, y, z) => new THREE.Vector3(x, y, z), W = tr.W || 10;
      const shots = [];
      // tomadas FIXAS e do alto (sem travelling): só o shake suave mexe a câmera
      const fixed = (dur, x, z, hUp, look) => { const y = Math.max(gy(x, z), look.y - 2) + hUp, pos = V(x, y, z); return { dur, at: () => [pos, look] }; };
      // TOMADAS ESCOLHIDAS À MÃO (config.js: def.showcase), para pistas em que as automáticas caem em lugar feio (embaixo do
      // elevado, colada nas caixas de item...). Cada ponto é [nó, lateral, altura]: lateral em metros a partir do eixo da pista
      // (> 0: esquerda do piloto) e altura em metros acima do asfalto daquele nó (a câmera nunca fica a menos de 1,5 m do chão).
      // Um marco no lugar do nó usa a posição dele: ['torre', altura acima do chão, dx, dz] (também 'castelo', 'templo', 'lago'
      // = lago da ponte vermelha e 'jardim' = jardim zen da passarela). dx/dz deslocam em metros (eixos do mundo).
      // cam/look = começo da tomada; to/lookTo (opcionais) = fim: a câmera desliza devagar de um para o outro.
      const lmk = id => { if (id === 'torre') return tr.dragonTower;
        const c = (tr.skycuts || []).find(c => c.kind === (id === 'lago' ? 'bridge' : id === 'jardim' ? 'walk' : '')); if (c) return { x: c.cx, z: c.cz };
        return (tr.landmarks || []).find(l => l.id === id); };
      const pt = (q, cam) => {
        if (!q) return null;
        if (typeof q[0] === 'string') { const L = lmk(q[0]); if (L) return V(L.x + (q[2] || 0), q[1] || 0, L.z + (q[3] || 0)); q = [si, 0, q[1] || 0]; }
        const i = ((q[0] % N) + N) % N, [x, z] = side(i, q[1] || 0), y = roadY(i) + (q[2] || 0);
        return V(x, cam ? Math.max(y, gy(x, z, y) + 1.5) : y, z);
      };
      const custom = Array.isArray(def.showcase) && def.showcase.length ? def.showcase : null;
      if (custom) {
        const sum = custom.reduce((a, s) => a + (s.dur || 4), 0), k = (CFG.SHOWCASE_TOTAL || 16.6) / sum;   // total fixo: o servidor online conta com ele
        custom.forEach(s => { const p0 = pt(s.cam, 1), l0 = pt(s.look), p1 = pt(s.to, 1) || p0, l1 = pt(s.lookTo) || l0, P_ = V(0, 0, 0), L_ = V(0, 0, 0);
          shots.push({ dur: (s.dur || 4) * k, at: e => [P_.lerpVectors(p0, p1, e), L_.lerpVectors(l0, l1, e)] }); });
      }
      else {
      { // 1) do alto, ao lado de um trecho, olhando a pista seguir
        const i0 = si + N * 0.24, sd = bestSide(i0, W + 30), [x, z] = side(i0, sd * (W + 30)), j = i0 + m(40), q = S(j);
        shots.push(fixed(4.2, x, z, 18, V(q.x, roadY(j) + 1, q.z))); }
      { // 2) panorama bem alto sobre outro trecho
        const i0 = si + N * 0.5, sd = bestSide(i0, 95), [x, z] = side(i0, sd * 95), j = i0 + m(55), q = S(j);
        shots.push(fixed(4.4, x, z, 30, V(q.x, roadY(j) + 8, q.z))); }   // mira acima da pista: aparece a paisagem
      { // 3) do alto, atrás de uma reta, olhando ao longo dela
        const i0 = si + N * 0.74, p = S(i0 - m(20)), j = i0 + m(45), q = S(j);
        shots.push(fixed(4.0, p.x, p.z, 14, V(q.x, roadY(j) + 1, q.z))); }
      { // 4) grid de largada visto do alto, por trás dos karts: karts na frente e o pórtico da largada ao fundo
        const pp = P.pos.clone(), t = T(si), sd = bestSide(si, 8), x = pp.x - t.x * 30 + t.z * sd * 8, z = pp.z - t.z * 30 - t.x * sd * 8;
        shots.push(fixed(4.0, x, z, 12, V(pp.x + t.x * 4, pp.y + 1, pp.z + t.z * 4))); }
      }
      let acc = 0; shots.forEach(s => { s.t0 = acc; acc += s.dur; });
      this.sc = { t: 0, shots, total: acc, focus: P.pos.clone(), fov0: camera.fov, fov: CFG.SHOWCASE_FOV || 30, cut: 0, day0: Env.dayT };   // FOV único (sem trocas de zoom)
      if (syncLeft !== undefined && this.online) { this.sc.sync = this.online.startAt - 3600; this.sc.t = Math.max(0, acc - syncLeft); }   // quem chega atrasado entra no meio
      this.state = 'showcase'; document.body.classList.add('showcase'); Cine.hide(true);
      Env.cinema(true); if (this.fill && this.fill.cinema) this.fill.cinema(true);   // qualidade máxima: sombra no mapa todo, visão longe, cenário todo com sombra
      // faixa com o nome da pista
      const ui = this.scUI || (this.scUI = (() => {
        const st = document.createElement('style'); st.textContent = `
          body.showcase #hud, body.showcase #help, body.showcase #touch, body.showcase #signal, body.showcase #rivalTag, body.showcase #mini, body.showcase #speedo, body.showcase #pos { visibility: hidden !important; }
          #scBar { position: fixed; left: 0; right: 0; bottom: 9vh; z-index: 30; pointer-events: none; padding: 1.6vh 0 1.8vh; background: rgba(0, 0, 0, .52);
            display: flex; flex-direction: column; align-items: center; gap: .3vh; opacity: 0; transform: translateY(14px); transition: opacity .45s ease, transform .55s cubic-bezier(.2, .8, .3, 1); }
          #scBar.on { opacity: 1; transform: none; }
          #scBar b { font: 700 clamp(22px, 4.2vw, 54px)/1 'Fredoka', 'Titan One', system-ui, sans-serif; color: #fff; letter-spacing: .04em; text-shadow: 0 2px 10px rgba(0, 0, 0, .45); }
          #scBar span { font: 800 clamp(11px, 1.25vw, 16px)/1 'Nunito', system-ui, sans-serif; color: rgba(255, 255, 255, .78); letter-spacing: .32em; text-transform: uppercase; }
          #scBar i { position: absolute; right: 2.2vw; bottom: 1.2vh; font: 700 11px/1 'Nunito', system-ui, sans-serif; font-style: normal; color: rgba(255, 255, 255, .55); letter-spacing: .08em; }
          #scFade { position: fixed; inset: 0; z-index: 29; background: #000; opacity: 0; pointer-events: none; }`;
        document.head.appendChild(st);
        const bar = document.createElement('div'); bar.id = 'scBar'; bar.innerHTML = '<b></b><span></span>'; document.body.appendChild(bar);
        const fade = document.createElement('div'); fade.id = 'scFade'; document.body.appendChild(fade);
        return { bar, fade }; })());
      ui.bar.querySelector('b').textContent = def.name || 'Pista';
      ui.bar.querySelector('span').textContent = CFG.LAPS + (CFG.LAPS === 1 ? ' volta' : ' voltas');
      ui.bar.classList.remove('on'); clearTimeout(this._scT); this._scT = setTimeout(() => ui.bar.classList.add('on'), 450);
      this.showcaseCam(this.sc.t);
    },
    showcaseCam(t) {
      const S = this.sc; let k = S.shots.length - 1; for (let i = 0; i < S.shots.length; i++) if (t < S.shots[i].t0 + S.shots[i].dur) { k = i; break; }
      const sh = S.shots[k], u = Math.max(0, Math.min(1, (t - sh.t0) / sh.dur)), e = u * u * (3 - 2 * u) * 0.3 + u * 0.7;   // movimento contínuo e constante, só um pouco suave nas pontas
      const [pos, look] = sh.at(e);
      // suavização entre quadros (tira tremidas de desnível do terreno); no corte de tomada vai direto
      const dt = Math.max(0, Math.min(0.1, t - (S.lastT === undefined ? t : S.lastT))); S.lastT = t;
      if (!S.cp || k !== S.cut) { S.cp = pos.clone(); S.cl = look.clone(); }
      else { const a = 1 - Math.exp(-6 * dt); S.cp.lerp(pos, a); S.cl.lerp(look, a); }
      camera.position.copy(S.cp); camera.up.set(0, 1, 0); camera.lookAt(S.cl);
      if (camera.fov !== S.fov) { camera.fov = S.fov; camera.updateProjectionMatrix(); }
      // shake suave e orgânico (câmera na mão): soma de senos lentos de frequências "quebradas", em posição e rotação
      const w = t + 7.3;
      camera.translateX(0.05 * Math.sin(w * 0.9) + 0.025 * Math.sin(w * 2.3 + 1.7));
      camera.translateY(0.04 * Math.sin(w * 1.1 + 0.6) + 0.02 * Math.sin(w * 2.9 + 2.2));
      camera.rotateX(0.0035 * Math.sin(w * 1.3 + 0.3) + 0.0015 * Math.sin(w * 3.1 + 1.1));
      camera.rotateY(0.0045 * Math.sin(w * 0.8 + 2.0) + 0.0015 * Math.sin(w * 2.6));
      camera.rotateZ(0.0025 * Math.sin(w * 0.7 + 0.9));
      if (k !== S.cut) { S.cut = k; if (UI.Sfx && UI.Sfx.tone) UI.Sfx.tone(260, 110, 0.28, 'sine', 0.035); }   // "vush" baixinho no corte
      S.focus.copy(S.cl);
      // piscada preta nos cortes (e saindo da tela de carregar / indo para a contagem)
      const tin = t - sh.t0, tout = sh.t0 + sh.dur - t, F = 0.3;
      const a = Math.max(k === 0 ? 0 : 1 - tin / F, 1 - tout / F, 0);
      this.scUI.fade.style.opacity = Math.min(1, a).toFixed(3);
    },
    showcaseStep(dt) {
      const S = this.sc; if (S.sync) S.t = Math.max(S.t, S.total - (S.sync - Net.serverNow()) / 1000); else S.t += dt;   // online: tempo do servidor
      Env.dayT = S.day0;   // relógio do dia parado durante o showcase: as tomadas têm a mesma luz e a largada sai na hora da pista (time)
      if (S.t >= S.total) this.endShowcase();                                              // sem pular: o showcase vai até o fim
    },
    endShowcase() {
      const ui = this.scUI; document.body.classList.remove('showcase'); clearTimeout(this._scT);
      if (ui) { ui.bar.classList.remove('on'); ui.fade.style.transition = 'opacity .3s ease'; ui.fade.style.opacity = '0'; setTimeout(() => { ui.fade.style.transition = ''; }, 350); }
      if (this.sc) { camera.fov = this.sc.fov0; camera.updateProjectionMatrix(); }
      Env.cinema(false); if (this.fill && this.fill.cinema) this.fill.cinema(false);
      this.sc = null; this.beginCountdown();
    },
    racePos(k) {
      const ks = this.karts, score = x => x.finished ? 1e9 - x.finishTime : x.progress;
      return 1 + ks.filter(o => o !== k && score(o) > score(k)).length;
    },
    countdown(dt) {
      const c = this.cd; if (this.online && this.online.startAt) c.t = 3.6 + (Net.serverNow() - this.online.startAt) / 1000; else c.t += dt;
      // contagem só no sinaleiro da Fatecxie (sem números na tela): vermelho -> amarelo -> verde = largada
      const marks = [[1.2, 0], [2.4, 1], [3.6, 2]];
      while (c.step < marks.length && c.t >= marks[c.step][0]) {
        const lamp = marks[c.step][1], go = lamp === 2; UI.Fairy.setLamp(lamp, this.track); UI.Sfx.count(go, c.step);
        if (c.step === 1 && Input.on('up')) c.early = true;              // acelerou já no amarelo: perde a largada turbo
        if (go) {
          this.state = 'race';
          if (Input.on('up') && !c.early) { this.player.boostT = 1.0; this.player.speed = CFG.PHYS.MAX * 0.8; UI.Sfx.boost(); }
          if (!this.online) this.rivals.forEach((b, i) => { const good = Math.random() < 0.45; b.boostT = good ? 0.5 : 0; b.speed = CFG.PHYS.MAX * (good ? 0.45 : 0.18 + Math.random() * 0.14); });   // só parte do pelotão acerta a largada turbo
          setTimeout(() => UI.Fairy.leave(), 450); Cine.hide();   // "já": barras saem e o HUD volta
        }
        c.step++;
      }
    },
    // tempo do bot quando a corrida acaba antes de ele cruzar a linha: estimado pela velocidade média dele
    estTime(B) {
      const tr = this.track; if (B.finished) return { t: B.finishTime, est: false };
      const done = Math.max(1, B.progress - B.startProg), left = Math.max(0, (CFG.LAPS + 1) * tr.N - B.progress);
      const avg = done / Math.max(1, this.race.time); return { t: this.race.time + left / Math.max(avg, 1), est: true };
    },
    botTime() { return this.estTime(this.bot); },
    // PLACAR DA CHEGADA (lado direito): quem já cruzou a linha, em ordem, com o tempo; quem ainda corre aparece apagado
    finishBoard() {
      let el = this._fb;
      if (!el) { const st = document.createElement('style');
        st.textContent = '#finishBoard{position:fixed;right:max(18px,env(safe-area-inset-right));top:50%;transform:translateY(-50%) translateX(30px);opacity:0;z-index:5;pointer-events:none;width:min(540px,40vw);font-size:clamp(13px,min(1.95vw,2.6vh),25px);font-family:"Titan One","Arial Black",sans-serif;transition:opacity .4s ease,transform .4s ease}' +
          '#finishBoard.on{opacity:1;transform:translateY(-50%)}#finishBoard h3{margin:0 0 .5em;font-size:1.33em;color:#fff;text-shadow:0 2px 0 #0c0c0e,0 0 10px rgba(0,0,0,.5);letter-spacing:1px}' +
          '#finishBoard .r{display:flex;align-items:center;gap:.55em;margin:.33em 0;padding:.4em .67em;border-radius:.8em;background:rgba(18,18,28,.72);border:3px solid rgba(255,255,255,.12);color:#fff;font-size:1em;position:relative;overflow:hidden;transition:opacity .3s}' +
          '#finishBoard .r.me{background:rgba(255,77,94,.85);border-color:#fff}#finishBoard .r.run{opacity:.45}#finishBoard .p{width:1.9em;text-align:center;font-size:1.2em}#finishBoard .d{width:.8em;height:.8em;border-radius:50%;border:3px solid #fff;flex:none}' +
          '#finishBoard .n{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#finishBoard .t{font-variant-numeric:tabular-nums}#finishBoard .r.in{animation:fbIn .45s cubic-bezier(.2,1.3,.4,1) both}#finishBoard .r.new{animation:fbArr .6s cubic-bezier(.2,1.5,.4,1) both}#finishBoard .r.new::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 20%,rgba(255,255,255,.75) 45%,transparent 70%);transform:translateX(-120%);animation:fbSweep .7s ease-out .25s forwards}#finishBoard .r.new .p{animation:fbNum .5s cubic-bezier(.2,1.8,.4,1) .15s both}#finishBoard .r.new .t{animation:fbTime .5s ease-out .3s both}#finishBoard .r.new{box-shadow:0 0 0 0 rgba(255,214,90,.9);animation:fbArr .6s cubic-bezier(.2,1.5,.4,1) both,fbRing 1s ease-out .2s}@keyframes fbIn{from{opacity:0;transform:translateX(60px)}to{opacity:1;transform:none}}@keyframes fbArr{0%{opacity:0;transform:translateX(110%) scale(.9)}60%{opacity:1;transform:translateX(-4%) scale(1.06)}100%{transform:none}}@keyframes fbSweep{to{transform:translateX(120%)}}@keyframes fbNum{from{transform:scale(2.2);opacity:0}to{transform:none;opacity:1}}@keyframes fbTime{from{opacity:0;transform:translateY(60%)}to{opacity:1;transform:none}}@keyframes fbRing{from{box-shadow:0 0 0 0 rgba(255,214,90,.9)}to{box-shadow:0 0 0 14px rgba(255,214,90,0)}}';
        st.textContent += 'body.raceDone #hud,body.raceDone #touch,body.raceDone #itemSlot,body.raceDone #rocketWarn,body.raceDone #speedo3d,body.raceDone #boost3d{display:none!important}';
        document.head.appendChild(st); el = this._fb = document.createElement('div'); el.id = 'finishBoard'; document.body.appendChild(el); }
      document.body.classList.add('raceDone');   // chegada: some o HUD da corrida, fica só o placar
      if (!this._fbBanner) { this.finishBanner(); this._fbT0 = performance.now(); }
      if (this.finishPhase() <= 0) return;   // a tabela só monta depois que o CHEGADA! sai
      const ks = this.karts.slice(), fin = ks.filter(k => k.finished).sort((a, b) => a.finishTime - b.finishTime), run = ks.filter(k => !k.finished).sort((a, b) => b.progress - a.progress);
      const key = fin.map(k => k.name).join('|') + '#' + run.length;
      if (key !== this._fbKey) { const first = !this._fbKey, seen = this._fbSeen || (this._fbSeen = new Set()); this._fbKey = key;
        // 1ª vez: todas as linhas entram em cascata; depois só quem acabou de cruzar a linha ganha a animação de chegada
        const row = (k, i, done) => { const nw = done && !first && !seen.has(k); if (done) seen.add(k);
          return '<div class="r' + (k === this.player ? ' me' : '') + (done ? '' : ' run') + (first ? ' in' : nw ? ' new' : '') + '"' + (first ? ' style="animation-delay:' + (i * 0.08).toFixed(2) + 's"' : '') + '><span class="p">' + (i + 1) + 'º</span><span class="d" style="background:' + (k.mapColor || '#fff') + '"></span><span class="n">' + (k === this.player ? 'Você' : (k.name || 'Piloto')) + '</span><span class="t">' + (done ? fmt(k.finishTime) : '…') + '</span></div>'; };
        el.innerHTML = '<h3>CHEGADA</h3>' + fin.map((k, i) => row(k, i, true)).join('') + run.map((k, i) => row(k, fin.length + i, false)).join(''); }
      if (this.finishPhase() > 0 && !el.classList.contains('on')) el.classList.add('on');
    },
    // "CHEGADA!" grande no meio da tela quando o jogador cruza a linha: entra com um pulo, brilho correndo pelas
    // letras, estrelinhas e um halo pulsando; fica ~2,6 s e sai subindo e sumindo
    // 0 enquanto o CHEGADA! está na tela; depois vai de 0 a 1 em 0,6 s (tabela entra e a câmera desliza pro lado)
    finishPhase() { if (!this._fbT0) return 0; const k = ((performance.now() - this._fbT0) / 1000 - 3.2) / 0.6; return k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k); },
    finishBanner() {
      this._fbBanner = true;
      if (!document.getElementById('finishBannerCss')) { const st = document.createElement('style'); st.id = 'finishBannerCss';
        // A palavra é desenhada 6 vezes, uma por cima da outra, cada cópia é uma CAMADA da palavra inteira:
        //   .h borda de metal clara (iluminada em cima) + espessura e sombra   .o contorno preto sólido
        //   .s reflexo metálico sobre o contorno preto (só o brilho; onde a fonte tem falha aparece o preto de baixo)
        //   .x lateral 3D (cópias empilhadas para baixo)
        //   .l filete claro em volta da letra   .t face (quadriculado em cima sumindo num tom forte e liso embaixo)
        // Assim o contorno de uma letra nunca passa por cima da letra vizinha. As 6 cópias usam as mesmas animações e
        // atrasos, então andam juntas: .c faz a entrada (cai girando 360° no eixo X), .f a flutuação (sobe e desce).
        // O .w inteiro passa por hue-rotate em loop (a cor vai trocando; o preto continua preto).
        const ext = []; for (let k = 1; k <= 9; k++) ext.push('0 ' + (k * 0.012).toFixed(3) + 'em 0 #7a1a00');
        st.textContent = '#finishBanner{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:6;pointer-events:none;text-align:center;font-family:"Titan One","Arial Black",sans-serif;--fs:clamp(52px,10.5vw,150px)}' +
          '#finishBanner .fbW{display:inline-block;position:relative;animation:fbHue 4s linear infinite, fbOut .45s cubic-bezier(.5,0,1,.5) 2.75s forwards}' +
          '#finishBanner .fbRow{display:flex;align-items:center;perspective:900px;font-size:var(--fs)}#finishBanner .fbRow+.fbRow{position:absolute;left:0;top:0;right:0;bottom:0}' +
          '#finishBanner .fbC{display:inline-block;font-size:var(--fs);line-height:1;margin:0 .006em;transform:translateY(var(--y)) rotate(var(--r));animation:fbFlip .8s cubic-bezier(.3,1.25,.5,1) both;animation-delay:var(--d)}' +
          '#finishBanner .fbF{display:block;animation:fbBob 1.6s ease-in-out infinite;animation-delay:var(--b)}' +
          '#finishBanner b{display:block;font-weight:400}' +
          '#finishBanner .fbH{filter:drop-shadow(0 .04em 0 #5a5f66) drop-shadow(0 .025em 0 #141414) drop-shadow(0 .06em .06em rgba(0,0,0,.35))}' +
          '#finishBanner .fbH b,#finishBanner .fbS b{padding:.25em;margin:-.25em;color:transparent;-webkit-background-clip:text;background-clip:text}' +
          '#finishBanner .fbH b{-webkit-text-stroke:.4em transparent;background-image:linear-gradient(180deg,#fff 0%,#fff 16%,#e4e8ec 26%,#a3a9b0 48%,#6d727a 76%,#c3c8ce 92%)}' +
          '#finishBanner .fbO{filter:drop-shadow(0 .025em 0 #141414) drop-shadow(0 -.025em 0 #141414) drop-shadow(.025em 0 0 #141414) drop-shadow(-.025em 0 0 #141414)}#finishBanner .fbO b{color:#141414;-webkit-text-stroke:.24em #141414}' +
          '#finishBanner .fbS b{-webkit-text-stroke:.2em transparent;background-image:linear-gradient(180deg,rgba(185,190,198,.95) 8%,rgba(95,100,108,.75) 20%,rgba(30,31,34,0) 38%,rgba(30,31,34,0) 68%,rgba(105,110,118,.7) 88%)}' +
          '#finishBanner .fbX b{color:#7a1a00;text-shadow:' + ext.join(',') + '}' +
          '#finishBanner .fbL b{color:#ffd27a;-webkit-text-stroke:.06em #ffd27a}' +
          '#finishBanner .fbT b{color:transparent;-webkit-background-clip:text;background-clip:text;' +
          'background-image:linear-gradient(0deg,#e02800 0%,#e83000 28%,rgba(240,60,0,0) 62%),' +
          'conic-gradient(rgba(200,50,0,.42) 25%,transparent 0 50%,rgba(200,50,0,.42) 0 75%,transparent 0),' +
          'linear-gradient(180deg,#ffc04a 0%,#ff9a24 40%,#ff6a14 70%,#e83000 100%);background-size:100% 100%,.16em .16em,100% 100%}' +
          '@keyframes fbFlip{0%{transform:translateY(-1.6em) rotate(var(--r)) rotateX(-360deg) scale(.7);opacity:0}15%{opacity:1}70%{transform:translateY(calc(var(--y) + .05em)) rotate(var(--r)) rotateX(0) scale(1.08,.9)}100%{transform:translateY(var(--y)) rotate(var(--r)) rotateX(0) scale(1)}}' +
          '@keyframes fbBob{0%,100%{transform:translateY(-.045em)}50%{transform:translateY(.045em)}}' +
          '@keyframes fbHue{from{filter:hue-rotate(0deg)}to{filter:hue-rotate(360deg)}}' +
          '@keyframes fbOut{0%{transform:scale(1);opacity:1}30%{transform:scale(1.06)}100%{transform:scale(.2) translateY(-30px);opacity:0}}';
        document.head.appendChild(st); }
      let el = document.getElementById('finishBanner'); if (el) el.remove();
      el = document.createElement('div'); el.id = 'finishBanner';
      // giro e altura de cada letra (dá o ar "desenhado à mão"); a exclamação fica mais inclinada
      const tilt = [[-7, -2], [4, 3], [-3, -3], [5, 2], [-4, -1], [3, 3], [-2, -2], [10, -4]];
      const word = [...'CHEGADA!'].map((ch, i) => { const [r, y] = tilt[i % tilt.length];
        return '<span class="fbC" style="--r:' + r + 'deg;--y:' + (y / 100) + 'em;--d:' + (i * 0.07).toFixed(2) + 's;--b:' + (-i * 0.2).toFixed(2) + 's"><span class="fbF"><b>' + ch + '</b></span></span>'; }).join('');
      el.innerHTML = '<span class="fbW">' + ['fbH', 'fbO', 'fbS', 'fbX', 'fbL', 'fbT'].map(c => '<span class="fbRow ' + c + '">' + word + '</span>').join('') + '</span>';
      document.body.appendChild(el); clearTimeout(this._fbBT); this._fbBT = setTimeout(() => { if (el.parentNode) el.remove(); }, 3400);
    },
    hideFinishBoard() { this._fbBanner = false; this._fbT0 = 0; this._fbSeen = null; const fbn = document.getElementById('finishBanner'); if (fbn) fbn.remove(); if (this._fb) { this._fb.classList.remove('on'); this._fbKey = ''; } document.body.classList.remove('raceDone'); if (camera.view && camera.view.enabled) camera.clearViewOffset(); this.pAuto = null; this.fcam = null; if (this.race) this.race.allT = 0; },
    endRace() {
      this.hideFinishBoard();
      const P = this.player, def = CFG.TRACKS[this.curTrack];
      this.karts.forEach(k => { if (k.m) k.m.group.visible = true; });   // nenhum rival fica escondido na vista orbital / pódio
      const rec = UI.Records.set(def.id, P.finishTime);
      const all = this.karts.map((k, i) => { const e = k === P ? { t: P.finishTime, est: false } : this.estTime(k);
        return { i, name: k.name, color: k.mapColor, spec: k === P ? this.spec : this.botSpecs[i - 1], player: k === P, t: e.t, est: e.est }; });
      if (!this.cup) {
        const rows = all.slice().sort((a, b) => a.t - b.t).map(r => ({ name: r.name, color: r.color, spec: r.spec, player: r.player, kart: this.karts[r.i], a: def.name, b: fmt(r.t), note: r.est ? 'tempo estimado' : '' }));
        UI.transition(() => this.toPodium(rows, false, rec)); return;
      }
      this.cup.results.push({ track: this.curTrack, times: all.map(r => r.t), est: all.map(r => r.est) });
      const tot = all.map((r, i) => this.cup.results.reduce((s, x) => s + x.times[i], 0));
      const rows = all.map((r, i) => ({ name: r.name, color: r.color, spec: r.spec, player: r.player, a: fmt(r.t), b: fmt(tot[i]), tot: tot[i], note: r.est ? 'tempo estimado nesta pista' : '' })).sort((a, b) => a.tot - b.tot);
      const last = this.cup.round === CFG.CUP.order.length - 1, me = rows.findIndex(r => r.player);
      const lead = me === 0 ? 'Você lidera a Copa por ' + (rows[1].tot - rows[0].tot).toFixed(2) + ' s.' : rows[0].name + ' lidera a Copa; você está em ' + (me + 1) + 'º, a ' + (rows[me].tot - rows[0].tot).toFixed(2) + ' s.';
      this.state = 'round'; UI.screen('round'); UI.Fairy.hide(); Cine.hide(true); Env.hideFlare(); $('signal').hidden = true;
      UI.round({ round: this.cup.round + 1, total: CFG.CUP.order.length, trackName: def.name, rows, last, note: (rec ? 'Novo recorde nesta pista! ' : '') + lead });
      this.cupTotals = tot; this.cupAll = all;
    },
    nextRound() {
      if (!this.cup) return;
      if (this.cup.round === CFG.CUP.order.length - 1) {
        const t = this.cupTotals, n = this.cup.results.length;
        const rows = this.cupAll.map((r, i) => ({ name: r.name, color: r.color, spec: r.spec, player: r.player, kart: this.karts && this.karts[i], a: n + ' pistas', b: fmt(t[i]), tot: t[i], note: this.cup.results.some(x => x.est[i]) ? 'inclui tempo estimado' : '' })).sort((a, b) => a.tot - b.tot);
        UI.transition(() => this.toPodium(rows, true, false)); return;
      }
      this.cup.round++; UI.transition(() => this.startRace(CFG.CUP.order[this.cup.round]));
    },
    // ---------- FARÓIS DOS RIVAIS QUE ILUMINAM ----------
    // Um SpotLight por rival custaria caro (cada luz pesa em todo material da cena). Aqui há um conjunto FIXO de luzes
    // (Massinha 0, Baixa 1, Média 2, Alta+ 3) que é passado, a cada 0,25 s, para os rivais acesos mais perto da câmera.
    // A luz acende/apaga suave ao trocar de dono. O nº de luzes nunca muda durante a corrida: nada recompila.
    buildKartLamps(scene) {
      this.physLights = !!renderer.physicallyCorrectLights;
      const pr = window.Settings && Settings.s ? Settings.s.gfx.preset : 'auto', N = { massinha: 0, low: 1, medium: 2 }[pr] ?? 3;
      this.kLamps = [];
      for (let i = 0; i < N; i++) { const L = new THREE.SpotLight(0xfff0c8, 0, 55, 0.7, 0.6, 1.1); L.castShadow = false; L.userData.dynamic = true; L.target.userData.dynamic = true;
        scene.add(L, L.target); this.kLamps.push({ L, k: null, a: 0 }); }
      this.kLampT = 0;
    },
    stepKartLamps(dt) {
      const P = this.kLamps; if (!P || !P.length || !this.rivals) return;
      const cam = window.Fx && Fx.cam, v = this._klV || (this._klV = new THREE.Vector3()), tg = this._klT || (this._klT = new THREE.Vector3());
      if ((this.kLampT -= dt) <= 0 && cam) { this.kLampT = 0.25;
        const cp = cam.position, want = this.rivals.filter(k => k.m && k.m.lampFront && (k._nf || 0) > 0.02 && k.m.group.visible)
          .map(k => [k, (k.pos.x - cp.x) ** 2 + (k.pos.z - cp.z) ** 2]).filter(a => a[1] < 140 * 140).sort((a, b) => a[1] - b[1]).slice(0, P.length).map(a => a[0]);
        P.forEach(p => { if (p.k && !want.includes(p.k)) p.k = p.a > 0.02 ? p.k : null; p.leaving = !!p.k && !want.includes(p.k); });
        want.filter(k => !P.some(p => p.k === k)).forEach(k => { const f = P.find(p => !p.k); if (f) { f.k = k; f.a = 0; f.leaving = false; } }); }
      const base = this.physLights ? 260 : 3.2;
      P.forEach(p => { const k = p.k;
        p.a = Math.max(0, Math.min(1, p.a + (p.leaving || !k ? -dt * 4 : dt * 3)));
        if (!k) { p.L.intensity = 0; return; }
        if (p.leaving && p.a <= 0) { p.k = null; p.L.intensity = 0; return; }
        const g = k.m.group; v.copy(k.m.lampFront); g.localToWorld(v); p.L.position.copy(v);
        tg.copy(k.m.lampAim || tg.set(0, 0, 18)); g.localToWorld(tg); p.L.target.position.copy(tg); p.L.target.updateMatrixWorld();
        p.L.intensity = base * (k._nf || 0) * p.a; });
    },
    // tira o modelo do kart da cena da corrida e zera as poses (o pódio passa a ser o dono dele)
    handOff(k) {
      if (!k || !k.m || k._handedOff) return null; const m = k.m; k._handedOff = true;
      if (m.group.parent) m.group.parent.remove(m.group); m.group.visible = true;
      if (window.KartLOD) KartLOD.set(m, 0);   // o pódio mostra o modelo completo
      m.group.position.set(0, 0, 0); m.group.rotation.set(0, 0, 0); m.pivot.position.set(0, 0, 0); m.pivot.rotation.set(0, 0, 0);
      m.body.position.set(0, 0, 0); m.body.rotation.set(0, 0, 0); m.body.scale.set(1, 1, 1);
      m.flames.forEach(f => f.visible = false); m.headGlows.forEach(g => g.material.opacity = 0); m.setNight(0); if (m.setLamps) m.setLamps(0);
      m.group.traverse(o => { if (o.userData.cs0) o.castShadow = true; }); m._cast = null;   // pódio: todas as peças com sombra de novo
      if (m.headL) { m.headL.intensity = 0; if (m.headL.parent) m.headL.parent.remove(m.headL); if (m.headL.target && m.headL.target.parent) m.headL.target.parent.remove(m.headL.target); m.headL = null; }
      if (k._outl) k._outl.forEach(o => o.visible = !this.lite);
      return m;
    },
    toPodium(rows, cup, rec) {
      this.paused = false;
      this.state = 'podium'; UI.screen('podium'); UI.podium(Object.assign({ rows, cup: !!cup }, cup && typeof cup === 'object' ? cup : {})); UI.Fairy.hide(); Cine.hide(true); Env.hideFlare(); $('signal').hidden = true;
      // os karts da corrida vão inteiros para o pódio (mesmos modelos e shaders já compilados: sem travada)
      // pódio com o tema da pista (Parque Sakura = festival japonês com fogos e dragão)
      const td = CFG.TRACKS[this.curTrack];
      Podium.start(rows.map(r => ({ name: r.name, color: r.color, spec: r.spec, player: r.player, model: r.kart ? this.handOff(r.kart) : null })), td && td.id);
      this.dispose();
    },

    // ---------------- quadro ----------------
    update(dt) {
      if (this.state === 'boot') return;
      if (this.state === 'intro') { if (Intro.phase === 'film') Intro.step(dt); else { Intro.step(dt); Showroom.step(dt); } UI.Sfx.step(null, false); return; }
      if (this.state === 'menu' || this.state === 'garage' || this.state === 'lobby') { Showroom.step(dt); if (this.state === 'lobby' && Net.connected) Net.tick(); UI.Sfx.step(null, false); return; }
      if (this.state === 'podium') { Podium.step(dt); UI.Sfx.step(null, false); return; }
      // pausa (só fora do online): a corrida congela inteira; os motores ficam em silêncio
      if (this.paused && !this.online) { UI.Sfx.step(null, false); return; }
      const P = this.player, tr = this.track;
      if (this.state === 'round') { this.cam.ang += dt * 0.4; tr.update(dt, performance.now() / 1000); Fx.step(dt); Env.step(dt, P.pos, tr, this.karts); this.orbitCam(); if (this.fill) this.fill.update(dt, camera.position, Env.fogFar); UI.Sfx.step(null, false); return; }
      const racing = this.state === 'race' || this.state === 'finish', ON = this.online;
      if (ON) Net.tick();
      if (this.state === 'countdown') this.countdown(dt);
      else if (this.state === 'showcase' && this.sc) this.showcaseStep(dt);   // showcase: o resto do quadro roda igual à contagem (karts, pilotos, motores, som)
      if (racing) this.race.time = ON ? Math.max(0, Net.raceTime()) : this.race.time + dt;
      // menu aberto (pausa/configurações) no online: a corrida segue, mas o kart não recebe comandos
      let inP = this.state === 'finish' || this.state === 'waiting' || this.state === 'showcase' || P.finished || UI.modal ? { up: false, down: false, steer: 0, drift: false } : Input.read();
      // terminou: o kart do jogador segue sozinho (piloto automático = o mesmo cérebro dos bots), sem drift
      if (P.finished && (this.state === 'finish' || this.state === 'waiting')) { if (!this.pAuto) this.pAuto = new Bot(P, this.track); const a = this.pAuto.think(dt, this.karts.filter(o => o !== P), P.progress); inP = { up: true, down: false, steer: a.steer, drift: false }; }
      this.inP = inP;   // o velocímetro 3D usa a direção e o drift deste quadro
      const K = this.karts;
      if (ON) {
        // online: o SEU kart roda em tempo real (subpassos de 1/60 s se o quadro demorar) -> mesma velocidade
        // de jogo em qualquer aparelho e tempos de volta comparáveis entre os jogadores
        const real = Math.min(0.1, this.rawDt || dt), n = Math.max(1, Math.ceil(real / (1 / 60) - 1e-6)), h = real / n;
        for (let i = 0; i < n; i++) P.update(h, inP, racing);
        this.netStep(dt, racing);
      } else {
        P.update(dt, inP, racing);
        this.rivals.forEach((k, i) => { const inp = this.ais[i].think(dt, this.karts.filter(o => o !== k), P.progress); if (k.finished) inp.drift = false; k.update(dt, inp, racing); });   // quem terminou segue andando
        for (let a = 0; a < K.length; a++) for (let b = a + 1; b < K.length; b++) Kart.collidePair(K[a], K[b]);
      }
      safe('turbo', () => this.boostStep(dt, inP, racing));
      if (window.Items) safe('itens', () => Items.update(dt, K, this.state === 'race'));
      if (tr.collectCoins) K.forEach(k => tr.collectCoins(k));
      if (this.state === 'race') { (ON ? [P] : K).forEach(k => this.slipstream(dt, k)); this.wrongWay(dt, P); }
      (ON ? [P] : K).forEach(k => { if (racing && !k.finished && k.lap > CFG.LAPS) { k.finished = true; k.finishTime = this.race.time;
        if (k === P) { const first = this.racePos(P) === 1; void first; UI.Sfx.fanfare(); this.state = 'finish'; this.race.endT = 0;
          if (ON) { Net.send({ t: 'finish', raceId: ON.raceId, time: this.race.time }); setTimeout(() => { if (this.state === 'finish' && this.online) UI.toast('Aguardando os outros pilotos…', 4000); }, 2400); } } } });
      if (this.state === 'finish') this.finishBoard();
      if (this.state === 'finish' && !ON) { this.race.endT += dt; if (this.rivals.every(b => b.finished)) this.race.allT = (this.race.allT || 0) + dt;
        if ((this.race.allT || 0) > 10 || (!this.rivals.every(b => b.finished) && this.race.endT > 25)) this.endRace(); }   // todos chegaram: placar fica 10 s antes do pódio   // espera todos chegarem (até 25 s) e mostra o placar mais um pouco
      if (!this.scene || this.state === 'round' || this.state === 'podium') return;   // a corrida acabou neste quadro
      tr.update(dt, performance.now() / 1000);
      Fx.step(dt);
      Env.step(dt, this.state === 'showcase' && this.sc ? this.sc.focus : (tr.warp ? (tr.warp.world(P.pos, P.idx, this._wFocus || (this._wFocus = new THREE.Vector3())), this._wFocus) : P.pos), tr, this.karts);   // no showcase: sombras/luz onde a câmera está olhando; pista que gira: onde o kart é desenhado
      if (this.fill) this.fill.update(dt, camera.position, Env.fogFar);
      this.kartLod(dt);
      UI.Fairy.step(dt, camera); Cine.step(dt, camera);
      UI.hud(P, this.rivals, this.race);
      UI.Sfx.step(P, true, this.rivals);
      if (this.state === 'showcase' && this.sc) this.showcaseCam(this.sc.t); else this.updateCamera(dt);
    },
    // vácuo: colado atrás do outro por ~1 s = empurrão
    // ---------------- online ----------------
    _ns: {},
    netStep(dt, racing) {
      const O = this.online, P = this.player, t = Net.raceTime(), now = performance.now();
      O.acc += this.rawDt || dt;
      if (now - (O.hudT || 0) > 1000) { O.hudT = now; UI.cupInfo(this.onlineTag() + ' · ' + Math.round(Net.rtt) + ' ms'); }
      if (racing && O.acc >= 1 / Net.SEND_HZ) { O.acc = Math.min(O.acc - 1 / Net.SEND_HZ, 1 / Net.SEND_HZ); Net.sendState(P, t); }
      this.rivals.forEach(k => {
        if (Net.sample(k.netId, t, this._ns)) k.applyNet(this._ns, dt);
        else k.pose(dt, 0, false, false, false, k.track.groundAt(k.pos, k.idx, k.ang));   // ainda no grid
        if (!racing || k.gone) return;
        // batida com outro jogador: o seu kart reage na hora; o impulso dele vai pela rede (no máx. ~8x/s por par)
        const res = Kart.resolve(P, k, true, false);
        if (res) { O.hitAt[k.netId] = now;
          if (now - (O.sentAt[k.netId] || 0) > 120 && res.j > 0.4) { O.sentAt[k.netId] = now; Net.send({ t: 'bump', to: k.netId, ix: res.nx * res.j * res.ib, iz: res.nz * res.j * res.ib, lever: res.lb, j: res.j }); } }
      });
    },
    // impulso calculado por outro jogador para o SEU kart (só vale se você não detectou a mesma batida agora)
    netBump(m) {
      const O = this.online, P = this.player; if (!O || !P || (this.state !== 'race' && this.state !== 'finish')) return;
      if (performance.now() - (O.hitAt[m.from] || 0) < 200) return;
      Kart.applyRemoteImpulse(P, m.ix, m.iz, m.lever);
      if (m.j > 3) { this.onKartEvent('bump', true); for (let i = 0; i < 6; i++) Fx.spark(P.pos.x, P.pos.y + 0.8, P.pos.z, (Math.random() - 0.5) * 8, 2 + Math.random() * 4, (Math.random() - 0.5) * 8, 0xffe08a, 0.22, 0.3); }
    },
    // ---- fluxo da corrida online (chamado pelo online.js) ----
    // texto do HUD no online: "Online · Copa 2/3 · Sala"
    onlineTag() { const c = this.online && this.online.cup; return 'Online · ' + (c ? 'Copa ' + c.round + '/' + c.total + ' · ' : '') + (Net.room ? Net.room.name : ''); },
    onlinePrepare(prep) {
      this.online = { raceId: prep.raceId, startAt: 0, acc: 0, hitAt: {}, sentAt: {}, cup: prep.cup || null }; UI.stopRoundCountdown(); this.paused = false;
      this.mode = 'online'; this.cup = null; this.trackIdx = prep.track; CFG.LAPS = prep.laps; this.speedCls = prep.speed || 'kartec'; this.spec = Object.assign({}, Custom.spec);   // servidor antigo (sem classe): velocidade clássica
      UI.transition(() => {
        Podium.stop(); this.curTrack = prep.track; this.load(prep.track, { online: prep.grid });
        UI.screen('race'); this.state = 'waiting'; this.cd = { t: 0, step: 0, early: false };
        this.race = { time: 0, endT: 0, position: k => this.racePos(k) };
        $('signal').hidden = false; UI.countNum(''); UI.Fairy.show(); Cine.show(); UI.cupInfo(this.onlineTag());
        if (!prep.cup) UI.toast('Aguardando todos carregarem…', 2500); PL.request();
        Net.send({ t: 'loaded', raceId: prep.raceId });
      });
    },
    onlineGo(m) {
      if (!this.online || m.raceId !== this.online.raceId) return;
      this.online.startAt = m.startAt; Net.resetRace(m.startAt, m.raceId);
      const go = () => this.onlineIntro();
      if (this.state === 'waiting') go(); else setTimeout(() => { if (this.state === 'waiting') go(); }, 300);
    },
    // pré-visualização da pista no online: o MESMO showcase do modo solo (tomadas, faixa com o nome, piscadas) e a mesma
    // contagem da Fatecxie. O servidor reserva o tempo antes da largada; a apresentação termina exatamente 3,6 s antes do
    // "VAI!" (início da contagem). Sem tempo suficiente (servidor antigo, chegou muito atrasado): direto para a contagem.
    onlineIntro() {
      const O = this.online; if (!O || !O.startAt) { this.beginCountdown(); return; }
      const left = (O.startAt - 3600 - Net.serverNow()) / 1000, td = CFG.TRACKS[this.curTrack];
      if (CFG.SHOWCASE !== false && td && this.player && left > 1.5) { UI.Fairy.hide(); this.startShowcase(td, left); }
      else this.beginCountdown();
    },
    // volta para uma corrida JÁ EM ANDAMENTO (página recarregada/aba reaberta): mesma pista e grid, relógio da
    // largada do servidor e o kart no último ponto que o servidor recebeu (mesma volta, mesma posição na pista)
    onlineResume(m) {
      this.online = { raceId: m.raceId, startAt: m.startAt, acc: 0, hitAt: {}, sentAt: {}, cup: m.cup || null }; this.paused = false;
      this.mode = 'online'; this.cup = null; this.trackIdx = m.track; CFG.LAPS = m.laps; this.speedCls = m.speed || 'kartec'; this.spec = Object.assign({}, Custom.spec);
      Net.resetRace(m.startAt, m.raceId);
      UI.transition(() => {
        Podium.stop(); this.curTrack = m.track; this.load(m.track, { online: m.grid });
        UI.screen('race'); this.race = { time: 0, endT: 0, position: k => this.racePos(k) };
        UI.cupInfo(this.onlineTag());
        (m.finished || []).forEach(([id, t]) => this.onlineFinished({ id, time: t }));
        const P = this.player, mine = (m.finished || []).find(f => f[0] === Net.id);
        if (m.me) { try { this.restoreKart(P, m.me); } catch (e) { console.error('[resume]', e); } }
        if (Net.serverNow() < m.startAt) {                                   // ainda na contagem: ela continua sincronizada
          UI.countNum(''); this.onlineIntro();                               // pré-visualização (se ainda der tempo) ou contagem
        } else {                                                             // já largou: direto para a corrida
          this.state = 'race'; this.cd = { t: 99, step: 4, early: true };
          $('signal').hidden = true; UI.countNum(''); Cine.hide(true); this.race.time = Math.max(0, Net.raceTime());
        }
        if (mine) { P.finished = true; P.finishTime = mine[1]; this.state = 'finish'; this.race.endT = 0; UI.toast('Aguardando os outros pilotos…', 4000); }
        else UI.toast('De volta à corrida!', 1600);
        PL.request();
      });
    },
    // coloca o kart no ponto salvo sem perder as voltas: acha o nó da pista pelo progresso e corrige o
    // progresso/volta em múltiplos de N (a pista tem N nós por volta)
    restoreKart(k, s) {
      if (!isFinite(s.prog)) return;
      const def = CFG.TRACKS[this.curTrack], tr = this.track, N = tr.N || def.N, si = def.startIdx;
      k.place(tr, si, 0); const p0 = k.progress;
      const node = (((si + Math.round(s.prog - p0)) % N) + N) % N;
      k.place(tr, node, 0);
      const laps = Math.round((s.prog - k.progress) / N);
      if (laps) {
        k.progress += laps * N;
        const d = Object.getOwnPropertyDescriptor(k, 'lap');              // "lap" guardado no kart (e não calculado) acompanha
        if (d && 'value' in d && typeof k.lap === 'number') k.lap += laps;
      }
      if ([s.x, s.y, s.z, s.ang, s.mvAng].every(isFinite)) { k.pos.set(s.x, s.y, s.z); k.ang = s.ang; k.mvAng = s.mvAng; }
      k.speed = 0;
    },
    onlineFinished(m) { const k = this.rivals && this.rivals.find(x => x.netId === m.id); if (k) { k.finished = true; k.finishTime = m.time; } },
    onlineLeft(id) {
      const k = this.rivals && this.rivals.find(x => x.netId === id); if (!k || !this.scene) return;
      k.gone = true; k.m.group.visible = false; this.scene.remove(k.m.group); Net.remote.delete(id);
      UI.toast(k.name + ' saiu da corrida', 1800);
    },
    onlineResults(rows, cup) {
      if (!this.online) return; const P = this.player;
      const kartOf = id => id === Net.id ? P : (this.rivals || []).find(x => x.netId === id && !x.gone);
      if (cup) { this.onlineCup(cup, kartOf); return; }
      const ui = rows.map(r => { const me = r.id === Net.id;
        return { name: me ? r.name + ' (você)' : r.name, color: r.spec.color, spec: r.spec, player: me, kart: kartOf(r.id), a: '', b: r.time != null ? fmt(r.time) : (r.left ? 'saiu' : 'não terminou') }; });
      UI.transition(() => this.toPodium(ui, false, false));
    },
    // Copa online: entre as corridas mostra a classificação (a próxima pista larga sozinha, todos continuam na sala);
    // depois da última, o pódio final pela soma dos pontos
    onlineCup(cup, kartOf) {
      this.paused = false;
      const name = s => s.id === Net.id ? s.name + ' (você)' : s.name, S = cup.standings || [];
      if (!cup.final) {
        const rows = S.map(s => ({ name: name(s), color: s.spec.color, spec: s.spec, player: s.id === Net.id,
          a: s.racePos ? s.racePos + 'º · +' + s.racePts : (s.raceTime == null ? 'não terminou' : '—'), b: s.pts + ' pts' }));
        const me = S.findIndex(s => s.id === Net.id), lead = me === 0 ? 'Você lidera a Copa!' : me > 0 ? 'Você está em ' + (me + 1) + 'º, a ' + (S[0].pts - S[me].pts) + ' pts do líder.' : '';
        UI.transition(() => {
          this.state = 'round'; UI.screen('round'); UI.Fairy.hide(); Cine.hide(true); Env.hideFlare(); $('signal').hidden = true; UI.countNum('');
          UI.round({ online: true, round: cup.round, total: cup.total, trackName: CFG.TRACKS[cup.track].name, rows, head: ['Nesta corrida', 'Pontos'], last: false });
          UI.roundCountdown(Math.max(1000, (cup.next || 9000) - 600), lead);
        });
        return;
      }
      const rows = S.map(s => ({ name: name(s), color: s.spec.color, spec: s.spec, player: s.id === Net.id, kart: kartOf(s.id), a: fmt(s.time), b: s.pts + ' pts' }));
      const win = rows[0] && rows[0].player;
      UI.transition(() => this.toPodium(rows, { head: ['Tempo somado', 'Pontos'],
        sub: win ? 'Mais pontos somando as três pistas. O troféu de ouro é seu.' : 'Na Copa online vale a soma dos pontos de cada corrida (10, 8, 6, 5, 4, 3, 2, 1). Desempate pelo menor tempo somado.' }, false));
    },
    leaveOnline(toMenu) { this.online = null; this.mode = UI.mode; if (toMenu) this.toMenu(); },
    // LOD dos karts: o contorno de tinta (casco invertido = metade dos triângulos e das chamadas de desenho de cada
    // kart) só aparece perto da câmera; longe ele mal ocupa pixels. Reavaliado 4x por segundo.
    kartLod(dt) {
      this._lodT = (this._lodT || 0) - dt; if (this._lodT > 0) return; this._lodT = 0.1;
      const cp = camera.position, P = this.player;
      this.karts.forEach(k => {
        if (!k._outl) { k._outl = []; k.m.group.traverse(o => { if (o.material && o.material.userData && o.material.userData.outline) k._outl.push(o); }); }
        const d2 = k.pos.distanceToSquared(cp), cine = this.state === 'showcase', near = cine || (!this.lite && (k === this.player || d2 < 55 * 55));   // showcase: contorno em todos
        if (k._near !== near) { k._near = near; k._outl.forEach(o => o.visible = near); }
        // visibilidade dos rivais: kartCull (todo quadro, antes de desenhar)
      });
    },
    // vácuo: colado atrás de qualquer kart por ~1 s = empurrão (vale para todos os 8)
    slipstream(dt, a) {
      const s = a.draftS, isPlayer = a === this.player; s.cool -= dt;
      if (s.cool > 0 || a.speed < CFG.PHYS.MAX * 0.48 || a.air) { s.t = Math.max(0, s.t - dt * 2); return; }
      const sa = Math.sin(a.ang), ca = Math.cos(a.ang); let behind = false;
      for (const b of this.karts) { if (b === a) continue; const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, fwd = dx * sa + dz * ca;
        if (fwd > 4 && fwd < 18 && Math.abs(dx * ca - dz * sa) < 2.6) { behind = true; break; } }
      if (!behind) { s.t = Math.max(0, s.t - dt * 2); return; }
      s.t += dt;
      if (isPlayer && Math.random() < 0.5) Fx.puff('glow', a.pos.x + (Math.random() - 0.5) * 3, a.pos.y + 1 + Math.random() * 2, a.pos.z + (Math.random() - 0.5) * 3, -sa * 18, 0, -ca * 18, 0xffffff, 0.35, 0.05, 0.25, 0.7);
      if (s.t > 1.1) { a.boostT = Math.max(a.boostT, 0.8); s.t = 0; s.cool = 3; if (isPlayer) { UI.Sfx.boost(); } }
    },
    wrongWay(dt, k) {
      const t = this.track.T[k.idx], dot = Math.sin(k.ang) * t.x + Math.cos(k.ang) * t.z;
      if (dot < -0.3 && Math.abs(k.speed) > 5) { this.wrongT += dt; if (this.wrongT > 1.2) { UI.Sfx.wrong(); this.wrongT = -1.5; } } else this.wrongT = Math.min(0, this.wrongT + dt);
    },
    orbitCam() {
      const P = this.player, c = this.cam, d = 17 * CAMC.DIST / 12.5;   // volta da chegada: mesma proporção da lente tele
      camera.position.set(P.pos.x - Math.sin(c.ang) * d, P.pos.y + 6.5 * CAMC.HEIGHT / 5.6, P.pos.z - Math.cos(c.ang) * d); camera.lookAt(P.pos.x, P.pos.y + 1.5, P.pos.z);
      if (camera.fov !== CAMC.FOV) { camera.fov = CAMC.FOV; camera.updateProjectionMatrix(); }
    },
    // CÂMERAS DA CHEGADA (estilo transmissão de TV): câmeras PARADAS e longe, espalhadas em volta da pista. Cada plano
    // nasce num ponto fixo (na frente, atrás, do lado, lá no alto) e só gira para acompanhar o kart; a troca é um corte
    // seco (sem deslizar de uma câmera para a outra). Troca a cada ~3,5 s ou antes, se o kart ficar longe demais.
    finishCam(dt) {
      const P = this.player, tr = this.track, F = this.fcam || (this.fcam = { t: 99, i: -1, pos: new THREE.Vector3(), fov: 30 });
      const SH = [
        { ahead: 60, side: 18, up: 8, fov: 15 },     // longe na frente, de lado, um pouco alto
        { ahead: -30, side: 9, up: 13, fov: 19 },    // atrás e alto (o kart vai embora)
        { ahead: 22, side: 3, up: 42, fov: 21 },     // lá do alto (aérea)
        { ahead: 28, side: 36, up: 5, fov: 12 },     // longe do lado, lente tele
        { ahead: 75, side: 5, up: 3, fov: 10 }       // bem longe de frente, quase no chão
      ];
      F.t += dt;
      const far = F.i >= 0 && F.pos.distanceTo(P.pos) > 130;
      if (F.i < 0 || F.t > 3.5 || far) { F.i = (F.i + 1) % SH.length; F.t = 0;
        const s = SH[F.i], fx = Math.sin(P.mvAng), fz = Math.cos(P.mvAng), rx = Math.cos(P.mvAng), rz = -Math.sin(P.mvAng), sd = Math.random() < 0.5 ? -1 : 1;
        F.pos.set(P.pos.x + fx * s.ahead + rx * s.side * sd, 0, P.pos.z + fz * s.ahead + rz * s.side * sd);
        let gy = P.pos.y; try { const g = tr && tr.groundAt ? tr.groundAt(F.pos, P.idx, P.ang) : null; if (g && isFinite(g.h)) gy = Math.max(gy, g.h); } catch (e) { }
        F.pos.y = gy + s.up; F.fov = s.fov; }
      camera.position.copy(F.pos); camera.lookAt(P.pos.x, P.pos.y + 1.0, P.pos.z);
      // enquadra o kart no terço da esquerda: desloca a "janela" da lente para a direita (o kart vai para a esquerda)
      const w = innerWidth, h = innerHeight, off = Math.round(w * 0.24 * this.finishPhase());
      if (!camera.view || !camera.view.enabled || camera.view.offsetX !== off || camera.view.fullWidth !== w || camera.fov !== F.fov * 1.35) { camera.fov = F.fov * 1.35; camera.setViewOffset(w, h, off, 0, w, h); camera.updateProjectionMatrix(); }
    },
    updateCamera(dt) {
      const P = this.player, c = this.cam;
      // zoom do turbo é um "avanço" da câmera em direção ao kart (o FOV fica como sempre foi):
      // desfaz o avanço do quadro anterior antes de calcular a câmera normal
      if (c.zoomOff) { camera.position.sub(c.zoomOff); c.zoomOff = null; }
      if (this.state === 'finish' && P && P.finished) { this.finishCam(dt); return; }   // terminou: planos cinematográficos do próprio kart
      if (this.state === 'finish') { c.ang += dt * 0.6; this.orbitCam(); return; }
      c.ang += wrapA(P.mvAng - c.ang) * Math.min(1, 5 * dt);
      // C segurado: câmera vira 180° na hora (à frente do kart, olhando para trás); soltou, volta na hora
      if (Input.on('look') && !UI.modal && (this.state === 'race' || this.state === 'countdown')) { this.lookBackCam(dt); return; }
      if (!c.drag && !(PL.locked() && performance.now() - (c.lookT || 0) < 2500)) { c.yaw *= Math.max(0, 1 - 2 * dt); c.pitch *= Math.max(0, 1 - 2 * dt); }
      const spN = Math.min(1.3, Math.abs(P.speed) / CFG.PHYS.MAX), a = c.ang + c.yaw, dist = CAMC.DIST * c.zoom, h = (CAMC.HEIGHT * (1 - spN * 0.1) + c.pitch * 8 * CAMC.HEIGHT / 5.6) * c.zoom;   // câmera desce um pouco na velocidade
      // ---- jogos de câmera (CFG.CAMERA.FX) ----
      // convenção: ang crescendo = virando para a ESQUERDA; no drift para a esquerda o bico aponta mais à esquerda que o movimento (slip > 0)
      const CF = Object.assign({ ROLL: 1, SWING: 1.4, LAND: 1, AIR: 1 }, CAMC.FX || {}), live = this.state === 'race' && !P.finished;
      { const yr = c.prevAng === undefined ? 0 : Math.max(-3, Math.min(3, wrapA(c.ang - c.prevAng) / Math.max(dt, 1e-3))); c.prevAng = c.ang;
        const slip = live && P.drifting ? Math.max(-1, Math.min(1, wrapA(P.ang - P.mvAng) / 0.7)) : 0;   // ângulo físico da derrapagem (~0,28 rad neutro)
        c.driftS = (c.driftS || 0) + (slip - (c.driftS || 0)) * Math.min(1, 3.5 * dt);           // lado do drift, suavizado
        const rollT = live ? Math.max(-0.11, Math.min(0.11, yr * 0.022 * spN + c.driftS * 0.06)) * CF.ROLL : 0;
        c.roll = (c.roll || 0) + (rollT - (c.roll || 0)) * Math.min(1, 4 * dt); }
      // no drift a câmera abre para o lado de fora da curva: aparece a lateral do kart derrapando
      const sw = c.driftS * CF.SWING, rx = -Math.cos(c.ang) * sw, rz = Math.sin(c.ang) * sw;
      const tx = P.pos.x - Math.sin(a) * dist + rx, tz = P.pos.z - Math.cos(a) * dist + rz; let ty = Math.max(P.pos.y + h, 1.5);
      const tr = this.track, ceil = tr.ceilingAt ? Math.min(tr.ceilingAt({ x: tx, z: tz }, P.idx), tr.ceilingAt(camera.position, P.idx)) : Infinity;   // túnel: câmera não passa do teto
      // câmera mais longe: no alto de uma subida o chão atrás do kart pode ficar acima dela -> nunca abaixo do chão + 1,5 m
      if (tr.groundAt) { const gnd = tr.groundAt({ x: tx, y: ty, z: tz }, P.idx, a); if (gnd && isFinite(gnd.h)) ty = Math.max(ty, gnd.h + 1.5); }
      ty = Math.min(ty, ceil);
      const k = Math.min(1, 8 * dt), ky = P.air && live ? Math.min(1, 8 * dt / (1 + 2 * CF.AIR)) : k;   // no ar a câmera sobe mais devagar (flutua)
      camera.position.x += (tx - camera.position.x) * k; camera.position.z += (tz - camera.position.z) * k; camera.position.y += (ty - camera.position.y) * ky;
      // afundada da aterrissagem: mola (o impulso vem do evento 'land' em onKartEvent)
      c.dipV = (c.dipV || 0) + (-90 * (c.dipY || 0) - 11 * (c.dipV || 0)) * dt; c.dipY = (c.dipY || 0) + c.dipV * dt; c.dipY = Math.max(-1.2, Math.min(0.6, c.dipY));
      if (Math.abs(c.dipY) > 1e-4) camera.position.y += c.dipY;
      if (c.lookBack) { c.lookBack = false; camera.position.set(tx, ty, tz); }      // acabou de soltar o C: volta direto, sem deslizar
      if ((this.state === 'countdown' && this.cd.t < 0.05) || this.state === 'waiting') camera.position.set(tx, ty, tz);
      camera.position.y = Math.min(camera.position.y, ceil);
      camera.lookAt(P.pos.x + Math.sin(c.ang) * 4, P.pos.y + 2, P.pos.z + Math.cos(c.ang) * 4);
      if (CAMC.TILT) camera.rotateX(-CAMC.TILT * Math.PI / 180);                           // inclinada um pouco para baixo
      if (Math.abs(c.roll) > 1e-4) camera.rotateZ(c.roll);                                  // inclinação para dentro da curva / do drift
      if (c.shake > 0.01) { camera.position.x += (Math.random() - 0.5) * c.shake; camera.position.y += (Math.random() - 0.5) * c.shake; c.shake *= Math.max(0, 1 - 6 * dt); }
      // tremidinha fina acima de 75% da velocidade (sensação de velocidade, sem enjoar)
      if (spN > 0.75 && !P.air && (!window.Settings || Settings.g.shake)) { const v = (spN - 0.75) * 0.09; camera.position.y += (Math.random() - 0.5) * v; camera.position.x += (Math.random() - 0.5) * v * 0.6; }
      const fov = this.speedFov(P);   // FOV fixo da lente tele (não abre mais com a velocidade nem com o turbo)
      if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
      // zoom do turbo: entra com "soco" (mola rápida) e volta suave (mola amortecida); 10% = câmera 10% mais perto
      const B = this.boost;
      if (B) { const k = B.zT > 1 ? 260 : 40, d = B.zT > 1 ? 20 : 12.6;
        B.zv += (k * (B.zT - B.zoom) - d * B.zv) * dt; B.zoom += B.zv * dt;
        const z = Math.max(0.9, Math.min(1.45, B.zoom));
        if (Math.abs(z - 1) > 1e-4) {
          const look = new THREE.Vector3(P.pos.x + Math.sin(c.ang) * 4, P.pos.y + 2, P.pos.z + Math.cos(c.ang) * 4);
          c.zoomOff = look.sub(camera.position).multiplyScalar(1 - 1 / z);
          camera.position.add(c.zoomOff);
        } }
      this.scene.fog.far = Env.fogFar - (P.boostT > 0 ? 80 : 0); this.scene.fog.near = this.scene.fog.far * Env.fogNearK;
    },
    // FOV da velocidade (o mesmo na câmera normal e na visão traseira)
    speedFov(P) { return CAMC.FOV; },   // antes: 60 + até 16 com a velocidade, x1,45 no turbo (o "FOV puxado para trás")
    // visão traseira: mesma altura, distância, FOV de velocidade, tremidinha e névoa do turbo da câmera normal,
    // só que na frente do kart olhando para trás (não perde a sensação de velocidade)
    lookBackCam(dt) {
      const P = this.player, c = this.cam; c.lookBack = true;
      const a = P.ang, spN = Math.min(1.3, Math.abs(P.speed) / CFG.PHYS.MAX), dist = CAMC.DIST * c.zoom, h = CAMC.HEIGHT * (1 - spN * 0.1) * c.zoom;
      const tx = P.pos.x + Math.sin(a) * dist, tz = P.pos.z + Math.cos(a) * dist, tr = this.track;
      const ceil = tr.ceilingAt ? tr.ceilingAt({ x: tx, z: tz }, P.idx) : Infinity;
      camera.position.set(tx, Math.min(Math.max(P.pos.y + h, 1.5), ceil), tz);
      camera.lookAt(P.pos.x - Math.sin(a) * 4, P.pos.y + 2, P.pos.z - Math.cos(a) * 4);
      if (CAMC.TILT) camera.rotateX(-CAMC.TILT * Math.PI / 180);
      if (c.shake > 0.01) { camera.position.x += (Math.random() - 0.5) * c.shake; camera.position.y += (Math.random() - 0.5) * c.shake; c.shake *= Math.max(0, 1 - 6 * dt); }
      if (spN > 0.75 && !P.air && (!window.Settings || Settings.g.shake)) { const v = (spN - 0.75) * 0.09; camera.position.y += (Math.random() - 0.5) * v; camera.position.x += (Math.random() - 0.5) * v * 0.6; }
      if (camera.fov !== this.speedFov(P)) { camera.fov = this.speedFov(P); camera.updateProjectionMatrix(); }   // mesmo FOV fixo da câmera normal
      this.scene.fog.far = Env.fogFar - (P.boostT > 0 ? 80 : 0); this.scene.fog.near = this.scene.fog.far * Env.fogNearK;
    },
    // modo leve: esconde os contornos (metade dos triângulos dos karts e pilotos) na cena atual e nas próximas
    lite: false,
    setLite(on) { this.lite = on;   // o preenchimento de cenário da PRÓXIMA pista também fica mais leve (CFG.FILL.LITE_DENSITY)
      const f = sc => sc && sc.traverse(o => { if (o.material && o.material.userData && o.material.userData.outline) o.visible = !on; }); f(this.scene); if (on) console.info('[desempenho] modo leve ativado: contornos desligados'); },
    // rivais fora da tela não são desenhados (nem na passada da sombra). Os karts usam frustumCulled = false (para não
    // sumirem na borda da tela), então antes os 7 bots eram desenhados em todo quadro, até atrás da câmera.
    // Regra: escondido só se estiver FORA do campo de visão (com 9 m de folga) E a mais de 30 m da câmera.
    // Também define o LOD da animação do piloto (karts.js > animate).
    kartCull() {
      const F = this._frus || (this._frus = new THREE.Frustum()), M = this._pm || (this._pm = new THREE.Matrix4()), S = this._sph || (this._sph = new THREE.Sphere(new THREE.Vector3(), 9));
      camera.updateMatrixWorld(); M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); F.setFromProjectionMatrix(M);
      const cp = camera.position, all = this.state === 'round', LOD = window.KartLOD, geoLod = LOD && !all && this.state !== 'showcase', th = Math.tan(camera.fov * Math.PI / 360);
      for (const k of this.karts) { if (!k || !k.m || k.gone) continue;
        if (k === this.player) { k.m.lod = 0; if (LOD) LOD.set(k.m, 0); this.kartShadows(k, 0); continue; }
        const d2 = k.pos.distanceToSquared(cp); S.center.copy(k.pos);
        const show = !k.boomHidden && (all || d2 < 900 || F.intersectsSphere(S));   // boomHidden: kart explodido pelo foguete (items.js)
        if (k.m.group.visible !== show) k.m.group.visible = show;
        // LOD da geometria pelo tamanho na tela (raio do kart / meia altura da tela), com folga para não ficar trocando:
        // nível 1 abaixo de ~0,24 (~20 m com a lente da corrida), nível 2 abaixo de ~0,085 (~60 m)
        if (show && LOD) { let L = 0; if (geoLod) { const fr = 2.5 / (Math.sqrt(d2) * th + 1e-3), cur = k.m._lodL || 0;
            L = fr < (cur >= 2 ? 0.095 : 0.085) ? 2 : fr < (cur >= 1 ? 0.27 : 0.24) ? 1 : 0; } LOD.set(k.m, L); }
        if (show) this.kartShadows(k, d2);
        k.m.lod = !show ? 3 : all || this.state === 'showcase' ? 0 : d2 > 8100 ? 2 : d2 > 2025 ? 1 : 0; }   // showcase: piloto animado todo quadro
    },
    // SOMBRA DOS KARTS por tamanho na tela. Os karts não têm frustum culling, então antes TODO kart visível entrava na
    // passada da sombra (~30 peças e ~130 mil triângulos cada), mesmo a 200 m, longe da área que a sombra cobre.
    // Agora: kart pequeno na tela (longe) não projeta sombra (com folga entre ligar e desligar, para não piscar), e peças
    // minúsculas (parafusos, frisos: raio < 0,2 m) nunca projetam (o mapa de sombra nem tem resolução para elas).
    // A lista de peças é refeita a cada 3 s (o piloto pode carregar depois do kart). handOff devolve tudo para o pódio.
    kartShadows(k, d2) {
      const m = k.m; if (!m || !m.group) return; const now = performance.now();
      if (!m._cast || now - m._castT > 3000) { m._castT = now; const list = [], heavy = [], s = this._ksV || (this._ksV = new THREE.Vector3());
        m.group.traverse(o => { if (!o.isMesh || !(o.castShadow || o.userData.cs0)) return; for (let p = o; p && p !== m.group; p = p.parent) if (/spinGhost/.test(p.name)) return;
          o.userData.cs0 = true; if (o.userData.csSmall) return;
          const g = (k.m._lodParts && (k.m._lodParts.find(p => p.o === o) || {}).g0) || o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); o.getWorldScale(s);
          if (!o.isSkinnedMesh && g.boundingSphere.radius * Math.max(s.x, s.y, s.z) < 0.2) { o.userData.csSmall = true; o.castShadow = false; return; }
          const t = g.index ? g.index.count / 3 : g.attributes.position.count / 3; (t > 20000 ? heavy : list).push(o); });
        m._cast = list; m._castH = heavy; m._castOn = m._castHOn = null; }
      let on = true, onH = true;
      if (k !== this.player) { const frac = 2.5 / (Math.sqrt(d2) * Math.tan(camera.fov * Math.PI / 360) + 1e-3);   // raio do kart / meia altura da tela
        on = m._castOn === false ? frac > 0.065 : frac > 0.055;
        onH = m._castHOn === false ? frac > 0.14 : frac > 0.12; }   // peças muito pesadas (o piloto, ~55 mil triângulos): só de perto (~35 m)
      if (on !== m._castOn) { m._castOn = on; for (const o of m._cast) o.castShadow = on; }
      onH = onH && on; if (onH !== m._castHOn) { m._castHOn = onH; for (const o of m._castH) o.castShadow = onH; }
    },
    // culling por distância dos blocos da pista: o que passa do fim da névoa fica invisível (4x por segundo).
    // O frustum culling do Three.js já cuida do que está fora do campo de visão.
    cullTrack() {
      const ms = this.mergeStats && this.mergeStats.meshes; if (!ms) return;
      const now = performance.now(); if (now - (this._cullT || 0) < 250) return; this._cullT = now;
      const cp = camera.position, lim = (this.scene.fog ? this.scene.fog.far : 1500) + 150;
      for (const m of ms) {
        const bs = m.geometry.boundingSphere; if (!bs) continue;
        const dx = bs.center.x - cp.x, dz = bs.center.z - cp.z, mt = m.material;
        const off = this.lite && this.state !== 'showcase' && mt && mt.userData && mt.userData.outline;   // modo leve: contornos continuam escondidos
        m.visible = !off && Math.sqrt(dx * dx + dz * dz) - bs.radius < lim;
      }
    },
    render() {
      if (this.state === 'boot') return;
      // logo na tela (e enquanto ela voa para o canto): o 3D fica congelado no último quadro -> a GPU fica só para a animação
      if ((this.state === 'intro' && Intro.phase === 'logo') || (window.Logo && Logo.exiting)) return;
      if (this.state === 'intro' && Intro.phase === 'film') renderer.render(Intro.scene, Intro.cam);
      else if (this.state === 'intro' || this.state === 'menu' || this.state === 'garage' || this.state === 'lobby') { if (Showroom.render) Showroom.render(renderer); else renderer.render(Showroom.scene, Showroom.cam); }   // vitrine: com profundidade de campo (showroom.js)
      else if (this.state === 'podium') renderer.render(Podium.scene, Podium.camera);
      else if (this.scene) {
        // pista que gira (parede / saca-rolha): karts, itens e câmera vão para o lugar "de verdade" só durante o desenho
        const WP = this.track && this.track.warp; if (WP) WP.pre(this, camera);
        this.cullTrack(); this.kartCull(); this.spotGate();
        if (postFX && this.player) { camera.updateMatrixWorld(); const e = camera.matrixWorld.elements, p = this.state === 'showcase' && this.sc ? this.sc.focus : this.player.pos;   // foco do desfoque: seu kart (no showcase: o ponto que a câmera mira)
          postFX.focus = Math.max(4, -((p.x - e[12]) * e[8] + (p.y - e[13]) * e[9] + (p.z - e[14]) * e[10])); }
        if (postFX && postFX.ok && (!this.lite || this.state === 'showcase') && !(window.Settings && Settings.postfxMode() === 'off')) postFX.render(this.scene, camera); else renderer.render(this.scene, camera); this.drawSpeedo(); this.rivalTag();
        if (Shot.want) Shot.take(renderer.domElement, CFG.TRACKS[this.curTrack]);   // F9: print da pista (logo depois de desenhar, antes do quadro ser apagado)
        if (WP) WP.post(camera); }
      if (!this.scene || this.state === 'intro' || this.state === 'menu' || this.state === 'garage' || this.state === 'lobby' || this.state === 'podium') { const t = $('rivalTag'); if (t && !t.hidden) t.hidden = true; }
    },
    // placa (posição + nome) acima do piloto que está logo à frente de você; só ele tem placa
    rivalTag() {
      const el = $('rivalTag'); if (!el) return;
      const P = this.player, hide = () => { if (!el.hidden) el.hidden = true; };
      if (!P || this.state !== 'race' || P.finished) return hide();
      const score = x => x.finished ? 1e9 - x.finishTime : x.progress, ps = score(P);
      let tgt = null, best = Infinity;
      for (const k of this.karts) { if (k === P || !k.pos) continue; const s = score(k); if (s > ps && s < best) { best = s; tgt = k; } }   // o mais perto à frente
      if (!tgt) return hide();
      // só aparece quando ele está muito perto (some devagar entre 26 e 34 unidades de distância)
      const gap = Math.hypot(tgt.pos.x - P.pos.x, tgt.pos.z - P.pos.z), NEAR = 26, FAR = 34;
      if (gap > FAR) return hide();
      camera.updateMatrixWorld();
      const v = this._tagV || (this._tagV = new THREE.Vector3());
      v.set(tgt.pos.x, tgt.pos.y + 3.4, tgt.pos.z); const dist = camera.position.distanceTo(v); v.project(camera);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.05 || v.y > 1.05 || v.y < -1.05) return hide();   // fora da tela ou atrás da câmera
      const p = this.racePos(tgt), key = p + '|' + tgt.name;
      if (key !== this._tagKey) { this._tagKey = key; el.dataset.p = p; el.querySelector('.rp').textContent = p; el.querySelector('.rn').textContent = tgt.name || ('Piloto ' + p); }
      const sc = Math.max(0.75, Math.min(1.1, 30 / Math.max(1, dist)));
      el.style.opacity = Math.max(0, Math.min(1, (FAR - gap) / (FAR - NEAR))).toFixed(2);
      el.style.transform = 'translate(' + ((v.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px,' + ((-v.y * 0.5 + 0.5) * innerHeight).toFixed(1) + 'px) translate(-50%, calc(-100% - 14px)) scale(' + sc.toFixed(3) + ')';
      if (el.hidden) el.hidden = false;
    },
    // ---------------- barra de turbo do drift (HUD) e câmera ----------------
    // A energia, os níveis e o turbo ao soltar são do kart (drift.js; valem igual para jogador e bots). Aqui a barra de
    // 3 seções só mostra a carga do kart do jogador, cada nível novo dá um "soco" de zoom na câmera e, ao soltar, a câmera
    // recua e treme conforme o nível (boostFire, chamado pelo evento 'miniTurbo').
    boostStep(dt, inP, racing) {
      const P = this.player; if (!P) return;
      let B = this.boost;
      if (!B || B.race !== this.race) B = this.boost = { race: this.race, charge: 0, lvl: 0, zoom: 1, zv: 0, zT: 1, ang: null, yaw: 0, dir: 1, holding: false };
      const dA = B.ang == null ? 0 : wrapA(P.ang - B.ang); B.ang = P.ang;
      // lado do drift para a barra de turbo: sentido do giro do kart (+1 = direita, -1 = esquerda), com histerese
      const yawNow = Math.max(-1, Math.min(1, -dA / Math.max(dt, 1e-3) / 1.6));
      B.yaw += (yawNow - B.yaw) * Math.min(1, 10 * dt);
      if (!B.holding && Math.abs(B.yaw) > 0.18) B.dir = B.yaw > 0 ? 1 : -1;   // só acompanha o giro ANTES do drift: ao começar, o lado fica TRAVADO até soltar (a barra nunca vira no meio)
      if (P.drifting && !B.holding) B.dir = -(P.driftDir || -B.dir);         // começou o drift: lado certo na hora (driftDir + = esquerda)
      const live = racing && this.state === 'race' && !P.finished, holding = live && P.drifting === true;
      B.holding = holding && Math.abs(P.speed) > CFG.PHYS.MAX * 0.15;
      B.charge = holding ? Drift.Charge.bar(P) : 0;
      const lv = holding ? (P.dLevel || 0) : 0;
      if (lv > B.lvl) this.boostSection(lv);
      B.lvl = lv;
      if (!holding && !P.mt) B.zT = 1;
    },
    boostSection(n) {
      const B = this.boost;
      B.zT = BOOST.ZOOM[Math.min(3, n)];   // zoom cresce a cada nível; no 3º volta ao zoom normal
      B.zv += 0.9 + 0.5 * n;                // "soco" do zoom, mais forte a cada nível
      this.cam.shake = Math.min(0.6, this.cam.shake + 0.06 * n);
    },
    boostFire(n) {
      const B = this.boost; if (!B) return; n = Math.max(1, Math.min(3, n | 0));
      B.zT = 1; B.zv -= BOOST.KICK[n];      // câmera recua: a arrancada deixa ela um pouco para trás e ela alcança
      this.cam.shake = Math.min(0.6, this.cam.shake + BOOST.SHAKE[n]);
    },
    // barra de turbo ao lado da cabeça do piloto: acompanha a cabeça (projetada na tela) em vez de ficar fixa embaixo
    placeBoostBar() {
      const el = $('boost3d'), P = this.player; if (!el || !P || !P.m || !P.m.group) return;
      let hl = P._headL;
      if (!hl) {   // posição da cabeça no espaço do kart: mede o piloto uma vez; se não der, usa uma estimativa
        hl = new THREE.Vector3(0, 2.0, 0);
        try {
          const po = P.m.pilot, obj = po && (po.isObject3D ? po : (po.group || po.root || po.obj || po.model));
          if (obj && obj.isObject3D) {
            P.m.group.updateWorldMatrix(true, true);
            const bb = new THREE.Box3().setFromObject(obj);
            if (!bb.isEmpty()) { const c = new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y - 0.4, (bb.min.z + bb.max.z) / 2); P.m.group.worldToLocal(c); if (isFinite(c.x + c.y + c.z) && c.y > 0.5 && c.y < 4) hl = c; }
          }
        } catch (e) { }
        P._headL = hl;
      }
      const v = this._headV || (this._headV = new THREE.Vector3());
      v.copy(hl); P.m.group.localToWorld(v); camera.updateMatrixWorld(); v.project(camera);
      // tamanho da caixa medido a cada ~0,5 s (offsetWidth em todo quadro forçava o navegador a refazer o layout da página)
      if (!this._bbWH || (this._bbWHn = (this._bbWHn || 0) + 1) % 30 === 0) this._bbWH = [el.offsetWidth, el.offsetHeight];
      const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight, w = this._bbWH[0], h = this._bbWH[1];
      // a barra fica do lado do drift (esquerda/direita da cabeça) e desliza suave quando o lado muda
      const dtb = Math.min(0.1, this.rawDt || 1 / 60), B = this.boost, tgt = B && B.dir < 0 ? -1 : 1;
      const hold = !!(B && B.holding);
      if (this._bbSide == null) this._bbSide = tgt;
      else if (hold) this._bbSide = this._bbHold ? this._bbSide + (tgt - this._bbSide) * (1 - Math.exp(-10 * dtb)) : tgt;   // drift novo: a barra nova já nasce no lado certo
      this._bbHold = hold;                                            // sem drift: a caixa fica onde está (a barra que some não pula de lado)
      const cx = x + this._bbSide * (innerHeight * 0.075 + w * 0.34);
      const px = Math.max(4, Math.min(innerWidth - w - 4, cx - w / 2)), py = Math.max(4, Math.min(innerHeight - h - 4, y - h / 2 + w * 0.03));
      el.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px)';
    },
    // velocímetro 3D: arco = fração da velocidade máxima; número = o mesmo do velocímetro antigo (km/h)
    drawSpeedo() {
      const P = this.player, st = this.state;
      if (!speedo3d || !P || !(st === 'race' || st === 'countdown' || st === 'waiting' || st === 'finish')) return;
      if (Cine.on || Cine.k > 0.5) return;   // largada com barras de cinema: HUD escondido
      if (st === 'finish' && P.finished) return;   // chegada: sem velocímetro (só o placar)
      const inp = this.inP || {}, old = Speedo3D.readOld && Speedo3D.readOld();
      const fill = Math.abs(P.speed) / boostTop();                              // o arco vai de 0 ao turbo completo da classe (203 km/h no KARTEC!)
      const kmh = old ? old.speed : Math.abs(P.speed) * kmhK();
      // curva pela rotação real do kart (ângulo crescente = virando para a esquerda na tela)
      const dt = Math.min(0.1, this.rawDt || 1 / 60);
      const dA = this._spAng == null ? 0 : wrapA(P.ang - this._spAng); this._spAng = P.ang;
      const steer = Math.max(-1, Math.min(1, -dA / Math.max(dt, 1e-3) / 1.6));
      try {
        speedo3d.update(dt, {
          speed: P.speed < 0 ? -kmh : kmh, fill, steer,
          boost: P.boostT > 0,
          drift: this.boost && this.boost.holding ? Math.min(4, (P.dLevel || 0) + 1) : 0,   // 1 carregando · 2 azul · 3 laranja · 4 roxo
          full: !!(this.boost && this.boost.holding && (P.dLevel || 0) >= 3),   // Ultra Mini-Turbo carregado: hue do velocímetro gira
          airborne: !!P.air, offroad: !!(P.offroad || P.onGrass)
        });
        speedo3d.render();
        if (boostBar) { const B = this.boost || {}; boostBar.update(dt, { charge: B.charge || 0, show: !!B.holding, dir: B.dir || 1, steer: B.yaw || 0, speed: Math.abs(this.player.speed) / boostTop(), air: !!this.player.air, offroad: !!(this.player.offroad || this.player.onGrass), boost: this.player.boostT > 0 }); this.placeBoostBar(); boostBar.invalidate && boostBar.invalidate(); boostBar.render(); }
      } catch (e) { if (!this._spErr) { this._spErr = true; console.error('[velocímetro 3D]', e); } }
    }
  };
  const fmt = t => UI.fmt(t);
  // etiqueta de nome (online): sprite com o nome do jogador acima do kart dele
  function nameTag(name, color) {
    const c = TX.cvs(256, 64), g = c.getContext('2d');
    g.font = '800 30px ' + CFG.FONT_UI; const w = Math.min(244, g.measureText(name).width + 40);
    g.fillStyle = 'rgba(0, 0, 0,.82)'; g.beginPath(); g.moveTo(128 - w / 2 + 16, 8); g.arcTo(128 + w / 2, 8, 128 + w / 2, 56, 16); g.arcTo(128 + w / 2, 56, 128 - w / 2, 56, 16); g.arcTo(128 - w / 2, 56, 128 - w / 2, 8, 16); g.arcTo(128 - w / 2, 8, 128 + w / 2, 8, 16); g.closePath(); g.fill();
    g.fillStyle = color; g.beginPath(); g.arc(128 - w / 2 + 18, 32, 7, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 128 + 8, 33);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    s.scale.set(6, 1.5, 1); s.position.y = 5.6; s.renderOrder = 5; s.userData.noOutline = true; return s;
  }

  // ---------------- mouse travado (Pointer Lock) durante a partida ----------------
  // Trava o mouse quando a corrida começa e só destrava com Esc (que também abre o menu, como sempre foi) ou quando a
  // partida acaba (resultados e menu precisam do mouse). Em telas de toque não trava. Se o travamento se perder por outro
  // motivo (Alt+Tab), um clique na tela do jogo trava de novo.
  const PL = {
    ok: !!(renderer.domElement.requestPointerLock && !matchMedia('(pointer: coarse)').matches),
    lastEsc: 0,
    racing() { return Game.state === 'countdown' || Game.state === 'race' || Game.state === 'finish' || Game.state === 'waiting'; },
    locked() { return document.pointerLockElement === renderer.domElement; },
    request() { if (!this.ok || this.locked()) return; try { const r = renderer.domElement.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } },
    release() { if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { } } }
  };
  // ---------------- pausa (Esc durante a corrida) ----------------
  // Esc abre a Pausa em vez de sair. Sair e reiniciar ficam na própria Pausa, com dois toques.
  // Offline a corrida congela; online ela continua (é de todos), mas o seu kart para de receber comandos.
  const Pause = {
    nav: false,
    can() { return !!Game.scene && ['countdown', 'race', 'finish', 'waiting'].includes(Game.state); },
    open() {
      if (!this.can() || UI.modal) return;
      Game.paused = !Game.online; PL.release();
      const on = !!Game.online, cup = on ? !!Game.online.cup : !!Game.cup;
      $('pauseTitle').textContent = on ? 'Menu' : 'Pausa';
      // ações principais direto na Pausa (dois toques): online não reinicia (a corrida é de todos)
      $('pauseRestart').dataset.label = cup && !on ? 'Reiniciar esta pista' : 'Reiniciar corrida'; $('pauseRestart').hidden = on;
      $('pauseLeave').dataset.label = on ? 'Sair da sala' : cup ? 'Sair da Copa' : 'Sair da corrida';
      this.resetConfirm();
      UI.openModal('pauseModal'); UI.Sfx.tone(520, 380, 0.1, 'triangle', 0.05);
    },
    // botão de dois toques: o primeiro arma (pisca por 3 s), o segundo confirma
    confirmBtn(btn, fn) {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('armed')) { this.resetConfirm(); fn(); return; }
        this.resetConfirm(); btn.classList.add('armed'); btn.textContent = 'Toque de novo para confirmar';
        clearTimeout(btn._t); btn._t = setTimeout(() => this.resetConfirm(), 3000);
      });
    },
    resetConfirm() { ['pauseLeave', 'pauseRestart'].forEach(id => { const b = $(id); clearTimeout(b._t); b.classList.remove('armed'); b.textContent = b.dataset.label || b.textContent; }); },
    // fechar a Pausa (Esc, Continuar ou clique fora) volta para a corrida
    resume() { if (UI.modal === 'pauseModal') UI.closeModal(); else this.onClosed(); },
    onClosed() { Game.paused = false; if (this.can()) PL.request(); },
    settings() { this.nav = true; Settings.open({ back: 'pauseModal' }); this.nav = false; },
    how() { this.nav = true; UI.openModal('howModal', { back: 'pauseModal' }); this.nav = false; },
    quit() {
      UI._back = null; if (UI.modal) UI.closeModal(true); Game.paused = false;
      if (Game.online) Online.leave(true); else Game.toMenu();
    },
    restart() { UI._back = null; if (UI.modal) UI.closeModal(true); Game.paused = false; if (!Game.online && this.can()) Game.startRace(Game.curTrack); }
  };
  window.Pause = Pause;
  $('pauseResume').addEventListener('click', () => Pause.resume());
  $('pauseSettings').addEventListener('click', () => Pause.settings());
  $('pauseHow').addEventListener('click', () => Pause.how());
  Pause.confirmBtn($('pauseLeave'), () => Pause.quit());
  Pause.confirmBtn($('pauseRestart'), () => Pause.restart());
  // aba escondida (troca de janela) no meio da corrida offline: pausa sozinha
  document.addEventListener('visibilitychange', () => { if (document.hidden && !Game.online && Pause.can() && !UI.modal) Pause.open(); });

  addEventListener('keydown', e => { if (e.code === 'Escape') PL.lastEsc = performance.now(); }, true);
  document.addEventListener('pointerlockchange', () => {
    if (PL.locked() || !PL.racing()) return;                                          // travou, ou destravou fora da corrida (de propósito)
    // destravou no meio da corrida: Esc = abre a Pausa; perder o foco (Alt+Tab) não faz nada
    if (document.hasFocus() && performance.now() - PL.lastEsc > 400 && UI.h && UI.h.onEscape) UI.h.onEscape();
  });
  document.addEventListener('pointerdown', e => { if (e.button === 0 && PL.racing() && !PL.locked() && e.target === renderer.domElement) PL.request(); });
  setInterval(() => { if (!PL.racing()) PL.release(); }, 200);                         // fim da corrida / resultados / menu: devolve o mouse

  // ---------------- câmera: botão direito gira, roda do mouse aproxima ----------------
  addEventListener('pointerdown', e => { if (e.button === 2) { Game.cam.drag = true; Game.cam.lx = e.clientX; Game.cam.ly = e.clientY; } });
  addEventListener('pointermove', e => { const c = Game.cam;
    // mouse travado: mexer o mouse gira a câmera (sem segurar botão); a câmera volta sozinha para trás do kart depois de 2,5 s parada
    if (PL.locked() && PL.racing()) { c.yaw = Math.max(-2.8, Math.min(2.8, c.yaw - e.movementX * 0.004)); c.pitch = Math.max(-0.4, Math.min(1, c.pitch + e.movementY * 0.003)); c.lookT = performance.now(); return; }
    if (!c.drag) return; c.yaw -= (e.clientX - c.lx) * 0.006; c.pitch = Math.max(-0.4, Math.min(1, c.pitch + (e.clientY - c.ly) * 0.004)); c.lx = e.clientX; c.ly = e.clientY; });
  addEventListener('pointerup', e => { if (e.button === 2) Game.cam.drag = false; });
  addEventListener('wheel', e => { if (!Game.scene) return; Game.cam.zoom = Math.max(0.6, Math.min(1.8, Game.cam.zoom * (e.deltaY > 0 ? 1.08 : 0.93))); }, { passive: true });
  // (removido) aviso do navegador ao recarregar/fechar a página durante a corrida
  addEventListener('resize', () => { if (window.Logo) Logo.resize(); if (Game.state === 'menu') UI.layoutMenu(); });
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); Podium.resize(); Showroom.resize(); Intro.resize(); });

  // ---------------- logo do Studio Lumingues (no lugar do "Preparando a largada") ----------------
  // 2 s de tela preta, a logo entra em fade in; depois de 3 s na tela ela some em fade out (0,8 s). Se o jogo ainda estiver
  // carregando, a logo espera o carregamento acabar. Em seguida a abertura começa por baixo de um véu preto que sai suave.
  const SPLASH = { HOLD: 3000, FADE: 800, VEIL: 700 };
  function splashDone(next) {
    const img = document.querySelector('#boot .studioLogo');
    let gone = false; const go = () => { if (gone) return; gone = true; next(); };
    if (!img) { go(); return; }
    const run = () => {
      const t0 = window.__splashT0 || performance.now();
      const wait = Math.max(0, t0 + SPLASH.HOLD - performance.now());
      setTimeout(() => {
        img.classList.add('out');                                    // fade out da logo
        setTimeout(() => {
          const veil = document.createElement('div'); veil.id = 'splashVeil'; document.body.appendChild(veil);
          go();                                                      // a abertura começa por baixo do véu preto
          requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.add('off')));
          setTimeout(() => veil.remove(), SPLASH.VEIL + 100);
        }, SPLASH.FADE);
      }, wait);
    };
    if (window.__splashT0 || (img.complete && img.naturalWidth)) { run(); return; }
    // ainda carregando: espera a imagem, mas nunca trava (sem logo em 3,5 s -> segue para a abertura)
    let done = false; const ok = () => { if (done) return; done = true; run(); };
    img.addEventListener('load', ok, { once: true });
    setTimeout(() => { if (!done) { done = true; if (img.naturalWidth) run(); else go(); } }, 3500);
  }

  // ---------------- inicialização (espera as fontes para os textos em canvas saírem certos) ----------------
  let started = false;
  function boot() {
    if (started) return; started = true;
    Input.init();
    Custom.load(); Game.spec = Object.assign({}, Custom.spec);
    UI.init({
      onTrack: i => { Game.trackIdx = i; },
      onStart: () => { if (Game.state === 'menu') Game.newGame(); },
      onGarage: () => Game.toGarage(),
      onMenuSoft: () => Game.toMenu(),
      onSetupOpen: () => Showroom.setRig('setup'),
      onSetupClose: () => { if (Game.state === 'menu') Showroom.setRig('menu'); },
      onSkip: () => { if (Game.state === 'intro') Intro.skip(); },
      onNext: () => Game.nextRound(),
      onPlayAgain: () => { if (Online.active()) Online.toLobby(); else Game.newGame(); },
      onMenu: () => { if (Online.active()) Online.leave(); else Game.toMenu(); },
      onEscape: () => {
        if (UI.modal) return;                                                    // um menu já está aberto (o Esc dele fecha o menu)
        if (Game.state === 'intro') Intro.skip();
        else if (Pause.can()) Pause.open();                                      // corrida: abre a Pausa (nunca sai direto)
        else if (Game.online || Game.state === 'lobby') Online.escape();
        else if (Game.state === 'garage') Game.toMenu();
        else if (Game.state !== 'menu' && Game.state !== 'boot') Game.toMenu();
      },
      onModalClose: id => { if (id === 'pauseModal' && !Pause.nav) Pause.onClosed(); },
      onRestart: () => { if (Game.online || Game.paused || UI.modal) return; if (Game.state === 'race' || Game.state === 'countdown' || Game.state === 'finish') Game.startRace(Game.curTrack); },
      onNextHour: () => { if (Game.scene && !Game.online) Env.dayT = (Env.dayT + 0.125) % 1; },
      onEnter: () => {
        if (Game.state === 'intro') Intro.skip();
        else if (Game.state === 'menu') UI.openModal('setup');
        else if (Game.state === 'garage') Game.toMenu();
        else if (Game.state === 'podium') { if (Online.active()) Online.toLobby(); else Game.newGame(); }
        else if (Game.state === 'round') Game.nextRound();
      }
    });
    Online.init();
    Settings.init();
    PatchNotes.init();
    Podium.build(); Podium.precompile(renderer); Env.initFlare();
    if (window.Logo) Logo.build();
    UI.screen('boot'); requestAnimationFrame(loop);
    // carrega o piloto 3D (com barra de progresso); só então monta a vitrine e começa a abertura
    Pilot.load(p => UI.bootProgress(p)).then(ok => {
      UI.bootProgress(1, ok ? 'Pronto!' : 'Piloto 3D indisponível — usando o reserva');
      Showroom.build(renderer); Garage.build(); UI.menuKart(Custom.spec);
      try { renderer.compile(Showroom.scene, Showroom.cam); } catch (e) { }   // vitrine do menu pré-compilada: nada a compilar quando a logo sai
      Custom.onChange((id, v, spec) => { Showroom.apply(id, spec); UI.menuKart(spec); });
      // voltando para uma sala/corrida online (F5 ou aba reaberta em até 15 s): pula a abertura
      // logo do estúdio: fica 3 s na tela (contando de quando apareceu), some em fade out e só então a abertura começa
      splashDone(() => { if (!(window.Online && Online.bootDone())) Game.toIntro(); });
    });
  }
  // espera a fonte dos números/títulos (Titan One) para os textos desenhados em canvas já saírem com ela
  if (document.fonts && document.fonts.load) { Promise.all([document.fonts.load('400 64px "Titan One"'), document.fonts.ready]).then(boot, boot); setTimeout(boot, 2500); } else boot();

  // ---------------- laço principal ----------------
  // resolução adaptativa: mede o tempo médio de quadro e ajusta o pixelRatio entre DPR_MIN e DPR_MAX.
  // Só reage a lentidão SEGUIDA (2 janelas de 2 s) e ignora travadinhas isoladas e o tempo com a aba escondida;
  // quando o aparelho volta a dar conta, a resolução sobe de novo (e o modo leve sai sozinho).
  let cineDpr = 0, lastDraw = 0, last = performance.now(), errs = 0, dpr = Math.min(devicePixelRatio, 1.25), acc = 0, cnt = 0, slowWin = 0, fastWin = 0, liteOffAt = -1e9;
  renderer.setPixelRatio(dpr);
  const resetPerf = () => { last = performance.now(); acc = 0; cnt = 0; slowWin = 0; fastWin = 0; };
  document.addEventListener('visibilitychange', resetPerf);   // trocar de aba/voltar não conta como "jogo lento"
  window.addEventListener('focus', resetPerf);
  window.addEventListener('blur', resetPerf);
  const safe = (name, fn) => { try { fn(); } catch (e) { if (errs++ < 20) console.error('[' + name + ']', e); } };
  function loop(now) {
    requestAnimationFrame(loop);
    // limite de FPS (configurações): pula este quadro se ainda não deu o tempo
    const cap = window.Settings ? Settings.fpsCap() : 0;
    if (cap && now - lastDraw < 1000 / cap - 1.5) return;
    lastDraw = now;
    try { inkFixTick(1 / 60); } catch (e) { }
    const raw = Math.max(0, (now - last) / 1000) || 0, dt = Math.min(0.05, raw); last = now;
    // quadros muito longos (aba escondida, travada de carregamento) não entram na média; os demais valem no máximo 50 ms
    // showcase (cutscene): resolução no máximo permitido, sem a adaptação baixar; depois volta ao que estava
    if (Game.state === 'showcase') { if (!cineDpr) { cineDpr = dpr; const mx = Math.min(window.Settings ? Settings.dprMax() : CFG.PERF.DPR_MAX, devicePixelRatio), fx = window.Settings ? Settings.fixedDpr() : 0;
        dpr = fx || mx; renderer.setPixelRatio(dpr); resetPerf(); } }
    else if (cineDpr) { dpr = cineDpr; cineDpr = 0; renderer.setPixelRatio(dpr); resetPerf(); }
    if (Game.scene && !document.hidden && raw < 0.25 && Game.state !== 'showcase') { acc += Math.min(raw, 0.05); cnt++;
      if (acc > 2) { const avg = acc / cnt * 1000; acc = 0; cnt = 0;
        const bud = cap ? Math.max(16.7, 1000 / cap) : 16.7;   // com limite de FPS, "lento" é em relação ao limite
        slowWin = avg > bud * 1.44 ? slowWin + 1 : 0; fastWin = avg < bud * 1.05 ? fastWin + 1 : 0;
        const fixed = window.Settings ? Settings.fixedDpr() : 0;   // resolução escolhida nas configurações (0 = automática)
        const auto = !window.Settings || Settings.autoPerf();
        const maxD = Math.min(window.Settings ? Settings.dprMax() : CFG.PERF.DPR_MAX, devicePixelRatio);
        const atMin = dpr <= CFG.PERF.DPR_MIN + 0.01;
        let target = dpr;
        if (fixed) target = fixed;
        else if (slowWin >= 2 && !atMin) { target = Math.max(CFG.PERF.DPR_MIN, dpr - 0.15); slowWin = 1; }
        else if (avg < bud * 1.1 && dpr < maxD) target = Math.min(maxD, dpr + 0.1);
        if (Math.abs(target - dpr) > 0.01) { dpr = target; renderer.setPixelRatio(dpr); }
        if (!fixed && auto) {
          // aparelho muito fraco: já na resolução mínima e ainda lento por 6 s seguidos -> sem contornos de tinta
          if (atMin && avg > bud * 1.56 && slowWin >= 3 && !Game.lite && now - liteOffAt > 60000) Game.setLite(true);
          // voltou a render rápido por 6 s seguidos: contornos de volta
          else if (Game.lite && fastWin >= 3 && dpr >= Math.min(maxD, 1.0)) { Game.setLite(false); liteOffAt = now; fastWin = 0; }
        } } }
    Game.rawDt = raw; safe('jogo', () => Game.update(dt));
    if (Game.scene && Game.kLamps) safe('faróis', () => Game.stepKartLamps(dt));
    if (window.Settings) safe('desempenho', () => Settings.perfTick(raw, Game.state === 'race' && !Game.paused));
    if (Game.player && Game.scene && (!isFinite(Game.player.speed) || !isFinite(Game.player.pos.x))) Game.player.respawn();
    if (Game.bot && Game.scene && (!isFinite(Game.bot.speed) || !isFinite(Game.bot.pos.x))) Game.bot.respawn();
    safe('render', () => Game.render());
  }
  // ---------------- tempo da corrida no formato do Kirby: 0:27.43 ----------------
  // O ui.js escreve o tempo como 00’27”43; aqui o texto é reescrito como m:ss.cc (sem zero à esquerda nos minutos).
  (() => {
    const el = $('time'); if (!el) return; let busy = false, spans = [], lastTxt = '';
    const conv = () => {
      if (busy) return; const m = /^\s*(\d+)\s*[’'′]\s*(\d+)\s*(?:[”"″]|’’|'')\s*(\d+)\s*$/.exec(el.textContent || ''); if (!m) return;
      const txt = (+m[1]) + ':' + m[2].padStart(2, '0') + '.' + m[3].padEnd(2, '0').slice(0, 2);
      busy = true;
      if (txt.length !== spans.length || !spans.every(sp => sp.parentNode === el)) {   // estrutura mudou: recria os <span> (raro)
        el.textContent = ''; spans = []; lastTxt = '';
        for (const ch of txt) { const sp = document.createElement('span'); sp.className = /\d/.test(ch) ? 'd' : 's'; el.appendChild(sp); spans.push(sp); }
      }
      for (let i = 0; i < txt.length; i++) if (txt[i] !== lastTxt[i]) spans[i].textContent = txt[i];   // só mexe nos dígitos que mudaram
      lastTxt = txt; busy = false;
    };
    new MutationObserver(conv).observe(el, { childList: true, characterData: true, subtree: true }); conv();
  })();
  // ---------------- números do HUD (posição, contagem): roxo-escuro vira cinza ----------------
  // Os números grandes são desenhados pelo ui.js (SVG/imagem) com contorno roxo-escuro fixo no desenho.
  // Aqui, sempre que o número é redesenhado, trocamos qualquer cor roxo-escura dele por cinza escuro.
  const HUD_GRAY = [31, 31, 33];
  const parseCol = v => {
    v = String(v || '').trim().toLowerCase(); let m;
    if ((m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/.exec(v))) return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16), a: m[4] ? parseInt(m[4], 16) / 255 : 1 };
    if ((m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v))) return { r: parseInt(m[1] + m[1], 16), g: parseInt(m[2] + m[2], 16), b: parseInt(m[3] + m[3], 16), a: 1 };
    if ((m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,\/]+([\d.]+))?/.exec(v))) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] };
    return null;
  };
  const inkPurple = p => p && Math.max(p.r, p.g, p.b) < 150 && p.b - p.g > 12 && p.b >= p.r;
  const grayOf = p => 'rgba(' + HUD_GRAY.join(',') + ',' + p.a + ')';
  const grayHudNumbers = root => {
    if (!root) return;
    const els = [root].concat(Array.from(root.querySelectorAll ? root.querySelectorAll('*') : []));
    els.forEach(el => {
      ['stroke', 'fill', 'flood-color', 'stop-color', 'color'].forEach(a => { const v = el.getAttribute && el.getAttribute(a), p = parseCol(v); if (inkPurple(p)) el.setAttribute(a, grayOf(p)); });
      if (el.style) ['stroke', 'fill', 'floodColor', 'stopColor', 'color', 'webkitTextStrokeColor'].forEach(a => { const p = parseCol(el.style[a]); if (inkPurple(p)) el.style[a] = grayOf(p); });
      if (el.tagName === 'IMG' && /^data:image\/svg\+xml/i.test(el.src || '') && !el.dataset.grayed) {   // número entregue como imagem SVG embutida
        try {
          const src = el.src, b64 = /;base64,/i.test(src), raw = src.slice(src.indexOf(',') + 1);
          let txt = b64 ? atob(raw) : decodeURIComponent(raw);
          const out = txt.replace(/#([0-9a-f]{6})\b/gi, (all, h) => inkPurple(parseCol('#' + h)) ? '#1f1f21' : all);
          if (out !== txt) { el.dataset.grayed = '1'; el.src = 'data:image/svg+xml;' + (b64 ? 'base64,' + btoa(out) : 'charset=utf-8,' + encodeURIComponent(out)); }
        } catch (e) { }
      }
    });
  };
  ['pos', 'cdnum'].forEach(id => {
    const el = $(id); if (!el) return;
    grayHudNumbers(el);
    new MutationObserver(list => list.forEach(r => { r.addedNodes.forEach(n => { if (n.nodeType === 1) grayHudNumbers(n); }); if (r.target !== el) grayHudNumbers(r.target.nodeType === 1 ? r.target : null); })).observe(el, { childList: true, subtree: true });
  });
  window.__kart = { Game, Env, Showroom, Intro, renderer, camera, boot, postFX };
})();
