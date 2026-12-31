// v234: conta falada na pagina (vezes/mais/menos/dividido por/por cento,
// numero por extenso). Extrai comandoCalcula da pagina SERVIDA e exercita.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

let falhas = 0, total = 0;
const confere = (n, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + n + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const espera = ms => new Promise(r => setTimeout(r, ms));
const raiz = new URL('.', import.meta.url).pathname;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v234-'));
const memFile = path.join(dir, 'mem.json');
fs.writeFileSync(memFile, JSON.stringify({ facts: [], pending: [], logs: [], versaoMemoria: 1 }));
const porta = 18734;
const filho = spawn('node', ['index.js'], { cwd: raiz,
  env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GROQ_API_KEY: '',
    GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', JARVES_MEMORY_FILE: memFile,
    JARVES_DB_URL: '', JARVES_DB_TOKEN: '' },
  stdio: ['ignore', 'pipe', 'pipe'] });
try {
  let health = null;
  for (let i = 0; i < 60; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`);
    if (h.ok) { health = await h.json(); break; } } catch {} await espera(200); }
  confere('health v234', health?.versao === 'v234', JSON.stringify(health?.versao));

  const pagina = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
  confere('pagina v234', pagina.includes("const VERSAO_JARVES='v234'"));
  const scripts = [...pagina.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const principal = scripts.sort((a, b) => b.length - a.length)[0] || '';
  const arqScript = path.join(dir, 'pagina.js');
  fs.writeFileSync(arqScript, principal);
  let scriptOk = true;
  try { execFileSync('node', ['--check', arqScript], { stdio: 'pipe' }); }
  catch (e) { scriptOk = false; console.log(String(e.stderr || e)); }
  confere('node --check no script da pagina servida', scriptOk, principal.length + ' chars');

  const ini = principal.indexOf('function comandoCalcula');
  const fim = principal.indexOf('function comandoNota');
  confere('comandoCalcula presente', ini >= 0 && fim > ini);
  const calc = new Function(principal.slice(ini, fim) + '\nreturn comandoCalcula;')();
  const r = v => calc(v, v.toLowerCase());

  confere('17 vezes 6 = 102 (bug da v232)', String(r('quanto é 17 vezes 6?')).includes('= 102'), r('quanto é 17 vezes 6?'));
  confere('dezessete vezes seis', String(r('quanto é dezessete vezes seis')).includes('= 102'), r('quanto é dezessete vezes seis'));
  confere('vinte e cinco mais 5', String(r('quanto é vinte e cinco mais 5')).includes('= 30'), r('quanto é vinte e cinco mais 5'));
  confere('100 menos 37', String(r('calcula 100 menos 37')).includes('= 63'), r('calcula 100 menos 37'));
  confere('90 dividido por 4', String(r('quanto dá 90 dividido por 4')).includes('= 22,5'), r('quanto dá 90 dividido por 4'));
  confere('20 por cento de 150', String(r('quanto é 20 por cento de 150')).includes('= 30'), r('quanto é 20 por cento de 150'));
  confere('simbolo antigo 12 x 8', String(r('quanto é 12 x 8')).includes('= 96'), r('quanto é 12 x 8'));
  confere('% antigo', String(r('calcula 20% de 150')).includes('= 30'), r('calcula 20% de 150'));
  confere('troco antigo', String(r('troco de 50 paguei 37')).includes('troco R$ 13'), r('troco de 50 paguei 37'));
  confere('sem prefixo nao sequestra', r('me conta uma historia') === null);
  confere('conta invalida avisa', String(r('quanto é banana vezes nada')).includes('Não entendi'), r('quanto é banana vezes nada'));
} finally { filho.kill(); }
console.log(`\n${total - falhas}/${total} ok`);
process.exit(falhas ? 1 : 0);
