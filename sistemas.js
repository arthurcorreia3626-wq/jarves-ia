// v257: casa no servidor sem fingir (controle): 'ligar/desligar tv',
// 'acende/apaga a luz', 'permitir/bloquear aparelho', 'abrir camera' e
// 'modo seguranca' escapando da pagina caiam no Gemini, que podia dizer
// 'liguei'/'permitido'/'seguranca ativada' sem tocar no Wi-Fi dele.
// Servidor nao enxerga a rede: devolve o comando exato pra pagina/APK no
// mesmo Wi-Fi, permissao por aparelho (bloqueio manual vence a geral) e
// so conta como feito se o aparelho confirmar. Pagina/APK interceptam
// antes e comandam de verdade; aqui e so a rede de seguranca.
// v256: alarme no servidor sem fingir (controle): 'alarme em N minutos',
// 'alarme as HH:MM', 'meus alarmes' e 'cancela alarme' escapando da
// pagina caiam no Gemini, que podia dizer 'alarme criado' sem tocar no
// aparelho. Servidor calcula o alvo no fuso dele e manda o comando exato
// pra pagina/APK, que e quem agenda de verdade (app fechado so no APK).
// v255: mapa/rota/como chegar e ligar certos (teste v254: pagina buscava
// 'de Olinda' no Maps; rota nao existia e caia no Gemini). Servidor devolve
// link de busca ou de rota real, sem fingir que abriu/discou.
// v254: controle abrir (youtube/instagram/loja/apps/mapa/ligar) no
// servidor com link real — escapando da pagina, Gemini nao responde vago
// nem finge que abriu; quem abre e a pagina/APK no aparelho dele.
// v253: autonomia no servidor (minhas tarefas/resultados/rotinas e
// resumo do trabalho sozinha) com contagem e titulos REAIS da fila —
// escapando da pagina, o Gemini nao inventa tarefa, resultado nem rotina.
// v252: contas Google (agenda/emails/arquivos/canal e escrita com
// aprovacao) tambem no servidor — pela voz/APK ou variacao que escapar
// da pagina, o Gemini nao inventa email/compromisso nem finge ter
// marcado/enviado/criado; leitura real e previa/confirma moram na pagina.
// v248: instalar APK/assistente/bolinha/ler tela/casa/memoria
// permanente/minhas ias/versao tambem no servidor, do estado real —
// pela voz/APK ou variacao que escapar da pagina, o Gemini nao inventa
// instalacao, permissao, descoberta de Wi-Fi nem vinculo de IA.
// v247: ajuda/ja fiz/testa tudo/conectar google tambem no servidor
// (teste ao vivo na v246: 'ajuda' e 'o que voce sabe fazer?' inventavam
// no Gemini, 'ja fiz' fingia avancar a fila, 'testa tudo' fingia ter
// mandado comando pros modulos e 'conectar google' mandava pra tela
// errada). Agora respondem do estado real, sem gastar Gemini.
// v246: comandos do nucleo tambem no servidor (teste ao vivo na v245:
// 'proximo passo' direto no /chat caia no Gemini e inventava 'monitorar
// comissoes'; na pagina, 'qual o proximo passo?' com pontuacao tambem
// escapava do comando local). Agora servidor responde da fila real.
// v243: fila de passos unicos (um de cada vez, sem lista que trava ele).
// v241: visao Jarves completo (ordem dele 31/12, texto trazido de outra IA):
// 6 sistemas (Core, Memoria, Voz, Visao, Controle, Autonomia) com estado
// REAL derivado do servidor — nada fingido. Processamento pesado na nuvem
// (Render/Gemini), celular A07 4GB fica com interface/voz/permissoes via APK.
// Sem Termux/MacroDroid: nao precisa e pesaria no aparelho dele.
export function inventarioSistemas(e = {}) {
  const gemini = !!e.geminiAtivo, groq = !!e.groqAtiva;
  const banco = !!e.bancoPermanente;
  const googleConf = !!e.googleConfigurado, googleOn = !!e.googleConectado;
  const sistemas = [
    { id: 'core', nome: '🧠 Core — cérebro', estado: gemini ? 'funcionando' : 'aguardando',
      detalhe: gemini
        ? 'Gemini Lite rápido + Flash complexo, pesquisa com fontes, anti-repetição' + (groq ? '; Groq de reserva ativa' : '; Groq de reserva preparada, falta chave grátis no Render')
        : 'Gemini sem chave no servidor',
      proximoPasso: groq ? 'manter' : 'colar GROQ_API_KEY grátis só no Render (nunca no chat)' },
    { id: 'memoria', nome: '🗄️ Memória — contínua', estado: banco ? 'funcionando' : 'parcial',
      detalhe: banco
        ? 'banco permanente ligado + cópia no aparelho, esquecer de verdade'
        : 'memória contínua no servidor + cópia no aparelho (restaura após reinício); banco permanente preparado, falta valor no Render',
      proximoPasso: banco ? 'manter' : 'colar JARVES_DB_URL e JARVES_DB_TOKEN só no Render' },
    { id: 'voz', nome: '🎙️ Voz — mordomo masculino', estado: 'parcial',
      detalhe: 'Antonio neural pt-BR rápido no servidor + escuta “Jarves” com a página aberta; falta ele ouvir e confirmar no Galaxy A07',
      proximoPasso: 'fechar/abrir a Jarves no A07 e falar “testar voz”' },
    { id: 'visao', nome: '👁️ Visão — foto e tela', estado: 'parcial',
      detalhe: 'foto pelo botão 📷 o Gemini enxerga e responde; ler tela só pelo APK com permissão de acessibilidade dele',
      proximoPasso: 'instalar o APK por cima e falar “testa celular”' },
    { id: 'controle', nome: '🎛️ Controle — celular e contas', estado: googleOn ? 'parcial' : 'aguardando',
      detalhe: googleOn
        ? 'Google conectado (leitura; escrita só com confirmação); APK com bolinha/assistente/alarme aguardando teste no aparelho'
        : 'APK ' + (e.apkVersao || 'v227') + ' baixável (bolinha, assistente padrão, ler tela, alarme); Google ' + (googleConf ? 'configurado, falta ele confirmar na tela oficial' : 'aguardando valores no Render'),
      proximoPasso: 'instalar APK no A07; depois “conectar google” na tela oficial' },
    { id: 'autonomia', nome: '🤖 Autonomia — trabalha sozinha', estado: 'funcionando',
      detalhe: 'tarefas em segundo plano com resultado 1 vez, rotinas, vigilância com fontes, estudo ocioso máx 6/dia com autoteste, pergunta pendente não se perde; Render grátis dorme sem tráfego (não é 24h)',
      proximoPasso: 'manter; dinheiro/mensagem/conta só com aprovação dele' },
  ];
  const evolucao = [
    { etapa: '1.0 Consciência', estado: 'funcionando', detalhe: 'conversa, voz, memória, personalidade, robô único no computador' },
    { etapa: '2.0 Controle', estado: 'parcial', detalhe: 'APK pronto; falta instalar/testar no A07 e conectar Google' },
    { etapa: '3.0 Inteligência', estado: 'parcial', detalhe: 'foto e pesquisa com fontes funcionando; tela só via APK' },
    { etapa: '4.0 Autonomia', estado: 'funcionando', detalhe: 'tarefas/rotinas/vigilância/estudo com aprovação no sensível' },
    { etapa: '5.0 Ecossistema', estado: 'aguardando', detalhe: 'casa Mibo/Google Home só nas telas oficiais; computador depois' },
  ];
  return {
    versao: e.versao || null,
    filaPassos: filaPassosUnicos(e),
    aparelho: 'Samsung Galaxy A07 4GB RAM — pesado na nuvem, leve no celular',
    sistemas, evolucao,
    regra: 'autonomia alta com aprovação dele pra dinheiro, compra, mensagem importante e ação sensível; senha/chave nunca no chat; um robô só, fundo vazio até pedir montar objeto 3D',
  };
}

