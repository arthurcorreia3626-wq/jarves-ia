// v240: chat rola de verdade. Falha achada digitando na v237: conversa
// minimizada (#chat display:none) nao rola escondida e expandir abria no
// topo do historico; painel grande passava por baixo dos botoes.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

let falhas = 0, total = 0;
const confere = (n, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + n + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const raiz = new URL('.', import.meta.url).pathname;
const fonte = fs.readFileSync(path.join(raiz, 'index.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));

confere('versao v240', fonte.includes("const VERSAO_JARVES='v240'"));
confere('package 1.0.240', pkg.version === '1.0.240');
confere('mensagem nova abre telinha minimizada', fonte.includes("if(guardar!==false){const tl=document.getElementById('telinha');if(tl&&tl.classList.contains('min'))"));
confere('rola hora/quadro/60/350ms', fonte.includes('rolar();requestAnimationFrame(rolar);setTimeout(rolar,60);setTimeout(rolar,350)'));
confere('expandir rola pro fim', fonte.includes('v240 expandir rola pro fim'));
confere('painel grande com teto', fonte.includes('#telinha.grande{max-height:calc(100dvh - 170px)}'));
confere('voz resumo v237 intacta', fonte.includes('function resumoPraFalar'));
confere('robo unico v239 intacto', fonte.includes('roboUnico') || fonte.includes('UM robo so'));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v240-'));
const porta = 18740;
const filho = spawn('node', ['index.js'], { cwd: raiz,
  env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GROQ_API_KEY: '',
    JARVES_MEMORY_FILE: path.join(dir, 'mem.json'), JARVES_DB_URL: '', JARVES_DB_TOKEN: '' },
  stdio: ['ignore', 'pipe', 'pipe'] });
try {
  let health = null;
  for (let i = 0; i < 40 && !health; i++) {
    try { const r = await fetch('http://127.0.0.1:' + porta + '/health'); if (r.ok) health = await r.json(); } catch (e) {}
    if (!health) await new Promise(r => setTimeout(r, 500));
  }
  confere('health v240', !!health && health.versao === 'v240', health && health.versao);
  const pagina = await (await fetch('http://127.0.0.1:' + porta + '/')).text();
  confere('pagina tem abre conversa e rola', pagina.includes('v240 abre conversa e rola pro fim'));
  const scripts = [...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  let sintaxeOk = true;
  try { scripts.forEach(s => new Function(s)); } catch (e) { sintaxeOk = false; }
  confere('script da pagina sintaxe ok', sintaxeOk);
} finally { filho.kill('SIGKILL'); }

console.log(total - falhas + '/' + total + ' ok');
process.exit(falhas ? 1 : 0);
