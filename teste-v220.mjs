// v221 resultado de tarefa/rotina entregue UMA vez de verdade: visto no
// servidor (resultadosVistosEm), migracao sem reanunciar resultado velho,
// chat entrega o pronto nao visto uma vez (falha rotulada), POST
// /results/visto idempotente/so pra frente/com teto, sync devolve o visto
// pra pagina adotar e merge do banco nao ressuscita aviso ja visto.
// Servidor real com Gemini falso; memoria isolada em tmp, sem rede externa.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let falhas = 0, total = 0;
const confere = (nome, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const T1 = '2026-12-29T10:00:00.000Z', T2 = '2026-12-29T12:00:00.000Z';

let geminiFalha = false;
const mockGemini = http.createServer((req, res) => {
  let c = ''; req.on('data', x => c += x);
  req.on('end', () => {
    if (geminiFalha) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end('{"error":"cota"}'); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Resposta normal de teste.' }] } }] }));
  });
});
await new Promise(r => mockGemini.listen(0, '127.0.0.1', r));
let remotaAtual = null;
const mockDb = http.createServer((req, res) => {
  let c = ''; req.on('data', x => c += x);
  req.on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ result: req.url.startsWith('/get/') ? JSON.stringify(remotaAtual) : 'OK' })); });
});
await new Promise(r => mockDb.listen(0, '127.0.0.1', r));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v221-'));
const espera = ms => new Promise(r => setTimeout(r, ms));
let portaSeq = 18720;
async function subir(memInicial, envExtra = {}) {
  const memFile = path.join(dir, 'mem-' + portaSeq + '.json');
  fs.writeFileSync(memFile, JSON.stringify(memInicial));
  const porta = portaSeq++;
  const filho = spawn('node', ['index.js'], {
    cwd: new URL('.', import.meta.url).pathname,
    env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GROQ_API_KEY: '',
      GEMINI_API_BASE_URL: `http://127.0.0.1:${mockGemini.address().port}`,
      JARVES_MEMORY_FILE: memFile, JARVES_DB_URL: '', JARVES_DB_TOKEN: '', ...envExtra },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let saida = ''; filho.stdout.on('data', d => saida += d); filho.stderr.on('data', d => saida += d);
  let health = null;
  for (let i = 0; i < 60; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`); if (h.ok) { health = await h.json(); break; } } catch {} await espera(200); }
  const api = {
    porta, memFile, health, filho,
    get: async p => (await fetch(`http://127.0.0.1:${porta}${p}`)).json(),
    post: async (p, corpo) => (await fetch(`http://127.0.0.1:${porta}${p}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })).json(),
    chat: text => api.post('/chat', { text }),
    parar: async () => { filho.kill('SIGKILL'); await espera(150); },
    saida: () => saida,
  };
  return api;
}
const memBase = extra => ({ facts: [], pending: [], logs: [], versaoMemoria: 1, ...extra });
const resultadoVelho = { item: 'legenda antiga da loja', result: 'Legenda pronta antiga.', at: T1 };
async function esperarNaoVistos(s, n) {
  for (let i = 0; i < 50; i++) { const r = await s.get('/results'); if (r.naoVistos >= n) return r; await espera(200); }
  return s.get('/results');
}

try {
  // --- migracao: resultado velho (sem campo) nao vira aviso novo ---
  let s = await subir(memBase({ results: [resultadoVelho] }));
  confere('health v224', s.health?.versao === 'v224', JSON.stringify(s.health?.versao));
  const pagina = await (await fetch(`http://127.0.0.1:${s.porta}/`)).text();
  confere('pagina adota visto do servidor e marca visto',
    pagina.includes('/results/visto') && pagina.includes('vistoServidor') && pagina.includes('vistoEfetivo'));
  const script = pagina.split('<script>')[1].split('</script>')[0];
  const scriptFile = path.join(dir, 'pagina.js'); fs.writeFileSync(scriptFile, script);
  confere('sintaxe do script da pagina', spawnSync('node', ['--check', scriptFile]).status === 0);
  let r = await s.get('/results');
  confere('migracao: resultado velho ja nasce visto (base no mais novo)',
    r.naoVistos === 0 && r.resultadosVistosEm === T1, JSON.stringify(r.resultadosVistosEm));
  let c = await s.chat('me conta uma novidade boa');
  confere('chat nao despeja resultado velho', !/enquanto tu tava fora/i.test(c.reply) && !c.resultadosAviso);

  // --- tarefa termina com pagina fechada: chat entrega UMA vez ---
  await s.post('/task', { item: 'escreve uma legenda curta pra loja' });
  r = await esperarNaoVistos(s, 1);
  confere('tarefa pronta fica nao vista no servidor', r.naoVistos === 1 && r.results.some(x => x.item.includes('legenda curta')));
  c = await s.chat('me conta outra novidade boa');
  confere('chat entrega resultado pronto uma vez',
    /Resposta normal/.test(c.reply) && /terminei 1 trabalho/.test(c.reply)
    && c.reply.includes('escreve uma legenda curta pra loja') && c.resultadosAviso?.quantidade === 1,
    String(c.reply).slice(0, 200));
  c = await s.chat('me conta mais uma novidade boa');
  confere('segundo chat nao repete o resultado', !/terminei 1 trabalho/.test(c.reply) && !c.resultadosAviso);
  r = await s.get('/results');
  confere('entrega no chat marcou visto no servidor', r.naoVistos === 0);
  const sync = await s.post('/tasks/sync', { pending: [], results: [], canceladas: [] });
  confere('sync devolve o visto pra pagina adotar (outro aparelho nao reanuncia)',
    sync.resultadosVistosEm === r.resultadosVistosEm && sync.resultadosVistosEm > T1);
  await s.parar();

  // --- POST /results/visto: so pra frente, teto, invalido nao marca ---
  s = await subir(memBase({ results: [resultadoVelho, { item: 'hashtags da loja', result: '#achadinhos', at: T2 }],
    resultadosVistosEm: T1 }));
  r = await s.get('/results');
  confere('resultado mais novo que o visto conta nao visto', r.naoVistos === 1);
  let v = await s.post('/results/visto', { ateEm: 'lixo' });
  confere('carimbo invalido nao marca nada', v.ok && v.naoVistos === 1 && v.resultadosVistosEm === T1);
  v = await s.post('/results/visto', { ateEm: '2999-01-01T00:00:00.000Z' });
  confere('visto tem teto no resultado mais novo (futuro nao nasce visto)',
    v.naoVistos === 0 && v.resultadosVistosEm === T2, JSON.stringify(v.resultadosVistosEm));
  v = await s.post('/results/visto', { ateEm: T1 });
  confere('visto nao anda pra tras e e idempotente', v.resultadosVistosEm === T2 && v.naoVistos === 0);
  await s.parar();

  // --- falha tambem entrega, rotulada como falha ---
  geminiFalha = true;
  s = await subir(memBase({ results: [], resultadosVistosEm: T1,
    pending: [{ id: 't-falha-1', item: 'escreve o roteiro do video da loja', at: T1, done: false, status: 'pendente', tentativas: 2 }] }));
  await s.post('/tasks/sync', { pending: [], results: [], canceladas: [] });
  r = await esperarNaoVistos(s, 1);
  confere('falha de tarefa vira resultado nao visto', r.naoVistos === 1 && r.results.some(x => x.erro === true),
    JSON.stringify(r.results).slice(0, 160));
  geminiFalha = false;
  c = await s.chat('me conta uma novidade boa');
  confere('chat entrega a falha rotulada (nao finge sucesso)',
    c.reply.includes('⚠️ escreve o roteiro do video da loja') && c.resultadosAviso?.quantidade === 1,
    String(c.reply).slice(0, 240));
  await s.parar();

  // --- merge do banco: copia antiga nao ressuscita, visto novo cobre ---
  const envDb = { JARVES_DB_URL: `http://127.0.0.1:${mockDb.address().port}`, JARVES_DB_TOKEN: 'teste' };
  remotaAtual = memBase({ results: [resultadoVelho], resultadosVistosEm: T1 });
  s = await subir(memBase({ results: [resultadoVelho, { item: 'hashtags da loja', result: '#achadinhos', at: T2 }],
    resultadosVistosEm: T2 }), envDb);
  await espera(600);
  r = await s.get('/results');
  confere('banco antigo nao ressuscita aviso ja visto', r.naoVistos === 0 && r.resultadosVistosEm === T2);
  await s.parar();
  remotaAtual = memBase({ results: [{ item: 'hashtags da loja', result: '#achadinhos', at: T2 }], resultadosVistosEm: T2 });
  s = await subir(memBase({ results: [resultadoVelho], resultadosVistosEm: T1 }), envDb);
  await espera(600);
  r = await s.get('/results');
  confere('visto mais novo do banco cobre resultado local', r.naoVistos === 0 && r.resultadosVistosEm === T2);
  await s.parar();
} finally { mockGemini.close(); mockDb.close(); }

console.log(`teste-v220: ${total - falhas}/${total} ok`);
if (falhas) process.exit(1);
