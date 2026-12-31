// v239: UM robo so — o da foto mexendo no computador.
// Correcao dele 31/12: a v238 pos um robo SVG sobre a foto (tres robos
// numa imagem, bugando). Agora: sem robo extra, a foto interage com
// pulso sincronizado a voz (analyser/pulso/silabico preservados).
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

let falhas = 0, total = 0;
const confere = (n, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + n + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const raiz = new URL('.', import.meta.url).pathname;
const fonte = fs.readFileSync(path.join(raiz, 'index.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));

confere('versao v239 no servidor', fonte.includes("const VERSAO_JARVES='v239'"));
confere('package 1.0.239', pkg.version === '1.0.239');
confere('sem robo SVG extra', !fonte.includes('id="roboVivo"') && !fonte.includes('rvBraco') && !fonte.includes('id="rvBoca"'));
confere('uma foto roboUnico no computador', (fonte.match(/id="roboUnico"/g) || []).length === 1 && fonte.includes('/holo/bonequinho.webp'));
confere('ondas de voz sem robo novo', fonte.includes('id="roboOndas"'));
for (const estado of ['ouvindo', 'pensando', 'falando', 'acenando', 'pronta'])
  confere('css estado ' + estado, fonte.includes('body[data-robo="' + estado + '"] #roboUnico'));
confere('estadoAudio dirige robo', fonte.includes('roboDefinirEstado(modo)'));
confere('tocarBlob liga analisador', fonte.includes('roboLigarAudio(audio)'));
confere('voz aparelho pulso fronteira', fonte.includes('u.onboundary=function(){roboPulsoBoca()}'));
confere('nao monta robo sozinha ao abrir', !fonte.includes("if(holoLigado&&!holoMontagem&&!holoCena)montarNoPalco") && fonte.includes('fundo vazio tipo Jarvis — nada montado sozinho'));
confere('fundo vazio sem mesa/projetor', fonte.includes('#labFundo:before,#labFundo:after{display:none}'));
confere('botoes 3D so com objeto', fonte.includes('body[data-palco="objeto"] #holoBotoes{display:flex}'));
confere('montar objeto preservado', fonte.includes('function montarNoPalco(nome)') && fonte.includes('desenharCriacao(ctx,cx,cy,esc,t,montado)'));
confere('economica/reduced-motion', fonte.includes('economica?100:33') && fonte.includes('prefers-reduced-motion'));

const ini = fonte.indexOf('// v239: um robo so');
const fim = fonte.indexOf('\nfunction falarAparelho', ini);
confere('bloco robo achado', ini > 0 && fim > ini);
const bloco = fonte.slice(ini, fim);
const elFalso = { dataset: {}, style: { props: {}, setProperty(k, v) { this.props[k] = v; } }, addEventListener() {} };
const bodyFalso = { dataset: {}, style: { props: {}, setProperty(k, v) { this.props[k] = v; } } };
const documentFalso = { body: bodyFalso, hidden: false, getElementById: () => elFalso, addEventListener() {} };
const api = new Function('document', 'window', 'requestAnimationFrame',
  bloco + '\nreturn {roboDefinirEstado,roboFalarTexto,roboEstimativaMs,roboNivelAudio,roboPulsoBoca,' +
  'setAnalisador:function(a,d){roboAnalisador=a;roboDadosAudio=d},estado:function(){return roboVivoEstado}};'
)(documentFalso, {}, () => 1);

api.roboDefinirEstado('ouvindo');
confere('estado ouvindo no body/robo', bodyFalso.dataset.robo === 'ouvindo' && elFalso.dataset.estado === 'ouvindo');
api.roboDefinirEstado('qualquer');
confere('estado invalido vira pronta', api.estado() === 'pronta');
confere('pulso fechado em pronta', api.roboNivelAudio(Date.now()) === 0);
api.roboFalarTexto('Às suas ordens, Senhor Chefe. Estou interagindo enquanto falo com você agora.');
confere('falarTexto entra falando', api.estado() === 'falando');
const niveis = [0, 90, 180, 270, 360, 540].map(d => api.roboNivelAudio(Date.now() + d));
confere('pulso silabico varia falando', Math.max(...niveis) > 0.3 && new Set(niveis.map(n => n.toFixed(2))).size > 2, niveis.map(n => n.toFixed(2)).join(','));
const forte = new Uint8Array(256).map((_, i) => 128 + Math.round(90 * Math.sin(i / 4)));
api.setAnalisador({ getByteTimeDomainData: a => a.set(forte) }, new Uint8Array(256));
confere('pulso abre com amplitude real', api.roboNivelAudio(Date.now()) > 0.8, api.roboNivelAudio(Date.now()).toFixed(2));
const silencio = new Uint8Array(256).fill(128);
api.setAnalisador({ getByteTimeDomainData: a => a.set(silencio) }, new Uint8Array(256));
confere('pulso fecha no silencio', api.roboNivelAudio(Date.now()) === 0);
api.setAnalisador(null, null);
api.roboDefinirEstado('pronta');
api.roboPulsoBoca();
confere('pulso fronteira abre', api.roboNivelAudio(Date.now()) === 0.9);

// servidor de verdade
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v239-'));
const porta = 18739;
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
  confere('health v239', !!health && health.versao === 'v239', health && health.versao);
  const pagina = await (await fetch('http://127.0.0.1:' + porta + '/')).text();
  confere('pagina servida um robo so', (pagina.match(/id="roboUnico"/g) || []).length === 1 && !pagina.includes('id="roboVivo"') && !pagina.includes('rvBraco'));
  confere('pagina servida foto computador + ondas', pagina.includes('bonequinho.webp') && pagina.includes('id="roboOndas"') && pagina.includes('function roboLigarAudio'));
  const script = pagina.slice(pagina.indexOf('<script>') + 8, pagina.lastIndexOf('</script>'));
  let sintaxeOk = true; try { new Function(script); } catch (e) { sintaxeOk = false; console.log(e.message); }
  confere('sintaxe script pagina', sintaxeOk, script.length + ' chars');
} finally { filho.kill('SIGKILL'); }

console.log(falhas === 0 ? `\n${total}/${total} ok` : `\n${falhas} FALHA(S) de ${total}`);
process.exit(falhas ? 1 : 0);