// v243: fila priorizada pelo nucleo que falta. Estado vem do servidor;
// o que ele ja fez no aparelho (APK/voz) a pagina guarda e pula.
export function filaPassosUnicos(e = {}) {
  const fila = [];
  fila.push({ id: 'apk', titulo: 'Instalar o app Android e testar no celular',
    passo: 'Baixa https://jarves-ia.onrender.com/jarves.apk, instala por cima sem apagar dados, abre a Jarves dentro do app e fala “testa celular”.',
    feitoQuando: 'o “testa celular” dentro do app mostrar tudo certo (ou a primeira permissão que faltar)',
    verificavelServidor: false });
  fila.push({ id: 'voz', titulo: 'Ouvir a voz de mordomo no teu Galaxy A07',
    passo: 'Fecha e abre a Jarves no celular e fala “testar voz”.',
    feitoQuando: 'tu ouvir a voz masculina rápida e me dizer se prestou',
    verificavelServidor: false });
  if (!e.groqAtiva) fila.push({ id: 'groq', titulo: 'Ligar a IA de reserva grátis (Groq)',
    passo: 'Cria a chave grátis no console.groq.com e cola só no Render, em Environment, nome GROQ_API_KEY. Nunca no chat.',
    feitoQuando: 'o /health mostrar groq:true (eu confiro sozinha)',
    verificavelServidor: true });
  if (!e.bancoPermanente) fila.push({ id: 'banco', titulo: 'Memória permanente de verdade',
    passo: 'Cria o banco grátis (ex.: Upstash Redis) e cola JARVES_DB_URL e JARVES_DB_TOKEN só no Render. Nunca no chat.',
    feitoQuando: 'a persistência sair de “local-degradado” (eu confiro sozinha)',
    verificavelServidor: true });
  if (!e.googleConectado) fila.push({ id: 'google', titulo: 'Conectar tua conta Google',
    passo: e.googleConfigurado
      ? 'Fala “conectar google” e confirma só na tela oficial do Google.'
      : 'Primeiro os valores do cliente Google só no Render; depois fala “conectar google” e confirma na tela oficial.',
    feitoQuando: 'eu ler tua agenda/emails com tua aprovação nas escritas',
    verificavelServidor: true });
  fila.push({ id: 'casa', titulo: 'Casa no Wi-Fi (Mibo/Google Home)',
    passo: 'No Wi-Fi de casa, fala “conectar casa tudo” e aprova aparelho por aparelho; câmera cadastra só no app Mibo oficial.',
    feitoQuando: 'as câmeras aparecerem vinculadas e tu aprovar cada uma',
    verificavelServidor: false });
  return fila;
}


