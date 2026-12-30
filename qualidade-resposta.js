// Qualidade de resposta da Jarves (v231): modulo puro, sem rede.
// Falhas medidas no teste tudinho v229: estrategia curta/generica,
// fato com fontes sem responder direto, pergunta simples lenta.
// Aqui: classifica o pedido, monta instrucao especifica pro modelo,
// detecta resposta fraca (pra refazer 1x) e garante fato direto honesto.

export function normalizarQualidade(texto) {
  return String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

export function classificarPedido(texto) {
  const t = normalizarQualidade(texto);
  if (/\b(estrategia|plano|planejamento|como (eu )?(vendo|ganho|faco dinheiro|cresco|divulgo)|o que (eu )?faco pra|passo a passo|roteiro|cronograma|analise|analisa|comparativo|vale a pena)\b/.test(t)) return 'estrategia';
  if (/\b(taxa|comissao|frete|prazo|preco|quanto|qual e|quem e|quando|onde|regra|lei|limite)\b/.test(t)) return 'fato';
  if (/\b(cria|criar|escreve|escrever|faz|fazer|monta|inventa|gera)\b/.test(t)) return 'criacao';
  if (t.length > 280) return 'complexo';
  return 'simples';
}

// Instrucao anexada ao pedido (nao substitui o treino). Estrategia usa o
// contexto real dele; fato exige resposta direta na primeira linha.
export function instrucaoResposta(texto) {
  const tipo = classificarPedido(texto);
  if (tipo === 'estrategia') {
    return '\n\nCOMO RESPONDER (estrategia, nao generico):\n'
      + '1) Primeira linha: a decisao/recomendacao direta.\n'
      + '2) Plano concreto de 7 dias usando as frentes reais do Senhor Chefe (achadinhos pra casa sem estoque: Shopee/Mercado Livre/Magalu afiliado, Meliuz, Kiwify, 99Freelas, YouTube/Instagram/Kwai), so rotas gratis, sem comprar estoque, sem prometer venda.\n'
      + '3) Cada dia: acao + onde postar + o que medir (views/cliques/respostas).\n'
      + '4) Fecha com o criterio de continuar/parar e o primeiro passo de hoje.\n'
      + 'Proibido: conselho vago tipo "seja consistente", "conheca seu publico" sem acao concreta; inventar numero de venda/comissao.';
  }
  if (tipo === 'fato') {
    return '\n\nCOMO RESPONDER (fato): primeira linha responde DIRETO o que foi perguntado (numero/taxa/data/nome quando tiver). Depois, no maximo 3 linhas de contexto. Se nao tiver o dado exato, diz na primeira linha que nao achou o valor exato e onde conferir oficialmente — nunca enrola nem inventa.';
  }
  if (tipo === 'criacao') {
    return '\n\nCOMO RESPONDER (criacao): entrega a peca pronta pra usar (nao explica como fazer). Curta, pt-BR simples, com gancho nos primeiros segundos quando for video/legenda.';
  }
  if (tipo === 'complexo') {
    return '\n\nCOMO RESPONDER: direto ao ponto, organizado em passos curtos, sem repetir a pergunta.';
  }
  return '\n\nCOMO RESPONDER: curto e direto, 1-3 frases. Respondeu, parou.';
}

const VAGO = /(seja consistente|conheca (seu|teu) publico|invista em (marketing|conteudo)|mantenha a consistencia|e importante (divulgar|postar|ter paciencia)|com paciencia e dedicacao)/i;

// Resposta fraca = curta demais pro tipo ou vaga sem passos. So estrategia/
// complexo refazem (refazer simples so atrasa).
export function respostaFraca(texto, reply) {
  const tipo = classificarPedido(texto);
  const r = String(reply || '').trim();
  if (!r) return true;
  if (tipo !== 'estrategia' && tipo !== 'complexo') return false;
  const passos = (r.match(/(^|\n)\s*(\d+[).\-:]|dia\s*\d+\s*[:\-]|[-•])\s?/gi) || []).length;
  if (r.length < 450) return true;
  if (passos < 3) return true;
  if (VAGO.test(r) && passos < 5) return true;
  return false;
}

export function instrucaoRefazer(texto, replyFraca) {
  return 'A resposta abaixo ficou fraca/generica pro Senhor Chefe. Refaz melhor, sem repetir:\n\n'
    + 'PEDIDO: ' + String(texto || '').slice(0, 800) + '\n\nRESPOSTA FRACA:\n' + String(replyFraca || '').slice(0, 1200)
    + instrucaoResposta(texto)
    + '\nEntrega so a resposta nova, completa.';
}

// Fato direto: se perguntou taxa/preco/valor e a resposta pesquisada nao
// traz numero nenhum, avisa na frente (honesto) em vez de enrolar com
// fontes. Se traz numero, nao mexe.
export function garantirFatoDireto(texto, reply) {
  const t = normalizarQualidade(texto);
  const r = String(reply || '').trim();
  if (!r) return r;
  const pedeNumero = /\b(taxa|comissao|frete|preco|valor|quanto (custa|vale|e|cobra|paga)|percentual|porcentagem|salario|limite)\b/.test(t);
  if (!pedeNumero) return r;
  // v232: lista de titulos de noticias nao e resposta direta, mesmo com
  // numero no titulo (medido ao vivo v231: taxa Shopee voltou lista).
  if (/^achei estas fontes reais/i.test(r)) {
    return 'Senhor Chefe, direto: não achei o valor exato confirmado nas fontes agora — confere na página oficial da plataforma antes de confiar. Fontes que achei:\n\n' + r;
  }
  const primeiraLinha = r.split('\n')[0];
  const temNumero = /(\d+\s*%|r\$\s*\d|\d+[.,]\d+|\b\d+\s*(reais|dias|horas)\b)/i.test(primeiraLinha);
  if (temNumero) return r;
  if (/nao achei|não achei|sem fontes|nao encontrei|não encontrei/i.test(r.slice(0, 200))) return r;
  return 'Senhor Chefe, direto: não achei o valor exato confirmado nas fontes agora — o que achei foi isto, confere no oficial antes de confiar:\n\n' + r;
}

// Termo de busca oficial pra fato de plataforma (noticias genericas nao
// trazem taxa; termo com "oficial ajuda" melhora a fonte).
export function termoBuscaFato(texto) {
  const t = normalizarQualidade(texto);
  const plataforma = ['shopee', 'mercado livre', 'magalu', 'meliuz', 'kiwify', 'kwai', 'youtube', 'instagram'].find(p => t.includes(p));
  if (!plataforma) return null;
  const assunto = /taxa|comissao/.test(t) ? 'taxa comissao' : /frete/.test(t) ? 'frete' : /prazo/.test(t) ? 'prazo' : /preco|valor|quanto/.test(t) ? 'preco valor' : 'regras';
  return plataforma + ' ' + assunto + ' oficial';
}
