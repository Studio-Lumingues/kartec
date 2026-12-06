// =====================================================================================
// patchnotes.js — tela "Patch notes" (menu principal): o que mudou em cada atualização, com data e hora.
//
// COMO ACRESCENTAR UMA ATUALIZAÇÃO: coloque uma entrada NOVA NO TOPO da lista NOTES com at: 'auto':
//   { at: 'auto', title: 'Título curto', items: ['O que mudou, em uma linha', '...'] }
// 'auto' = a hora vem sozinha do deploy que está no ar (api/deploy na Vercel; deploy.json no Render):
// a hora exata em que o deploy ficou pronto, ou a do commit que o gerou.
// IMPORTANTE: só a entrada do topo deve ficar com 'auto'. Ao criar a próxima, troque o 'auto' da anterior
// pela data que aparecia no jogo (o tooltip da data mostra o valor pronto para copiar, ex.: 2026-11-02T18:30:00Z).
// Datas fixas: com Z = UTC, ou com o fuso (ex.: '2026-11-02T15:30:00-03:00'). Cada jogador vê no próprio fuso.
// =====================================================================================
(function () {
  const NOTES = [
    { at: 'auto', title: 'Parque Sakura: apresentação nova e foto no cartão', items: [
      'A apresentação antes da largada no Parque Sakura foi refeita com tomadas escolhidas a dedo, na ordem da volta: a ponte vermelha do lago de carpas, a curva inclinada com o dragão voando, a Torre do Dragão contra o sol e o grid visto de frente, com o torii ao fundo',
      'Nada de câmera embaixo do elevado ou colada nas caixas de item: cada tomada desliza devagar e mostra o melhor do parque',
      'O relógio do dia fica parado durante a apresentação: as tomadas saem todas na luz do pôr do sol (antes o grid já aparecia quase de noite) e a largada acontece na hora certa da pista',
      'O cartão do Parque Sakura em Preparar corrida ganhou uma foto de verdade do mapa: a Torre do Dragão com o dragão de jade enrolado, no pôr do sol'
    ] },
    { at: '2026-12-05T21:57:31-03:00', title: 'Drift novo: derrapagem de verdade e turbo em 3 níveis', items: [
      'O drift agora é físico: o kart derrapa de verdade, com a traseira soltando e o bico apontando para dentro da curva enquanto ele desliza pelo arco. O direcional controla o ângulo: para dentro derrapa mais de lado, para fora endireita',
      'Entrada com pulinho e transferência de peso: a carroceria joga para fora, a traseira dá um tranco e assenta, e a aderência vai caindo aos poucos (sem mudança brusca de direção ou de velocidade)',
      'Saída suave: ao soltar, os pneus recuperam a aderência aos poucos e o kart endireita sem estalo, fechando um pouco a curva para onde o bico apontava. O volante responde com força total desde o primeiro instante (dá para emendar o S seguinte)',
      'Turbo em 3 níveis: faísca azul = Mini-Turbo, laranja = Super Mini-Turbo (mais forte e mais longo) e roxa = Ultra Mini-Turbo, que leva até a velocidade máxima do turbo',
      'A carga depende de como você derrapa: segurar para dentro carrega mais rápido, para fora mais devagar, ziguezaguear no direcional atrasa e só curva de verdade carrega',
      'As faíscas, os raios e a chama nas rodas mudam de cor aos poucos conforme a carga sobe, e cada nível tem o seu som e o seu estouro de luz. O chiado dos pneus fica mais agudo com a carga',
      'Ao soltar, o turbo entra num crescendo (nada de velocidade instantânea), com chama da cor do nível, rastros de vento, raios para trás, a câmera ficando um pouco para trás e vibração no controle proporcional ao nível. No Ultra, uma onda de faíscas no chão',
      'Fim do turbo duplicado: a barra de turbo e as faíscas agora mostram a mesma carga, nas mesmas cores (azul, laranja e roxo)',
      'Os bots usam o mesmo drift e os mesmos turbos que você, e os karts online mostram a cor da carga e o estouro do turbo de cada um',
      'Passar por uma lombada ou rampa no meio do drift não perde mais a carga: o drift continua no ar e volta a carregar ao pousar',
      'Correção: em quedas de FPS a barra de carga podia sumir da tela ao subir de nível; agora ela fica sempre no lugar'
    ] },
    { at: '2026-12-05T17:56:50-03:00', title: 'Controle no jogo inteiro e drift menos fechado', items: [
      'Suporte completo a controle (Xbox, PlayStation, Switch Pro e genéricos): é só ligar e apertar qualquer botão',
      'Na corrida: A ou RT acelera, B ou LT freia, o analógico vira na medida do quanto você inclina, RB faz o drift, LB ou X usa o item, Y olha para trás, ↑ dá grau na moto e Start pausa',
      'Nos menus: o direcional anda entre os botões, A escolhe, B volta, Start confirma e LB/RB trocam de aba ou de pista. Funciona na garagem, na sala online, na pausa e no pódio',
      'Garagem no controle: andar pelas cores já pinta o veículo, LT/RT trocam de veículo e o analógico direito gira e aproxima',
      'As dicas na tela mostram os botões do SEU controle (✕ ○ □ △ no PlayStation) e somem quando você volta para o teclado ou o mouse',
      'O controle vibra nas batidas, pousos, turbos, mini-turbos e quando um item te acerta. Vibração e zona morta do analógico ficam em Configurações › Controles, com o mapa dos botões',
      'Controle desconectou no meio da corrida: o jogo pausa sozinho. Criar sala online sem digitar nada: ela vira "Sala de <seu nome>"',
      'Drift: segurando para dentro o arco ficou mais aberto (no Calmo e no Regular ele fechava demais) e fica parecido em todas as classes de velocidade',
      'Drift: apertar para o lado contrário agora abre bastante o arco, quase reto, e responde na hora. É a correção quando o drift vai fechar demais',
      'Como jogar: linha com os botões do controle; a tecla E (usar item) entrou e o grau ficou só no Ctrl'
    ] },
    { at: '2026-12-05T15:30:09-03:00', title: 'Classes de velocidade, Espiral do Dragão e horizonte com vida', items: [
      'Classes de velocidade em Preparar corrida: Calmo (80 km/h), Regular (100), Veloz (118) e KARTEC! (135). Nas mais calmas dá tempo de fazer cada drift com calma; o KARTEC! é a velocidade clássica de sempre',
      'A classe vale para todo mundo: você, os rivais, o turbo, o foguete e o tijolo. O velocímetro mostra os km/h de verdade e o jogo lembra a última classe escolhida',
      'Online: quem cria a sala escolhe a velocidade (e pode trocar no lobby); a lista de salas mostra a classe de cada uma',
      'Parque Sakura: a Muralha do Dragão deu lugar à ESPIRAL DO DRAGÃO. No fim da reta a pista dá uma volta inteira em volta da Torre do Dragão, sobe até 26 m e passa POR CIMA da própria reta de entrada',
      'Transições limpas na espiral: a curva aperta e abre aos poucos, a inclinação de 24° entra e sai devagar e a subida e a descida são macias. A pista ficou uns 690 m mais longa',
      'Torre do Dragão: pagode de 7 andares no meio da volta, com um dragão de jade gigante enrolado nela subindo e descendo devagar e uma pérola dourada no topo. Balões-lanterna em volta e tudo aceso à noite',
      'Horizonte com vida no Parque Sakura: montanhas com um vulcão nevado, uma cidade nas colinas (casas de telhado curvo, pagodes, castelo, torre e roda-gigante) e uma mata de cerejeiras lá longe. À noite as janelas e as luzes da cidade acendem',
      'Cerejeiras refeitas: tronco curvo com galhos e copa redonda em nuvens de flores, sem cara de polígono. Três formas diferentes, também no pódio',
      'Bem menos lanternas na largada: saíram as duas fileiras de varais dos lados da reta e o cordão que atravessa a pista ficou mais leve',
      'Preparar corrida mais compacta em telas baixas: as quatro regras cabem sem rolar'
    ] },
    { at: '2026-12-04T12:31:35-03:00', title: 'Parque Sakura: wallride na Muralha do Dragão', items: [
      'O Túnel do Dragão virou a MURALHA DO DRAGÃO: na reta longa a pista sobe pelo lado direito e vira uma parede de 72°, segura um bom trecho e desce antes da curva. Nada de saca-rolha: é um wallride de verdade',
      'A câmera acompanha só parte do giro na parede, então a pista fica um pouco inclinada na tela e dá para ver que você está andando de lado',
      'Os anéis simples saíram. No lugar: setas douradas pintadas na parede com uma luz que corre para a frente e pisca quando você passa, costas da parede com escamas laqueadas de vermelho e dourado e arcobotantes segurando a parte alta',
      'Um dragão de jade gigante fica deitado na crista da muralha, ondulando, e o pescoço dele desce por cima da pista na saída: você passa por baixo da cabeça',
      'Bem menos varais de lanternas: sobraram poucos cordões, só na reta da largada e na rua das barraquinhas (antes eram uns 130 pela pista inteira). O guarda-corpo dos trechos elevados também ficou com menos lanternas',
      'Saiu o público que ficava nos canteiros da beira da pista',
      'Dragões mais caprichados: chifres curvos com galhos, espinhos na sobrancelha, franjas na bochecha, presas, bigodes ondulados, juba em duas camadas, escamas e placas na barriga, patas com garras que remam e rabo em leque de chamas',
      'Detalhes do mapa refeitos: lanternas de papel com costelas de bambu e borla dourada, lanternas de pedra sextavadas com janelas que acendem à noite, barraquinhas com toldo listrado, cortina noren e placa, e pilares do elevado com base de pedra, anéis dourados e viga'
    ] },
    { at: '2026-12-03T21:46:57-03:00', title: 'Jogo bem mais leve no PC e no celular', items: [
      'O visual não mudou, mas a cena desenha menos da metade dos triângulos de antes: de 9,1 para 3,4 milhões por quadro no Circuito Clássico e de 7,8 para 2,8 milhões no Parque Sakura',
      'Árvores, grama, flores, pedras, pneus e enfeites repetidos deixam de ser desenhados quando estão fora da câmera ou longe da área de sombra. Antes saíam inteiros em todo quadro, até os que estavam atrás de você',
      'Rivais distantes usam uma versão simplificada do kart e do piloto, gerada na hora, com diferença menor que um pixel. O seu kart, o pódio e a garagem usam sempre o modelo completo',
      'Sombra dos karts: rival pequeno na tela não projeta mais a sombra que nem aparece, e parafusos e frisos minúsculos saíram do mapa de sombra',
      'De dia, faróis e postes apagados saem da conta de iluminação. Antes cada pixel calculava até 10 luzes com força zero. À noite e nos túneis tudo acende igual, sem travar na troca',
      'Brilho, feixe e mancha de luz dos faróis não são mais desenhados de dia, quando estão apagados',
      'Velocímetro, placa da volta e barra de turbo não obrigam mais o navegador a recalcular o layout da página em todo quadro (menos travadinhas)',
      'Menos objetos escondidos na cena: a parte do jogo que roda a cada quadro leva cerca de metade do tempo de antes'
    ] },
    { at: '2026-12-03T17:51:21-03:00', title: 'Parque Sakura: hover sem puxão e noite de festival', items: [
      'Noite de festival no Parque Sakura: céu índigo e violeta, horizonte com névoa âmbar de cidade iluminada e uma lua cheia grande e alaranjada, com halo',
      'Iluminação mais colorida à noite nessa pista: mais brilho (bloom) nas lanternas, letreiros e fogos, cores mais vivas, luz âmbar e sombras violeta. Com efeitos no modo simples, o brilho extra fica desligado',
      'Letreiros de neon nos prédios da cidade (rosa, ciano, âmbar e violeta) e lanternas mais fortes à noite',
      'Fogos de artifício pintam a cena: cada estouro perto de você ilumina pista e karts com a cor dele, também no pódio do festival',
      'Mais fogos à noite, às vezes em dupla ou trinca, e maiores',
      'A corrida no Parque Sakura começa no pôr do sol e a noite dura bem mais, para aproveitar o festival',
      'Hover sem puxão: antes, ao entrar no hover, a pista desenhada andava dezenas de metros de lado enquanto o kart seguia reto, e parecia que ele era puxado. Agora a pista inclina em volta da própria borda e o kart e a câmera seguem a direção real da pista desenhada',
      'Câmera do hover mais macia: acompanha a inclinação com um leve amortecimento, sempre atrás do kart',
      'Primeiro hover: no lugar da parede quase de lado, uma curva compensada de 45° para dentro da curva grande, estilo velódromo. A borda de dentro fica e a de fora sobe',
      'Túnel do Dragão: o saca-rolha de 360° virou uma onda suave dentro dos anéis, que inclina para um lado e depois para o outro, sem espiral'
    ] },
    { at: '2026-12-03T14:33:36-03:00', title: 'Parque Sakura: hover suave, dragões, fogos e pódio do festival', items: [
      'Entrada e saída do hover bem mais suaves: a pista começa a deitar numa reta e leva quase o dobro do caminho para girar, sem tranco. No saca-rolha o giro acelera e freia aos poucos',
      'Curvas mais abertas nos hovers: a curva de 150° ficou com raio maior, e o grampo antes do saca-rolha e a curva da saída também abriram',
      'Portais do Dragão no primeiro hover: passe por dentro para acender o arco e ganhar um empurrão de turbo (e um fogo de artifício em cima do portal)',
      'Dragões de festival voando por cima da curva grande e um dragão de jade serpenteando por cima do Túnel do Dragão, cujos anéis acendem quando você passa. À noite eles brilham como lanternas',
      'Balões-lanterna gigantes dos dois lados das pistas de hover e lanternas do céu subindo do parque',
      'Fogos de artifício: flores de cerejeira, crisântemos, salgueiros dourados e anéis. Mais fogos à noite, uma salva a cada volta, mais na última volta e uma chuva de fogos quando você cruza a chegada',
      'Pódio próprio do Parque Sakura: torii vermelho em volta do telão, cerejeiras, cordões de lanternas, braseiros, um dragão dando voltas por cima do palco, pétalas caindo e fogos'
    ] },
    { at: '2026-12-03T09:47:12-03:00', title: 'Parque Sakura: subida do dragão, castelo, templo e cidade', items: [
      'O primeiro hover virou uma curva enorme de 150° que abre para fora e sobe pela parede numa subida exponencial (cada vez mais íngreme) até 40 m, com uma descida longa depois',
      'No hover a subida pesa menos (o kart flutua): dá para subir embalado',
      'Castelo com fosso e ponte vermelha no meio do circuito e templo com portão, sino, incenso e caminho de lanternas',
      'Vila de casinhas japonesas com janelas de papel que acendem à noite, e prédios com beirais em cada andar e janelas iluminadas',
      'Floresta de bambu: uma reta inteira vira um corredor de bambu, e há bosques grandes pelo mapa',
      'Público de kimono na beira da pista, que pula quando os karts passam, e garças voando em bando',
      'Lanternas, árvores e casas não somem mais quando a câmera vira'
    ] },
    { at: '2026-12-03T07:08:44-03:00', title: 'Parque Sakura: hover consertado, subidas e mais lanternas', items: [
      'Hover: acabou o puxão para o lado na parede da curva. A inclinação da pista faz a parte da curva que não aparece na tela, como numa curva compensada',
      'Hover: a câmera gira junto com o kart sem atraso no saca-rolha (a tela não fica mais torta)',
      'A parede e o Túnel do Dragão agora sobem e descem: duas lombadas na parede e uma subida até 20 m antes do saca-rolha',
      'Portais torii virados do jeito certo (a viga atravessa a pista) e em menor número; menos anéis no Túnel do Dragão e menos pilares no elevado',
      'Muito mais lanternas: cordões atravessando a pista, lanternas brancas e vermelhas e lanternas no guarda-corpo do hover',
      'Mais clima de festival: bandeiras nobori, koinobori (carpas de pano) balançando ao vento, guarda-sóis de papel com bancos de chá, mais barraquinhas e lanternas de pedra, e pétalas de cerejeira caindo'
    ] },
    { at: '2026-12-03T06:35:46-03:00', title: 'Pista nova: Parque Sakura, e direção mais suave', items: [
      'Parque Sakura: parque temático com cerejeiras, pagodes, portais torii, lanternas de papel e roda-gigante',
      'Trechos de hover: o kart flutua, sobe pela parede da curva e dá uma volta inteira no saca-rolha do Túnel do Dragão, com a câmera girando junto',
      'No hover, bater em outro kart ou nos pilares dourados da pista dá um turbo',
      'Dois atalhos difíceis: chegue reto e no embalo nas rampas laterais para pousar na ponte do lago de carpas ou na passarela do jardim zen. Pulo fraco cai na água ou na areia',
      'Direção menos sensível: o volante vai até o lado aos poucos e o kart vira com mais calma em alta velocidade',
      'Configurações > Controles: ajuste a sensibilidade da direção do seu jeito'
    ] },
    { at: '2026-11-17T19:54:13-03:00', title: 'Gráficos sob medida para a sua máquina', items: [
      'Na primeira vez que você abre o jogo, ele testa a sua máquina e pergunta se você quer usar a qualidade que roda liso nela',
      'A resposta fica salva no navegador: a pergunta não aparece de novo',
      'Se a corrida ficar pesada, o jogo baixa a qualidade um nível sozinho e avisa',
      'Em Configurações › Gráficos, a qualidade recomendada ganha uma estrelinha, e dá para detectar de novo'] },
    { at: '2026-10-29T21:15:00-03:00', title: 'Tela principal nova e garagem 3D', items: [
      'A tela principal foi toda refeita',
      'Botões novos no menu, que reagem quando você passa o mouse',
      'Logo nova do Kartec',
      'Garagem 3D no menu: ao entrar na Garagem, o portão se abre e a câmera entra para mostrar o seu veículo'] },
    { at: '2026-10-29T20:30:00-03:00', title: 'Olhar para trás e fim da travada ao anoitecer', items: [
      'Segure C para olhar para trás e ver quem vem chegando',
      'Acabou o congelamento na virada do dia para a noite',
      'Os gráficos da pista são preparados no carregamento: sem engasgos no meio da corrida',
      'Reiniciar e sair agora ficam direto no menu de Pausa (Esc), com dois toques para confirmar',
      'Sem menu do botão direito em nenhuma tela'] },
    { at: '2026-10-29T21:00:00Z', title: 'Pausa, salas públicas e Copa online', items: [
      'Esc agora abre o menu de Pausa em vez de sair da corrida',
      'Sair da corrida fica em Configurações › Partida, com dois toques para confirmar',
      'Fora do online, a corrida congela de verdade na pausa (e pausa sozinha se você trocar de janela)',
      'Busque salas pelo nome; o código de sala saiu',
      'Senha agora é opcional: sala sem senha entra com um clique',
      'Copa Kartec online: 3 pistas seguidas com pontos (10, 8, 6, 5, 4, 3, 2, 1) e pódio final'] },
    { at: '2026-10-29T15:00:00Z', title: 'Reconexão no online e HUD mais limpa', items: [
      'Recarregou a página ou fechou a aba sem querer? Você volta para a mesma corrida em até 15 segundos',
      'Caiu a internet no meio da corrida: o jogo reconecta sozinho, também com 15 segundos de prazo',
      'Sem aquele aviso do navegador ao apertar F5',
      'Contador de FPS no estilo das placas da HUD, logo abaixo das voltas',
      'Sem barras de rolagem em nenhuma tela'] },
    { at: '2026-10-29T00:07:00Z', title: 'Patch notes no jogo', items: [
      'Nova tela de Patch notes no menu, com o resumo de cada atualização',
      'O selo "Novo" aparece no botão quando sai uma atualização que você ainda não viu'] },
    { at: '2026-10-29T00:01:00Z', title: 'Logo fluida, ícones e som de kart', items: [
      'A logo da abertura entra e sai sem travar',
      'Motor com som de kart de verdade, diferente para cada kart',
      'Som de largada acompanhando o 3, 2, 1, VAI',
      'Ícones próprios no lugar dos emojis',
      'Fonte nova, mais gordinha, nos títulos e números',
      'Caveira dos adesivos redesenhada'] },
    { at: '2026-10-28T20:00:00-03:00', title: 'Velocímetro 3D, turbo em 3 níveis e HUD viva', items: [
      'Velocímetro 3D novo no canto, marcando até 203 km/h; com a barra de drift cheia, as cores dele giram',
      'Barra de turbo 3D ao lado do piloto: enche em 3 seções durante o drift',
      'Turbo do drift em 3 níveis: cada seção cheia dá mais velocidade e dura mais (a 3ª chega a 203 km/h)',
      'A câmera se aproxima do kart a cada seção de turbo',
      'HUD com inclinação 3D: as placas balançam nas curvas, reagem ao turbo e flutuam nos saltos',
      'Mais leve: cenário agrupado em blocos e o que está fora da câmera não é desenhado',
      'Resolução se ajusta sozinha quando o jogo pesa e volta ao normal quando alivia'] },
    { at: '2026-10-27T00:07:00Z', title: 'Menu de configurações', items: [
      'Volume geral, dos motores, dos efeitos, da interface e do ambiente',
      'Gráficos: qualidade automática, baixa, média ou alta, e ajustes um a um',
      'Contador de FPS opcional'] },
    { at: '2026-10-26T23:46:00Z', title: 'Cursor personalizado', items: [
      'Cursores no visual do jogo, com volante na garagem',
      'Faíscas ao clicar',
      'O cursor some sozinho durante a corrida'] },
    { at: '2026-10-26T19:53:00Z', title: 'Rosto do piloto', items: [
      'Rosto do piloto liso e redondo, sem o buraco da boca'] },
    { at: '2026-10-26T19:38:00Z', title: 'Karts sempre visíveis', items: [
      'Os rivais não somem mais quando chegam perto',
      'As atualizações chegam sem precisar limpar o cache'] },
    { at: '2026-10-26T19:20:00Z', title: 'Drift justo e mais velocidade', items: [
      'Mini-turbo só em curva de verdade: acabou o spam de drift',
      'Karts cerca de 13% mais rápidos',
      'Balizadores e câmera nova para sentir a velocidade'] },
    { at: '2026-10-26T18:54:00Z', title: 'Sons reais, grau e pistas novas', items: [
      'Sons gravados no lugar dos sintetizados',
      'Grau na moto: segure Ctrl (ou E) numa reta',
      'Mais curvas nas três pistas',
      'Praia com guarda-sóis, cadeiras, pranchas e vôlei',
      'Mais profundidade nas cores do jogo'] },
    { at: '2026-10-25T22:44:00Z', title: 'Modo online', items: [
      'Salas com senha para até 8 jogadores',
      'Largada sincronizada para todos',
      'Batidas de lado empurram os outros karts'] }
  ];
  const $ = id => document.getElementById(id);
  const KEY = () => CFG.STORAGE + ':notesSeen';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const when = iso => { const d = new Date(iso); if (isNaN(d)) return ''; const p = n => String(n).padStart(2, '0');
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' às ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
  const fixed = n => typeof n.at === 'string' && n.at !== 'auto' && !isNaN(Date.parse(n.at));
  const PatchNotes = {
    list: NOTES, deploy: null, _req: null,
    // hora de uma entrada: a escrita, ou (at: 'auto') a do deploy no ar; sem deploy ainda = fica no topo
    iso(n) { return fixed(n) ? n.at : (this.deploy && this.deploy.deployedAt) || null; },
    time(n) { const i = this.iso(n); return i ? Date.parse(i) : Number.MAX_SAFE_INTEGER; },
    sorted() { return NOTES.slice().sort((a, b) => this.time(b) - this.time(a)); },
    latest() { return this.sorted()[0]; },
    id(n) { return (fixed(n) ? n.at : 'auto') + '|' + n.title; },                  // identifica a entrada (o selo "Novo" usa)
    init() {
      $('btnNotes').addEventListener('click', () => this.open());
      this.badge();
    },
    seen() { try { return localStorage.getItem(KEY()) || ''; } catch (e) { return ''; } },
    badge() { const b = $('notesBadge'); if (b) b.hidden = this.seen() === this.id(this.latest()); },
    // hora real do deploy: Vercel (api/deploy) e, se não houver, o servidor do Render (deploy.json)
    fetchDeploy() {
      if (this._req) return this._req;
      if (!/^https?:$/.test(location.protocol)) return (this._req = Promise.resolve(null));
      const j = u => fetch(u, { cache: 'no-store' }).then(r => r.ok && /json/.test(r.headers.get('content-type') || '') ? r.json() : null).catch(() => null);
      return (this._req = j('api/deploy').then(d => d && d.deployedAt ? d : j('deploy.json').then(d2 => (d2 && d2.deployedAt ? d2 : d))).then(d => { this.deploy = d || null; return this.deploy; }));
    },
    render() {
      const list = this.sorted(), last = this.seen(), legacy = !isNaN(Date.parse(last)) ? Date.parse(last) : null;
      const seenIdx = list.findIndex(n => this.id(n) === last);
      $('notesList').innerHTML = list.map((n, i) => {
        const iso = this.iso(n), fresh = !last || (seenIdx >= 0 ? i < seenIdx : legacy !== null ? this.time(n) > legacy : true);
        return '<article class="pnote' + (fresh ? ' fresh' : '') + '">' +
          '<header><time datetime="' + esc(iso || '') + '">' + (iso ? when(iso) : 'agora há pouco') + '</time>' + (i === 0 ? '<span class="tagNew">Atual</span>' : '') + '</header>' +
          '<h3>' + esc(n.title) + '</h3><ul>' + n.items.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul></article>';
      }).join('');
      const d = this.deploy, liveIso = (d && d.deployedAt) || this.iso(list[0]);
      $('notesLive').textContent = liveIso ? 'No ar desde ' + when(liveIso) + (d && d.sha ? ' · versão ' + d.sha : '') : '';
    },
    open() {
      this.render(); UI.openModal('notesModal');
      this.fetchDeploy().then(() => { if (UI.modal === 'notesModal') this.render(); });
      try { localStorage.setItem(KEY(), this.id(this.latest())); } catch (e) { } this.badge();
    }
  };
  window.PatchNotes = PatchNotes;
})();
