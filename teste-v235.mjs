// v235: lembrete de verdade no aparelho (me lembra de X amanha as 7h,
// meus lembretes, cancela lembrete), abre o youtube local e erro de cota
// sem JSON cru. Extrai comandoAlarme da pagina SERVIDA e exercita.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { mensagemErroAmigavel } from './backend.js';

let falhas = 0, total = 0;
const confere = (n, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + n + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const espera = ms => new Promise(r => setTimeout(r, ms));
const raiz = new URL('.', import.meta.url).pathname;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v235-'));
const memFile = path.join(dir, 'mem.json');
fs.writeFileSync(memFile, JSON.stringify({ facts: [], pending: [], logs: [], versaoMemoria: 1 }));
const porta = 18735;
const filho = spawn('node', ['index.js'], { cwd: raiz,
  env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GROQ_API_KEY: '',
    GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', JARVES_MEMORY_FILE: memFile,
    JARVES_DB_URL: '', JARVES_DB_TOKEN: '' },
  stdio: ['ignore', 'pipe', 'pipe'] });
try {
  let health = null;
  for (let i = 0; i < 60; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`);
    if (h.ok) { health = await h.json(); break; } } catch {} await espera(200); }
  confere('health v235', health?.versao === 'v235', JSON.stringify(health?.versao));

  const pagina = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
  confere('pagina v235', pagina.includes("const VERSAO_JARVES='v235'"));
  confere('abre o youtube local', pagina.includes("t.includes('abre o '+k)"));
  const scripts = [...pagina.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const principal = scripts.sort((a, b) => b.length - a.length)[0] || '';
  const arqScript = path.join(dir, 'pagina.js');
  fs.writeFileSync(arqScript, principal);
  let scriptOk = true;
  try { execFileSync('node', ['--check', arqScript], { stdio: 'pipe' }); }
  catch (e) { scriptOk = false; console.log(String(e.stderr || e)); }
  confere('node --check no script da pagina servida', scriptOk, principal.length + ' chars');

  const ini = principal.indexOf('let alarmes=');
  const fim = principal.indexOf('function comandoLista');
  confere('comandoAlarme presente', ini >= 0 && fim > ini);
  const fabrica = new Function('localStorage', 'window',
    principal.slice(ini, fim) + '\nreturn {comandoAlarme, getAlarmes:()=>alarmes};');
  const store = {};
  const localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  const { comandoAlarme, getAlarmes } = fabrica(localStorage, {});
  const r = async v => comandoAlarme(v, v.toLowerCase());

  const r1 = await r('me lembra de postar o vídeo do Kwai amanhã às 7h');
  confere('lembrete amanha 7h marcado', String(r1).includes('Lembrete marcado') && String(r1).includes('postar o vídeo do Kwai') && String(r1).includes('amanhã às 07:00'), r1);
  confere('alarme guardado no aparelho', getAlarmes().length === 1 && getAlarmes()[0].label === 'postar o vídeo do Kwai' && getAlarmes()[0].at > Date.now());
  const amanha7 = new Date(); amanha7.setDate(amanha7.getDate() + 1); amanha7.setHours(7, 0, 0, 0);
  confere('data/hora certas (amanha 7h)', Math.abs(getAlarmes()[0].at - amanha7.getTime()) < 60000, new Date(getAlarmes()[0].at).toString());

  const r2 = await r('me lembra daqui a 10 minutos de tirar o bolo do forno');
  confere('lembrete daqui a 10 min', String(r2).includes('tirar o bolo do forno') && String(r2).includes('daqui a 10 minutos'), r2);
  confere('dois lembretes guardados', getAlarmes().length === 2);

  const r3 = await r('meus lembretes');
  confere('meus lembretes lista numerado', String(r3).includes('Teus lembretes') && String(r3).includes('1. ') && String(r3).includes('postar o vídeo do Kwai'), r3);

  const r4 = await r('me lembra de comprar pilha');
  confere('sem hora pergunta, nao finge', String(r4).includes('que horas') && getAlarmes().length === 2, r4);

  const r5 = await r('cancela lembrete 1');
  confere('cancela lembrete 1', String(r5).includes('Cancelei 1') && getAlarmes().length === 1, r5);
  const r6 = await r('cancela lembrete 9');
  confere('cancela numero que nao existe avisa', String(r6).includes('Não achei esse número'), r6);

  confere('lembra que continua memoria (null aqui)', (await r('lembra que eu gosto de café')) === null);
  confere('pergunta comum nao sequestra', (await r('qual a capital do brasil')) === null);

  const erroCota = mensagemErroAmigavel(new Error('{"error":{"code":429,"message":"You exceeded your current quota, please check your plan and billing details."}}'));
  confere('erro 429 vira portugues sem JSON', erroCota.includes('cota grátis do Gemini') && !erroCota.includes('{') && !erroCota.includes('429'), erroCota);
  confere('erro timeout amigavel', mensagemErroAmigavel(new Error('passou de 25s sem responder')).includes('Demorei demais'));
  confere('erro generico sem vazar', !mensagemErroAmigavel(new Error('segredo interno xyz')).includes('xyz'));
} finally { filho.kill(); }
console.log(`\n${total - falhas}/${total} ok`);
process.exit(falhas ? 1 : 0);
