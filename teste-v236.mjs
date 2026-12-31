// v236: pergunta pendente nao se perde. Gemini mock via
// GEMINI_API_BASE_URL (mecanismo que ja existia): modo 'cota' devolve 429
// de verdade pro SDK, modo 'ok' responde. Espera/tick encurtados por env
// so neste teste (JARVES_PERGUNTA_ESPERA_MS/JARVES_PERGUNTA_TICK_MS); em
// producao vale 2/5/10/20/40/60 min e tick de 60s. Sem Groq (sem chave),
// entao nao ha fallback que responda.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import http from 'node:http';

let falhas = 0, total = 0;
const confere = (n, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + n + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const espera = ms => new Promise(r => setTimeout(r, ms));
const raiz = new URL('.', import.meta.url).pathname;

let modo = 'cota'; let chamadas = 0;
const mock = http.createServer((req, res) => {
  let c = ''; req.on('data', d => c += d);
  req.on('end', () => {
    chamadas++;
    if (modo === 'cota') {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { code: 429, message: 'You exceeded your current quota, please check your plan and billing details.', status: 'RESOURCE_EXHAUSTED' } }));
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'RESPOSTA-V236 pronta, Senhor Chefe.' }] } }] }));
    }
  });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v236-'));
const memFile = path.join(dir, 'mem.json');
fs.writeFileSync(memFile, JSON.stringify({ facts: [], pending: [], logs: [], versaoMemoria: 1 }));
const porta = 18736;
const filho = spawn('node', ['index.js'], { cwd: raiz,
  env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GROQ_API_KEY: '',
    GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '',
    GEMINI_API_BASE_URL: `http://127.0.0.1:${mock.address().port}`,
    JARVES_PERGUNTA_ESPERA_MS: '400', JARVES_PERGUNTA_TICK_MS: '300',
    JARVES_MEMORY_FILE: memFile, JARVES_DB_URL: '', JARVES_DB_TOKEN: '' },
  stdio: ['ignore', 'pipe', 'pipe'] });
