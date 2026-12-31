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
    aparelho: 'Samsung Galaxy A07 4GB RAM — pesado na nuvem, leve no celular',
    sistemas, evolucao,
    regra: 'autonomia alta com aprovação dele pra dinheiro, compra, mensagem importante e ação sensível; senha/chave nunca no chat; um robô só, fundo vazio até pedir montar objeto 3D',
  };
}
