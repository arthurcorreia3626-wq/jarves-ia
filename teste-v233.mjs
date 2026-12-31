// v233: agendar trabalho do jeito que ele fala (relativo, depois de
// amanha, dia da semana), limite 1 minuto a 7 dias, sem sequestrar frase
// sem verbo de trabalho. Extrai calcularQuandoAgendamento da pagina
// SERVIDA de verdade e exercita a fila real do servidor local.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';

let falhas = 0, total = 0;
const confere = (n, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + n + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const espera = ms => new Promise(r => setTimeout(r, ms));
const raiz = new URL('.', import.meta.url).pathname;

// Gemini mock: tarefa da fila responde frase curta, sem rede de verdade
const mock = http.createServer((req, res) => {
  let c = ''; req.on('data', d => c += d);
  req.on('end', () => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Frase curta de teste v233 pronta, Senhor Chefe.' }] } }] }));
  });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v233-'));
const memFile = path.join(dir, 'mem.json');
fs.writeFileSync(memFile, JSON.stringify({ facts: [], pending: [], logs: [], versaoMemoria: 1 }));
const porta = 18733;
const filho = spawn('node', ['index.js'], { cwd: raiz,
  env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GROQ_API_KEY: '',
    GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '',
    GEMINI_API_BASE_URL: `http://127.0.0.1:${mock.address().port}`,
    JARVES_MEMORY_FILE: memFile, JARVES_DB_URL: '', JARVES_DB_TOKEN: '' },
  stdio: ['ignore', 'pipe', 'pipe'] });
try {
  let health = null;
  for (let i = 0; i < 60; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`);
    if (h.ok) { health = await h.json(); break; } } catch {} await espera(200); }
  confere('health v233', health?.versao === 'v233', JSON.stringify(health?.versao));

  const pagina = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
  confere('pagina v233', pagina.includes("const VERSAO_JARVES='v233'"));
  confere('ajuda com exemplo relativo novo', pagina.includes('daqui a 10 minutos trabalha nisso'));
  confere('ajuda com depois de amanha e dia da semana', pagina.includes('depois de amanhã às 7h') && pagina.includes('segunda-feira às 7h trabalha nisso'));
  confere('ajuda antiga continua', pagina.includes('agenda trabalho amanhã às 7h') && pagina.includes('trabalha nisso hoje às 21h30'));

  // script principal da pagina servida: sintaxe + funcao pura extraida dele
  const scripts = [...pagina.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const principal = scripts.sort((a, b) => b.length - a.length)[0] || '';
  const arqScript = path.join(dir, 'pagina.js');
  fs.writeFileSync(arqScript, principal);
  let scriptOk = true;
  try { execFileSync('node', ['--check', arqScript], { stdio: 'pipe' }); } catch (e) { scriptOk = false; console.log(String(e.stderr || e)); }
  confere('node --check no script da pagina servida', scriptOk, principal.length + ' chars');

  const ini = principal.indexOf('function calcularQuandoAgendamento');
  const fim = principal.indexOf('async function comandoAgendarTrabalho');
  confere('funcao pura presente na pagina', ini >= 0 && fim > ini);
  const calc = new Function(principal.slice(ini, fim) + '\nreturn calcularQuandoAgendamento;')();

  // quarta-feira 2026-12-30 20:00 em America/Sao_Paulo
  const AGORA = Date.parse('2026-12-30T20:00:00-03:00');
  const dif = r => r && r.quando ? (Date.parse(r.quando) - AGORA) / 1000 : null;

  let r = calc('daqui a 1 minuto trabalha nisso: escreve um anúncio', AGORA);
  confere('daqui a 1 minuto', dif(r) === 60 && r.item === 'escreve um anúncio', JSON.stringify(r));
  r = calc('trabalha nisso daqui a 10 minutos: escreve um anúncio', AGORA);
  confere('trabalha nisso daqui a 10 minutos', dif(r) === 600, JSON.stringify(r));
  r = calc('agenda trabalho daqui a 2 horas: escreve um anúncio', AGORA);
  confere('agenda trabalho daqui a 2 horas', dif(r) === 7200, JSON.stringify(r));
  r = calc('daqui a meia hora trabalha nisso: escreve um anúncio', AGORA);
  confere('daqui a meia hora', dif(r) === 1800, JSON.stringify(r));
  r = calc('agenda trabalho daqui a uma hora: escreve um anúncio', AGORA);
  confere('daqui a uma hora (extenso)', dif(r) === 3600, JSON.stringify(r));
  r = calc('daqui a dez minutos trabalha nisso: escreve um anúncio', AGORA);
  confere('daqui a dez minutos (extenso)', dif(r) === 600, JSON.stringify(r));

  r = calc('depois de amanhã às 7h trabalha nisso: escreve 3 ideias', AGORA);
  confere('depois de amanha 7h', r?.quando === '2027-01-01T07:00:00-03:00', JSON.stringify(r));
  r = calc('agenda trabalho depois de amanhã às 7h: escreve 3 ideias', AGORA);
  confere('agenda depois de amanha 7h', r?.quando === '2027-01-01T07:00:00-03:00', JSON.stringify(r));

  r = calc('segunda-feira às 7h trabalha nisso: escreve 3 ideias', AGORA);
  confere('segunda-feira futura (04/01)', r?.quando === '2027-01-04T07:00:00-03:00', JSON.stringify(r));
  r = calc('agenda trabalho sexta às 18h: escreve 3 ideias', AGORA);
  confere('agenda sexta 18h (01/01)', r?.quando === '2027-01-01T18:00:00-03:00', JSON.stringify(r));
  r = calc('quarta-feira às 7h trabalha nisso: escreve 3 ideias', AGORA);
  confere('hoje (quarta) hora passada vai pra semana que vem', r?.quando === '2027-01-06T07:00:00-03:00' && /semana que vem/.test(r?.aviso || ''), JSON.stringify(r));
  r = calc('quarta às 21h trabalha nisso: escreve 3 ideias', AGORA);
  confere('hoje (quarta) hora futura fica hoje', r?.quando === '2026-12-30T21:00:00-03:00' && !r?.aviso, JSON.stringify(r));

  r = calc('daqui a 10 dias trabalha nisso: escreve um anúncio', AGORA);
  confere('limite >7 dias recusado', !!r?.erro && /7 dias/.test(r.erro) && !r.quando, JSON.stringify(r));
  r = calc('daqui a 7 dias trabalha nisso: escreve um anúncio', AGORA);
  confere('7 dias exatos aceito', dif(r) === 7 * 24 * 3600, JSON.stringify(r));
  r = calc('daqui a 30 segundos trabalha nisso: escreve um anúncio', AGORA);
  confere('menos de 1 minuto recusado', !!r?.erro && !r.quando, JSON.stringify(r));

  confere('sem verbo nao agenda (eu volto)', calc('daqui a 10 minutos eu volto', AGORA) === null);
  confere('sem verbo nao agenda (dia da semana)', calc('segunda-feira às 7h eu acordo', AGORA) === null);
  confere('sem verbo nao agenda (hoje)', calc('hoje às 7h eu acordo', AGORA) === null);
  confere('pergunta nao agenda', calc('quanto custa daqui a 10 minutos?', AGORA) === null);

  r = calc('agenda trabalho amanhã às 7h: escreve 3 ideias de post pra loja', AGORA);
  confere('formato antigo amanha igual', r?.quando === '2026-12-31T07:00:00-03:00' && r.item.startsWith('escreve 3 ideias'), JSON.stringify(r));
  r = calc('trabalha nisso hoje às 21h30: pesquisa fone bluetooth barato', AGORA);
  confere('formato antigo hoje 21h30 igual', r?.quando === '2026-12-30T21:30:00-03:00', JSON.stringify(r));
  r = calc('hoje às 7h trabalha nisso: escreve 3 ideias', AGORA);
  confere('antigo hoje hora passada vai pra amanha com aviso', r?.quando === '2026-12-31T07:00:00-03:00' && /amanhã/.test(r?.aviso || ''), JSON.stringify(r));

  r = calc('daqui a 10 minutos trabalha nisso: em etapas: escreve a legenda; escreve as hashtags', AGORA);
  const etapas = r?.item?.replace(/^(?:trabalha|trabalho|faz)?\s*(?:em|por)\s+etapas?\s*:?\s*/i, '').split(';').map(x => x.trim()).filter(x => x.length >= 3) || [];
  confere('relativo em etapas alimenta o fluxo de etapas', dif(r) === 600 && etapas.length === 2, JSON.stringify(r));

  r = calc('agenda trabalho amanhã às 25h: escreve 3 ideias', AGORA);
  confere('hora invalida recusada', !!r?.erro && !r.quando, JSON.stringify(r));
  r = calc('agenda trabalho amanhã às 7h:', AGORA);
  confere('sem item nao agenda', !!r?.erro && !r.quando, JSON.stringify(r));

  const aud = await (await fetch(`http://127.0.0.1:${porta}/auditoria`)).json();
  confere('/auditoria v233', aud.versao === 'v233' && JSON.stringify(aud.checklist.feito).includes('v233'));

  // fila real: agenda pra ~70s, nao executa antes, executa depois
  const item = 'escreve uma frase curta de teste v233';
  const quando = new Date(Date.now() + 70000).toISOString();
  const post = await fetch(`http://127.0.0.1:${porta}/task`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item, quando }) });
  confere('POST /task agendado aceito', post.ok, 'quando=' + quando);
  const tarefas1 = await (await fetch(`http://127.0.0.1:${porta}/tasks`)).json();
  confere('tarefa na fila com quando futuro', (tarefas1.tasks || []).some(t => t.item === item && Date.parse(t.quando) > Date.now()));
  await espera(20000);
  const resAntes = await (await fetch(`http://127.0.0.1:${porta}/results`)).json();
  confere('nao executou antes da hora (20s)', !(resAntes.results || []).some(x => x.item === item));
  let executou = null;
  for (let i = 0; i < 36 && !executou; i++) {
    await espera(5000);
    const res = await (await fetch(`http://127.0.0.1:${porta}/results`)).json();
    executou = (res.results || []).find(x => x.item === item) || null;
  }
  confere('executou depois da hora e resultado em /results', !!executou && /Frase curta de teste v233/.test(executou.result || ''), executou ? String(executou.at) : 'sem resultado');
} finally { filho.kill(); mock.close(); }
console.log(total - falhas + '/' + total + ' ok');
process.exit(falhas ? 1 : 0);
