// =====================================================================================
// config.js — configurações globais do Super Kartec
// Tudo que é "número de ajuste" fica aqui: física, IA, cores, pistas e horário de cada uma.
// Os scripts são clássicos (não módulos) para o projeto rodar até abrindo o index.html direto (file://).
// =====================================================================================
window.CFG = {
  GAME_NAME: 'Super Kartec',
  LAPS: 3,                       // valor atual (o modal de configuração muda antes de cada corrida)
  LAPS_OPTIONS: [1, 2, 3, 4, 5],
  STORAGE: 'super-kartec',       // prefixo das chaves salvas no navegador (recordes, garagem)
  // Copa: pistas em sequência; vence quem somar o MENOR tempo total.
  // CUP_ENABLED = false: Copa desativada ("Em breve") no menu e no online. Para reativar: true + mais pistas em order.
  CUP_ENABLED: false,
  CUP: { name: 'Copa Kartec', order: [0] },
  DIFFICULTY: {
    easy:   { label: 'Fácil',   skill: 0.90,  rubberMax: 1.03 },
    normal: { label: 'Normal',  skill: 0.965, rubberMax: 1.07 },
    hard:   { label: 'Difícil', skill: 0.995, rubberMax: 1.10 }
  },
  // tipografia arredondada usada no jogo todo (DOM e canvas); Google Fonts com alternativas locais
  FONT_DISPLAY: '"Titan One", "Fredoka", "Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", sans-serif',   // gordinha e cartunesca (embutida no style.css)
  FONT_UI: '"Nunito", "Trebuchet MS", Verdana, sans-serif',
  // desempenho: resolução adaptativa (baixa sozinha se o quadro passar de ~20 ms)
  PERF: { DPR_MAX: 1.5, DPR_MIN: 0.7, SHADOW_MAP: 2048, SHADOW_BOX: 95 },
  // acabamento da imagem na corrida (js/mundo/postfx.js), sempre no estilo cartoon. POSTFX: false desliga tudo.
  // AO = sombra de contato nos cantos; INK = contorno leve; BLOOM = brilho nas luzes; SAT = saturação (1 = original); CONTRAST; VIGNETTE = cantos da tela
  // SCATTER = luz do sol na névoa (0 desliga); RAYS = raios de sol (0 desliga); SHARPEN = nitidez depois do FXAA (0 desliga)
  // DOF = força da profundidade de campo (0 desliga; 1 = lente abaixo; 2 = o dobro do desfoque)
  // DOF_LENS = lente virtual da profundidade de campo (js/mundo/postfx.js). Desfoque do fundo distante ~ FOCAL_MM² / FSTOP:
  //   FSTOP: abertura f/N (menor = mais desfoque; 1.8 forte, 2.8 cinematográfico, 4 suave, 5.6 quase nada)
  //   FOCAL_MM: distância focal da lente virtual (85 = retrato/cinema; não muda o enquadramento, só o desfoque)
  //   SENSOR_MM: altura do sensor (24 = full frame); FOCUS_RANGE: metros nítidos atrás do kart antes de começar a desfocar
  //   MAX_PX: desfoque máximo em px (numa tela de 1080 de altura); SAMPLES: amostras do disco (16 = leve, 32 = bonito, 48 = máximo)
  //   AF_SPEED: velocidade do autofoco (o foco "anda" suave até o kart); DEBUG: true pinta de laranja o quanto cada ponto desfoca
  GFX: { POSTFX: true, AO: 0.45, INK: 0, BLOOM: 0.12, SAT: 1.04, CONTRAST: 0.1, VIGNETTE: 0.08, SCATTER: 1, RAYS: 0.25, SHARPEN: 0.3, DOF: 1,
    DOF_LENS: { FSTOP: 4, FOCAL_MM: 85, SENSOR_MM: 24, FOCUS_RANGE: 250, MAX_PX: 8, SAMPLES: 32, AF_SPEED: 4, DEBUG: false } },
  // ONLINE: endereço do servidor quando o jogo e o servidor ficam em lugares diferentes
  // (ex.: jogo na Vercel e servidor no Render). Vazio = mesmo endereço da página.
  // Exemplo: 'wss://super-kartec.onrender.com/ws'  (https:// também é aceito; o /ws é acrescentado sozinho)
  ONLINE_SERVER: 'wss://kartec.onrender.com/ws',
  // minimapa: ZOOM = quantas vezes o mapa é aproximado em volta do kart (1 = mapa inteiro);
  // FADE_START = fração do raio onde a pista começa a sumir (o resto até a borda é o degradê de revelação)
  MINIMAP: { ZOOM: 2.4, FADE_START: 0.42, ICON: 0.9 },   // ICON = tamanho da seta e dos pontos (1 = original)
  // ---------- Fatecxie: a fadinha da contagem regressiva (ui.js > Fairy) ----------
  // MODEL: arquivo 3D (.glb com o semáforo na mão). Posição/escala em metros no espaço da câmera (a fada fica a 7 m).
  // LAMPS / BODY: pontos do próprio .glb (centro de cada lâmpada e esfera do corpo; servem para acender as luzes
  // e separar as asas). WINGS: HZ = batidas por segundo; YAW/ROLL = amplitude (rad); BLUR = rastros do desfoque
  // de movimento (celular usa no máximo 1); SHUTTER = fração do quadro "exposta" no desfoque.
  FAIRY: {
    MODEL: 'assets/models/fatecxie.glb',
    SCALE: 3.4, POS: [1.2, 2.4, -7], ROT_Y: -Math.PI / 2 + 0.15, GLOW: 0.45,
    LAMPS: [[0.134, -0.166, 0.3339], [0.135, -0.2801, 0.339], [0.134, -0.4082, 0.3374]], LAMP_R: 0.041,
    BODY: { CENTER: [-0.047, 0.178, -0.012], RADIUS: 0.1385 },
    WINGS: { HZ: 12, YAW: 0.55, ROLL: 0.32, OPACITY: 0.9, BLUR: 3, SHUTTER: 0.85 },
    // piscada: EYES = [centro z, centro y, inclinação] de cada olho no .glb; BLINK = intervalo entre piscadas (s)
    EYES: [[-0.008, 0.1865, -0.09], [-0.0715, 0.178, -0.16]], EYE_SIZE: [0.024, 0.046], BLINK: [2.0, 4.5],
    // glow: RIM = brilho de borda no corpo; HALO = halo colado ao corpo; AURA = brilho grande e suave em volta
    RIM: 1.1, HALO: 3.0, AURA: 6.0,
    // sinaleiro com mola: SIGNAL = onde o cabo é "cortado" e gira no .glb (não mexer se o modelo for o mesmo);
    // SWING: FREQ = balanços por segundo, DAMP = amortecimento (menor = balança por mais tempo), INERTIA = quanto
    // ele atrasa quando a fada se mexe, KICK = empurrão a cada luz, STRETCH = quanto o cabo estica/encolhe, MAX = ângulo máx. (rad)
    SIGNAL: { PIVOT: [0.064, 0.1, 0.305], CUT_Y: 0.095, MIN_Z: 0.2, MIN_X: -0.06 },
    SWING: { FREQ: 1.1, DAMP: 0.13, INERTIA: 0.35, KICK: 1.6, STRETCH: 0, MAX: 0.85 }
  },
  COINS_ON: false,              // sistema de moedas mantido no código, desligado por enquanto
  // preenchimento de cenário (scenery.js): densidade relativa e alcance do horizonte
  FILL: { DENSITY: 1, LITE_DENSITY: 0.45, CHUNK: 300, CULL_EVERY: 0.25 },
  // névoa estilo Minecraft: um "muro" de névoa redondo em volta da câmera, na cor do horizonte. Ela começa em NEAR_K x fogFar
  // (fogFar fica em cada pista) e fecha em fogFar; o que está além não é desenhado (o mapa é dividido em blocos de 120 m).
  // Para enxergar mais longe: aumente o fogFar da pista (custa desempenho) ou use a distância de visão nas configurações.
  FOG: { NEAR_K: 0.55 },
  // câmera da corrida estilo "lente tele": mais longe do kart e com FOV fechado (pouca distorção nas bordas,
  // fundo "puxado" para perto, kart grande na tela). O FOV é fixo: não abre mais com a velocidade nem com o turbo.
  // FOV em graus (o antigo era 60, chegando a ~100 no turbo); DIST/HEIGHT em metros atrás/acima do kart (antigos: 12,5 / 5,6).
  CAMERA: { FOV: 53, DIST: 13.5, HEIGHT: 6.5, TILT: 3,   // TILT = graus a mais olhando para baixo
    // jogos de câmera (0 desliga cada um): ROLL = inclina para dentro da curva e mais ainda no drift (1 = ~2° na curva, ~5° no drift);
    // SWING = metros que a câmera abre para o lado de fora no drift (mostra a lateral do kart); LAND = afundada ao cair de um salto;
    // AIR = quanto a câmera "flutua" (atrasa na altura) com o kart no ar
    FX: { ROLL: 1, SWING: 1.4, LAND: 1, AIR: 1 } },
  CAMERA_FAR: 2300,             // plano de corte distante (a névoa de cada pista esconde o que vem antes dele)

  // ---------- grid de largada para 8 karts ----------
  // [metros atrás da linha, deslocamento lateral em metros]; o jogador larga na posição PLAYER_SLOT (0 = pole)
  RACERS: 8,
  GRID: [[10, -5.5], [17, 5.5], [24, -5.5], [31, 5.5], [38, -5.5], [45, 5.5], [52, -5.5], [59, 5.5]],
  PLAYER_SLOT: 5,
  // nomes e "personalidade" dos rivais (topScale: fração da velocidade máxima; dá variedade ao pelotão)
  RIVALS: [
    { name: 'Bot Turbo',  top: 1.00 }, { name: 'Lia Faísca', top: 0.995 }, { name: 'Zeca Drift', top: 0.985 },
    { name: 'Nina Nitro', top: 0.98 }, { name: 'Beto Bala',  top: 0.97 },  { name: 'Duda Vento', top: 0.96 },
    { name: 'Tito Pneu',  top: 0.95 }
  ],

  // ---------- velocidade dos veículos: CLASSES DE VELOCIDADE (como as cilindradas de um jogo de kart) ----------
  // Escolhidas no "Preparar corrida" (e pelo anfitrião na sala online). mult multiplica a velocidade REAL de todos os karts
  // (jogador, bots e online): máxima, ré, aceleração, freio e giro. Os valores em PHYS são os de base (1x); a conta é feita
  // por CFG.setSpeedClass() no fim deste arquivo, a cada corrida.
  //  * KARTEC! = a velocidade clássica do jogo (135 km/h na máxima e 203 no turbo cheio)
  //  * nas classes mais calmas o velocímetro mostra a velocidade de verdade (Calmo ~80 km/h); o turbo continua 1,5x a máxima
  //    da classe. O giro máximo do drift cai junto com o do volante, então o arco do drift fica parecido em todas as classes
  //    (~56 m no Calmo, ~62 m no KARTEC!) e não fecha demais quando o kart anda devagar
  SPEED_CLASSES: [
    { id: 'calmo',   label: 'Calmo',   mult: 1.07, hint: 'Drift tranquilo' },
    { id: 'regular', label: 'Regular', mult: 1.33, hint: 'Para aprender' },
    { id: 'veloz',   label: 'Veloz',   mult: 1.57, hint: 'Ritmo forte' },
    { id: 'kartec',  label: 'KARTEC!', mult: 1.8,  hint: 'A clássica' }
  ],
  SPEED_DEFAULT: 'regular',     // classe escolhida na 1ª vez (depois o jogo lembra a última)
  SPEED_REF: 1.8,               // mult do KARTEC!: referência do velocímetro (135 km/h) e do turbo (203 km/h)
  SPEED_MULT: 1.8,              // classe da corrida atual (CFG.setSpeedClass muda); SPEED_K = SPEED_MULT / SPEED_REF
  // TURN_MULT: giro do volante no KARTEC!. Com o giro subindo junto com a velocidade (1,8x) o kart ficava "nervoso"; fica em 1,5x.
  // Nas classes mais calmas o giro cai menos que a velocidade ((mult/1,8)^0,8): o kart faz curvas um pouco mais fechadas.
  TURN_MULT: 1.5,

  // DIREÇÃO DO JOGADOR (kart.js): RAMP = quanto o "volante" anda por segundo até o lado (4,5 = ~0,22 s até o fim);
  // RETURN = quanto ele volta ao centro por segundo; SENS = sensibilidade padrão em alta velocidade (Configurações › Controles
  // muda isso; 1 = como era antes). Devagar o giro continua cheio para manobrar.
  STEER: { RAMP: 4.5, RETURN: 9, SENS: 0.7 },

  // ---------- física do kart (unidades: metros e segundos; valores de base, antes do SPEED_MULT) ----------
  PHYS: {
    MAX: 52,          // velocidade máxima normal (m/s) -> ~135 km/h no velocímetro (antes 46 / ~120 km/h)
    MAXREV: 14,       // ré
    ACC: 30,          // aceleração (acompanha a velocidade nova: chega no máximo no mesmo tempo de antes)
    BRAKE: 44,        // freio
    TURN: 2.0,        // taxa de giro máxima (rad/s) em baixa velocidade
    GRAV: 30,         // gravidade dos saltos
    KMH: 2.6,         // fator m/s -> "km/h" exibido
    // arco do drift (a trajetória; o resto do drift fica em CFG.DRIFT): raios largos e giro máximo moderado, para o kart
    // não "fechar" demais para dentro. Antes: 40 / 64 / 120 m e giro de 1,6 rad/s fixo (fechava em ~40 m nas classes calmas).
    DRIFT_R_IN: 46,   // raio do drift segurando para dentro da curva (m)
    DRIFT_R_MID: 70,  // raio do drift sem direcional
    DRIFT_R_OUT: 260, // raio do drift segurando para fora (antes 125): o direcional contrário abre bem o arco, quase reto
    DRIFT_TURN_MAX: 1.5, // giro máximo no drift (rad/s) no KARTEC!; nas outras classes cai como o TURN (ver setSpeedClass)
    DRIFT_STEER: 5,   // quão rápido o direcional FECHA o arco durante o drift (por segundo; antes 7): menor = menos sensível
    DRIFT_STEER_OUT: 10, // quão rápido o direcional contrário ABRE o arco (responde logo: é a correção do piloto)
    KART_RADIUS: 1.9, // raio de colisão entre karts
    // relevo (só nas pistas com elev): SLOPE_TOP = quanto a rampa muda a velocidade máxima (12% de subida -> -19%);
    // SLOPE_ACC = "gravidade" que freia na subida e empurra na descida (m/s² por 100% de inclinação)
    SLOPE_TOP: 1.6, SLOPE_ACC: 26,
    // EMBALO E TURBOS (tudo SOMADO à velocidade atual, nada de "velocidade fixa"):
    //  OVER_DRAG: quão rápido some a velocidade acima da máxima (por segundo; menor = embalo dura mais)
    //  BOOST_TOP: até quanto (x máxima) a força do turbo continua empurrando; TOP_HARD: limite absoluto (x máxima)
    //  PAD_KICK / TRICK_KICK: impulso instantâneo (fração da máxima) da plataforma e da manobra no ar
    //  (os turbos do drift ficam em CFG.DRIFT.BOOST: entram aos poucos, com alvo e duração por nível)
    OVER_DRAG: 0.3, BOOST_TOP: 1.5, TOP_HARD: 1.8,
    PAD_KICK: 0.2, TRICK_KICK: 0.1, SPIN_KICK: 0.12   // SPIN_KICK: turbo da batida nos trechos de hover (rival ou pilar-pula-pula)
  },

  // ---------- DRIFT (js/jogo/drift.js) ----------
  // O drift é físico: o bico do kart (para onde aponta) e o rumo (para onde anda) se separam. Os raios do arco ficam em
  // PHYS.DRIFT_R_* (acima); aqui ficam entrada, aderência, ângulo de derrapagem, energia e os três turbos.
  DRIFT: {
    MIN_SPEED: 14,     // velocidade mínima para começar (m/s)
    KEEP_SPEED: 10,    // abaixo disso o drift termina sozinho
    STEER_MIN: 0.5,    // quanto do direcional precisa estar apertado para começar (0..1)
    COOLDOWN: 0.35,    // depois de soltar, tempo até poder começar outro (s)
    HOP: 0.25,         // duração do pulinho de entrada (s)
    ENTRY: 0.22,       // tempo para a trajetória passar da curva normal para o arco do drift (s): entrada sem tranco
    // aderência lateral: no drift cai aos poucos até GRIP_MIN (GRIP_LOSS por segundo) e, ao soltar, volta aos poucos
    // (GRIP_BACK por segundo). CATCH: na volta da aderência, quanto o bico volta para o rumo (a traseira "pega") em vez do
    // rumo ir para o bico (1 = meio a meio: a saída fecha a curva em metade do ângulo da derrapagem)
    GRIP_MIN: 0.42, GRIP_LOSS: 3.2, GRIP_BACK: 3.4, CATCH: 1,
    // ângulo de derrapagem (rad, bico x rumo): segurando para dentro (IN), sem direcional (MID), para fora (OUT).
    // START: fração do ângulo logo na entrada (o resto vem com a perda de aderência). K/DAMP: mola de giro (inércia e
    // peso: passa um pouco do ponto e assenta). KICK: "chute" de giro da traseira na entrada (rad/s). MAX: limite.
    ANGLE: { IN: 0.4, MID: 0.28, OUT: 0.12, START: 0.35, K: 55, DAMP: 9, KICK: 1.6, MAX: 0.6 },
    DRAG: 0.032,       // perda de velocidade no drift (fração da máxima por segundo; o motor repõe se acelerar)
    // ENERGIA: LV = energia para cada nível (1 por segundo de drift neutro numa curva de verdade); ROT = giro mínimo
    // acumulado (rad) para cada nível (curva de verdade, não reta). IN / OUT: bônus segurando para dentro / perda para
    // fora. WOBBLE / WOB_K: ziguezague no direcional (variação por segundo) que tira até WOB_K da carga (estabilidade).
    // COOL / COOL_K: depois de um turbo, por COOL s a carga cresce só COOL_K (em reta, drift atrás de drift não rende).
    CHARGE: { LV: [1.0, 2.1, 3.4], ROT: [0.5, 1.0, 1.6], IN: 0.35, OUT: 0.45, WOBBLE: 10, WOB_K: 0.4, COOL: 1.4, COOL_K: 0.4 },
    // TURBOS ao soltar (1 Mini-Turbo, 2 Super Mini-Turbo, 3 Ultra Mini-Turbo): SHARE = velocidade alvo (fração do
    // caminho entre a máxima e o turbo cheio, BOOST_TOP x máxima), DUR = duração (s), RAMP = tempo da entrada do empurrão
    // (s, sem tranco), PULL = quão forte puxa até o alvo (por segundo)
    BOOST: [null,
      { SHARE: 0.28, DUR: 0.8, RAMP: 0.16, PULL: 6 },
      { SHARE: 0.61, DUR: 1.3, RAMP: 0.2, PULL: 6 },
      { SHARE: 1.0, DUR: 1.9, RAMP: 0.24, PULL: 6.5 }]
  },

  // ---------- inteligência artificial ----------
  BOT: {
    SKILL: 0.965,        // fração da velocidade máxima que o bot busca em reta
    LOOKAHEAD: 7,        // nós à frente para mirar (cresce com a velocidade)
    LINE: 0.55,          // quanto o bot "corta" para dentro das curvas (fração da meia-largura)
    RUBBER_MIN: 0.9,     // limite do "elástico" quando está muito na frente
    RUBBER_MAX: 1.07,    // limite do "elástico" quando está muito atrás
    DRIFT_MIN_CURV: 0.012, // curvatura média (1/m) a partir da qual o bot faz drift
    NAME: 'Bot Turbo'
  },

  // ---------- personalização: estado inicial (corBase, modeloKart, piloto) ----------
  // Números na lataria e acessórios do piloto foram removidos do jogo.
  // pilot: personagem do piloto ('menino' ou 'menina').
  DEFAULT_SPEC: { model: 'gt', color: '#e8302a',
                  pilot: 'menino', suit: '#e8302a', helmet: '#e8302a', skin: '#f2b48a' },

  // ---------- cores disponíveis para o kart ----------
  KART_COLORS: [
    { name: 'Vermelho', hex: '#e8302a' },
    { name: 'Azul',     hex: '#2a5ce8' },
    { name: 'Verde',    hex: '#2cb84a' },
    { name: 'Amarelo',  hex: '#f2c418' },
    { name: 'Roxo',     hex: '#8a3ae0' },
    { name: 'Laranja',  hex: '#ff7a1a' },
    { name: 'Rosa',     hex: '#ff4fb0' },
    { name: 'Preto',    hex: '#2a2c34' },
    { name: 'Branco',   hex: '#eef0f4' },
    { name: 'Ciano',    hex: '#19c8e8' }
  ],
  SUIT_COLORS: ['#e8302a', '#2a5ce8', '#2cb84a', '#f2c418', '#8a3ae0', '#ff7a1a', '#ff4fb0', '#2a2c34', '#eef0f4', '#19c8e8'],
  SKIN_TONES: ['#f6cfae', '#f2b48a', '#d99a6c', '#b87a4e', '#8a5634', '#5e3a22'],

  // ---------- pistas ----------
  // Cidade Brasileira e Praia foram removidas. Índice 0 = Circuito Clássico (igual ao das salas online).
  // segs: traçado em "tartaruga": ['S', comprimento] = reta, ['L'|'R', raio, graus] = curva (esq./dir.).
  // As listas já fecham o circuito (ponto final = inicial). O construtor amostra a cada 14 m e centraliza.
  // N: nós por volta (espaçamento de ~3,5 a 4,3 m, igual à versão anterior: física, IA e adereços continuam calibrados).
  // elev: [nó, altura] (opcional). startIdx: nó da linha de chegada. pads: [nó, deslocamento lateral].
  // ramps: [nó, deslocamento lateral, largura (0 = pista inteira), comprimento, altura]. No ar, apertar o drift = manobra (turbo ao pousar). time: hora inicial (0=meia-noite, .5=meio-dia).
  TRACKS: [
    {
      id: 'classic', name: 'Circuito Clássico',
      desc: 'Onze curvas para segurar o drift, subidas, descidas e cristas, rio com duas pontes e cachoeira.',
      preview: 'assets/tracks/classic.webp',   // imagem do mapa no cartão da pista (sem ela, o menu desenha só o traçado)
      W: 24, N: 870, startIdx: 45, time: 0.34,
      // rework 2026: sem chicanas em zigue-zague; 11 curvas (2 grampos, 1 dupla, varridas longas) ligadas por retas
      segs: [['S',308.1],['L',140,97],['S',197.6],['L',80,78],['S',195.2],['R',110,98],['S',195.5],['L',60,144],['S',48.3],['R',115,101],['S',130.4],['L',85,100],['S',54.0],['L',110,76],['S',119.5],['R',90,94],['S',117.5],['L',65,167],['S',188.1],['R',130,97],['S',201.5],['L',100,88],['S',94.0]],
      // relevo: [nó, altura em m]. Plano na reta dos boxes e nas duas pontes; cristas nos nós ~185, ~520, ~695 e ~790
      elev: [[0,0.0],[72,0.0],[100,4.5],[130,13.5],[165,22.5],[185,23.2],[200,21.0],[240,6.0],[265,3.0],[290,4.5],[330,9],[350,9],[366,5.5],[380,0.8],[386,0.0],[414,0.0],[428,2.2],[456,9.0],[490,18.0],[520,27.0],[540,25.5],[565,18.0],[600,7.5],[625,3.0],[650,6.0],[670,9.0],[695,13.5],[712,10.5],[740,6.0],[766,4.5],[790,10.5],[812,7.5],[832,0.8],[840,0.0]],
      bridges: [400, 864],
      pads: [[140,5],[220,-6],[310,0],[445,0],[552,6],[690,-6],[785,0]],
      // rampas de salto (largura 0 = pista inteira): em retas que sobem, o pouso cai ainda na reta
      ramps: [[132, 0, 0, 14, 1.7], [430, 0, 0, 14, 1.7], [768, 0, 0, 14, 1.7]],
      wall: [200, 240],
      // atalhos de terra batida: [nó de entrada, nó de saída, lado (-1/+1), quanto o caminho entra no miolo da curva (m)].
      // Na terra o kart anda a ~90% da velocidade: compensa (~1 s) sem quebrar a corrida. Os bots seguem pela pista.
      shortcuts: [[630, 700, -1, 78], [454, 530, -1, 86], [300, 370, -1, 86]],
      sky: { fog: 0xdbe9f8 }, fogFar: 1500   // distância de visão: a névoa fecha aqui e nada além dela é desenhado (CFG.FOG)
    },
    {
      // PARQUE SAKURA: parque temático com tema asiático (js/mundo/parque.js). Dois trechos de HOVER em que a pista inclina
      // (def.warp: curva compensada de 150° numa subida exponencial até 40 m e a ESPIRAL DO DRAGÃO, uma volta inteira que sobe
      // em volta da Torre do Dragão e passa por cima da própria pista), pilares-pula-pula que dão turbo e dois atalhos de
      // salto (rampa na beira da pista -> ponte vermelha / passarela).
      id: 'sakura', name: 'Parque Sakura', theme: 'parque',
      desc: 'Parque temático com cerejeiras, templos, castelo e lanternas. Suba a curva inclinada, dê a volta na Espiral do Dragão e salte para os atalhos.',
      // N: mesmo espaçamento de ~3,9 m por nó (a Espiral do Dragão deixou a pista ~690 m mais longa)
      W: 20, N: 1046, startIdx: 30, time: 0.72, warm: 1, festa: 1,
      // curvas ABERTAS nos hovers: a entrada do 1º hover é uma reta de 70 m (a pista gira na reta, não no meio de uma curva para o
      // outro lado) e a curva de 150° tem raio 125 m. ESPIRAL DO DRAGÃO: no fim da reta de 160 m a pista entra numa volta de
      // 360° para a esquerda do piloto (raio 95 m e depois 120 m, com um trecho de raio dobrado na entrada e na saída: a curva aperta e
      // abre aos poucos, sem tranco), sobe em volta da torre e cruza POR CIMA da reta de entrada a 26 m de altura
      segs: [['S',260],['L',130,90],['S',170],['R',70,60],['L',85,120],['R',100,110],['S',70],['L',125,150],['S',341.48],['R',100,70],['S',90],['L',85,140],['S',160],['R',190,14],['R',95,166],['R',120,166],['R',240,14],['S',118.78],['L',115,90],['S',35.04],['R',80,80],['S',109.21],['L',50,60],['R',60,120],['L',50,60],['S',26.3],['L',95,90]],
      // relevo: plano no parque; os dois trechos de hover ficam num elevado (a pista girada não encosta no chão):
      //  * 1º hover: rampa até 10 m e, na curva de 150°, SUBIDA EXPONENCIAL 10 -> 38 m (cada vez mais íngreme), topo a 40 m e
      //    descida longa na reta
      //  * Espiral do Dragão: a reta de entrada fica no chão (é ela que passa por baixo do cruzamento); a volta sobe macio
      //    (curva S, no máx. ~9%) até 26 m, segura em cima no cruzamento e desce na reta e na curva da saída (no máx. ~12%)
      elev: [[0,0],[120,0],[238,0],[266,10],[276,11],[286,12.3],[296,14],[306,16.1],[316,18.6],[326,21.6],[336,25.2],[346,29.6],[356,34.8],[366,40],[378,42],[396,37],[416,27],[437,15],[455,5],[470,0],[550,0],
        [620,0],[633,0.2],[646,1.5],[659,4.2],[672,8.3],[685,13],[698,17.7],[711,21.8],[724,24.5],[737,25.8],[750,26],[794,26],[807,25.6],[820,23.3],[833,18.8],[846,13],[859,7.2],[872,2.7],[885,0.4],[898,0],[1045,0]],
      // pista que inclina (warp.js), desenhada girada em volta de um eixo rente ao asfalto (a física não muda):
      //  * 1º hover: curva compensada de 45° para DENTRO da curva de 150° (a borda de dentro fica, a de fora sobe ~35 m),
      //    entrando e saindo aos poucos em ~140 m (ease = nós)
      //  * Espiral do Dragão: curva compensada de 24° na volta inteira, entrando e saindo bem devagar (~170 m cada)
      warp: [{ a: 270, b: 398, roll: 45, ease: 36, kind: 'bank' }, { a: 622, b: 792, roll: 24, ease: 44, kind: 'bank', spiral: 1 }],
      // pilares-pula-pula (só nos trechos de hover): [nó, deslocamento lateral]. Bater neles dá turbo. Na espiral ficam só na
      // metade da volta longe do cruzamento (nada em cima nem embaixo dele)
      bumpers: [[320, 7], [344, -8], [367, 4], [662, -6], [690, 7], [718, -4]],
      pads: [[100, 6], [509, -5], [871, 0], [1006, 6]],
      // rampas dos atalhos (na beira da pista, mira reta): quem pula com embalo cai na ponte/passarela; quem pula fraco cai no lago/areia
      ramps: [[157, -13, 9, 14, 2.6, 'salto'], [938, 13, 9, 14, 2.6, 'salto']],   // atalhos: rampa SEM turbo (só alcança o deque quem chega no embalo e reto)
      // atalhos de salto: ramp = índice em ramps; kind = 'bridge' (ponte vermelha sobre o lago de carpas) ou 'walk' (passarela sobre o jardim zen)
      skycuts: [{ ramp: 0, kind: 'bridge', H: 6.6, hw: 6 }, { ramp: 1, kind: 'walk', H: 6.6, hw: 6, start: 64 }],
      itemRows: 5,
      // apresentação antes da largada (main.js: startShowcase): tomadas escolhidas à mão em vez das automáticas, na ordem da volta.
      // Ponto = [nó, lateral (m, > 0 = esquerda do piloto), altura (m acima do asfalto do nó)] ou [marco, altura, dx, dz].
      // cam/look = começo, to/lookTo = fim (a câmera desliza devagar). As durações somam 16,6 s (o servidor online conta com isso)
      showcase: [
        { dur: 4.0, cam: ['lago', 14, -25, -130], to: ['lago', 12, -20, -112], look: ['lago', 6, 5, -10], lookTo: ['lago', 6, 5, -5] },   // ponte vermelha sobre o lago de carpas, o elevado e o dragão ao fundo
        { dur: 4.0, cam: [345, -330, 45], to: [338, -322, 44], look: [330, 0, 12], lookTo: [336, 0, 12] },                               // curva inclinada vista de dentro, com o dragão voando
        { dur: 4.4, cam: ['torre', 48, 220, -70], to: ['torre', 47, 222, -20], look: ['torre', 36], lookTo: ['torre', 36] },             // Torre do Dragão contra o sol, a espiral em volta
        { dur: 4.2, cam: [35, 3.5, 2.7], to: [33, 3, 2.5], look: [22, -1, 1.2], lookTo: [22, -1, 1.2] }                                  // grid visto de frente, com o torii ao fundo
      ],
      preview: 'assets/tracks/sakura.webp',
      sky: { fog: 0xf3d2b0 }, fogFar: 1400
    }
  ]
};

