// Memoria continua v208: episodica, semantica, preferencias, correcoes,
// esquecimento e recuperacao de contexto. Funcoes puras sobre o objeto de
// memoria existente; persistencia/restart ficam em memory.js.
import crypto from 'node:crypto';
import { OWNER_ID, sanitizePromptText, sanitizeSessionId } from './backend.js';

const STOP = new Set('a o e de da do das dos em no na nos nas um uma uns umas que para pra por com sem se ao aos as os eu tu voce vc ele ela meu minha teu tua seu sua isso isto aquilo como quando onde qual quais quem ja nao sim mais muito pouco ser estar ter foi era sao esta estao'.split(' '));

export function normalizeMemory(value) {
  return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();
}
const SYNONYMS = {
  responde: 'resposta', responder: 'resposta', respondendo: 'resposta',
  lembra: 'memoria', lembrar: 'memoria', lembranca: 'memoria',
  prefiro: 'preferencia', prefere: 'preferencia', gosto: 'preferencia',
  loja: 'loja', vendas: 'venda', vender: 'venda',
};
function stem(token) {
  let t = SYNONYMS[token] || token;
  if (t.length > 6) t = t.replace(/(mente|ando|endo|indo|ados|adas|ado|ada)$/, '');
  if (t.length > 4) t = t.replace(/oes$/, 'ao').replace(/s$/, '');
  return t;
}
export function memoryTokens(value) {
  return [...new Set(normalizeMemory(value).split(' ')
    .filter(t => t.length >= 3 && !STOP.has(t)).map(stem).filter(t => t.length >= 3))];
}
function id(prefix, seed) {
  return prefix + '-' + crypto.createHash('sha256').update(String(seed)).digest('hex').slice(0, 20);
}
function nowIso(at) {
  const t = Date.parse(at || '');
  return Number.isFinite(t) ? new Date(t).toISOString() : new Date().toISOString();
}
export function ensureContinuousMemory(d) {
  if (!d.memoriaContinua || typeof d.memoriaContinua !== 'object') d.memoriaContinua = {};
  const m = d.memoriaContinua;
  for (const k of ['episodios', 'semantica', 'preferencias', 'correcoes']) if (!Array.isArray(m[k])) m[k] = [];
  return m;
}
function scopeOf(scope = {}) {
  return { ownerId: OWNER_ID, sessionId: sanitizeSessionId(scope.sessionId) };
}
function visible(item, sessionId) {
  return (!item.ownerId || item.ownerId === OWNER_ID)
    && (!item.sessionId || item.sessionId === 'principal' || item.sessionId === sessionId);
}
function forgotten(d, text) {
  const n = normalizeMemory(text);
  return (d.esquecidos || []).some(e => {
    const k = normalizeMemory(e?.chave || e);
    return k.length >= 3 && (n === k || n.includes(k));
  });
}
function clearForgotten(d, text) {
  const n = normalizeMemory(text);
  if (Array.isArray(d.esquecidos)) {
    d.esquecidos = d.esquecidos.filter(e => {
      const k = normalizeMemory(e?.chave || e);
      return !(k && (n === k || n.includes(k) || k.includes(n)));
    });
  }
}
function prune(m) {
  m.episodios = m.episodios
    .sort((a, b) => (b.importancia || 0) - (a.importancia || 0) || String(b.at).localeCompare(String(a.at)))
    .slice(0, 500).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  m.semantica = m.semantica.slice(-300);
  m.preferencias = m.preferencias.slice(-100);
  m.correcoes = m.correcoes.slice(-200);
}

export function addEpisode(d, input = {}, scope = {}) {
  const m = ensureContinuousMemory(d);
  const resumo = sanitizePromptText(input.resumo || input.texto || input.text || '', 1200).trim();
  if (!resumo || forgotten(d, resumo)) return null;
  const sc = scopeOf(scope);
  const at = nowIso(input.at);
  const tipo = ['conversa', 'tarefa', 'correcao', 'esquecimento', 'evento'].includes(input.tipo) ? input.tipo : 'evento';
  const tags = [...new Set([...(Array.isArray(input.tags) ? input.tags : []), ...memoryTokens(resumo).slice(0, 12)]
    .map(t => normalizeMemory(t)).filter(Boolean))].slice(0, 20);
  const ep = {
    id: input.id || id('ep', `${sc.sessionId}|${tipo}|${normalizeMemory(resumo)}|${at.slice(0, 16)}`),
    tipo, resumo, tags,
    importancia: Math.min(5, Math.max(1, Number(input.importancia) || 3)),
    fonte: sanitizePromptText(input.fonte || 'chat', 80),
    ...sc, at,
  };
  const existing = m.episodios.find(x => x.id === ep.id);
  if (existing) Object.assign(existing, ep);
  else m.episodios.push(ep);
  prune(m);
  return existing || ep;
}