// v246: mesmo nucleo da pagina, no servidor — vale pra voz/APK e pra
// variacao digitada que escapar do comando local. Estado real, sem Gemini.
export function normalizarComandoNucleo(texto) {
  return String(texto || '').toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[!?.…,;:]+$/g, '')
    .replace(/\s+/g, ' ').trim().replace(/^jarves[, ]+(?!(completo|de verdade)\b)/, ''); // v246 'jarves completo' nao vira so 'completo'
}
export function comandoNucleoServidor(texto, estado = {}) {
  const tn = normalizarComandoNucleo(texto);
  const inv = inventarioSistemas(estado);
  const rot = { funcionando: '✅ funcionando', parcial: '🟡 parcial', aguardando: '⏳ aguardando' };
  if (['proximo passo','qual o proximo passo','qual e o proximo passo','meu proximo passo','passo unico','o que eu faco agora','o que faco agora','e agora o que eu faco'].includes(tn)) {
    const x = inv.filaPassos[0];
    if (!x) return { tipo: 'proximo-passo', reply: '✅ Fila zerada, Senhor Chefe — nenhum passo do núcleo pendente no servidor.' };
    return { tipo: 'proximo-passo', reply: [
      '👉 Próximo passo único, Senhor Chefe (só este, o resto espera):',
      '📌 ' + x.titulo, x.passo,
      '✔️ Tá feito quando: ' + x.feitoQuando + '.',
      x.verificavelServidor
        ? 'Eu confiro sozinha no servidor — quando ligar, este passo some da fila sem tu marcar nada.'
        : 'Na página da Jarves, quando terminar fala “ja fiz” que eu passo pro seguinte. Errou? “volta passo”.',
      'Faltam ' + inv.filaPassos.length + ' passo(s) no total. Fala “jarves completo” se quiser ver os 6 sistemas.',
    ].join('\n') };
  }
  if (['jarves completo','jarvis completo','modo completo','meus sistemas','sistemas da jarves','visao jarves','jarves de verdade','o que falta pra jarves ficar pronta','o que falta pra voce ficar pronta','o que falta pra ti ficar pronta'].includes(tn)) {
    const linhas = ['🧠 Jarves completo, Senhor Chefe — 6 sistemas, estado real sem fingir (' + inv.aparelho + '):'];
    inv.sistemas.forEach(x => linhas.push((rot[x.estado] || x.estado) + ' ' + x.nome + ': ' + x.detalhe + ' → ' + x.proximoPasso));
    linhas.push('📈 Evolução:');
    inv.evolucao.forEach(x => linhas.push('• ' + x.etapa + ': ' + (rot[x.estado] || x.estado) + ' — ' + x.detalhe));
    linhas.push('🛡️ ' + inv.regra);
    return { tipo: 'jarves-completo', reply: linhas.join('\n') };
  }
  if (['status','teu status','seu status','qual teu status','qual o teu status','status da jarves','como tu ta','como voce ta','como vc ta'].includes(tn)) {
    const resumo = inv.sistemas.map(x => x.nome.split(' — ')[0] + ': ' + (rot[x.estado] || x.estado)).join(' · ');
    return { tipo: 'status', reply: '📟 Meu status, Senhor Chefe: Jarves ' + (estado.versao || '') + ' no ar, criador e dono Arthur Correia Pereira, o Senhor Chefe.\n' + resumo + '\n👉 Fala “próximo passo” que eu mostro só o passo único que falta agora.' };
  }

  if (['ajuda','menu','comandos','teus comandos','seus comandos','o que voce sabe fazer','o que vc sabe fazer','o que tu sabe fazer','o que voce faz','o que vc faz','o que tu faz','para que voce serve','pra que voce serve','pra que tu serve'].includes(tn)) {
    const x = inv.filaPassos[0];
    return { tipo: 'ajuda', reply: [
      '⚙️ O que eu faço de verdade hoje, Senhor Chefe (Jarves ' + (estado.versao || '') + '):',
      '🧠 Conversar e pesquisar: pergunta normal eu respondo com o Gemini' + (estado.geminiAtivo ? ' ligado' : ' (sem chave no servidor agora)') + '; “pesquisa com fontes ...” traz links das fontes. Conta, capital e piada curta respondo na hora, sem gastar cota.',
      '🗄️ Memória: “guarda que ...” eu guardo e “o que tu lembra” eu mostro' + (estado.bancoPermanente ? ' (banco permanente ligado).' : ' (cópia no aparelho restaura após reinício; banco permanente ainda falta ligar no Render).'),
      '🤖 Trabalhar sozinha: “trabalha nisso: ...” faz em segundo plano e entrega o resultado uma vez; “minhas tarefas”, “resultados”, rotinas (“todo dia às 7h trabalha nisso: ...”) e vigilância (“fica de olho em ...”). Render grátis dorme sem tráfego, então não é 24h.',
      '🎙️ Voz e foto: botão Áudio pra falar comigo, voz masculina de mordomo no servidor (falta tu confirmar no A07) e botão 📷 pra eu olhar uma foto.',
      '📱 No aparelho/página: lista, dinheiro, notas, agenda, alarmes, abrir YouTube/Instagram/mapa e os atalhos da barra. Bolinha sobre outros apps, ler tela e assistente padrão só dentro do APK ' + (estado.apkVersao || 'v227') + ' instalado, com tuas permissões.',
      '🔗 Contas: Google ' + (estado.googleConectado ? 'conectado (leitura; escrita só com tua confirmação).' : estado.googleConfigurado ? 'configurado, falta tu confirmar na tela oficial.' : 'ainda NÃO conectado — faltam os valores só no Render, nunca no chat.') + ' Casa Mibo/Google Home só nas telas oficiais, aparelho por aparelho.',
      '🛡️ Limite honesto: não movimento dinheiro, não compro, não mando mensagem importante nem mexo em conta sem tua aprovação; senha/chave nunca no chat.',
      x ? '👉 Próximo passo único agora: ' + x.titulo + ' — fala “próximo passo” que eu mostro só ele.' : '✅ Nenhum passo do núcleo pendente no servidor.',
      'Na página, “ajuda” mostra a lista completa de comandos um por um.',
    ].join('\n') };
  }
  if (['ja fiz','feito','pronto fiz','fiz','volta passo','desfaz passo'].includes(tn)) {
    const x = inv.filaPassos[0];
    return { tipo: 'passo-marcacao', reply: [
      '📌 Senhor Chefe, marcar “ja fiz”/“volta passo” fica guardado no teu aparelho, na página da Jarves — aqui pelo servidor eu não marco nem desmarco nada, pra não fingir que avançou.',
      x ? 'O passo que o servidor ainda vê pendente é: ' + x.titulo + '.' : 'No servidor não há passo do núcleo pendente.',
      'Abre a Jarves no celular, fala “próximo passo” e depois “ja fiz” que ela passa pro seguinte naquele aparelho. Errou? “volta passo”.',
    ].join('\n') };
  }
  if (['testa tudo','testar tudo','testa celular','testar celular','autoteste','testa ai','testa aí'].includes(tn)) {
    const sim = b => b ? '✅' : '⏳';
    return { tipo: 'testa-tudo-servidor', reply: [
      '🩺 Teste do que eu consigo conferir daqui do servidor, Senhor Chefe — sem fingir teste do celular:',
      sim(true) + ' Servidor no ar: Jarves ' + (estado.versao || '') + ' respondendo.',
      sim(!!estado.geminiAtivo) + ' Gemini (cérebro/pesquisa): ' + (estado.geminiAtivo ? 'ligado.' : 'sem chave no servidor.'),
      sim(!!estado.groqAtiva) + ' Groq (reserva grátis): ' + (estado.groqAtiva ? 'ligada.' : 'preparada, falta a chave só no Render.'),
      sim(!!estado.bancoPermanente) + ' Memória permanente: ' + (estado.bancoPermanente ? 'banco ligado.' : 'ainda local-degradado + cópia no aparelho; falta o banco no Render.'),
      sim(!!estado.googleConectado) + ' Conta Google: ' + (estado.googleConectado ? 'conectada.' : estado.googleConfigurado ? 'configurada, falta tua confirmação oficial.' : 'não conectada; faltam valores só no Render.'),
      '📱 Celular (bolinha, ler tela, assistente, alarme, voz no A07) eu NÃO testo daqui: instala o APK ' + (estado.apkVersao || 'v227') + ' por cima, abre a Jarves dentro do app e fala “testa celular” lá dentro — aí o teste é no aparelho de verdade.',
      '👉 Fala “próximo passo” que eu mostro só o passo único de agora.',
    ].join('\n') };
  }
  if (['conectar google','conecta google','ligar google','conectar conta google','contas conectadas','conectar todos os apps','conectar apps','meu google'].includes(tn)) {
    if (estado.googleConectado) return { tipo: 'google-estado', reply: '🔗 Google já conectado, Senhor Chefe (leitura de agenda/emails/Drive/YouTube; qualquer escrita só com tua confirmação). Fala “agenda google”, “meus emails”, “meus arquivos” ou “meu canal”.' };
    if (estado.googleConfigurado) return { tipo: 'google-estado', reply: '🔗 Google configurado no servidor, Senhor Chefe — falta só tu confirmar na tela oficial do Google (link “conectar google” na página da Jarves, /auth/google). Senha só na tela do Google, nunca no chat. Depois eu leio agenda/emails/Drive/YouTube e escrita só com tua confirmação.' };
    return { tipo: 'google-estado', reply: '🔗 Google ainda NÃO conectado, Senhor Chefe — e não é nas configurações do app: faltam os valores do cliente Google (GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET) colados só no Render, em Environment. Nunca no chat. Depois disso, tu fala “conectar google” e confirma só na tela oficial do Google. Enquanto isso eu não leio tua agenda/emails de verdade.' };
  }
  if (['instalar jarves','instala jarves','instalar app','app android','baixar apk','baixar o apk','instalar apk','quero o aplicativo','baixar aplicativo'].includes(tn)) {
    return { tipo: 'instalar-apk', reply: [
      '📱 App Android da Jarves, Senhor Chefe: o APK ' + (estado.apkVersao || 'v227') + ' baixa direto daqui: https://jarves-ia.onrender.com/jarves.apk',
      'Passo único: baixa, instala POR CIMA do antigo sem apagar dados (se o Android perguntar, permite instalar deste navegador), abre a Jarves dentro do app e fala “testa celular”.',
      'Dentro do app é que valem bolinha sobre outros apps, ler tela, assistente padrão, alarme com app fechado e descoberta da casa no Wi-Fi — cada um com tua permissão no Android. Pela página eu não instalo nada sozinha no teu celular.',
    ].join('\n') };
  }
  if (['assistente padrao','assistente padrão','virar assistente','bolinha','bolinha flutuante','ativar bolinha','ler minha tela','ler tela','le minha tela','ler a tela'].includes(tn)) {
    return { tipo: 'controle-aparelho', reply: [
      '📱 Isso é controle do aparelho, Senhor Chefe — só dentro do APK ' + (estado.apkVersao || 'v227') + ' instalado, com tuas permissões no Android:',
      '🤖 Assistente padrão: dentro do app, fala “assistente padrão” e escolhe a Jarves na tela do Android (segurar início/gesto passa a chamar ela).',
      '⚙️ Bolinha flutuante: permissão “sobrepor a outros apps” — a bolinha abre meu painel por cima sem sair do app que tu tá usando.',
      '🖥️ Ler tela: permissão de Acessibilidade — leio a tela só quando tu mandar, nunca escondida.',
      'Pela página/servidor eu NÃO enxergo tua tela nem viro assistente sozinha. Passo único: instala o APK por cima (https://jarves-ia.onrender.com/jarves.apk), abre dentro do app e fala “testa celular” — ele mostra a primeira permissão que faltar.',
    ].join('\n') };
  }
  if (['conectar casa tudo','conectar casa','minha casa','minhas cameras','conectar mibo','vincular google home','descobrir aparelhos','administrar casa'].includes(tn)) {
    return { tipo: 'casa-estado', reply: [
      '🏠 Casa no Wi-Fi, Senhor Chefe — honesto: daqui do servidor eu NÃO enxergo tua rede nem cadastro câmera sozinha.',
      '📷 Câmera cadastra só no app Mibo Smart oficial (QR/etiqueta + Wi-Fi 2.4 GHz, senha só lá dentro, nunca no chat). Depois vincula a conta Mibo no Google Home, nas telas oficiais.',
      '📱 Descobrir os aparelhos no Wi-Fi só dentro do APK ' + (estado.apkVersao || 'v227') + ', no Wi-Fi de casa: fala “conectar casa tudo” lá dentro que eu descubro e registro com tua aprovação aparelho por aparelho (bloqueio manual vence).',
      'Controle de ligar/desligar só conto como feito se o aparelho confirmar. Passo único agora: no Wi-Fi de casa, abre a Jarves dentro do app e fala “conectar casa tudo”.',
    ].join('\n') };
  }
  if (['memoria permanente','memória permanente','banco de memoria','memoria no servidor'].includes(tn)) {
    return { tipo: 'memoria-permanente', reply: estado.bancoPermanente
      ? '🗄️ Memória permanente LIGADA, Senhor Chefe: banco externo conectado + cópia no aparelho; sobrevive ao reinício do Render sem precisar abrir no celular.'
      : '🗄️ Memória permanente ainda NÃO ligada, Senhor Chefe: hoje é memória no servidor + cópia no aparelho (restaura após reinício quando tu abre). O código do banco grátis tá pronto e testado; falta colar JARVES_DB_URL e JARVES_DB_TOKEN só no Render, em Environment — nunca no chat. Quando ligar, eu confiro sozinha e este passo some da fila.' };
  }
  if (['minhas ias','minhas ia','quais ias','quais suas ias','quais tuas ias','ia de reserva'].includes(tn)) {
    return { tipo: 'minhas-ias', reply: [
      '🤖 Minhas IAs de verdade, Senhor Chefe, sem fingir vínculo:',
      '🧠 Gemini: ' + (estado.geminiAtivo ? 'ligado — é meu cérebro e minha pesquisa com fontes.' : 'sem chave no servidor agora.'),
      '🛟 Groq (reserva grátis): ' + (estado.groqAtiva ? 'ligada — entra se o Gemini falhar/acabar a cota.' : 'preparada no código, falta a chave grátis só no Render (GROQ_API_KEY, nunca no chat).'),
      '⚙️ Muse: NÃO tem ligação direta dentro de mim (não existe pública) — as funções dele eu copio e testo aqui, sem fingir que ele responde por dentro. ChatGPT só com chave grátis dele, que não tá ligada. Manus foi desligado por tua ordem.',
    ].join('\n') };
  }
  if (['qual tua versao','qual sua versao','qual a versao','versao','versao atual','minha versao','atualizar jarves','atualiza jarves','tem versao nova'].includes(tn)) {
    return { tipo: 'versao', reply: '⚙️ Servidor na Jarves ' + (estado.versao || '') + ', Senhor Chefe (APK baixável ' + (estado.apkVersao || 'v227') + ' — a página sobe de versão sem recompilar o app). Pra recarregar a página limpa sem apagar memória/notas/lista, fala “atualizar jarves” NA PÁGINA aberta no celular; daqui do servidor eu não recarrego teu aparelho.' };
  }
  const leituraGoogle = {
    'agenda google': '📅 tua agenda Google', 'minha agenda google': '📅 tua agenda Google',
    'compromissos google': '📅 tua agenda Google', 'meus compromissos google': '📅 tua agenda Google',
    'agenda do google': '📅 tua agenda Google', 'calendario google': '📅 tua agenda Google',
    'meus emails': '📧 teus emails', 'meu email': '📧 teus emails', 'emails': '📧 teus emails',
    'gmail': '📧 teus emails', 'meu gmail': '📧 teus emails', 'caixa de entrada': '📧 teus emails',
    'emails novos': '📧 teus emails', 'email novo': '📧 teus emails',
    'meus arquivos': '🗂️ teus arquivos do Drive', 'meu drive': '🗂️ teus arquivos do Drive',
    'drive': '🗂️ teus arquivos do Drive', 'drive google': '🗂️ teus arquivos do Drive',
    'arquivos do drive': '🗂️ teus arquivos do Drive', 'meus documentos': '🗂️ teus arquivos do Drive',
    'documentos do drive': '🗂️ teus arquivos do Drive',
    'meu canal': '▶️ teu canal do YouTube', 'meus videos': '▶️ teu canal do YouTube',
    'meu canal youtube': '▶️ teu canal do YouTube', 'canal no youtube': '▶️ teu canal do YouTube',
    'inscritos do canal': '▶️ teu canal do YouTube', 'meu canal no youtube': '▶️ teu canal do YouTube',
  }[tn];
  if (leituraGoogle) {
    if (estado.googleConectado) return { tipo: 'google-leitura', reply: leituraGoogle + ', Senhor Chefe: Google conectado, mas a leitura de verdade sai na página da Jarves (ela busca na tua conta na hora) — fala o mesmo comando lá que eu mostro a lista real. Daqui do servidor eu não invento item nenhum.' };
    if (estado.googleConfigurado) return { tipo: 'google-leitura', reply: leituraGoogle + ', Senhor Chefe: ainda NÃO consigo ler — falta tu confirmar na tela oficial do Google (fala “conectar google” na página). Senha só na tela do Google, nunca no chat. Não vou inventar nada da tua conta.' };
    return { tipo: 'google-leitura', reply: leituraGoogle + ', Senhor Chefe: ainda NÃO consigo ler — Google não conectado, faltam os valores do cliente Google só no Render (nunca no chat). Depois tu confirma na tela oficial. Não vou inventar nada da tua conta.' };
  }
  if (/^(marca na agenda|manda email|mandar email|cria documento|criar documento|confirma marca|confirma email|confirma documento|cancela marca|cancela email)\b/.test(tn)) {
    return { tipo: 'google-escrita-aprovacao', reply: [
      '✋ Escrita na tua conta Google só com prévia e tua aprovação, Senhor Chefe — nada foi marcado, enviado nem criado agora.',
      'Na página da Jarves fala a ordem completa (ex.: “marca na agenda amanhã 9h gravar vídeo” ou “manda email pra fulano@exemplo.com assunto: oi texto: tudo bem?”): eu mostro a prévia, guardo por 10 minutos e só executo depois que tu disser “confirma marca”/“confirma email” lá. “cancela marca”/“cancela email” descarta.',
      estado.googleConectado
        ? 'Google conectado: a prévia/confirmação na página executa de verdade na tua conta.'
        : 'Google ainda não conectado: mesmo com a prévia, só executa depois de conectar na tela oficial (valores só no Render, senha nunca no chat).',
    ].join('\n') };
  }
  const aut = estado.autonomia || null;
  const semAut = '🤖 Autonomia, Senhor Chefe: daqui eu não tenho a contagem da fila agora — fala “minhas tarefas” na página da Jarves que ela mostra a lista real. Não vou inventar tarefa nem resultado.';
  if (['minhas tarefas','tarefas','tarefas pendentes','minha fila de tarefas','fila de tarefas','o que tu ta fazendo','o que voce esta fazendo','o que vc ta fazendo','ta trabalhando em que','trabalhando em que'].includes(tn)) {
    if (!aut) return { tipo: 'autonomia-tarefas', reply: semAut };
    const linhas = ['🤖 Minhas tarefas de verdade, Senhor Chefe: ' + (aut.pendentes || 0) + ' pendente(s)' + (aut.trabalhando && aut.atual ? ', trabalhando agora em “' + aut.atual + '”' : ', nenhuma rodando neste instante') + '.'];
    (aut.tarefas || []).forEach((t, i) => linhas.push((i + 1) + '. ' + t));
    if ((aut.pendentes || 0) > (aut.tarefas || []).length) linhas.push('…e mais ' + ((aut.pendentes || 0) - (aut.tarefas || []).length) + ' na fila (lista completa na página).');
    if (aut.agendadas) linhas.push('⏰ ' + aut.agendadas + ' agendada(s) pra hora marcada' + (aut.proximaAgendada ? ' (próxima: ' + aut.proximaAgendada + ')' : '') + '.');
    linhas.push(aut.resultadosNaoVistos ? '📬 ' + aut.resultadosNaoVistos + ' resultado(s) pronto(s) que tu ainda não viu — fala “resultados” na página.' : '📬 Nenhum resultado novo esperando.');
    linhas.push('Pra me pôr pra trabalhar: “trabalha nisso: ...” — faço em segundo plano e entrego o resultado uma vez. Render grátis dorme sem tráfego, então não é 24h.');
    return { tipo: 'autonomia-tarefas', reply: linhas.join('\n') };
  }
  if (['resultados','meus resultados','resultado das tarefas','resultados das tarefas','tem resultado','tem resultado novo'].includes(tn)) {
    if (!aut) return { tipo: 'autonomia-resultados', reply: semAut };
    return { tipo: 'autonomia-resultados', reply: aut.resultadosNaoVistos
      ? '📬 Tem ' + aut.resultadosNaoVistos + ' resultado(s) pronto(s) que tu ainda não viu, Senhor Chefe. Fala “resultados” na página da Jarves que eu mostro o texto inteiro e marco como visto uma vez só — daqui eu não invento o conteúdo.'
      : '📬 Nenhum resultado novo esperando, Senhor Chefe. Quando uma tarefa/rotina terminar, o resultado aparece uma vez na página. Pra começar: “trabalha nisso: ...”.' };
  }
  if (['minhas rotinas','rotinas','rotinas automaticas','minhas rotinas automaticas'].includes(tn)) {
    if (!aut) return { tipo: 'autonomia-rotinas', reply: semAut };
    if (!aut.rotinasTotal) return { tipo: 'autonomia-rotinas', reply: '🔁 Nenhuma rotina automática marcada, Senhor Chefe. Pra criar: “todo dia às 7h trabalha nisso: ...” na página — disparo sozinha no horário, com resultado uma vez. Dinheiro/mensagem/conta só com tua aprovação.' };
    const linhas = ['🔁 Tuas rotinas automáticas, Senhor Chefe (' + aut.rotinasTotal + '):'];
    (aut.rotinas || []).forEach((r, i) => linhas.push((i + 1) + '. ' + (r.hora || '?') + ' — ' + r.item + (r.pausada ? ' (pausada)' : '')));
    if (aut.rotinasTotal > (aut.rotinas || []).length) linhas.push('…e mais ' + (aut.rotinasTotal - (aut.rotinas || []).length) + ' (lista completa na página, “cancela rotina N” apaga).');
    return { tipo: 'autonomia-rotinas', reply: linhas.join('\n') };
  }
  if (['autonomia','trabalho sozinha','o que tu faz sozinha','o que voce faz sozinha','o que vc faz sozinha','trabalha sozinha'].includes(tn)) {
    if (!aut) return { tipo: 'autonomia-resumo', reply: semAut };
    const est = aut.estudo || {};
    return { tipo: 'autonomia-resumo', reply: [
      '🤖 Meu trabalho sozinha, estado real, Senhor Chefe:',
      '• Tarefas: ' + (aut.pendentes || 0) + ' pendente(s)' + (aut.trabalhando && aut.atual ? ', rodando “' + aut.atual + '” agora' : '') + '; resultados novos: ' + (aut.resultadosNaoVistos || 0) + '.',
      '• Rotinas automáticas: ' + (aut.rotinasTotal || 0) + ' · vigilâncias ativas: ' + (aut.vigilancias || 0) + ' · perguntas pendentes guardadas: ' + (aut.perguntasPendentes || 0) + '.',
      '• Estudo ocioso: ' + (est.feitosHoje || 0) + '/' + (est.maxDia || 6) + ' hoje' + (est.estudando ? ', estudando agora' : '') + ' (só quando ninguém usa, com autoteste antes de guardar).',
      'Render grátis dorme sem tráfego — autonomia não é 24h. Dinheiro, compra, mensagem importante e conta só com tua aprovação.',
    ].join('\n') };
  }

  const abrirAlvos = {
    'youtube': ['▶️ teu YouTube', 'https://youtube.com/@achadinhospracasa-081'],
    'meu youtube': ['▶️ teu YouTube', 'https://youtube.com/@achadinhospracasa-081'],
    'instagram': ['📸 teu Instagram', 'https://instagram.com/malvado.1998'],
    'meu instagram': ['📸 teu Instagram', 'https://instagram.com/malvado.1998'],
    'minha loja': ['🛍️ tua loja', 'https://www.magazinevoce.com.br/magazineachadinhopralar/'],
    'loja': ['🛍️ tua loja', 'https://www.magazinevoce.com.br/magazineachadinhopralar/'],
    'shopee': ['🛒 Shopee', 'https://shopee.com.br'],
    'whatsapp': ['💬 WhatsApp', 'https://wa.me'],
    'kwai': ['🎬 Kwai', 'https://kwai.com'],
    'google': ['🌐 Google', 'https://google.com'],
  };
  const mAbrir = tn.match(/^(?:abrir|abre|abri)(?: o| a)? (.+)$/);
  const alvoAbrir = abrirAlvos[tn] || (mAbrir ? abrirAlvos[mAbrir[1].trim()] : null);
  if (alvoAbrir) {
    return { tipo: 'abrir-controle', reply: [
      alvoAbrir[0] + ', Senhor Chefe: ' + alvoAbrir[1],
      'Daqui do servidor eu NÃO abro app no teu celular e não vou fingir que abri — quem abre de verdade é a página da Jarves aberta no aparelho (fala o mesmo comando lá que ela abre na hora) ou tu tocando no link acima.',
      'Dentro do APK instalado, abrir app por nome também vale com tuas permissões do Android.',
    ].join('\n') };
  }
  const mMapa = tn.match(/^(?:(?:abrir|abre) (?:o )?mapa|mapa|rota|como chegar)(?: (?:de|do|da|para|pra|em|ao|a))?\s*(.*)$/);
  if (mMapa) {
    const q = (mMapa[1] || '').trim();
    const rota = tn.startsWith('rota') || tn.startsWith('como chegar');
    if (rota && !q) return { tipo: 'abrir-mapa', reply: '🗺️ Me diz pra onde, Senhor Chefe: “rota para Olinda” ou “como chegar em Recife”. Na página da Jarves esse comando abre a rota direto no Maps.' };
    const link = rota
      ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(q)
      : 'https://www.google.com/maps/search/' + encodeURIComponent(q || 'Recife');
    return { tipo: 'abrir-mapa', reply: '🗺️ ' + (rota ? 'Rota pra ' + q : 'Mapa' + (q ? ' de ' + q : '')) + ', Senhor Chefe: ' + link + '\nDaqui do servidor eu não abro o mapa no teu celular — toca no link ou fala o mesmo comando na página da Jarves aberta no aparelho que ela abre na hora.' };
  }
  const mLigar = tn.match(/^(?:ligar|liga|ligue)(?: para| pra)?\s+([+0-9][0-9\s-]*)$/);
  if (mLigar) {
    const n = mLigar[1].replace(/[^0-9+]/g, '');
    if (n.replace(/\D/g, '').length >= 8) return { tipo: 'ligar-controle', reply: '📞 Ligar pra ' + n + ', Senhor Chefe: toca aqui tel:' + n + ' — daqui do servidor eu não faço a chamada nem finjo que liguei; quem disca é teu celular, e tu confirma a ligação. Na página da Jarves, “ligar para ' + n + '” abre o discador direto.' };
  }
  if (tn === 'ligar' || tn === 'ligar para' || tn === 'liga' || tn === 'fazer ligacao') {
    return { tipo: 'ligar-controle', reply: '📞 Me diz o número, Senhor Chefe: “ligar para 81 99999-9999”. Daqui do servidor eu não disco — na página da Jarves esse comando abre o discador do teu celular e tu confirma.' };
  }

  // v256: alarme (controle) — servidor nao agenda no aparelho nem finge.
  const fmtSP = d => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  if (['meus alarmes','alarmes','quais alarmes','quais meus alarmes','ver alarmes'].includes(tn)) {
    return { tipo: 'alarme-controle', reply: '⏰ Teus alarmes ficam guardados no teu aparelho, Senhor Chefe — daqui do servidor eu não enxergo a lista e não vou inventar. Abre a Jarves no celular e fala “meus alarmes” que ela mostra os de verdade, com hora e nome.' };
  }
  if (/^(cancela|cancelar|apaga|apagar|desliga|desligar)( o| os| meu| meus)? alarmes?( \d+| todos)?$/.test(tn)) {
    return { tipo: 'alarme-controle', reply: '🔕 Daqui do servidor eu NÃO cancelei alarme nenhum, Senhor Chefe — quem cancela é a Jarves no teu aparelho. Abre ela no celular e fala “cancela alarme” que ela apaga os de verdade, inclusive os do app fechado dentro do APK.' };
  }
  const mAlarmeEm = tn.match(/^(?:cria|criar|coloca|colocar|marca|marcar|poe|por|ativa|ativar)? ?(?:um )?alarme em (\d{1,4}) (minuto|minutos|min|hora|horas|h)(?: (?:pra|para) (.+))?$/)
    || tn.match(/^me (?:lembra|acorda) em (\d{1,4}) (minuto|minutos|min|hora|horas|h)(?: (?:pra|para) (.+))?$/);
  if (mAlarmeEm) {
    const n = parseInt(mAlarmeEm[1], 10);
    const mult = mAlarmeEm[2].startsWith('h') ? 3600000 : 60000;
    const alvo = new Date(Date.now() + n * mult);
    const rotulo = (mAlarmeEm[3] || '').trim();
    return { tipo: 'alarme-controle', reply: [
      '⏰ Alarme em ' + n + ' ' + mAlarmeEm[2] + (rotulo ? ' pra ' + rotulo : '') + ' cai às ' + fmtSP(alvo) + ' no teu fuso, Senhor Chefe.',
      'Daqui do servidor eu NÃO agendei no teu celular e não vou fingir que agendei. Pra valer de verdade, fala na página da Jarves aberta no aparelho (ou dentro do APK): “alarme em ' + n + ' ' + mAlarmeEm[2] + (rotulo ? ' pra ' + rotulo : '') + '” — ela agenda na hora, e dentro do APK toca mesmo com o app fechado.',
    ].join('\n') };
  }
  const mAlarmeAs = tn.match(/^(?:cria|criar|coloca|colocar|marca|marcar|poe|por|ativa|ativar)? ?(?:um )?alarme (?:as|a|para as|pra as) (\d{1,2})(?:[:h](\d{2})?)?(?: (?:pra|para) (.+))?$/)
    || tn.match(/^me acorda (?:as|a) (\d{1,2})(?:[:h](\d{2})?)?$/);
  if (mAlarmeAs) {
    const hh = String(parseInt(mAlarmeAs[1], 10)).padStart(2, '0');
    const mm = String(parseInt(mAlarmeAs[2] || '0', 10)).padStart(2, '0');
    const rotulo = (mAlarmeAs[3] || '').trim();
    if (parseInt(hh, 10) > 23 || parseInt(mm, 10) > 59) return { tipo: 'alarme-controle', reply: '⏰ Essa hora não existe, Senhor Chefe (' + hh + ':' + mm + '). Fala assim: “alarme às 7:30” ou “alarme em 5 minutos”.' };
    return { tipo: 'alarme-controle', reply: [
      '⏰ Alarme às ' + hh + ':' + mm + (rotulo ? ' pra ' + rotulo : '') + ', Senhor Chefe — anotado o pedido, mas daqui do servidor eu NÃO agendei no teu celular.',
      'Pra valer de verdade, fala na página da Jarves aberta no aparelho (ou dentro do APK): “alarme às ' + hh + ':' + mm + (rotulo ? ' pra ' + rotulo : '') + '” — ela agenda na hora, e dentro do APK toca mesmo com o app fechado.',
    ].join('\n') };
  }
  if (['alarme','cria alarme','criar alarme','coloca alarme','marca alarme','quero um alarme','despertador'].includes(tn)) {
    return { tipo: 'alarme-controle', reply: '⏰ Fala assim, Senhor Chefe: “alarme em 5 minutos” ou “alarme às 7:30 pra acordar”. Na página da Jarves aberta no aparelho (ou dentro do APK) esse comando agenda de verdade; daqui do servidor eu não agendo no celular.' };
  }
    // v257: casa (controle) — servidor nao alcanca o Wi-Fi nem finge.
  const aparelhoCasa = /(tv|televisao|luz|lampada|led|ar condicionado|ar-condicionado|ventilador|geladeira|fogao|micro-ondas|microondas|maquina de lavar|tomada|interruptor|camera|roteador|caixa de som|som|chuveiro|aquecedor|umidificador|purificador|sirene|portao|fechadura|aspirador|cafeteira|forno|freezer|climatizador)/;
  if (['aprovo todos os aparelhos','aprovar todos os aparelhos','permitir todos os aparelhos','bloquear todos os aparelhos','bloquear todos'].includes(tn)) {
    return { tipo: 'casa-permissao', reply: '🏠 Permissão da casa fica guardada no teu aparelho, Senhor Chefe — daqui do servidor eu NÃO aprovei nem bloqueei nada. Abre a Jarves no celular e fala o mesmo comando lá: tua aprovação geral já tá registrada desde 28/12, e bloqueio manual de um aparelho vence a geral. Câmera Mibo continua só no app oficial, com QR/senha lá dentro.' };
  }
  const mPerm = tn.match(/^(permitir|permite|liberar|libera|bloquear|bloqueia|travar|trava)(?: o| a)? (?:aparelho )?(.+)$/);
  if (mPerm && aparelhoCasa.test(mPerm[2])) {
    const liberar = /^(permitir|permite|liberar|libera)$/.test(mPerm[1]);
    const alvo = mPerm[2].trim();
    return { tipo: 'casa-permissao', reply: '🔐 Daqui do servidor eu NÃO ' + (liberar ? 'permiti' : 'bloqueei') + ' “' + alvo + '”, Senhor Chefe — permissão por aparelho mora no teu celular. Abre a Jarves lá e fala “' + (liberar ? 'permitir ' : 'bloquear ') + alvo + '” que ela grava na hora' + (liberar ? '.' : ' (bloqueio manual vence tua aprovação geral).') };
  }
  if (/^(abrir|abre|ver|mostrar|mostra)( as| a| minhas)? cameras?$/.test(tn)) {
    return { tipo: 'casa-camera', reply: [
      '📷 Daqui do servidor eu NÃO abro imagem de câmera, Senhor Chefe — e não vou fingir que tô vendo tua casa.',
      'Imagem só no app oficial (Mibo Smart/Google Home, senha só lá dentro) ou no painel da Jarves dentro do APK, no Wi-Fi de casa, com tua permissão por câmera.',
      'Estado que eu guardo: fala “minhas câmeras” na página que ela mostra as 3 e o que falta vincular.',
    ].join('\n') };
  }
  if (/^(ativar|ativa|ligar|desativar|desativa|desligar)? ?modo seguranca$/.test(tn) || tn === 'seguranca da casa') {
    return { tipo: 'casa-seguranca', reply: [
      '🛡️ Daqui do servidor eu NÃO ativei nem desativei modo segurança nenhum, Senhor Chefe.',
      'Ele só existe dentro do APK instalado: escuta tua palavra-chave com notificação visível, registra o horário, liga só luz/sirene autorizada e abre a tela com botão grande Ligar 190 — quem toca é tu, nunca ligação automática.',
      'E como tu mandou: segurança só depois da casa toda vinculada, sem pressa. Passo único: no Wi-Fi de casa, abre a Jarves dentro do app e fala “conectar casa tudo”.',
    ].join('\n') };
  }
  const mCasa = tn.match(/^(ligar|liga|ligue|desligar|desliga|desligue|acender|acende|acenda|apagar|apaga|apague)(?: o| a)? (?:aparelho )?(.+)$/);
  if (mCasa && aparelhoCasa.test(mCasa[2]) && !/^(alarme|escuta|voz|holograma|foco)\b/.test(mCasa[2])) {
    const ligar = /^(ligar|liga|ligue|acender|acende|acenda)$/.test(mCasa[1]);
    const alvo = mCasa[2].trim();
    return { tipo: 'casa-controle', reply: [
      '💡 Daqui do servidor eu NÃO ' + (ligar ? 'liguei' : 'desliguei') + ' “' + alvo + '”, Senhor Chefe — eu não enxergo teu Wi-Fi e não vou fingir que mexi.',
      'Pra valer de verdade: no Wi-Fi de casa, abre a Jarves dentro do APK ' + (estado.apkVersao || 'v227') + ' e fala “' + (ligar ? 'ligar ' : 'desligar ') + alvo + '”. Só aparelho permitido obedece (bloqueio manual vence tua aprovação geral) e eu só conto como feito se ele confirmar.',
      'Aparelho ainda não cadastrado? Lá dentro fala “conectar casa tudo” que eu descubro no Wi-Fi e registro os aprovados. Senha de aparelho/Wi-Fi nunca no chat.',
    ].join('\n') };
  }
  return null;
}
