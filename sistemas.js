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
  return null;
}
