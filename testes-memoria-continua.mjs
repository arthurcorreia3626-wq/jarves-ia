// v208: memoria continua com restart/cold start e banco externo fake.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { extractExplicitMemory, recallMemory } from './memoria-continua.js';

assert.equal(extractExplicitMemory('lembra que minha loja e Achadinhos').action, 'semantic');
assert.equal(extractExplicitMemory('prefiro resposta curta').action, 'preference');
assert.equal(extractExplicitMemory('corrige moto azul para moto vermelha').action, 'correct');
assert.equal(extractExplicitMemory('esquece moto azul').action, 'forget');
assert.equal(recallMemory({ facts: [], pending: [], esquecidos: [] }, 'moto').items.length, 0);

const db = new Map();
const prompts = [];
function json(res, status, body) { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); }
async function rawBody(req) { let s = ''; for await (const c of req) s += c; return s; }
const fake = http.createServer(async (req, res) => {
  const raw = await rawBody(req);
  if (req.url.includes(':generateContent')) {
    prompts.push(raw);
    return json(res, 200, { candidates: [{ content: { role: 'model', parts: [{ text: 'Contexto recebido, Senhor Chefe.' }] } }] });
  }
  if (req.url === '/get/jarves-memoria') return json(res, 200, { result: db.get('jarves-memoria') || null });
  if (req.url === '/set/jarves-memoria') { db.set('jarves-memoria', raw); return json(res, 200, { result: 'OK' }); }
  return json(res, 404, {});
});
await new Promise(r => fake.listen(0, '127.0.0.1', r));
const fakePort = fake.address().port;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-memoria-continua-'));
const memoryFile = path.join(dir, 'memory.json');
let child, base;
async function start(port) {
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['index.js'], {
    cwd: new URL('.', import.meta.url).pathname,
    env: { ...process.env, PORT: String(port), JARVES_MEMORY_FILE: memoryFile,
      GEMINI_API_KEY: 'fake-local', GEMINI_API_BASE_URL: `http://127.0.0.1:${fakePort}`,
      GROQ_API_KEY: '', JARVES_DB_URL: `http://127.0.0.1:${fakePort}`, JARVES_DB_TOKEN: 'fake-local' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let err = ''; child.stderr.on('data', c => { err += c; });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(base + '/health')).ok) return; } catch {}
    if (child.exitCode !== null) throw new Error(err);
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('health nao respondeu ' + err);
}
async function stop() {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([new Promise(r => child.once('exit', r)), new Promise(r => setTimeout(r, 3000))]);
  if (child.exitCode === null) child.kill('SIGKILL');
}
async function post(p, body) {
  const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
try {
  await start(39187);
  let r = await post('/memory/semantic', { chave: 'cor da moto', valor: 'cor da moto azul', sessionId: 'teste' });
  assert.equal(r.body.ok, true);
  r = await post('/memory/preference', { chave: 'resposta', valor: 'resposta curta e direta', sessionId: 'teste' });
  assert.equal(r.body.ok, true);
  r = await post('/memory/episode', { tipo: 'evento', resumo: 'Treinou grau na avenida com a moto', importancia: 5, sessionId: 'teste' });
  assert.equal(r.body.ok, true);
  r = await post('/chat', { text: 'lembra que minha loja chama Achadinhos Pra Casa', sessionId: 'teste' });
  assert.match(r.body.reply, /Guardado/);
  r = await post('/chat', { text: 'prefiro videos com boneco interagindo', sessionId: 'teste' });
  assert.match(r.body.reply, /Preferencia guardada/);
  r = await post('/chat', { text: 'corrige cor da moto azul para cor da moto vermelha', sessionId: 'teste' });
  assert.match(r.body.reply, /vermelha/);
  r = await post('/memory/semantic', { chave: 'segredo teste', valor: 'segredo teste apagar', sessionId: 'teste' });
  assert.equal(r.body.ok, true);
  r = await post('/chat', { text: 'esquece segredo teste', sessionId: 'teste' });
  assert.match(r.body.reply, /Esquecido/);

  r = await post('/memory/recall', { query: 'moto grau avenida resposta', sessionId: 'teste', limit: 12 });
  const recalled = JSON.stringify(r.body);
  assert.match(recalled, /vermelha/);
  assert.match(recalled, /grau na avenida/);
  assert.match(recalled, /resposta curta/);
  assert(!recalled.includes('segredo teste'));
  assert(r.body.counts.episodios >= 3);
  assert(r.body.counts.correcoes >= 1);

  prompts.length = 0;
  r = await post('/chat', { text: 'qual a cor da moto e como tu responde?', sessionId: 'teste' });
  assert.equal(r.body.provider, 'gemini');
  assert(prompts.some(p => p.includes('cor da moto vermelha') && p.includes('resposta curta')));
  assert(!prompts.some(p => p.includes('segredo teste')));

  await new Promise(r2 => setTimeout(r2, 1800));
  assert(db.has('jarves-memoria'));
  await stop();
  fs.rmSync(memoryFile, { force: true });
  fs.rmSync(memoryFile + '.bak', { force: true });
  await start(39188);
  r = await post('/memory/recall', { query: 'moto loja boneco', sessionId: 'teste', limit: 12 });
  const after = JSON.stringify(r.body);
  assert.match(after, /vermelha/);
  assert.match(after, /Achadinhos Pra Casa/);
  assert.match(after, /boneco interagindo/);
  assert(!after.includes('segredo teste'));
  console.log('testes-memoria-continua: episodica, semantica, preferencia, correcao, esquecimento, recuperacao e restart/banco OK');
} finally {
  await stop();
  fake.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
