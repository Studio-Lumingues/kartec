// =====================================================================================
// models/lod.js — níveis de detalhe (LOD) dos karts rivais
//
// Cada kart tem ~167 mil triângulos (piloto ~51 mil, cada roda ~8,5 mil). Um rival a 40 m ocupa poucos pixels na tela,
// mas era desenhado (e projetava sombra) com todos eles. Aqui as peças pesadas ganham 2 versões simplificadas, feitas
// no próprio navegador pelo meshoptimizer (js/vendor/meshopt_simplifier.js, licença MIT):
//  * só o ÍNDICE muda: os vértices são os mesmos (compartilhados na placa de vídeo), então textura, normais, pele do
//    piloto (ossos), atributos próprios dos shaders e animação continuam idênticos;
//  * o desvio máximo da forma é limitado (fração do tamanho da peça) e fica abaixo de meio pixel na distância em que
//    cada nível entra (main.js > kartCull: nível 1 a partir de ~20 m, nível 2 a partir de ~60 m);
//  * as bordas abertas ficam travadas (LockBorder): silhueta e emendas de textura não abrem.
// O cálculo é feito uma vez por modelo, na montagem da corrida (atrás da cortina). O seu kart, o pódio e a vitrine
// usam sempre o original. Sem o simplificador (arquivo não carregou), tudo continua como antes.
// Uso: KartLOD.prepare([modelos]) na montagem; KartLOD.set(modelo, 0 | 1 | 2) a cada quadro (só troca quando muda).
// =====================================================================================
(function () {
  const MS = () => window.MeshoptSimplifier;
  let ready = false;
  if (MS() && MS().ready) MS().ready.then(() => { ready = true; }, e => console.warn('[lod] simplificador indisponível:', e));
  // por nível: alvo de triângulos (fração do original) e erro máximo (fração do tamanho da peça). O erro manda:
  // a simplificação para antes do alvo se a forma fosse mudar mais que isso.
  const LEVELS = [{ ratio: 0.5, err: 0.003 }, { ratio: 0.2, err: 0.012 }];
  const MIN_TRI = 1200;                 // peças menores não valem outra geometria
  const cache = new WeakMap();          // geometria original -> [nível 1, nível 2] (ou null)

  // posições em Float32 xyz (o simplificador só aceita isso). Atributo normalizado/intercalado é lido valor a valor:
  // a escala é a mesma nos 3 eixos, e o erro é relativo ao tamanho da peça, então o resultado não muda.
  const f32 = a => {
    if (!a.isInterleavedBufferAttribute && a.array instanceof Float32Array && a.itemSize === 3) return a.array;
    const n = a.count, out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { out[i * 3] = a.getX(i); out[i * 3 + 1] = a.getY(i); out[i * 3 + 2] = a.getZ(i); }
    return out;
  };
  // geometria "casca": mesmos atributos (mesmos buffers na placa), índice novo, mesma caixa/esfera (culling igual)
  function shell(g, idx) {
    const s = new THREE.BufferGeometry();
    for (const k in g.attributes) s.setAttribute(k, g.attributes[k]);
    s.setIndex(new THREE.BufferAttribute(idx, 1));
    if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere();
    s.boundingBox = g.boundingBox; s.boundingSphere = g.boundingSphere; s.name = (g.name || '') + '#lod';
    return s;
  }
  function levels(g) {
    if (cache.has(g)) return cache.get(g);
    let out = null;
    try {
      const I = g.index && g.index.array, P = g.attributes.position;
      const plain = I && P && !(g.groups && g.groups.length > 1) && !Object.keys(g.morphAttributes || {}).length && g.drawRange.start === 0 && g.drawRange.count === Infinity;
      if (plain && I.length / 3 >= MIN_TRI) {
        const pos = f32(P); let prev = I.length;
        out = LEVELS.map(L => {
          const tgt = Math.max(3, Math.floor(I.length * L.ratio / 3) * 3);
          const r = MS().simplify(I, pos, 3, tgt, L.err, ['LockBorder'])[0];
          if (!r || r.length < 3 || r.length > prev * 0.8) return null;          // ganho pequeno: fica no nível anterior
          prev = r.length; return shell(g, r);
        });
        if (!out[0] && !out[1]) out = null;
      }
    } catch (e) { console.warn('[lod]', e); out = null; }
    cache.set(g, out); return out;
  }

  const KartLOD = {
    get ready() { return ready; },
    // calcula os níveis das peças de cada modelo (o fantasma do giro fica de fora). Peças de modelos iguais dividem a
    // mesma geometria, então cada modelo é simplificado uma vez só (e fica guardado para as próximas corridas).
    prepare(models) {
      const t0 = performance.now(); let parts = 0, tri0 = 0, tri1 = 0, tri2 = 0;
      if (!ready) return null;
      (models || []).forEach(m => {
        if (!m || !m.group || m._lodParts) return; const list = [];
        m.group.traverse(o => {
          if (!o.isMesh || o.isInstancedMesh) return;
          for (let p = o; p && p !== m.group; p = p.parent) if (/spinGhost/.test(p.name || '')) return;
          const g0 = o.geometry, lv = levels(g0); if (!lv) return;
          list.push({ o, g0, lv }); parts++;
          const n = g => g ? g.index.count / 3 : 0; tri0 += n(g0); tri1 += n(lv[0] || g0); tri2 += n(lv[1] || lv[0] || g0);
        });
        m._lodParts = list; m._lodL = 0;
      });
      return { parts, ms: performance.now() - t0, tri0, tri1, tri2 };
    },
    // 0 = original, 1 = média distância, 2 = longe. Só troca a geometria das peças quando o nível muda.
    set(m, level) {
      if (!m || !m._lodParts || m._lodL === level) return; m._lodL = level;
      for (const p of m._lodParts) { const g = level ? (p.lv[level - 1] || p.lv[0] || p.g0) : p.g0; if (p.o.geometry !== g) p.o.geometry = g; }
    }
  };
  window.KartLOD = KartLOD;
})();
