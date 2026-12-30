// v226: Prompt Master etapas 1+3 — modos de qualidade grafica reais
// (Economica/Equilibrada/Alta) no chat da pagina, guardados no aparelho,
// controlando particulas/FPS/resolucao/sombras/blur; servidor honesto;
// auditoria atualizada. Inclui a v225 (vigilancia sem estourar o tempo).
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

let falhas = 0, total = 0;
const confere = (nome, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const espera = ms => new Promise(r => setTimeout(r, ms));

const mockGemini = http.createServer((req, res) => {
  let corpo = ''; req.on('data', c => corpo += c);
  req.on('end', () => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Resposta do modelo (mock).' }] } }] }));
  });
});
await new Promise(r => mockGemini.listen(0, '127.0.0.1', r));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v226-'));
const memFile = path.join(dir, 'mem.json');
fs.writeFileSync(memFile, JSON.stringify({ facts: [], pending: [], logs: [], versaoMemoria: 1 }));
const porta = 18726;
const filho = spawn('node', ['index.js'], {
  cwd: new URL('.', import.meta.url).pathname,
  env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GROQ_API_KEY: '',
    GEMINI_API_BASE_URL: `http://127.0.0.1:${mockGemini.address().port}`,
    JARVES_MEMORY_FILE: memFile, JARVES_DB_URL: '', JARVES_DB_TOKEN: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
const chat = async text => (await fetch(`http://127.0.0.1:${porta}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) })).json();

try {
  let health = null;
  for (let i = 0; i < 60; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`); if (h.ok) { health = await h.json(); break; } } catch {} await espera(200); }
  confere('health v226', health?.versao === 'v226', JSON.stringify(health?.versao));
  confere('criador no health', /Arthur Correia Pereira/.test(health?.criador || ''));

  const pagina = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
  const script = pagina.split('<script>')[1].split('</script>')[0];
  const scriptFile = path.join(dir, 'pagina.js');
  fs.writeFileSync(scriptFile, script);
  confere('sintaxe do script da pagina', spawnSync('node', ['--check', scriptFile]).status === 0);
  confere('pagina na mesma versao do servidor', pagina.includes("const VERSAO_JARVES='v226'"));

  // fiacao real no canvas/CSS
  confere('particulas do palco pelo modo', pagina.includes('i<jarvesQualidade.particulas;i++') && !pagina.includes('i<42;i++'));
  confere('particulas do projetor pelo modo', pagina.includes('i<jarvesQualidade.particulasProjetor;i++'));
  confere('FPS pelo modo', pagina.includes('interagindo?jarvesQualidade.msToque:jarvesQualidade.msParado'));
  confere('resolucao do canvas pelo modo', pagina.includes('Math.min(jarvesQualidade.resolucao,window.devicePixelRatio||1)') && pagina.includes('ctx.setTransform(escQ,0,0,escQ,0,0)'));
  confere('sombra do canvas pelo modo', (pagina.match(/shadowBlur=\d+\*jarvesQualidade\.fatorSombra/g) || []).length >= 9);
  confere('CSS economica sem blur/sombra e alta reforcada',
    pagina.includes('body[data-qualidade="economica"] header{backdrop-filter:none') &&
    pagina.includes('body[data-qualidade="alta"] header{backdrop-filter:blur(8px)'));
  confere('atalho e dispatch do comando', pagina.includes('data-cmd="qualidade"') && pagina.includes('comandoQualidade(v,t0)'));
  confere('persistencia no aparelho', pagina.includes("localStorage.setItem('jarves-qualidade',modo)") && pagina.includes("localStorage.getItem('jarves-qualidade')"));

  // executa o bloco de qualidade de verdade (vm com stubs de aparelho)
  const ini = script.indexOf('var JARVES_QUALIDADES=');
  const fim = script.indexOf("try{if(document.body)document.body.dataset.qualidade=jarvesQualidadeModo}catch(e){}", ini);
  confere('bloco de qualidade encontrado na pagina', ini > 0 && fim > ini);
  const bloco = script.slice(ini, fim) + "try{if(document.body)document.body.dataset.qualidade=jarvesQualidadeModo}catch(e){}";
  const guardado = {};
  let resizeChamado = 0;
  const ctx = {
    localStorage: { getItem: k => guardado[k] ?? null, setItem: (k, v) => { guardado[k] = v; } },
    document: { body: { dataset: {} } },
    window: { __jarvesHoloResize: () => { resizeChamado++; } },
    console,
  };
  vm.createContext(ctx);
  vm.runInContext(bloco, ctx);
  confere('padrao equilibrada', ctx.jarvesQualidadeModo === 'equilibrada' && ctx.jarvesQualidade.particulas === 42 && ctx.jarvesQualidade.msParado === 50);
  const rEco = ctx.comandoQualidade('qualidade economica', 'qualidade economica');
  confere('comando economica aplica e guarda', /Econômica ligada/.test(rEco) && ctx.jarvesQualidadeModo === 'economica' &&
    ctx.jarvesQualidade.particulas === 10 && ctx.jarvesQualidade.msParado === 100 && ctx.jarvesQualidade.fatorSombra === 0 &&
    guardado['jarves-qualidade'] === 'economica' && ctx.document.body.dataset.qualidade === 'economica' && resizeChamado >= 1);
  const rAlta = ctx.comandoQualidade('qualidade alta', 'qualidade alta');
  confere('comando alta aplica', /Alta ligada/.test(rAlta) && ctx.jarvesQualidade.particulas === 80 && ctx.jarvesQualidade.resolucao === 1.5 && guardado['jarves-qualidade'] === 'alta');
  const rStatus = ctx.comandoQualidade('qualidade', 'qualidade');
  confere('qualidade sozinha mostra atual e opcoes', /atual: Alta/.test(rStatus) && /qualidade economica/.test(rStatus));
  confere('frase comum nao e sequestrada', ctx.comandoQualidade('qualidade do fone bluetooth', 'qualidade do fone bluetooth') === null &&
    ctx.comandoQualidade('qual a qualidade dessa moto', 'qual a qualidade dessa moto') === null);
  const rEq = ctx.comandoQualidade('qualidade equilibrada', 'qualidade equilibrada');
  confere('volta pra equilibrada (padrao de antes)', /Equilibrada ligada/.test(rEq) && ctx.jarvesQualidade.particulas === 42 && ctx.jarvesQualidade.msToque === 16);

  // servidor: honesto no comando, criador certo, nao sequestra frase comum
  const sEco = await chat('qualidade economica');
  confere('servidor responde comando com honestidade', /na página da Jarves o comando aplica na hora/i.test(sEco.reply || '') && /não mudo o gráfico/i.test(sEco.reply || ''), String(sEco.reply || '').slice(0, 160));
  const sCriador = await chat('quem te criou');
  confere('quem te criou', /Arthur Correia Pereira, o Senhor Chefe/.test(sCriador.reply || ''));
  const sComum = await chat('qualidade do fone bluetooth e boa?');
  confere('servidor nao sequestra qualidade comum', !/Qualidade gráfica, Senhor Chefe/.test(sComum.reply || ''), String(sComum.reply || '').slice(0, 120));

  const aud = await (await fetch(`http://127.0.0.1:${porta}/auditoria`)).json();
  confere('/auditoria v226 etapas 1+3 APK v176', aud.versao === 'v226' && /etapas 1\+3/.test(aud.etapa) && aud.inventario.apkReal === 'v176' && !!aud.qualidadeGrafica);
} finally { filho.kill('SIGKILL'); mockGemini.close(); }

console.log(`teste-v226: ${total - falhas}/${total}`);
process.exit(falhas ? 1 : 0);