export function upsertSemantic(d, input = {}, scope = {}) {
  const m = ensureContinuousMemory(d);
  const texto = sanitizePromptText(input.valor || input.texto || input.fact || '', 800).trim();
  const chave = normalizeMemory(input.chave || texto).slice(0, 160);
  if (!texto || !chave) return null;
  clearForgotten(d, texto);
  const sc = scopeOf(scope);
  const at = nowIso(input.at);
  let item = m.semantica.find(x => x.chave === chave && visible(x, sc.sessionId));
  if (!item) {
    item = { id: id('sem', `${sc.sessionId}|${chave}`), chave, ...sc, at };
    m.semantica.push(item);
  }
  Object.assign(item, {
    texto, valor: texto,
    confianca: Math.min(1, Math.max(0, Number(input.confianca ?? 0.9))),
    fonte: sanitizePromptText(input.fonte || 'explicit', 80),
    updatedAt: at,
  });
  prune(m);
  return item;
}

export function upsertPreference(d, input = {}, scope = {}) {
  const m = ensureContinuousMemory(d);
  const valor = sanitizePromptText(input.valor || input.texto || '', 500).trim();
  const chave = normalizeMemory(input.chave || valor).slice(0, 160);
  if (!valor || !chave) return null;
  clearForgotten(d, valor);
  const sc = scopeOf(scope);
  const at = nowIso(input.at);
  let item = m.preferencias.find(x => x.chave === chave && visible(x, sc.sessionId));
  if (!item) {
    item = { id: id('pref', `${sc.sessionId}|${chave}`), chave, ...sc, at };
    m.preferencias.push(item);
  }
  Object.assign(item, { valor, fonte: sanitizePromptText(input.fonte || 'explicit', 80), updatedAt: at });
  prune(m);
  return item;
}

export function correctMemory(d, input = {}, scope = {}) {
  const m = ensureContinuousMemory(d);
  const alvo = sanitizePromptText(input.alvo || input.antes || input.chave || '', 500).trim();
  const depois = sanitizePromptText(input.depois || input.valor || input.texto || '', 800).trim();
  if (!depois) return null;
  const sc = scopeOf(scope);
  const at = nowIso(input.at);
  const alvoN = normalizeMemory(alvo);
  let antes = '';
  // Semantica/preferencia pela chave ou texto; fato legado vira semantica nova.
  const sem = m.semantica.find(x => visible(x, sc.sessionId) && (x.chave === alvoN || normalizeMemory(x.texto).includes(alvoN)));
  const pref = m.preferencias.find(x => visible(x, sc.sessionId) && (x.chave === alvoN || normalizeMemory(x.valor).includes(alvoN)));
  if (sem) { antes = sem.texto; sem.texto = depois; sem.valor = depois; sem.updatedAt = at; sem.fonte = 'correcao'; }
  if (pref) { antes = antes || pref.valor; pref.valor = depois; pref.updatedAt = at; pref.fonte = 'correcao'; }
  const removedFacts = [];
  if (alvoN.length >= 3 && Array.isArray(d.facts)) {
    d.facts = d.facts.filter(f => {
      const hit = normalizeMemory(f.fact).includes(alvoN);
      if (hit) removedFacts.push(f.fact);
      return !hit;
    });
  }
  if (!sem && !pref) upsertSemantic(d, { chave: alvo || depois, valor: depois, fonte: 'correcao', at }, scope);
  if (antes && normalizeMemory(antes) !== normalizeMemory(depois)) {
    if (!Array.isArray(d.esquecidos)) d.esquecidos = [];
    d.esquecidos.push({ chave: normalizeMemory(antes).slice(0, 500), at });
  }
  for (const f of removedFacts) {
    if (!Array.isArray(d.esquecidos)) d.esquecidos = [];
    d.esquecidos.push({ chave: normalizeMemory(f).slice(0, 500), at });
  }
  clearForgotten(d, depois);
  const correction = {
    id: id('corr', `${sc.sessionId}|${alvoN}|${normalizeMemory(depois)}|${at}`),
    alvo, antes, depois, ...sc, at,
  };
  m.correcoes.push(correction);
  addEpisode(d, { tipo: 'correcao', resumo: `Correcao guardada: ${depois}`, importancia: 5, fonte: 'correcao', at }, scope);
  prune(m);
  return correction;
}

