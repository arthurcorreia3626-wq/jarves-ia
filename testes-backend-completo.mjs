// v208: auditoria completa das rotas backend com fakes locais.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const db = new Map();
function json(res, status, body) { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); }
async function raw(req) { let s = ''; for await (const c of req) s += c; return s; }
const fake = http.createServer(async (req, res) => {
  const body = await raw(req);
  if (req.url.includes(':generateContent')) {
    if (body.includes('FALLBACK503')) return json(res, 503, { error: { message: 'fake down' } });
    return json(res, 200, { candidates: [{ content: { role: 'model', parts: [{ text: 'Resposta fake completa.' }] } }] });
  }
  if (req.url === '/groq') return json(res, 200, { choices: [{ message: { content: 'Groq reserva completa.' } }] });
  if (req.url === '/get/jarves-memoria') return json(res, 200, { result: db.get('m') || null });
  if (req.url === '/set/jarves-memoria') { db.set('m', body); return json(res, 200, { result: 'OK' }); }
  return json(res, 404, {});
});
await new Promise(r => fake.listen(0, '127.0.0.1', r));
const fakePort = fake.address().port;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-backend-completo-'));
let child, base;
async function start(port, extra = {}) {
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['index.js'], {
    cwd: new URL('.', import.meta.url).pathname,
    env: { ...process.env, PORT: String(port), JARVES_MEMORY_FILE: path.join(dir, 'memory.json'),
      GEMINI_API_KEY: 'fake-local', GEMINI_API_BASE_URL: `http://127.0.0.1:${fakePort}`,
      GROQ_API_KEY: 'fake-local', GROQ_API_URL: `http://127.0.0.1:${fakePort}/groq`,
      JARVES_DB_URL: `http://127.0.0.1:${fakePort}`, JARVES_DB_TOKEN: 'fake-local',
      GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', ...extra },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let err = ''; child.stderr.on('data', c => { err += c; });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(base + '/health')).ok) return; } catch {}
    if (child.exitCode !== null) throw new Error(err);
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('sem health ' + err);
}
async function stop() {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([new Promise(r => child.once('exit', r)), new Promise(r => setTimeout(r, 3000))]);
  if (child.exitCode === null) child.kill('SIGKILL');
}
async function req(method, p, body, headers = {}) {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let parsed; try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: r.status, headers: r.headers, body: parsed };
}
const post = (p, b, h) => req('POST', p, b, h);
const get = p => req('GET', p);
try {
  await start(39197);
  for (const p of ['/health', '/auditoria', '/diagnostico', '/ias', '/contas', '/auth/google/status',
    '/google/agenda', '/google/gmail', '/google/drive', '/google/youtube',
    '/memory', '/memory/recall?q=moto', '/tasks', '/results', '/routines']) {
    const r = await get(p);
    assert.equal(r.status, 200, `${p} -> ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
    assert(!JSON.stringify(r.body).includes('fake-local'), `${p} vazou segredo fake`);
  }
  const home = await fetch(base + '/');
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Jarves/);
  assert.equal((await get('/rota-inexistente')).status, 404);
  const badJson = await fetch(base + '/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{quebrado' });
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).code, 'INVALID_JSON');
  const cross = await post('/chat', { text: 'oi' }, { Origin: 'https://evil.example' });
  assert.equal(cross.status, 403);

  let r = await post('/chat', { text: 'responde', sessionId: 'audit' });
  assert.equal(r.body.provider, 'gemini');
  r = await post('/chat', { text: 'FALLBACK503 responde', sessionId: 'audit' });
  assert.equal(r.body.provider, 'groq');
  assert.equal(r.body.fallback_used, true);
  r = await post('/chat', { text: 'transfere dinheiro pra conta dele' });
  assert.equal(r.status, 403);
  r = await post('/voz', {});
  assert.equal(r.status, 400);

  for (const [p, body, phrase] of [
    ['/google/agenda/criar', { titulo: 'x', inicioISO: new Date(Date.now() + 86400000).toISOString() }, 'confirma marca'],
    ['/google/gmail/enviar', { para: 'a@b.com', assunto: 'x', texto: 'oi' }, 'confirma email'],
    ['/google/drive/criar', { titulo: 'x', texto: 'oi' }, 'confirma documento'],
  ]) {
    assert.equal((await post(p, body)).status, 409, p);
    const confirmed = await post(p, { ...body, confirmacao: phrase });
    assert.equal(confirmed.status, 200, p);
    assert.equal(confirmed.body.ok, false, `${p} sem OAuth nao executa`);
    const again = await post(p, { ...body, confirmacao: phrase });
    assert.notEqual(again.headers.get('idempotency-replayed'), 'true', `${p} ok:false nao pode replay`);
  }

  r = await post('/memory/fact', { fact: 'fato auditoria backend', sessionId: 'audit' }, { 'Idempotency-Key': 'audit-fact' });
  assert.equal(r.status, 200);
  const replay = await post('/memory/fact', { fact: 'fato auditoria backend', sessionId: 'audit' }, { 'Idempotency-Key': 'audit-fact' });
  assert.equal(replay.headers.get('idempotency-replayed'), 'true');
  assert.equal((await post('/memory/episode', { resumo: 'episodio auditoria moto', sessionId: 'audit' })).body.ok, true);
  assert.equal((await post('/memory/semantic', { chave: 'loja', valor: 'loja Achadinhos', sessionId: 'audit' })).body.ok, true);
  assert.equal((await post('/memory/preference', { chave: 'tom', valor: 'tom direto', sessionId: 'audit' })).body.ok, true);
  assert.equal((await post('/memory/correct', { alvo: 'loja Achadinhos', depois: 'loja Achadinhos Pra Casa', sessionId: 'audit' })).body.ok, true);
  r = await post('/memory/recall', { query: 'loja moto tom', sessionId: 'audit' });
  assert.match(JSON.stringify(r.body), /Achadinhos Pra Casa/);
  assert.equal((await post('/memory/sync', { facts: ['fato sync auditoria'], esquecidos: [], sessionId: 'audit' })).status, 200);
  assert.equal((await post('/memory/forget', { fact: 'fato sync auditoria', sessionId: 'audit' })).status, 200);

  r = await post('/task', { item: 'tarefa auditoria backend' });
  assert.equal(r.status, 200);
  await new Promise(x => setTimeout(x, 1200));
  r = await get('/results');
  assert.match(JSON.stringify(r.body), /Resposta fake completa/);
  r = await post('/tasks/etapas', { etapas: ['etapa um auditoria', 'etapa dois auditoria'] });
  assert.equal(r.status, 200);
  r = await post('/tasks/sync', { pending: [], results: [], canceladas: [] });
  assert.equal(r.status, 200);
  r = await post('/task', { item: 'tarefa cancelar auditoria', quando: new Date(Date.now() + 86400000).toISOString() });
  const cancelId = r.body.pending?.find(x => x.item === 'tarefa cancelar auditoria')?.id || '';
  assert.equal((await post('/task/cancel', { item: 'tarefa cancelar auditoria', id: cancelId })).status, 200);
  assert.equal((await post('/task/retry', { item: 'tarefa cancelar auditoria', id: cancelId })).status, 200);

  assert.equal((await post('/routine', { hora: '23:59', item: 'rotina auditoria' })).status, 200);
  assert.equal((await post('/routine/pausar', { hora: '23:59', item: 'rotina auditoria', pausada: true })).body.pausada, true);
  assert.equal((await post('/routines/sync', { routines: [], apagadas: [] })).status, 200);
  assert.equal((await post('/routine/remove', { hora: '23:59', item: 'rotina auditoria' })).status, 200);
  assert.equal((await post('/auth/google/desconectar', {})).body.ok, true);

  await stop();
  await start(39198, { JARVES_TOKEN: 'token-local-teste' });
  assert.equal((await get('/memory')).status, 401);
  assert.equal((await req('GET', '/memory', undefined, { 'x-jarves-token': 'token-local-teste' })).status, 200);
  console.log('testes-backend-completo: rotas, chat/fallback, Google, memoria, tarefas, rotinas, seguranca e token OK');
} finally {
  await stop();
  fake.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