// a fada da largada fica presa à câmera (CFG.FAIRY.POS, calibrada para FOV 60): com o FOV fechado da lente tele ela
// cairia fora da tela. Afastando só o z na mesma proporção, ela aparece no mesmo lugar e do mesmo tamanho de antes.
(function () {
  const C = window.CFG, F = C.FAIRY, fov = (C.CAMERA && C.CAMERA.FOV) || 60;
  if (!F || F.POS_BASE) return; F.POS_BASE = F.POS.slice();
  F.POS[2] = F.POS_BASE[2] * Math.tan(30 * Math.PI / 180) / Math.tan(fov * Math.PI / 360);
})();

// CLASSES DE VELOCIDADE: PHYS.BASE guarda os valores originais (1x) e CFG.setSpeedClass(id) refaz a conta para a classe
// escolhida (main.js chama antes de montar cada corrida). O velocímetro usa sempre o fator do KARTEC! (PHYS.KMH = KMH / 1,8):
// na classe Calmo ele mostra ~80 km/h na máxima, no KARTEC! 135.
(function () {
  const C = window.CFG, P = C.PHYS;
  if (!P.BASE) P.BASE = { MAX: P.MAX, MAXREV: P.MAXREV, ACC: P.ACC, BRAKE: P.BRAKE, TURN: P.TURN, KMH: P.KMH, SLOPE_ACC: P.SLOPE_ACC, DRIFT_TURN_MAX: P.DRIFT_TURN_MAX };
  C.speedClass = id => C.SPEED_CLASSES.find(c => c.id === id) || C.SPEED_CLASSES.find(c => c.id === C.SPEED_DEFAULT) || C.SPEED_CLASSES[0];
  C.setSpeedClass = id => {
    const B = P.BASE, cls = C.speedClass(id), m = Math.max(0.1, +cls.mult || 1), ref = C.SPEED_REF || 1.8;
    C.SPEED_CLASS = cls.id; C.SPEED_MULT = m; C.SPEED_K = m / ref;
    P.MAX = B.MAX * m; P.MAXREV = B.MAXREV * m; P.ACC = B.ACC * m; P.BRAKE = B.BRAKE * m; P.SLOPE_ACC = B.SLOPE_ACC * m;
    P.TURN = B.TURN * (C.TURN_MULT || ref) * Math.pow(m / ref, 0.8);
    P.DRIFT_TURN_MAX = B.DRIFT_TURN_MAX * Math.pow(m / ref, 0.8);   // drift: mesmo arco nas classes (o raio fixo fechava demais devagar)
    P.KMH = B.KMH / ref;                                           // km/h de verdade (o KARTEC! continua em 135 na máxima)
    return cls;
  };
  C.setSpeedClass('kartec');   // menus e vitrine: velocidade clássica até a 1ª corrida
})();