export function forgetContinuous(d, target, scope = {}) {
  const m = ensureContinuousMemory(d);
  const alvo = sanitizePromptText(target, 500).trim();
  const n = normalizeMemory(alvo);
  if (n.length < 3) return { removed: 0, episodios: 0, semantica: 0, preferencias: 0, fatos: 0 };
  const hit = text => normalizeMemory(text).includes(n);
  const before = {
    episodios: m.episodios.length, semantica: m.semantica.length,
    preferencias: m.preferencias.length, fatos: (d.facts || []).length,
  };
  m.episodios = m.episodios.filter(x => !hit(x.resumo) && !(x.tags || []).some(t => hit(t)));
  m.semantica = m.semantica.filter(x => !hit(x.chave) && !hit(x.texto));
  m.preferencias = m.preferencias.filter(x => !hit(x.chave) && !hit(x.valor));
  if (Array.isArray(d.facts)) d.facts = d.facts.filter(f => !hit(f.fact));
  if (!Array.isArray(d.esquecidos)) d.esquecidos = [];
  if (!d.esquecidos.some(e => normalizeMemory(e?.chave || e) === n)) {
    d.esquecidos.push({ chave: n.slice(0, 500), at: new Date().toISOString() });
  }
  const counts = {
    episodios: before.episodios - m.episodios.length,
    semantica: before.semantica - m.semantica.length,
    preferencias: before.preferencias - m.preferencias.length,
    fatos: before.fatos - (d.facts || []).length,
  };
  return { ...counts, removed: Object.values(counts).reduce((a, b) => a + b, 0) };
}

function scoreText(queryTokens, queryNorm, text, at, weight = 1, importance = 3) {
  const tokens = new Set(memoryTokens(text));
  let overlap = 0;
  for (const t of queryTokens) if (tokens.has(t)) overlap++;
  if (!queryTokens.length) overlap = 0.25;
  if (queryTokens.length && overlap === 0 && !normalizeMemory(text).includes(queryNorm)) return 0;
  const phrase = queryNorm.length >= 4 && normalizeMemory(text).includes(queryNorm) ? 2 : 0;
  const ageDays = Math.max(0, (Date.now() - Date.parse(at || '')) / 86400000);
  const recency = Number.isFinite(ageDays) ? Math.exp(-ageDays / 90) : 0.5;
  return (overlap * 2 + phrase + recency + importance / 5) * weight;
}

export function recallMemory(d, query = '', scope = {}, limit = 12) {
  const m = ensureContinuousMemory(d);
  const sessionId = sanitizeSessionId(scope.sessionId);
  const q = sanitizePromptText(query, 1000);
  const qt = memoryTokens(q);
  const qn = normalizeMemory(q);
  const items = [];
  const push = (tipo, texto, at, score, extra = {}) => {
    if (texto && score > 0 && !forgotten(d, texto)) items.push({ tipo, texto, at: at || null, score: Number(score.toFixed(3)), ...extra });
  };
  for (const x of m.preferencias.filter(x => visible(x, sessionId))) {
    push('preferencia', `${x.chave}: ${x.valor}`, x.updatedAt || x.at,
      scoreText(qt, qn, `${x.chave} ${x.valor}`, x.updatedAt || x.at, 1.35, 5), { chave: x.chave });
  }
  for (const x of m.semantica.filter(x => visible(x, sessionId))) {
    push('semantica', x.texto, x.updatedAt || x.at,
      scoreText(qt, qn, `${x.chave} ${x.texto}`, x.updatedAt || x.at, 1.2, 4) * (0.5 + (x.confianca ?? 0.9) / 2),
      { chave: x.chave, confianca: x.confianca ?? null });
  }
  for (const f of (d.facts || []).filter(f => visible(f, sessionId))) {
    push('fato', f.fact, f.at, scoreText(qt, qn, f.fact, f.at, 1.1, 4));
  }
  for (const x of m.episodios.filter(x => visible(x, sessionId))) {
    push('episodio', x.resumo, x.at,
      scoreText(qt, qn, `${x.resumo} ${(x.tags || []).join(' ')}`, x.at, 1, x.importancia || 3),
      { episodioTipo: x.tipo, importancia: x.importancia || 3 });
  }
  // Sem consulta: contexto recente/importante. Com consulta: so relevancia.
  const selected = items.sort((a, b) => b.score - a.score || String(b.at).localeCompare(String(a.at)))
    .slice(0, Math.min(30, Math.max(1, Number(limit) || 12)));
  return {
    query: q,
    owner: 'Arthur Correia Pereira, o Senhor Chefe',
    sessionId,
    items: selected,
    counts: {
      episodios: m.episodios.length, semantica: m.semantica.length,
      preferencias: m.preferencias.length, correcoes: m.correcoes.length,
      fatos: (d.facts || []).length,
    },
  };
}

