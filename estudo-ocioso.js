// Estudo ocioso da Jarves (v217): quando o Senhor Chefe nao esta usando,
// ela pesquisa na internet (fontes gratuitas, sem chave), resume com o
// Gemini Lite e guarda o aprendizado na memoria continua com as fontes.
// Limites duros pra nao queimar cota gratis nem atrapalhar o uso:
// - so com pelo menos JARVES_ESTUDO_OCIOSO_MIN (padrao 10) min sem uso;
// - chat ativo ou tarefa pendente devida pausa o estudo;
// - no maximo JARVES_ESTUDO_MAX_DIA (padrao 6, teto 12) estudos por dia
//   (America/Sao_Paulo), reservados ANTES de pesquisar: falha tambem conta;
// - intervalo minimo JARVES_ESTUDO_INTERVALO_MIN (padrao 30) entre estudos;
// - JARVES_ESTUDO_ATIVO=0 desliga.
// Render Free dorme sem trafego: o estudo roda enquanto o servidor estiver
// acordado (depois de um uso, ate dormir) — nao e 24h continuo, e o status
// diz isso sem fingir.
import { envInt, sanitizePromptText } from './backend.js';

export const TEMAS_ESTUDO = [
  { tema: 'afiliados achadinhos pra casa', busca: 'programa de afiliados Shopee Mercado Livre Magalu regras comissao 2026' },
  { tema: 'videos curtos que vendem', busca: 'YouTube Shorts Kwai videos curtos afiliado dicas alcance 2026' },
  { tema: 'Instagram loja seria', busca: 'Instagram loja divulgacao produtos reels alcance dicas 2026' },
  { tema: 'cashback e indicacao', busca: 'Meliuz cashback indicacao como funciona regras' },
  { tema: 'freelance online', busca: '99Freelas propostas freelancer dicas conseguir clientes' },
  { tema: 'produtos digitais', busca: 'Kiwify produto digital ebook vender dicas iniciantes' },
  { tema: 'estampas print on demand', busca: 'print on demand camisetas estampas vender sem estoque Brasil' },
  { tema: 'inteligencia artificial novidades', busca: 'Gemini inteligencia artificial novidades recursos gratuitos 2026' },
  { tema: 'celular Android fraco rapido', busca: 'Android celular 4GB RAM desempenho bateria dicas Samsung Galaxy A07' },
  { tema: 'casa inteligente barata', busca: 'casa inteligente camera Wi-Fi Mibo Google Home dicas' },
  { tema: 'seguranca digital golpes', busca: 'golpes Pix WhatsApp seguranca digital como se proteger Brasil' },
  { tema: 'empreender Recife', busca: 'empreendedorismo Recife Pernambuco pequenos negocios vendas online' },
  { tema: 'organizacao e produtividade', busca: 'organizacao rotina produtividade trabalho autonomo dicas' },
  { tema: 'financas pessoais basicas', busca: 'financas pessoais reserva emergencia renda extra Brasil dicas' },
];

export function configEstudo(env = process.env) {
  return {
    ativo: String(env.JARVES_ESTUDO_ATIVO ?? '1') !== '0',
    ociosoMin: envInt('JARVES_ESTUDO_OCIOSO_MIN', 10, 1, 240),
    intervaloMin: envInt('JARVES_ESTUDO_INTERVALO_MIN', 30, 5, 720),
    maxDia: envInt('JARVES_ESTUDO_MAX_DIA', 6, 0, 12),
  };
}

export function diaSP(agora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
}

export function estadoEstudoPadrao() {
  return {
    ativo: true, dia: '', feitosHoje: 0, total: 0,
    ultimoUsoEm: null, ultimoEstudoEm: null, proximoEm: null,
    ultimoTema: null, ultimoResumo: null, fontes: [], ultimoErro: null,
    // v218: aviso unico de estudo novo. ultimoEstudoConcluidoEm = carimbo
    // do ultimo estudo TERMINADO; estudoVistoEm = carimbo do ultimo estudo
    // ja avisado/visto por ele (so anda pra frente, nunca volta).
    ultimoEstudoConcluidoEm: null, estudoVistoEm: null, estudoVistoDecididoEm: null,
    estudando: false, atualizadoEm: null,
  };
}

