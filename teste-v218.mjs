// v218 aviso unico de estudo novo: pendente ao terminar, marcar visto
// limpa e nao repete (recarregar/reiniciar), merge com copia antiga nao
// ressuscita nem apaga pendente mais novo, estudo mais novo avisa de novo,
// "o que voce estudou" marca visto, chat avisa uma vez no fim da resposta.
// Servidor real com Gemini falso e banco remoto falso; sem rede externa.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { avisoPendenteEstudo } from './estudo-ocioso.js';

let falhas = 0, total = 0;
const confere = (nome, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const T1 = '2026-12-29T20:00:00.000Z', T2 = '2026-12-29T22:00:00.000Z', T3 = '2026-12-29T23:30:00.000Z';
const estado = (extra = {}) => ({
  ativo: true, dia: '', feitosHoje: 1, total: 1, ultimoUsoEm: T1,
  ultimoEstudoEm: T2, proximoEm: null, ultimoTema: 'afiliados achadinhos pra casa',
  ultimoResumo: 'Aprendi tres coisas uteis sobre afiliados.',
  fontes: [{ titulo: 'Fonte A', url: 'https://exemplo.com/a' }],
  ultimoErro: null, ultimoEstudoConcluidoEm: T2, estudoVistoEm: null,
  estudoVistoDecididoEm: null, estudando: false, atualizadoEm: T2, ...extra,
});

// --- puro ---
confere('estudo novo gera aviso pendente', avisoPendenteEstudo(estado())?.quando === T2);
confere('aviso traz tema/resumo/fontes', avisoPendenteEstudo(estado())?.tema.includes('afiliados') && avisoPendenteEstudo(estado())?.fontes.length === 1);
confere('visto igual ao concluido limpa', avisoPendenteEstudo(estado({ estudoVistoEm: T2 })) === null);
confere('estudo mais novo depois de visto avisa de novo',
  avisoPendenteEstudo(estado({ estudoVistoEm: T2, ultimoEstudoConcluidoEm: T3 }))?.quando === T3);
confere('sem resumo nao avisa', avisoPendenteEstudo(estado({ ultimoResumo: null })) === null);
confere('legado v217 (sem carimbo de conclusao) avisa pelo ultimoEstudoEm',
  avisoPendenteEstudo(estado({ ultimoEstudoConcluidoEm: null }))?.quando === T2);

// --- servidores falsos: Gemini + banco remoto ---
const mockGemini = http.createServer((req, res) => {
  let c = ''; req.on('data', x => c += x);
  req.on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Resposta normal de teste.' }] } }] })); });
});
await new Promise(r => mockGemini.listen(0, '127.0.0.1', r));
let remotaAtual = null;
const mockDb = http.createServer((req, res) => {
  let c = ''; req.on('data', x => c += x);
  req.on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ result: req.url.startsWith('/get/') ? JSON.stringify(remotaAtual) : 'OK' })); });
});
await new Promise(r => mockDb.listen(0, '127.0.0.1', r));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v218-'));
const espera = ms => new Promise(r => setTimeout(r, ms));
let portaSeq = 18718;
async function subir(memInicial, envExtra = {}) {
  const memFile = path.join(dir, 'mem-' + portaSeq + '.json');
  fs.writeFileSync(memFile, JSON.stringify(memInicial));
  const porta = portaSeq++;
  const filho = spawn('node', ['index.js'], {
    cwd: new URL('.', import.meta.url).pathname,
    env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste',
      GEMINI_API_BASE_URL: `http://127.0.0.1:${mockGemini.address().port}`,
      JARVES_MEMORY_FILE: memFile, ...envExtra },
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
const memCom = estudo => ({ facts: [], pending: [], logs: [], versaoMemoria: 1, estudoOcioso: estudo });

try {
  // --- servidor: pendente -> visto -> nao repete, nem reiniciando ---
  let s = await subir(memCom(estado()));
  confere('health v224 com aviso pendente', s.health?.versao === 'v224' && s.health?.estudoOcioso?.avisoPendente?.quando === T2, JSON.stringify(s.health?.estudoOcioso));
  let st = await s.get('/estudo');
  confere('GET /estudo expoe aviso (tema/quando/resumo/fontes)',
    st.estudo.avisoPendente?.tema.includes('afiliados') && st.estudo.avisoPendente?.resumo.includes('Aprendi') && st.estudo.avisoPendente?.fontes[0]?.url === 'https://exemplo.com/a');
  const pagina = await (await fetch(`http://127.0.0.1:${s.porta}/`)).text();
  confere('pagina tem aviso unico (abertura/volta/foco)',
    pagina.includes('avisarEstudoNovo') && pagina.includes('/estudo/visto') && pagina.includes('Enquanto tu tava fora, estudei sozinha'));
  const script = pagina.split('<script>')[1].split('</script>')[0];
  const scriptFile = path.join(dir, 'pagina.js'); fs.writeFileSync(scriptFile, script);
  confere('sintaxe do script da pagina', spawnSync('node', ['--check', scriptFile]).status === 0);
  let v = await s.post('/estudo/visto', { ateEm: T2 });
  confere('marcar visto limpa o aviso', v.ok && v.estudo.avisoPendente === null && v.estudo.estudoVistoEm === T2);
  v = await s.post('/estudo/visto', { ateEm: T2 });
  confere('marcar visto de novo e idempotente', v.ok && v.estudo.avisoPendente === null && v.estudo.estudoVistoEm === T2);
  st = await s.get('/estudo');
  confere('recarregar nao repete', st.estudo.avisoPendente === null);
  const memGravada = JSON.parse(fs.readFileSync(s.memFile, 'utf8'));
  await s.parar();
  s = await subir(memGravada);
  st = await s.get('/estudo');
  confere('reiniciar nao repete (visto persistiu)', st.estudo.avisoPendente === null && st.estudo.estudoVistoEm === T2);

  // --- estudo mais novo depois de visto + "o que voce estudou" marca visto ---
  const mem2 = JSON.parse(fs.readFileSync(s.memFile, 'utf8'));
  await s.parar();
  mem2.estudoOcioso = estado({ estudoVistoEm: T2, estudoVistoDecididoEm: T2,
    ultimoEstudoEm: T3, ultimoEstudoConcluidoEm: T3, atualizadoEm: T3,
    ultimoTema: 'videos curtos que vendem', ultimoResumo: 'Aprendi sobre videos curtos.', total: 2, feitosHoje: 2 });
  s = await subir(mem2);
  st = await s.get('/estudo');
  confere('estudo mais novo gera aviso novo', st.estudo.avisoPendente?.quando === T3 && st.estudo.avisoPendente?.tema.includes('videos'));
  const rEstudou = await s.chat('o que voce estudou?');
  confere('"o que voce estudou" relata com fontes', /videos curtos/.test(rEstudou.reply) && /exemplo\.com/.test(rEstudou.reply));
  st = await s.get('/estudo');
  confere('"o que voce estudou" marca visto', st.estudo.avisoPendente === null && st.estudo.estudoVistoEm === T3);
  await s.parar();

  // --- chat normal avisa UMA vez no fim da resposta ---
  s = await subir(memCom(estado()));
  const c1 = await s.chat('me conta uma novidade boa');
  confere('chat traz aviso uma vez no fim', /Resposta normal/.test(c1.reply) && /Enquanto tu tava fora, estudei sozinha: afiliados/.test(c1.reply) && c1.estudoAviso?.quando === T2, String(c1.reply).slice(0, 160));
  const c2 = await s.chat('me conta outra novidade boa');
  confere('segundo chat nao repete o aviso', !/estudei sozinha/.test(c2.reply) && !c2.estudoAviso);
  st = await s.get('/estudo');
  confere('aviso do chat marcou visto no servidor', st.estudo.avisoPendente === null);
  await s.parar();

  // --- merge do banco: copia antiga nao ressuscita aviso visto ---
  remotaAtual = memCom(estado({ atualizadoEm: T3 })); // banco velho: estudo T2 nao visto, mas atualizado depois
  s = await subir(memCom(estado({ estudoVistoEm: T2, estudoVistoDecididoEm: T2 })),
    { JARVES_DB_URL: `http://127.0.0.1:${mockDb.address().port}`, JARVES_DB_TOKEN: 'teste' });
  st = await s.get('/estudo');
  confere('merge: copia antiga nao ressuscita aviso ja visto', st.estudo.avisoPendente === null && st.estudo.estudoVistoEm === T2, JSON.stringify(st.estudo.avisoPendente));
  await s.parar();

  // --- merge do banco: copia antiga nao apaga aviso pendente mais novo ---
  remotaAtual = memCom(estado({ estudoVistoEm: T1, ultimoEstudoEm: T2, ultimoEstudoConcluidoEm: T2, atualizadoEm: T2 }));
  s = await subir(memCom(estado({ estudoVistoEm: T1, ultimoEstudoEm: T1, ultimoEstudoConcluidoEm: T1,
      ultimoTema: 'tema velho', ultimoResumo: 'Resumo velho ja visto.', atualizadoEm: T3 })),
    { JARVES_DB_URL: `http://127.0.0.1:${mockDb.address().port}`, JARVES_DB_TOKEN: 'teste' });
  st = await s.get('/estudo');
  confere('merge: pendente mais novo do banco sobrevive a copia local antiga',
    st.estudo.avisoPendente?.quando === T2 && st.estudo.avisoPendente?.tema.includes('afiliados'), JSON.stringify(st.estudo.avisoPendente));
  await s.parar();
} finally { mockGemini.close(); mockDb.close(); }

console.log(`teste-v218: ${total - falhas}/${total} ok`);
if (falhas) process.exit(1);