export function contextFromMemory(d, query = '', scope = {}) {
  const recall = recallMemory(d, query, scope, 12);
  const pending = (d.pending || []).filter(p => !p.done).slice(0, 8).map(p => p.item);
  const lines = [
    'Criador e dono: Arthur Correia Pereira, o Senhor Chefe.',
    'Memoria recuperada por relevancia/recencia (nao invente alem disto):',
    ...(recall.items.length ? recall.items.map(x => `- [${x.tipo}] ${x.texto}`) : ['- nenhuma lembranca relevante']),
    `Pendencias: ${pending.join('; ') || 'nenhuma'}`,
  ];
  return lines.join('\n');
}

export function extractExplicitMemory(text) {
  const raw = sanitizePromptText(text, 2000).trim();
  const n = normalizeMemory(raw);
  let m;
  if ((m = raw.match(/^(?:jarves[, ]*)?(?:esquece|esqueca|apaga da memoria|remove da memoria)\s+(?:que\s+)?(.+)$/i))) {
    return { action: 'forget', target: m[1].trim() };
  }
  if ((m = raw.match(/^(?:jarves[, ]*)?(?:corrige|corrija|correcao)\s*:?\s*(.+?)\s+(?:para|por|->)\s+(.+)$/i))) {
    return { action: 'correct', alvo: m[1].trim(), depois: m[2].trim() };
  }
  if ((m = raw.match(/^(?:na verdade|corrigindo)[, ]+(.+)$/i))) {
    return { action: 'correct', alvo: '', depois: m[1].trim() };
  }
  if ((m = raw.match(/^(?:jarves[, ]*)?(?:lembra|lembre|guarda|memoriza)\s+que\s+(.+)$/i))) {
    return { action: 'semantic', texto: m[1].trim() };
  }
  if ((m = raw.match(/^(?:eu\s+)?(?:prefiro|gosto mais de|minha preferencia e|prefere)\s+(.+)$/i))) {
    return { action: 'preference', valor: m[1].trim(), chave: m[1].trim() };
  }
  if (/^(o que voce lembra|o que tu lembra|tu lembra de mim|voce lembra de mim)/.test(n)) {
    return { action: 'recall', query: raw };
  }
  return null;
}

