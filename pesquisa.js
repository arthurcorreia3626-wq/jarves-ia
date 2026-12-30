// Pesquisa com fontes da Jarves (v222): decide QUANDO pesquisar na internet
// antes de responder e formata fontes/aviso sem fontes. Modulo puro (sem
// rede, sem memoria) pra testar direto.
//
// Ordem do Senhor Chefe (29/12): perguntou -> pesquisa/consulta -> so entao
// responde, rapido e certo, sem fingir. Antes so pesquisava com palavra
// explicita (pesquisa/noticias/preco hoje...): pergunta de fato como
// "quanto custa o frete da Shopee?" ou "quem e o presidente da Camara?"
// respondia da memoria do modelo, sem fontes. Agora pergunta de fato
// atual/verificavel tambem pesquisa. Mas NAO pesquisa tudo: conversa
// pessoal/dono, opiniao/criacao, conta, continuacao curta, comando de
// aparelho/app e memoria explicita continuam rapidos/locais (velocidade
// tambem e ordem dele).

export function normalizarPesquisa(texto) {
  return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// Exclusoes absolutas: nem com a palavra "pesquisa" (resposta local/rapida).
const EXCLUSOES_ABSOLUTAS = [
  // pessoal / dono (resposta local, nunca pesquisa)
  /quem (te|ti) criou|quem criou (voce|vc|a jarves)|teu criador|seu criador|criador da jarves/,
  /teu dono|seu dono|dono da jarves|quem e (o )?dono (da jarves|de voce|de vc|teu|seu)\b|quem e (o )?dono\s*\??$/,
  /quem sou eu|meu nome|como eu me chamo|me reconhece|tu me conhece|voce me conhece|vc me conhece/,
  /quem (e|eh) (voce|vc|tu)\b|teu nome|seu nome|onde (voce|vc|tu) mora|tua casa|sua casa/,
  /quem (e|foi) (o )?(senhor chefe|arthur correia( pereira)?)\b/,
  /\bmeu (pix|cpf|telefone|email|endereco)\b|onde (eu|voce|vc|tu) (moro|mora|fica|esta)\b|onde fica minha (casa|loja)\b/,
  // memoria explicita / estudo local
  /^(jarves[, ]*)?(lembra que|guarda (isso|que)|anota (isso|que)|esquece (isso|que)|corrige)\b/,
  /o que (voce|vc|tu) (lembra|estudou)|teu estudo|seu estudo|estudo ocioso|esta estudando|ta estudando|estuda agora|o que tu lembra|minha memoria/,
  /(procura|busca) (na|nas|no) (minha )?(memoria|notas|conversa)/,
  // conta matematica
  /\b(calcula|calcular|calculo)\b|\bquanto (e|eh|da|fica) (o )?-?\d|\d+\s*[%+\-*\/x]\s*\d|\bvezes \d|\bdividido (por|em)\b|\b\d+\s*%\s*de\b|\bconta de (mais|menos|vezes|dividir)\b/,
  // continuacao curta (o fio da conversa resolve, sem pesquisar)
  /^(e )?(isso|esse|essa|aquilo|ele|ela|ai|agora|depois)\s*\??$|^por ?que\s*\??$|^como assim\s*\??$|^(explica melhor|continua|e o resto|e dai)\b/,
  /quem (e|eh) (esse|essa|isso|ele|ela)\b|onde (fica|e|eh) (isso|esse|essa)\b|^quando (voce|vc|tu|eu)\b/,
  // comando de aparelho/app (executa, nao pesquisa)
  /^(jarves[, ]*)?(abre|abrir|fecha|fechar|liga|ligar|desliga|desligar|toca|tocar|coloca|bota|chama|disca|instala|instalar|baixa|baixar|atualiza|ativar|ativa|desativar|desativa|configura|alarme|acorda|me lembra|lembra me|manda|envia|apaga|deleta|salva|anota)\b/,
  /\b(que horas sao|que dia e hoje|qual (e )?a data de hoje|dia da semana)\b/,
];

// Opiniao/criacao: nao pesquisa, salvo se ele pedir pesquisa explicitamente
// ("pesquisa e escreve um texto sobre X" pesquisa primeiro).
const EXCLUSOES_CRIACAO = [
  /o que (voce|vc|tu) acha|tua opiniao|sua opiniao|(voce|vc|tu) acha que|na tua opiniao/,
  /\b(cria|criar|crie|faz|faca|fazer|escreve|escrever|escreva|monta|montar|inventa|inventar|gera|gerar|redige|sugere|sugerir)\b[^?]{0,30}\b(texto|ideias?|roteiro|legenda|posts?|anuncio|historia|poema|musica|frase|titulo|hashtags|bio|descricao|email|mensagem|carta|plano|resumo|stories|gancho|capa|nome pra|nome para)\b/,
  /\bme (da|passa|manda) (uma? )?(ideia|ideias|sugestao|frase|legenda)\b/,
  /como (voce|vc|tu) faria/,
];

// Gatilhos explicitos de sempre (v88).
const EXPLICITA = /pesquis|procura na internet|busca na internet|noticias|ultimas noticias|preco (atual|de hoje|agora)|quanto (ta|custa) hoje|cotacao|dolar hoje|clima|previsao do tempo|quem ganhou|resultado do jogo|placar/;

// v222: pergunta de fato atual/verificavel (pessoa/cargo/empresa, data,
// lugar, preco/taxa/regra) pesquisa mesmo sem a palavra "pesquisa".
const FATO = [
  /\bquem (e|eh|foi|era|sao|foram)\b/,
  /\bquem (fundou|criou|inventou|descobriu|escreveu|comanda|lidera|preside|governa|dirige)\b/,
  /\bquando (foi|e|eh|era|comeca|comecou|termina|terminou|acaba|acabou|vai ser|sera|acontece|aconteceu|nasceu|morreu|lancou|lanca|estreia|estreou)\b/,
  /\bquando\b[^?]{0,50}\b(foi|comecou|terminou|aconteceu|fundad[ao]|criad[ao])\b/,
  /\bem que ano\b|\bque ano\b[^?]{0,40}\b(fund|cri|surgiu|lanc|nasceu)/,
  /\bonde (fica|ficava|e|eh|era|esta|estao|foi|sao)\b/,
  /\bquanto (custa|custava|vale|valia|e|eh|ta|esta|cobra|cobram|paga|pagam|ganha|ganham|fica)\b/,
  /\bquanto tempo (demora|leva|dura)\b|\b(paga|cobra|custa|vale) quanto\b/,
  /\bqual (e|eh|foi|era)? ?(a|o|as|os)? ?(taxa|taxas|regra|regras|lei|prazo|prazos|preco|valor|comissao|frete|custo|limite|percentual|porcentagem|salario minimo|idade minima|requisito|requisitos|documento|presidente|governador|prefeito|ministro|senador|deputado|ceo|dono|fundador|nome do presidente)\b/,
  /\bquais (sao|eram) (a|o|as|os)? ?(taxas|regras|prazos|requisitos|documentos|precos|valores)\b/,
  /\b(taxa|comissao|frete|prazo|regra|regras|preco|pagamento)\b[^?]{0,40}\b(shopee|mercado livre|magalu|meliuz|kiwify|amazon|kwai|youtube|instagram)\b/,
  /\b(shopee|mercado livre|magalu|meliuz|kiwify|amazon|kwai|youtube|instagram)\b[^?]{0,40}\b(taxa|comissao|frete|prazo|regra|regras|preco|pagamento|paga|cobra)\b/,
  /\be verdade que\b/,
];

function comoFuncionaPlataforma(t) {
  return (/\bcomo funciona\b/.test(t)
    && /(taxa|comissao|frete|pagamento|plataforma|shopee|mercado livre|magalu|meliuz|kiwify|afiliado|entrega|reembolso|devolucao|pix|boleto|cartao|cashback)/.test(t))
    || /\bcomo (receber|ganhar|sacar|vender|comprar|pagar)\b[^?]{0,40}\b(shopee|mercado livre|magalu|meliuz|kiwify|afiliado)\b/.test(t);
}

// v230: fato historico estavel nao pesquisa (medido ao vivo na v229:
// "quem foi o primeiro presidente do Brasil?" disparou grounding, travou
// 38,9s e caiu no normal sem fontes). Pesquisa so se ele pedir explicito
// ou se houver sinal de coisa recente (ontem/hoje/ultimo/jogo/eleicao...).
const HISTORICO_ESTAVEL = /\bquem (foi|era|fundou|criou|inventou|descobriu|escreveu)\b|\bquando (foi|era|aconteceu|nasceu|morreu|comecou|terminou|fundad[ao]|criad[ao])\b|\bem que ano\b|\bonde (ficava|era)\b/;
const SINAL_RECENTE = /\b(hoje|ontem|agora|atual|atualmente|ultim[ao]s?|recentemente|nesta semana|neste mes|este ano|jogo|eleicao|eleicoes|campeonato|copa|premio|ganhador|vencedor|presidente atual)\b/;

export function querPesquisa(texto) {
  const t = normalizarPesquisa(texto).trim();
  if (!t) return false;
  if (EXCLUSOES_ABSOLUTAS.some(r => r.test(t))) return false;
  const explicita = EXPLICITA.test(t);
  if (!explicita && HISTORICO_ESTAVEL.test(t) && !SINAL_RECENTE.test(t)) return false;
  if (!explicita && EXCLUSOES_CRIACAO.some(r => r.test(t))) return false;
  if (explicita) return true;
  if (comoFuncionaPlataforma(t)) return true;
  return FATO.some(r => r.test(t));
}

// Fontes do grounding do Gemini (links reais da busca, sem inventar).
export function fontesDaResposta(r) {
  try {
    const gm = (((r.candidates || [])[0] || {}).groundingMetadata) || {};
    const vistos = new Set(); const fontes = [];
    for (const c of (gm.groundingChunks || [])) {
      const w = c.web || {}; if (!w.uri || vistos.has(w.uri)) continue;
      vistos.add(w.uri); fontes.push({ titulo: w.title || w.uri, url: w.uri });
      if (fontes.length >= 5) break;
    }
    return fontes;
  } catch (e) { return []; }
}

// v222 honestidade: pesquisou mas voltou sem nenhuma fonte = avisa claro
// que foi sem fontes confirmadas (nunca apresenta como se tivesse fonte).
export const AVISO_SEM_FONTES = '⚠️ Pesquisei, Senhor Chefe, mas voltou sem fontes confirmadas — resposta sem fontes, confere antes de confiar:\n\n';
export function comFontes(texto, fontes) {
  if (!fontes || !fontes.length) return AVISO_SEM_FONTES + texto;
  return texto + '\n\n🔎 Fontes:\n' + fontes.map((f, i) => (i + 1) + '. ' + f.titulo + ' — ' + f.url).join('\n');
}