const chat = async text => {
  const r = await fetch(`http://127.0.0.1:${porta}/chat`, { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
  return { status: r.status, j: await r.json() };
};
const memoria = () => { try { return JSON.parse(fs.readFileSync(memFile, 'utf8')); } catch { return {}; } };
const esperaAte = async (fn, ms) => { const fim = Date.now() + ms;
  while (Date.now() < fim) { if (fn()) return true; await espera(250); } return fn(); };
try {
  let health = null;
  for (let i = 0; i < 60; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`);
    if (h.ok) { health = await h.json(); break; } } catch {} await espera(200); }
  confere('health v236', health?.versao === 'v236', JSON.stringify(health?.versao));
  confere('health perguntasPendentes zerado', health?.perguntasPendentes?.pendentes === 0
    && health?.perguntasPendentes?.max === 5 && health?.perguntasPendentes?.maxTentativas === 6,
    JSON.stringify(health?.perguntasPendentes));

  const pagina = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
  confere('pagina v236', pagina.includes("const VERSAO_JARVES='v236'"));
  confere('ajuda com pergunta pendente', pagina.includes('minhas perguntas pendentes')
    && pagina.includes('cancela pergunta pendente 1'));
  confere('ajuda antiga continua', pagina.includes('minhas tarefas') && pagina.includes('meus lembretes'));
  confere('pagina nao intercepta o comando', pagina.includes('pergunta pendente mora no servidor'));
  const scripts = [...pagina.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const principal = scripts.sort((a, b) => b.length - a.length)[0] || '';
  const arqScript = path.join(dir, 'pagina.js');
  fs.writeFileSync(arqScript, principal);
  let scriptOk = true;
  try { execFileSync('node', ['--check', arqScript], { stdio: 'pipe' }); }
  catch (e) { scriptOk = false; console.log(String(e.stderr || e)); }
  confere('node --check no script da pagina servida', scriptOk, principal.length + ' chars');

  const aud = await (await fetch(`http://127.0.0.1:${porta}/auditoria`)).json();
  confere('/auditoria v236', aud.versao === 'v236'
    && JSON.stringify(aud.checklist.feito).includes('pergunta pendente nao se perde (v236)'));

  // (2) cota 429: pergunta entra na fila e a mensagem diz que guardou
  const q1 = 'me explica com calma como funciona um motor de geladeira por dentro';
  const r1 = await chat(q1);
  confere('chat com cota da erro amigavel', r1.status === 500
    && String(r1.j.error).includes('cota grátis do Gemini')
    && !String(r1.j.error).includes('{') && !String(r1.j.error).includes('429'), r1.j.error);
  confere('mensagem diz que guardou e tenta sozinha', String(r1.j.error).includes('Guardei tua pergunta')
    && String(r1.j.error).includes('tento sozinha') && String(r1.j.error).includes('minhas perguntas pendentes'));
  confere('resposta traz a pendente', r1.j.perguntaPendente?.tentativas === 1
    && r1.j.perguntaPendente?.maxTentativas === 6 && !!r1.j.perguntaPendente?.proximaTentativaEm,
    JSON.stringify(r1.j.perguntaPendente));
  confere('guardada no documento de memoria', (memoria().perguntasPendentes || [])
    .some(p => p.pergunta === q1 && p.tentativas >= 1));
  const chamadasAposChat = chamadas;

  const lista1 = await chat('minhas perguntas pendentes');
  confere('listar pendentes com tentativas e proxima', String(lista1.j.reply).includes('1) ' + q1)
    && /tentativas: \d+\/6/.test(String(lista1.j.reply))
    && String(lista1.j.reply).includes('próxima tentativa:'), lista1.j.reply);

  // (3) provedor volta: retentativa automatica entrega, uma vez so
  modo = 'ok';
  const entregou = await esperaAte(() => (memoria().results || [])
    .some(x => String(x.item).includes('Pergunta que ficou pendente') && String(x.result).includes('RESPOSTA-V236')), 15000);
  confere('retentativa automatica respondeu quando o provedor voltou', entregou,
    'chamadas mock ' + chamadasAposChat + ' -> ' + chamadas);
  confere('fila esvaziou apos responder', (memoria().perguntasPendentes || []).length === 0);
  const oi1 = await chat('oi');
  confere('resultado entregue no chat uma vez', String(oi1.j.reply).includes('RESPOSTA-V236')
    && String(oi1.j.reply).includes('Enquanto tu tava fora'), oi1.j.reply);
  const oi2 = await chat('oi');
  confere('nao reanuncia na proxima conversa', !String(oi2.j.reply).includes('RESPOSTA-V236'), oi2.j.reply);
  const res1 = await (await fetch(`http://127.0.0.1:${porta}/results`)).json();
  confere('/results sem nao-visto e um resultado so', res1.naoVistos === 0
    && res1.results.filter(x => String(x.result).includes('RESPOSTA-V236')).length === 1,
    'naoVistos=' + res1.naoVistos);

  // (4) cancelar funciona e cancelada nao volta
  modo = 'cota';
  const q2 = 'conta uma historia curta sobre um pescador e um farol';
  const r2 = await chat(q2);
  confere('segunda pergunta guardada na cota', String(r2.j.error).includes('Guardei tua pergunta'));
  const canc = await chat('cancela pergunta pendente 1');
  confere('cancela pergunta pendente 1', String(canc.j.reply).includes('Cancelei 1')
    && String(canc.j.reply).includes('pescador'), canc.j.reply);
  confere('lapide gravada na memoria', (memoria().perguntasCanceladas || []).length >= 1
    && (memoria().perguntasPendentes || []).length === 0);
  modo = 'ok';
  await espera(2500);
  confere('cancelada nao responde nem volta', !(memoria().results || [])
      .some(x => String(x.item).includes('pescador'))
    && (memoria().perguntasPendentes || []).length === 0);
  const lista2 = await chat('minhas perguntas pendentes');
  confere('lista vazia depois do cancelamento', String(lista2.j.reply).includes('Nenhuma pergunta pendente'),
    lista2.j.reply);

  // (5) teto da fila + esgotamento com aviso honesto rotulado
  modo = 'cota';
  const qs = ['uma bicicleta', 'um relogio de parede', 'uma maquina de costura',
    'um ventilador de teto', 'uma panela de pressao']
    .map(x => 'me explica com calma como funciona ' + x + ' por dentro');
  let guardadas = 0;
  for (const q of qs) { const r = await chat(q);
    if (String(r.j.error).includes('Guardei tua pergunta')) guardadas++; }
  confere('cinco pendentes guardadas (teto)', guardadas === 5, guardadas + '/5');
  const r6 = await chat('me explica com calma como funciona um chuveiro eletrico por dentro');
  confere('sexta nao guarda e avisa honesto', String(r6.j.error).includes('Não guardei essa pergunta')
    && !String(r6.j.error).includes('Guardei tua pergunta') && !r6.j.perguntaPendente, r6.j.error);
  const esgotou = await esperaAte(() => (memoria().results || [])
    .filter(x => x.erro && String(x.result).includes('Tentei 6 vezes')).length >= 5, 60000);
  confere('esgotou as 6 tentativas com aviso honesto de falha', esgotou,
    'avisos=' + (memoria().results || []).filter(x => x.erro).length);
  confere('fila vazia apos esgotar', (memoria().perguntasPendentes || []).length === 0);
  const lista3 = await chat('minhas perguntas pendentes');
  confere('lista vazia no fim', String(lista3.j.reply).includes('Nenhuma pergunta pendente'));
} finally { filho.kill(); mock.close(); }
console.log(`\n${total - falhas}/${total} ok`);
process.exit(falhas ? 1 : 0);