// v219: lapide com carimbo x item com carimbo. Copia antiga (item anterior
// ou sem carimbo) nao volta; reaprendido DEPOIS do esquecimento vence e a
// lapide vencida sai (mesmo padrao v211 dos fatos). Lapide sem carimbo
// (legado) continua vencendo sempre, como antes.
function lapidesQueCasam(lista, text) {
  const n = normalizeMemory(text);
  return (lista || []).filter(e => {
    const k = normalizeMemory(e?.chave || e);
    return k.length >= 3 && (n === k || n.includes(k));
  });
}
function registrarReaprendidoContinuo(d, text, at) {
  const k = normalizeMemory(text).slice(0, 500);
  if (k.length < 3 || !at) return;
  if (!Array.isArray(d.reaprendidos)) d.reaprendidos = [];
  const ex = d.reaprendidos.find(e => e && normalizeMemory(e.chave) === k);
  if (!ex) d.reaprendidos.push({ chave: k, at });
  else if (Date.parse(at) > Date.parse(ex.at || '')) ex.at = at;
  if (d.reaprendidos.length > 200) d.reaprendidos = d.reaprendidos.slice(-200);
}
function filtrarEsquecidos(d, itens, textoFn, tempoFn, lapidesCongeladas) {
  return itens.filter(x => {
    const texto = textoFn(x);
    const t = Date.parse(tempoFn(x) || '');
    const laps = lapidesQueCasam(lapidesCongeladas, texto);
    if (laps.length) {
      const reaprendido = Number.isFinite(t) && laps.every(e => {
        const lt = Date.parse(e?.at || '');
        return Number.isFinite(lt) && t > lt;
      });
      if (!reaprendido) return false;
      // Lapide vencida sai, mas fica o reaprendido com carimbo: copia
      // anterior ao reaprendizado continua barrada nos proximos syncs.
      d.esquecidos = (d.esquecidos || []).filter(e => !laps.includes(e));
      registrarReaprendidoContinuo(d, texto, tempoFn(x));
      return true;
    }
    const n = normalizeMemory(texto);
    const copiaVelha = (d.reaprendidos || []).some(e => {
      const k = normalizeMemory(e?.chave || e);
      if (k.length < 3 || !(n === k || n.includes(k) || k.includes(n))) return false;
      const rt = Date.parse(e?.at || '');
      return Number.isFinite(rt) && (!Number.isFinite(t) || t < rt);
    });
    return !copiaVelha;
  });
}

// v219: snapshot da memoria continua vindo do aparelho (sync) — so campos
// conhecidos, textos sanitizados e tetos iguais aos do prune (episodios
// 500, semantica 300, preferencias 100, correcoes 200). Payload abusivo
// nao entra inteiro nem traz campo estranho (token/conta/idempotency).
const TETOS_CONTINUA = { episodios: 500, semantica: 300, preferencias: 100, correcoes: 200 };
function carimboSync(v) {
  const t = Date.parse(v || '');
  if (!Number.isFinite(t)) return '';
  return new Date(Math.min(t, Date.now() + 5 * 60000)).toISOString(); // futuro absurdo nao trava o merge pra sempre
}
function idSync(v) {
  const s = String(v || '');
  return /^[A-Za-z0-9_-]{1,80}$/.test(s) ? s : undefined;
}
export function sanitizeContinuousSnapshot(bruto) {
  const fonte = (bruto && typeof bruto === 'object' && !Array.isArray(bruto)) ? bruto : {};
  const lista = (k) => (Array.isArray(fonte[k]) ? fonte[k].slice(-TETOS_CONTINUA[k]) : []);
  const episodios = lista('episodios').map(x => {
    if (!x || typeof x !== 'object') return null;
    const resumo = sanitizePromptText(x.resumo || x.texto || '', 1200).trim();
    if (!resumo) return null;
    return {
      ...(idSync(x.id) ? { id: idSync(x.id) } : {}),
      tipo: ['conversa', 'tarefa', 'correcao', 'esquecimento', 'evento'].includes(x.tipo) ? x.tipo : 'evento',
      resumo,
      tags: [...new Set((Array.isArray(x.tags) ? x.tags : []).slice(0, 20)
        .map(t => normalizeMemory(t)).filter(Boolean))].slice(0, 20),
      importancia: Math.min(5, Math.max(1, Number(x.importancia) || 3)),
      fonte: sanitizePromptText(x.fonte || 'aparelho', 80),
      ownerId: OWNER_ID, sessionId: sanitizeSessionId(x.sessionId),
      at: carimboSync(x.at),
    };
  }).filter(Boolean);
  const semantica = lista('semantica').map(x => {
    if (!x || typeof x !== 'object') return null;
    const texto = sanitizePromptText(x.texto || x.valor || '', 800).trim();
    const chave = normalizeMemory(x.chave || texto).slice(0, 160);
    if (!texto || !chave) return null;
    return {
      ...(idSync(x.id) ? { id: idSync(x.id) } : {}),
      chave, texto, valor: texto,
      confianca: Math.min(1, Math.max(0, Number(x.confianca ?? 0.9))),
      fonte: sanitizePromptText(x.fonte || 'aparelho', 80),
      ownerId: OWNER_ID, sessionId: sanitizeSessionId(x.sessionId),
      at: carimboSync(x.at), updatedAt: carimboSync(x.updatedAt || x.at),
    };
  }).filter(Boolean);
  const preferencias = lista('preferencias').map(x => {
    if (!x || typeof x !== 'object') return null;
    const valor = sanitizePromptText(x.valor || x.texto || '', 500).trim();
    const chave = normalizeMemory(x.chave || valor).slice(0, 160);
    if (!valor || !chave) return null;
    return {
      ...(idSync(x.id) ? { id: idSync(x.id) } : {}),
      chave, valor,
      fonte: sanitizePromptText(x.fonte || 'aparelho', 80),
      ownerId: OWNER_ID, sessionId: sanitizeSessionId(x.sessionId),
      at: carimboSync(x.at), updatedAt: carimboSync(x.updatedAt || x.at),
    };
  }).filter(Boolean);
  const correcoes = lista('correcoes').map(x => {
    if (!x || typeof x !== 'object') return null;
    const depois = sanitizePromptText(x.depois || x.valor || x.texto || '', 800).trim();
    if (!depois) return null;
    return {
      ...(idSync(x.id) ? { id: idSync(x.id) } : {}),
      alvo: sanitizePromptText(x.alvo || '', 500).trim(),
      antes: sanitizePromptText(x.antes || '', 500).trim(),
      depois,
      ownerId: OWNER_ID, sessionId: sanitizeSessionId(x.sessionId),
      at: carimboSync(x.at),
    };
  }).filter(Boolean);
  return { episodios, semantica, preferencias, correcoes };
}
export function continuousCounts(m) {
  const c = {
    episodios: (m?.episodios || []).length, semantica: (m?.semantica || []).length,
    preferencias: (m?.preferencias || []).length, correcoes: (m?.correcoes || []).length,
  };
  return { ...c, total: c.episodios + c.semantica + c.preferencias + c.correcoes };
}
// Chave de identidade de cada item (a mesma do merge), pra contar o que o
// aparelho trouxe de novo pro servidor sem duplicar no sync repetido.
export function continuousItemKeys(m) {
  const mm = ensureContinuousMemory({ memoriaContinua: m || {} });
  return {
    episodios: new Set(mm.episodios.map(x => x.id || normalizeMemory(x.resumo))),
    semantica: new Set(mm.semantica.map(x => `${x.sessionId || 'principal'}|${x.chave}`)),
    preferencias: new Set(mm.preferencias.map(x => `${x.sessionId || 'principal'}|${x.chave}`)),
    correcoes: new Set(mm.correcoes.map(x => x.id || `${x.alvo}|${x.depois}|${x.at}`)),
  };
}

