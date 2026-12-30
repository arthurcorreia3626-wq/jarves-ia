// v231: melhorar tudo das falhas do teste tudinho v229.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { classificarPedido, instrucaoResposta, respostaFraca, garantirFatoDireto, termoBuscaFato } from './qualidade-resposta.js';
import { respostaRapida } from './resposta-rapida.js';

let falhas = 0, total = 0;
const confere = (n, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + n + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const espera = ms => new Promise(r => setTimeout(r, ms));
const raiz = new URL('.', import.meta.url).pathname;

confere('classifica estrategia', classificarPedido('cria uma estrategia pra vender achadinhos') === 'estrategia');
confere('classifica fato', classificarPedido('qual a taxa da Shopee?') === 'fato');
confere('instrucao estrategia pede 7 dias', /7 dias/.test(instrucaoResposta('estrategia de venda')));
confere('instrucao fato pede primeira linha direta', /PRIMEIRA LINHA|primeira linha/.test(instrucaoResposta('qual a taxa?')));
confere('estrategia curta e fraca', respostaFraca('estrategia pra vender', 'Seja consistente e conheca seu publico.') === true);
const forte = 'Decisao: foca esponja e ganchos.\n' + Array.from({length:7},(_,i)=>'Dia '+(i+1)+': posta reel boneco no Instagram e Kwai, mede views, cliques e respostas, link Shopee na bio e comentario fixado com o link.').join('\n') + '\nCriterio: 3 dias sem clique troca produto. Hoje: grava o primeiro.';
confere('estrategia forte nao e fraca', respostaFraca('estrategia pra vender', forte) === false);
confere('simples curta nao refaz', respostaFraca('oi', 'Oi.') === false);
confere('fato sem numero avisa direto', /não achei o valor exato/.test(garantirFatoDireto('qual a taxa da Shopee?', 'A Shopee cobra taxas variadas dos vendedores.')));
confere('fato com numero nao mexe', garantirFatoDireto('qual a taxa?', 'A taxa e 14% por pedido.') === 'A taxa e 14% por pedido.');
confere('lista de noticias nao e fato direto', /não achei o valor exato/.test(garantirFatoDireto('qual a taxa da Shopee?', 'Achei estas fontes reais agora:\n1. Taxa sobe 550% - Jornal')));
confere('termo oficial shopee taxa', termoBuscaFato('qual a taxa da Shopee pra afiliado?') === 'shopee taxa comissao oficial');
confere('capital japao local', /Tóquio/.test(respostaRapida('qual a capital do Japão?')?.reply || ''));
confere('piada local', respostaRapida('conta uma piada')?.tipo === 'piada');
confere('ceu azul local', respostaRapida('por que o céu é azul?')?.tipo === 'fato-estavel');
confere('taxa atual nao e local', respostaRapida('qual a taxa da Shopee?') === null);

// servidor real, Gemini mock: 1a estrategia fraca, refaz forte
let chamadas = 0;
const mock = http.createServer((req, res) => {
  let c = ''; req.on('data', d => c += d);
  req.on('end', () => { chamadas++;
    const texto = chamadas === 1 ? 'Seja consistente, Senhor Chefe.' : forte;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: texto }] } }] })); });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v231-'));
const memFile = path.join(dir, 'mem.json');
fs.writeFileSync(memFile, JSON.stringify({ facts: [], pending: [], logs: [], versaoMemoria: 1 }));
const porta = 18731;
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
  confere('health v232', health?.versao === 'v232', JSON.stringify(health?.versao));
  const chat = async text => { const t0 = Date.now();
    const r = await (await fetch(`http://127.0.0.1:${porta}/chat`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) })).json();
    return { ...r, parede_ms: Date.now() - t0 }; };
  const antes = chamadas;
  const cap = await chat('qual a capital do Japão?');
  confere('capital local sem Gemini e rapido', /Tóquio/.test(cap.reply || '') && chamadas === antes && cap.parede_ms < 1000, cap.parede_ms + 'ms');
  const est = await chat('cria uma estrategia pra vender achadinhos sem estoque');
  confere('estrategia fraca refeita forte', /Dia 7/.test(est.reply || '') && chamadas >= antes + 2, 'chamadas=' + (chamadas - antes));
  const pagina = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
  confere('pagina v232', pagina.includes("const VERSAO_JARVES='v232'"));
  confere('voz busca frases em paralelo', pagina.includes('busca todas as frases em paralelo'));
  confere('palco com bracos de montagem', pagina.includes('bracos de montagem') && pagina.includes('aneis de varredura'));
  const aud = await (await fetch(`http://127.0.0.1:${porta}/auditoria`)).json();
  confere('/auditoria v232', aud.versao === 'v232' && JSON.stringify(aud.checklist.feito).includes('v231'));
} finally { filho.kill(); mock.close(); }
console.log(total - falhas + '/' + total + ' ok');
process.exit(falhas ? 1 : 0);
