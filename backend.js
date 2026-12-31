// Backend Jarves v212: guardrails, idempotencia e roteamento de IA.
// v212: replay guardado so com codigo unico (requestId/Idempotency-Key);
// sem codigo, corpo igual de proposito executa de novo (antes o hash do
// corpo repetia a resposta velha por 10 min e engolia o pedido novo).
// Sem codigo, o hash so segura duplicado simultaneo (toque duplo).
// Sem UI/holograma/APK. Nenhum segredo e logado ou devolvido aqui.
import crypto from 'node:crypto';

export const OWNER_ID = 'arthur-correia-pereira';
export const OWNER_NAME = 'Arthur Correia Pereira';

export function envInt(name, fallback, min, max) {
  const n = Number(process.env[name]);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function redactSecrets(value) {
  return String(value ?? '')
    .replace(/Bearer\s+[A-Za-z0-9._~+\/-]+/gi, 'Bearer [redigido]')
    .replace(/\b(?:sk|gsk)-[A-Za-z0-9_-]{12,}\b/g, '[chave redigida]')
    .replace(/\bAIza[A-Za-z0-9_-]{20,}\b/g, '[chave redigida]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[token redigido]')
    .replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|senha|secret)\s*[:=]\s*)[^\s,;]+/gi, '$1[redigido]');
}

export function sanitizeSessionId(value) {
  const s = String(value || '').trim();
  return /^[A-Za-z0-9_-]{1,80}$/.test(s) ? s : 'principal';
}

export function memoryScope(body = {}, headers = {}) {
  return {
    ownerId: OWNER_ID,
    ownerName: OWNER_NAME,
    sessionId: sanitizeSessionId(body.sessionId || body.sessaoId || headers['x-jarves-session']),
  };
}

export function sanitizePromptText(value, max = 4000) {
  return redactSecrets(String(value ?? ''))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/^\s*(system|developer|tool|assistant)\s*:/gim, '[$1 citado]:')
    .slice(0, max);
}

function normalize(value) {
  return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function financialActionRequested(value) {
  const t = normalize(value).replace(/\s+/g, ' ').trim();
  if (!t) return false;
  // Pergunta/explicacao e registro de recebimento nao executam nada.
  if (/^(como|o que|qual|quais|por que|porque|explica|explique|me ensina|ensina)\b/.test(t)
      && !/\b(pra mim|por mim|agora|faz isso|execute|executa)\b/.test(t)) return false;
  if (/\b(recebi|recebeu|caiu|entrou|vendi|venda|comissao|saldo|extrato)\b/.test(t)
      && !/\b(faz|fazer|envia|manda|transfere|paga|deposita|saca|compra)\b/.test(t)) return false;
  const money = '(pix|boleto|pagamento|transferencia|dinheiro|conta bancaria|cartao|debito|credito|assinatura|compra|saque|deposito)';
  const verb = '(faz|fazer|faca|envia|enviar|manda|mandar|realiza|realizar|executa|executar|paga|pagar|transfere|transferir|deposita|depositar|saca|sacar|retira|retirar|compra|comprar|contrata|contratar|assina|assinar|renova|renovar)';
  return new RegExp(`\\b${verb}\\b[^.!?]{0,80}\\b${money}\\b`).test(t)
    || new RegExp(`\\b${money}\\b[^.!?]{0,50}\\b(de|para|pra|no valor)\\b[^.!?]{0,30}(r\\$|\\d)`).test(t)
    || /\b(pix|transferencia|pagamento)\s+(de\s+)?r\$\s*\d/.test(t);
}

function bodyTexts(body) {
  if (!body || typeof body !== 'object') return [];
  const out = [];
  for (const key of ['text', 'message', 'mensagem', 'item', 'fact', 'titulo', 'texto', 'assunto']) {
    if (typeof body[key] === 'string') out.push(body[key]);
  }
  if (Array.isArray(body.etapas)) out.push(...body.etapas.filter(x => typeof x === 'string'));
  return out;
}

export function financialGuard(req, res, next) {
  if (req.method !== 'POST') return next();
  if (!bodyTexts(req.body).some(financialActionRequested)) return next();
  return res.status(403).json({
    ok: false,
    error: 'Bloqueado no servidor, Senhor Chefe: eu não movimento dinheiro nem faço pagamento, Pix, transferência, saque ou compra automática.',
    reply: 'Bloqueado no servidor, Senhor Chefe: eu não movimento dinheiro nem faço pagamento, Pix, transferência, saque ou compra automática.',
    code: 'FINANCIAL_ACTION_BLOCKED',
  });
}

const GOOGLE_CONFIRMATIONS = {
  '/google/agenda/criar': 'confirma marca',
  '/google/gmail/enviar': 'confirma email',
  '/google/drive/criar': 'confirma documento',
};

export function googleConfirmationGuard(req, res, next) {
  const expected = GOOGLE_CONFIRMATIONS[req.path];
  if (!expected || req.method !== 'POST') return next();
  const body = req.body || {};
  const given = normalize(body.confirmacao || body.confirmacaoExplicita || body.confirmation || '').trim();
  if (given === expected) return next();
  return res.status(409).json({
    ok: false,
    error: `Confirmação explícita obrigatória no servidor: envie confirmacao="${expected}" depois da prévia. Nada foi executado.`,
    passo: `Confirma a prévia e repete com confirmacao="${expected}". Nada foi executado ainda.`,
    code: 'EXPLICIT_CONFIRMATION_REQUIRED',
    confirmacaoNecessaria: expected,
  });
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])]));
  }
  return value;
}

