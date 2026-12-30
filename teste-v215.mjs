// v215: fio da conversa, modelo flash com reserva lite, dono sem sequestro.
// Sobe um Gemini falso local e a Jarves de verdade apontando pra ele.
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const pedidos = [];
let falharFlash = false;
const mock = http.createServer((req, res) => {
  let corpo = '';
  req.on('data', c => corpo += c);
  req.on('end', () => {
    pedidos.push({ url: req.url, corpo });
    if (falharFlash && req.url.includes('gemini-3.5-flash:')) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: { message: 'quota 429' } }));
    }
    const texto = corpo.includes('vezes 2') && corpo.includes('42') ? '84' : '42';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: texto }] } }] }));
  });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
const mockPort = mock.address().port;
const memFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v215-')), 'memory.json');
const porta = 18715;
const filho = spawn('node', ['index.js'], {
  cwd: new URL('.', import.meta.url).pathname,
  env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GEMINI_API_BASE_URL: `http://127.0.0.1:${mockPort}`, JARVES_MEMORY_FILE: memFile },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let saida = '';
filho.stdout.on('data', d => saida += d);
filho.stderr.on('data', d => saida += d);
const espera = ms => new Promise(r => setTimeout(r, ms));
async function chat(text) {
  const t0 = Date.now();
  const r = await fetch(`http://127.0.0.1:${porta}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
  return { status: r.status, json: await r.json(), ms: Date.now() - t0 };
}
let falhas = 0;
const confere = (nome, ok) => { console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome); if (!ok) falhas++; };
try {
  for (let i = 0; i < 50; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`); if (h.ok) { var health = await h.json(); break; } } catch {} await espera(200); }
  confere('health v215 modelo flash completo', health && health.versao === 'v215' && health.providers.gemini.model === 'gemini-3.5-flash');
  const r1 = await chat('Quanto é 17 mais 25? Responde só o número.');
  confere('primeira resposta 42', r1.json.reply === '42');
  const r2 = await chat('E esse resultado vezes 2?');
  confere('continuacao usa historico e responde 84', r2.json.reply === '84');
  const ultimo = pedidos[pedidos.length - 1].corpo;
  confere('historico entrou no pedido ao Gemini', ultimo.includes('Conversa recente') && ultimo.includes('17 mais 25'));
  confere('temperatura menor e teto no pedido', ultimo.includes('temperature') && ultimo.includes('maxOutputTokens'));
  const r3 = await chat('Meu nome é Arthur e tenho uma moto azul guardada na garagem da minha casa. Qual é a cor da minha moto?');
  confere('pergunta longa nao sequestrada pela resposta de dono', r3.json.provider === 'gemini');
  falharFlash = true;
  const antes = pedidos.length;
  const r4 = await chat('Quanto é 17 mais 25?');
  confere('flash falhando cai pro lite e responde', r4.status === 200 && pedidos.slice(antes).some(p => p.url.includes('flash-lite')));
  console.log('tempos chat ms:', r1.ms, r2.ms, r3.ms, r4.ms);
} finally {
  filho.kill('SIGKILL');
  mock.close();
}
if (falhas) { console.log('saida servidor:', saida.slice(-800)); process.exit(1); }
console.log('teste-v215: tudo ok');