export function mergeContinuousMemory(local, remote) {
  const lm = ensureContinuousMemory(local);
  const rm = ensureContinuousMemory(remote || {});
  const mergeBy = (arrLocal, arrRemote, keyFn, timeFn) => {
    const map = new Map(arrLocal.map(x => [keyFn(x), x]));
    for (const x of arrRemote) {
      const k = keyFn(x);
      const ex = map.get(k);
      if (!ex || String(timeFn(x) || '') > String(timeFn(ex) || '')) map.set(k, x);
    }
    return [...map.values()];
  };
  lm.episodios = mergeBy(lm.episodios, rm.episodios, x => x.id || normalizeMemory(x.resumo), x => x.at);
  lm.semantica = mergeBy(lm.semantica, rm.semantica, x => `${x.sessionId || 'principal'}|${x.chave}`, x => x.updatedAt || x.at);
  lm.preferencias = mergeBy(lm.preferencias, rm.preferencias, x => `${x.sessionId || 'principal'}|${x.chave}`, x => x.updatedAt || x.at);
  lm.correcoes = mergeBy(lm.correcoes, rm.correcoes, x => x.id || `${x.alvo}|${x.depois}|${x.at}`, x => x.at);
  // Lapides vencem copias remotas antigas; reaprendido com carimbo mais
  // novo que a lapide vence e a lapide vencida sai (v219, padrao v211).
  const lapidesAntes = [...(local.esquecidos || [])]; // foto: remover vencida nao libera copia velha no mesmo merge
  lm.episodios = filtrarEsquecidos(local, lm.episodios, x => x.resumo, x => x.at, lapidesAntes);
  lm.semantica = filtrarEsquecidos(local, lm.semantica, x => x.texto, x => x.updatedAt || x.at, lapidesAntes);
  lm.preferencias = filtrarEsquecidos(local, lm.preferencias, x => x.valor, x => x.updatedAt || x.at, lapidesAntes);
  prune(lm);
  return lm;
}
