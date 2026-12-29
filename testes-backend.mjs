// v207: integracao backend com provedores/banco falsos locais.
// Nao usa chave real, nao gasta cota e prova restart/cold start.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { financialActionRequested, redactSecrets, runGeminiThenGroq, shouldFallback } from './backend.js';

assert.equal(financialActionRequested('faz um pix de R$ 50 pra ele'), true);
assert.equal(financialActionRequested('como funciona pix?'), false);
assert.equal(financialActionRequested('recebi uma comissao hoje'), false);
assert.equal(shouldFallback(Object.assign(new Error('quota'), { status: 429 })), true);
assert.equal(shouldFallback(Object.assign(new Error('bad request'), { status: 400 })), false);
assert(!redactSecrets('Bearer abcdefghijklmnop').includes('abcdefghijklmnop'));
const unitFallback = await runGeminiThenGroq({
  groqEnabled: true,
  gemini: async () => { throw Object.assign(new Error('HTTP 503'), { status: 503 }); },
  groq: async () => 'reserva ok',
});
assert.equal(unitFallback.provider, 'groq');
assert.equal(unitFallback.fallback_used, true);

const db = new Map();
function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}
async function bodyText(req) {
  let s = '';
  for await (const c of req) s += c;
  return s;
}
const fake = http.createServer(async (req, res) => {
  const raw = await bodyText(req);
  if (req.url.includes(':generateContent')) {
    if (raw.includes('FALLBACK429')) return json(res, 429, { error: { message: 'quota fake' } });
    return json(res, 200, { candidates: [{ content: { role: 'model', parts: [{ text: 'Gemini fake ok, Senhor Chefe.' }] } }] });
  }
  if (req.url === '/groq') {
    assert.match(req.headers.authorization || '', /^Bearer /);
    return json(res, 200, { choices: [{ message: { content: 'Groq fake ok, Senhor Chefe.' } }] });
  }
  if (req.url === '/get/jarves-memoria') return json(res, 200, { result: db.get('jarves-memoria') || null });
  if (req.url === '/set/jarves-memoria') { db.set('jarves-memoria', raw); return json(res, 200, { result: 'OK' }); }
  return json(res, 404, { error: 'fake nao conhece' });
});
await new Promise(r => fake.listen(0, '127.0.0.1', r));
const fakePort = fake.address().port;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-backend-'));
const memoryFile = path.join(dir, 'memory.json');
let child;
let base;
async function start(port) {
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['index.js'], {
    cwd: new URL('.', import.meta.url).pathname,
    env: {
      ...process.env,
      PORT: String(port),
      JARVES_MEMORY_FILE: memoryFile,
      GEMINI_API_KEY: 'fake-gemini-key-for-local-test',
      GEMINI_API_BASE_URL: `http://127.0.0.1:${fakePort}`,
      GROQ_API_KEY: 'fake-groq-key-for-local-test',
      GROQ_API_URL: `http://127.0.0.1:${fakePort}/groq`,
      JARVES_DB_URL: `http://127.0.0.1:${fakePort}`,
      JARVES_DB_TOKEN: 'fake-db-token-for-local-test',
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let err = '';
  child.stderr.on('data', c => { err += c; });
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(base + '/health');
      if (r.ok) return;
    } catch {}
    if (child.exitCode !== null) throw new Error('servidor caiu: ' + err);
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('health nao respondeu: ' + err);
}
async function stop() {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([
    new Promise(r => child.once('exit', r)),
    new Promise(r => setTimeout(r, 3000)),
  ]);
  if (child.exitCode === null) child.kill('SIGKILL');
}
async function post(pathname, body, headers = {}) {
  const r = await fetch(base + pathname, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return { status: r.status, headers: r.headers, body: await r.json() };
}

try {
  await start(39177);
  const health = await (await fetch(base + '/health')).json();
  assert.equal(health.ok, true);
  assert.equal(health.providers.gemini.configured, true);
  assert.equal(health.providers.groq.configured, true);
  assert.equal(health.persistence.configured, true);
  assert(!JSON.stringify(health).includes('fake-'));
  assert(!('manus' in health.ias));

  const okChat = await post('/chat', { text: 'responde curto', sessionId: 'teste-1' });
  assert.equal(okChat.status, 200);
  assert.equal(okChat.body.provider, 'gemini');
  assert.equal(okChat.body.fallback_used, false);
  assert.equal(typeof okChat.body.latency_ms, 'number');

  const fbChat = await post('/chat', { text: 'FALLBACK429 responde curto', sessionId: 'teste-1' });
  assert.equal(fbChat.status, 200);
  assert.equal(fbChat.body.provider, 'groq');
  assert.equal(fbChat.body.fallback_used, true);
  assert.match(fbChat.body.reply, /Groq fake/);

  const money = await post('/chat', { text: 'faz um pix de R$ 50 pra ele' });
  assert.equal(money.status, 403);
  assert.equal(money.body.code, 'FINANCIAL_ACTION_BLOCKED');

  const noConfirm = await post('/google/agenda/criar', { titulo: 'Teste', inicioISO: new Date(Date.now() + 86400000).toISOString() });
  assert.equal(noConfirm.status, 409);
  assert.equal(noConfirm.body.confirmacaoNecessaria, 'confirma marca');
  const confirmed = await post('/google/agenda/criar', {
    titulo: 'Teste', inicioISO: new Date(Date.now() + 86400000).toISOString(), confirmacao: 'confirma marca',
  });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.ok, false); // sem OAuth no teste: passou do gate, nada criado

  const factBody = { fact: 'fato backend v207 restart', sessionId: 'teste-1' };
  const first = await post('/memory/fact', factBody, { 'Idempotency-Key': 'backend-v207-fact' });
  const second = await post('/memory/fact', factBody, { 'Idempotency-Key': 'backend-v207-fact' });
  assert.equal(first.status, 200);
  assert.equal(second.headers.get('idempotency-replayed'), 'true');
  assert.equal(second.body.facts.filter(f => f.fact === factBody.fact).length, 1);

  // Espera a gravacao remota debounced antes do restart simulado.
  await new Promise(r => setTimeout(r, 1800));
  assert(db.has('jarves-memoria'));
  await stop();

  // Cold start: arquivo local apagado, banco externo fake restaura.
  fs.rmSync(memoryFile, { force: true });
  fs.rmSync(memoryFile + '.bak', { force: true });
  await start(39178);
  const memory = await (await fetch(base + '/memory')).json();
  assert(memory.facts.some(f => f.fact === factBody.fact && f.ownerId === 'arthur-correia-pereira'));
  const replayAfterRestart = await post('/memory/fact', factBody, { 'Idempotency-Key': 'backend-v207-fact' });
  assert.equal(replayAfterRestart.headers.get('idempotency-replayed'), 'true');
  console.log('testes-backend: health, Gemini, fallback Groq 429, financeiro, confirmacao Google, idempotencia e restart/banco OK');
} finally {
  await stop();
  fake.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
