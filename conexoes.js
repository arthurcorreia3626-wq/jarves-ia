// Central de conexões da Jarves (v229).
// Inventário honesto: ativo só quando o servidor confirma; o resto mostra a
// rota oficial e o próximo passo. Nenhum segredo entra ou sai daqui.

const item = (id, nome, categoria, estado, rota, proximoPasso, extra = {}) => ({
  id, nome, categoria, estado, rota, proximoPasso, ...extra,
});

export function inventarioConexoes(estado = {}) {
  const googleConfigurado = !!estado.googleConfigurado;
  const googleConectado = !!estado.googleConectado;
  const googleEstado = googleConectado
    ? 'ativo'
    : (googleConfigurado ? 'aguardando_confirmacao_oficial' : 'preparado_aguardando_render');
  const googlePasso = googleConectado
    ? 'Conta ligada. Publicar/enviar continua exigindo aprovação do Senhor Chefe.'
    : (googleConfigurado
      ? 'Abrir /auth/google e confirmar na tela oficial do Google.'
      : 'Criar o cliente OAuth no Google Cloud e colar GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET só no Render; depois confirmar em /auth/google.');

  const apps = [
    item('gemini', 'Gemini', 'inteligencia', estado.geminiAtivo ? 'ativo' : 'preparado_aguardando_render',
      'API oficial do Gemini no servidor',
      estado.geminiAtivo ? 'Cérebro principal funcionando.' : 'Colar GEMINI_API_KEY só no Render.'),
    item('groq', 'Groq', 'inteligencia', estado.groqAtiva ? 'ativo' : 'preparado_aguardando_render',
      'API oficial da Groq como reserva gratuita',
      estado.groqAtiva ? 'Reserva funcionando.' : 'Criar a chave grátis na Groq e colar GROQ_API_KEY só no Render.'),
    item('banco-permanente', 'Memória permanente', 'infraestrutura',
      estado.bancoPermanente ? 'ativo' : 'preparado_aguardando_render',
      'Banco Redis REST gratuito (ex.: Upstash)',
      estado.bancoPermanente ? 'Persistência externa funcionando.' : 'Colar JARVES_DB_URL/JARVES_DB_TOKEN só no Render.'),
    item('render-github', 'Render + GitHub', 'infraestrutura', 'ativo',
      'Hospedagem e publicação do código da Jarves',
      'Infraestrutura no ar; isso não dá à Jarves acesso às outras contas do Senhor Chefe.'),

    item('google', 'Conta Google', 'google', googleEstado, 'OAuth oficial do Google', googlePasso,
      { email: estado.googleEmail || null }),
    item('gmail', 'Gmail', 'google', googleEstado, 'OAuth oficial do Google (leitura; envio só com aprovação)', googlePasso),
    item('google-calendar', 'Google Agenda', 'google', googleEstado, 'OAuth oficial do Google (leitura; marcar só com aprovação)', googlePasso),
    item('google-drive', 'Google Drive', 'google', googleEstado, 'OAuth oficial do Google (metadados; criar documento só com aprovação)', googlePasso),
    item('youtube', 'YouTube', 'google', googleEstado, 'OAuth oficial do Google (leitura do canal)', googlePasso),

    item('android', 'Celular Android / APK Jarves', 'aparelho', 'aguardando_aparelho',
      'Permissões oficiais do Android no Galaxy A07',
      'Instalar o APK v227 por cima, permitir microfone/notificações/bolinha/acessibilidade e falar “testa celular”.'),
    item('mibo', 'Mibo Smart (câmeras)', 'casa', 'aguardando_tela_oficial',
      'App oficial Mibo Smart, QR/serial e Wi-Fi 2,4 GHz',
      'Cadastrar/resetar cada câmera no app Mibo; senha do Wi-Fi só lá.'),
    item('google-home', 'Google Home', 'casa', 'aguardando_tela_oficial',
      'Vincular a conta Mibo dentro do app oficial Google Home',
      'Depois do Mibo, vincular no Google Home e confirmar aparelho por aparelho.'),

    item('instagram', 'Instagram', 'meta', 'rota_oficial_futura',
      'Meta/Instagram API oficial, com app, permissões e revisão quando exigida',
      'Preparar app Meta e pedir só as permissões necessárias; nada de senha nem automação escondida.'),
    item('facebook', 'Facebook', 'meta', 'rota_oficial_futura',
      'Meta Graph API oficial, com app, permissões e revisão quando exigida',
      'Preparar app Meta e confirmar Página/permissões na tela oficial.'),
    item('threads', 'Threads', 'meta', 'rota_oficial_futura',
      'Threads API oficial da Meta, com app e permissões',
      'Preparar app Meta e autorizar na tela oficial.'),
    item('whatsapp', 'WhatsApp', 'meta', 'rota_oficial_futura',
      'WhatsApp Business Platform oficial da Meta',
      'Exige número/conta Business e configuração oficial; não automatizar o WhatsApp pessoal por fora.'),

    item('mercado-livre', 'Mercado Livre', 'renda', 'rota_oficial_futura',
      'API oficial do Mercado Livre com OAuth',
      'Criar aplicativo oficial e autorizar a conta na tela do Mercado Livre.'),
    item('shopee', 'Shopee', 'renda', 'rota_oficial_futura',
      'Shopee Open Platform, sujeita a aprovação de parceiro',
      'Solicitar acesso oficial; enquanto isso, só abrir/preparar conteúdo e usar links de afiliado reais.'),
    item('magalu', 'Magalu Divulgador', 'renda', 'somente_abrir_e_preparar',
      'Sem integração oficial implementada para esta conta na Jarves',
      'Abrir a loja oficial e preparar divulgação; cadastro bancário/PIS continua na tela oficial.'),
    item('meliuz', 'Méliuz', 'renda', 'somente_abrir_e_preparar',
      'Sem integração oficial implementada para esta conta na Jarves',
      'Abrir o site/app oficial e preparar divulgação; saldo/saque só ele confirma.'),
    item('kiwify', 'Kiwify', 'renda', 'somente_abrir_e_preparar',
      'Sem integração oficial implementada para esta conta na Jarves',
      'Abrir o painel oficial e preparar divulgação; venda só conta quando a Kiwify confirmar.'),
    item('99freelas', '99Freelas', 'renda', 'somente_abrir_e_preparar',
      'Sem integração oficial implementada para esta conta na Jarves',
      'Preparar proposta e enviar só com aprovação dele, pela rota grátis.'),
    item('tm', 'T&M On Demand', 'renda', 'somente_abrir_e_preparar',
      'Sem integração oficial implementada para esta conta na Jarves',
      'Abrir a loja oficial e preparar estampas/divulgação com aprovação.'),
    item('kwai', 'Kwai', 'renda', 'somente_abrir_e_preparar',
      'Sem conector oficial implementado na Jarves',
      'Deixar vídeo/legenda/link prontos para ele publicar no app.'),
  ];

  const resumo = {};
  for (const a of apps) resumo[a.estado] = (resumo[a.estado] || 0) + 1;
  const filaAtivacao = [
    '1. Google: cliente OAuth no Google Cloud + valores só no Render; depois /auth/google na tela oficial (libera Gmail, Agenda, Drive e YouTube).',
    '2. Render: GROQ_API_KEY e JARVES_DB_URL/JARVES_DB_TOKEN só no Environment (reserva + memória permanente).',
    '3. Galaxy A07: instalar APK v227 por cima, permissões oficiais e “testa celular”.',
    '4. Casa: câmeras no Mibo oficial; depois vincular Mibo no Google Home.',
    '5. Meta/Mercado Livre/Shopee: criar app/solicitar acesso oficial e autorizar só as permissões necessárias.',
  ];
  return {
    versao: estado.versao || null,
    total: apps.length,
    resumo,
    apps,
    filaAtivacao,
    regra: 'Senha, chave e documento nunca no chat. Conectar só na tela oficial ou valor colado só no Render. Publicar, enviar, comprar ou movimentar dinheiro nunca sem aprovação; dinheiro continua bloqueado.',
  };
}
