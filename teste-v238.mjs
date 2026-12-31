// v238: robo vivo interagindo enquanto fala.
// Extrai o bloco do robo da pagina e executa com DOM falso: estados,
// estimativa de fala, nivel silabico e RMS do analisador (boca sincronizada).
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

let falhas = 0, total = 0;
const confere = (n, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + n + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const raiz = new URL('.', import.meta.url).pathname;
const fonte = fs.readFileSync(path.join(raiz, 'index.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));

confere('versao v238 no servidor', fonte.includes("const VERSAO_JARVES='v238'"));
confere('package 1.0.238', pkg.version === '1.0.238');
confere('svg roboVivo na pagina', fonte.includes('id="roboVivo"') && fonte.includes('id="rvBoca"'));
for (const estado of ['ouvindo', 'pensando', 'falando', 'acenando'])
  confere('css estado ' + estado, fonte.includes('body[data-robo="' + estado + '"]'));
confere('estadoAudio dirige robo', fonte.includes('roboDefinirEstado(modo)'));
confere('tocarBlob liga analisador', fonte.includes('roboLigarAudio(audio)'));
confere('voz aparelho pulso fronteira', fonte.includes('u.onboundary=function(){roboPulsoBoca()}'));
confere('economica/reduced-motion', fonte.includes('economica?100:33') && fonte.includes('prefers-reduced-motion'));

const ini = fonte.indexOf('// v238: robo vivo — boca');
const fim = fonte.indexOf('\nfunction falarAparelho', ini);
confere('bloco robo achado', ini > 0 && fim > ini);
const bloco = fonte.slice(ini, fim);
const elFalso = { dataset: {}, style: { props: {}, setProperty(k, v) { this.props[k] = v; } }, addEventListener() {} };
const documentFalso = { body: { dataset: {} }, hidden: false, getElementById: () => elFalso, addEventListener() {} };
const api = new Function('document', 'window', 'requestAnimationFrame',
  bloco + '\nreturn {roboDefinirEstado,roboFalarTexto,roboEstimativaMs,roboNivelAudio,roboPulsoBoca,' +
  'setAnalisador:function(a,d){roboAnalisador=a;roboDadosAudio=d},estado:function(){return roboVivoEstado}};'
)(documentFalso, {}, () => 1);

api.roboDefinirEstado('ouvindo');
confere('estado ouvindo no body/robo', documentFalso.body.dataset.robo === 'ouvindo' && elFalso.dataset.estado === 'ouvindo');
api.roboDefinirEstado('pensando');
confere('estado pensando', api.estado() === 'pensando');
api.roboDefinirEstado('qualquer');
confere('estado invalido vira pronta', api.estado() === 'pronta');
confere('boca fechada em pronta', api.roboNivelAudio(Date.now()) === 0);
confere('estimativa curta min 900ms', api.roboEstimativaMs('oi') === 900);
confere('estimativa longa teto 30s', api.roboEstimativaMs('x'.repeat(2000)) === 30000);
api.roboFalarTexto('Às suas ordens, Senhor Chefe. Estou interagindo enquanto falo com você agora.');
confere('falarTexto entra falando', api.estado() === 'falando');
const niveis = [0, 90, 180, 270, 360, 540].map(d => api.roboNivelAudio(Date.now() + d));
confere('boca silabica varia falando', Math.max(...niveis) > 0.3 && new Set(niveis.map(n => n.toFixed(2))).size > 2, niveis.map(n => n.toFixed(2)).join(','));
// analisador real: RMS de onda forte abre a boca, silencio fecha
const forte = new Uint8Array(256).map((_, i) => 128 + Math.round(90 * Math.sin(i / 4)));
api.setAnalisador({ getByteTimeDomainData: a => a.set(forte) }, new Uint8Array(256));
confere('boca abre com amplitude real', api.roboNivelAudio(Date.now()) > 0.8, api.roboNivelAudio(Date.now()).toFixed(2));
const silencio = new Uint8Array(256).fill(128);
api.setAnalisador({ getByteTimeDomainData: a => a.set(silencio) }, new Uint8Array(256));
confere('boca fecha no silencio', api.roboNivelAudio(Date.now()) === 0);
api.setAnalisador(null, null);
api.roboDefinirEstado('pronta');
api.roboPulsoBoca();
confere('pulso fronteira abre boca', api.roboNivelAudio(Date.now()) === 0.9);

// servidor de verdade
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v238-'));
const porta = 18738;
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
  confere('health v238', !!health && health.versao === 'v238', health && health.versao);
  const pagina = await (await fetch('http://127.0.0.1:' + porta + '/')).text();
  confere('pagina servida tem robo vivo', pagina.includes('id="roboVivo"') && pagina.includes('function roboLigarAudio'));
  confere('pagina servida estados robo', pagina.includes('data-robo="falando"') && pagina.includes('data-robo="ouvindo"'));
  // sintaxe do script da pagina servida
  const script = pagina.slice(pagina.indexOf('<script>') + 8, pagina.lastIndexOf('</script>'));
  let sintaxeOk = true; try { new Function(script); } catch (e) { sintaxeOk = false; console.log(e.message); }
  confere('sintaxe script pagina', sintaxeOk, script.length + ' chars');
} finally { filho.kill('SIGKILL'); }

console.log(total - falhas + '/' + total + ' ok');
process.exit(falhas ? 1 : 0);