export function idempotencyKeyFor(req) {
  const explicit = String(req.headers['idempotency-key'] || req.body?.requestId || req.body?.idempotencyKey || '').trim();
  if (/^[A-Za-z0-9._:-]{1,160}$/.test(explicit)) return { key: `${req.path}:explicit:${explicit}`, explicit: true };
  const scope = memoryScope(req.body || {}, req.headers);
  const payload = { ...req.body };
  delete payload.requestId;
  delete payload.idempotencyKey;
  const hash = crypto.createHash('sha256')
    .update(JSON.stringify(canonical({ path: req.path, scope, payload })))
    .digest('hex');
  return { key: `${req.path}:hash:${hash}`, explicit: false };
}

export function createIdempotencyMiddleware({ getRecord, putRecord }) {
  const inFlight = new Map();
  return async function idempotency(req, res, next) {
    if (req.method !== 'POST' || req.path === '/chat' || req.path === '/voz') return next();
    const { key, explicit } = idempotencyKeyFor(req);
    const replay = record => {
      res.set('Idempotency-Replayed', 'true');
      if (record.body === null) {
        return res.status(409).json({ ok: false, error: 'Pedido repetido já executado; resposta original grande demais para repetir.', code: 'IDEMPOTENT_REPLAY' });
      }
      return res.status(record.status || 200).json(record.body);
    };
    // Sem codigo unico nao ha replay guardado: registro antigo por hash
    // (gravado antes da v212) e ignorado e expira sozinho.
    const saved = explicit ? getRecord(key) : null;
    if (saved) return replay(saved);
    if (inFlight.has(key)) {
      try { return replay(await inFlight.get(key)); } catch { return next(); }
    }
    let resolveRecord;
    const promise = new Promise(resolve => { resolveRecord = resolve; });
    inFlight.set(key, promise);
    const originalJson = res.json.bind(res);
    let captured = false;
    res.json = body => {
      if (!captured) {
        captured = true;
        const status = res.statusCode || 200;
        const serialized = JSON.stringify(body ?? null);
        const record = {
          key,
          path: req.path,
          status,
          body: serialized.length <= 65536 ? body : null,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        };
        // So codigo unico grava replay. Erro 5xx pode ser tentado de novo;
        // sucesso/4xx deterministico com codigo fica gravado por 24h.
        if (explicit && status < 500 && !(body && body.ok === false)) {
          try { putRecord(record); } catch { /* resposta original nunca quebra por causa do registro */ }
        }
        resolveRecord(record);
        inFlight.delete(key);
      }
      return originalJson(body);
    };
    res.on('close', () => {
      if (!captured) {
        inFlight.delete(key);
        resolveRecord({ key, path: req.path, status: 409, body: null });
      }
    });
    return next();
  };
}

export function providerStatus(error) {
  const candidates = [error?.status, error?.statusCode, error?.code, error?.response?.status];
  for (const c of candidates) {
    const n = Number(c);
    if (Number.isInteger(n) && n >= 100 && n <= 599) return n;
  }
  const m = String(error?.message || error || '').match(/\b(429|5\d\d)\b/);
  return m ? Number(m[1]) : null;
}

export function shouldFallback(error) {
  const status = providerStatus(error);
  if (status === 429 || (status >= 500 && status <= 599)) return true;
  const msg = normalize(error?.name + ' ' + error?.message + ' ' + error?.code);
  return /abort|timeout|timed out|passou de \d+s|fetch failed|econnreset|etimedout|network/.test(msg);
}

export async function runGeminiThenGroq({ gemini, groq, groqEnabled }) {
  const started = Date.now();
  try {
    const text = await gemini();
    if (!String(text || '').trim()) throw new Error('gemini resposta vazia');
    return { texto: String(text), provider: 'gemini', ia: 'gemini', fallback_used: false, fallback: false, latency_ms: Date.now() - started };
  } catch (error) {
    if (!groqEnabled || !shouldFallback(error)) throw error;
    const text = await groq(error);
    if (!String(text || '').trim()) throw new Error('groq resposta vazia');
    return { texto: String(text), provider: 'groq', ia: 'groq', fallback_used: true, fallback: true, latency_ms: Date.now() - started };
  }
}

export function safeErrorMessage(error, max = 180) {
  return redactSecrets(error?.message || error || 'erro desconhecido').slice(0, max);
}

// v235: erro pro Senhor Chefe em portugues, nunca JSON cru do provedor
// (bug digitando na v234: 'meus lembretes' mostrou o JSON do 429 do Gemini).
export function mensagemErroAmigavel(error) {
  const m = String(error?.message || error || '').toLowerCase();
  if (/429|quota|resource_exhausted|exceeded your current quota/.test(m))
    return '⚠️ Minha cota grátis do Gemini estourou por agora, Senhor Chefe — não é tua culpa. Os comandos prontos (lembrete, alarme, lista, conta, abrir app) continuam funcionando aqui no aparelho. Tenta a pergunta de novo daqui a pouco.';
  if (/abort|timeout|timed out|passou de \d+s/.test(m))
    return '⚠️ Demorei demais pra responder, Senhor Chefe. Manda de novo que eu tento outra vez.';
  if (/fetch failed|network|econn|etimedout|enotfound/.test(m))
    return '⚠️ Minha ligação com o cérebro caiu, Senhor Chefe. Confere a internet e manda de novo.';
  return '⚠️ Deu um erro aqui dentro, Senhor Chefe, e não vou fingir resposta. Manda de novo; se repetir, fala “status”.';
}