export function normalizarEstadoEstudo(bruto, agora = new Date()) {
  const e = { ...estadoEstudoPadrao(), ...(bruto && typeof bruto === 'object' ? bruto : {}) };
  const hoje = diaSP(agora);
  if (e.dia !== hoje) { e.dia = hoje; e.feitosHoje = 0; }
  e.feitosHoje = Math.max(0, Math.min(99, Number(e.feitosHoje) || 0));
  e.total = Math.max(0, Number(e.total) || 0);
  if (!Array.isArray(e.fontes)) e.fontes = [];
  e.fontes = e.fontes.filter(f => f && f.url).slice(0, 5)
    .map(f => ({ titulo: sanitizePromptText(f.titulo || f.url, 160), url: String(f.url).slice(0, 500) }));
  e.estudando = !!e.estudando;
  // v218 migracao: estudo da v217 nao tinha carimbo de conclusao; vale o
  // carimbo da reserva daquele estudo (ultimoEstudoEm). Derivado aqui e
  // gravado no proximo save, entao nao muda depois (falha seguinte nao
  // reavisa estudo velho, porque falhar nao toca neste carimbo).
  if (e.ultimoResumo && !e.ultimoEstudoConcluidoEm && e.ultimoEstudoEm) {
    e.ultimoEstudoConcluidoEm = e.ultimoEstudoEm;
  }
  return e;
}

// v218: ha estudo terminado que ele ainda nao viu? Devolve o aviso pronto
// (tema/quando/resumo curto/fontes) ou null. Visto >= concluido = ja avisado.
export function avisoPendenteEstudo(estado, agora = new Date()) {
  const e = normalizarEstadoEstudo(estado, agora);
  if (!e.ultimoResumo || !e.ultimoEstudoConcluidoEm) return null;
  if (e.estudoVistoEm && String(e.estudoVistoEm) >= String(e.ultimoEstudoConcluidoEm)) return null;
  return {
    tema: e.ultimoTema, quando: e.ultimoEstudoConcluidoEm,
    resumo: String(e.ultimoResumo).slice(0, 700), fontes: e.fontes,
  };
}

// Decisao pura (testavel): pode estudar agora?
export function podeEstudar({ estado, agora = new Date(), ultimoUsoMs = 0, chatsAtivos = 0, tarefasDevidas = 0, cfg = configEstudo() }) {
  const e = normalizarEstadoEstudo(estado, agora);
  if (!cfg.ativo || e.ativo === false) return { pode: false, motivo: 'desligado' };
  if (cfg.maxDia <= 0) return { pode: false, motivo: 'limite-dia-zero' };
  if (chatsAtivos > 0) return { pode: false, motivo: 'em-uso' };
  if (tarefasDevidas > 0) return { pode: false, motivo: 'tarefa-pendente' };
  const ociosoMs = agora.getTime() - (ultimoUsoMs || 0);
  if (ultimoUsoMs && ociosoMs < cfg.ociosoMin * 60000) return { pode: false, motivo: 'uso-recente', faltamMin: Math.ceil((cfg.ociosoMin * 60000 - ociosoMs) / 60000) };
  if (e.feitosHoje >= cfg.maxDia) return { pode: false, motivo: 'limite-do-dia', feitosHoje: e.feitosHoje, maxDia: cfg.maxDia };
  const ultimo = Date.parse(e.ultimoEstudoEm || '');
  if (Number.isFinite(ultimo) && agora.getTime() - ultimo < cfg.intervaloMin * 60000) {
    return { pode: false, motivo: 'intervalo', proximoEm: new Date(ultimo + cfg.intervaloMin * 60000).toISOString() };
  }
  if (e.estudando) return { pode: false, motivo: 'ja-estudando' };
  return { pode: true, motivo: 'ocioso', feitosHoje: e.feitosHoje, maxDia: cfg.maxDia };
}

export function escolherTema(estado) {
  const e = normalizarEstadoEstudo(estado);
  return TEMAS_ESTUDO[e.total % TEMAS_ESTUDO.length];
}

export function statusEstudo(estado, cfg = configEstudo(), agora = new Date()) {
  const e = normalizarEstadoEstudo(estado, agora);
  return {
    ativo: cfg.ativo && e.ativo !== false,
    estudando: e.estudando,
    feitosHoje: e.feitosHoje, maxDia: cfg.maxDia, total: e.total,
    ociosoMin: cfg.ociosoMin, intervaloMin: cfg.intervaloMin,
    ultimoUsoEm: e.ultimoUsoEm, ultimoEstudoEm: e.ultimoEstudoEm, proximoEm: e.proximoEm,
    ultimoTema: e.ultimoTema, ultimoResumo: e.ultimoResumo, fontes: e.fontes,
    ultimoErro: e.ultimoErro,
    // v218: aviso unico — estudo novo nao visto (null se ja viu) + carimbos.
    ultimoEstudoConcluidoEm: e.ultimoEstudoConcluidoEm,
    estudoVistoEm: e.estudoVistoEm, estudoVistoDecididoEm: e.estudoVistoDecididoEm,
    avisoPendente: avisoPendenteEstudo(e, agora),
    regra: 'Estuda so ociosa (sem uso ha ' + cfg.ociosoMin + ' min, sem chat/tarefa), no maximo ' + cfg.maxDia + '/dia e a cada ' + cfg.intervaloMin + ' min, fontes gratis. Render Free dorme sem trafego: estudo roda enquanto o servidor estiver acordado, nao 24h continuo.',
  };
}
