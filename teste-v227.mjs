// v227: anti-sequestro de pergunta. Reclamacao dele 30/12: "so responde a
// mesma merda, nao responde minhas perguntas". Causa provada: comandoPalco
// (primeiro do dispatcher) + catch-all 'monta X' no comandoAlarme +
// comandoMarcarAgenda ('cria X') + ajuda-template (meta/cofrinho/estoque/
// comparador/plano) interceptavam a pergunta na pagina e ela nunca chegava
// ao Gemini. Agora pergunta vai pro Gemini; comando de verdade continua.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

let falhas = 0, total = 0;
const confere = (nome, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const espera = ms => new Promise(r => setTimeout(r, ms));

// mock Gemini que ecoa a pergunta: prova que cada pergunta chega e a
// resposta muda conforme a pergunta (nao e a mesma merda).
const mockGemini = http.createServer((req, res) => {
  let corpo = ''; req.on('data', c => corpo += c);
  req.on('end', () => {
    let pergunta = '';
    try { const j = JSON.parse(corpo); const txt = j.contents?.[0]?.parts?.map(p => p.text || '').join(' ') || '';
      const ms = [...txt.matchAll(/Senhor Chefe: ([^\n]+)/g)]; pergunta = ms.length ? ms[ms.length - 1][1] : txt.slice(-80); } catch {}
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Resposta sobre: ' + pergunta }] } }] }));
  });
});
await new Promise(r => mockGemini.listen(0, '127.0.0.1', r));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v227-'));
const memFile = path.join(dir, 'mem.json');
fs.writeFileSync(memFile, JSON.stringify({ facts: [], pending: [], logs: [], versaoMemoria: 1 }));
const porta = 18728;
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
  confere('health v227', health?.versao === 'v227', JSON.stringify(health?.versao));

  const pagina = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
  const script = pagina.split('<script>')[1].split('</script>')[0];
  const scriptFile = path.join(dir, 'pagina.js');
  fs.writeFileSync(scriptFile, script);
  confere('sintaxe do script da pagina', spawnSync('node', ['--check', scriptFile]).status === 0);
  confere('pagina na mesma versao do servidor', pagina.includes("const VERSAO_JARVES='v227'"));
  confere('pagina manda historico+requestId no chat', pagina.includes("historico:_hist,requestId:'chat-'"));

  // executa o comando() real da pagina servida, com stubs de aparelho
  function elem() { const e = { style: {}, dataset: {}, children: [], value: '', textContent: '', innerHTML: '', className: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, appendChild(c) { return c }, remove() {},
    querySelector: () => elem(), querySelectorAll: () => [], getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }),
    setAttribute() {}, getAttribute: () => null, focus() {}, click() {}, scrollTop: 0, scrollHeight: 0,
    clientWidth: 390, clientHeight: 844, width: 390, height: 400,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 400 }), toDataURL: () => 'data:,', play: async () => {}, pause() {} };
    return new Proxy(e, { get: (t, p) => p in t ? t[p] : (() => elem()), set: (t, p, v) => { t[p] = v; return true } }); }
  const store = {};
  const sb = { console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = String(v), removeItem: k => delete store[k] },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { onLine: true, userAgent: 'teste', language: 'pt-BR', mediaDevices: {}, serviceWorker: { register: async () => ({}) }, clipboard: { writeText: async () => {} } },
    location: { href: 'http://127.0.0.1/', origin: 'http://127.0.0.1', reload() {} },
    document: { getElementById: () => elem(), querySelector: () => elem(), querySelectorAll: () => [], createElement: () => elem(), body: elem(), documentElement: elem(), addEventListener() {}, hidden: false },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => '', blob: async () => new Blob([]), headers: { get: () => null } }),
    speechSynthesis: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {} },
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t } },
    Audio: class { play() { return Promise.resolve() } pause() {} },
    Image: class { constructor() { setTimeout(() => this.onload && this.onload(), 0) } },
    URL, Blob, FormData: class {}, FileReader: class {},
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, addEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    alert() {}, confirm: () => true, prompt: () => null, open: () => null,
    atob: s => Buffer.from(s, 'base64').toString('binary'), btoa: s => Buffer.from(s, 'binary').toString('base64'),
    performance: { now: () => Date.now() }, crypto: { randomUUID: () => 'x', getRandomValues: a => a },
    IntersectionObserver: class { observe() {} disconnect() {} }, ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} } };
  sb.window = sb; sb.self = sb; sb.globalThis = sb;
  vm.createContext(sb); vm.runInContext(script, sb);
  confere('comando() da pagina carregou', typeof sb.comando === 'function');

  // perguntas que ANTES eram sequestradas: agora null = vai pro Gemini
  const proGemini = [
    'cria um texto de venda', 'monta uma estratégia de vendas', 'faz uma análise do meu Instagram',
    'cria uma ideia nova', 'faz um resumo do meu dia', 'monta um cronograma da semana',
    'cria um nome pra minha loja', 'faz uma lista de produtos bons', 'cria um vídeo pra mim',
    'faz uma imagem de um robô', 'cria uma proposta de trabalho', 'cria um anúncio',
    'monta um plano de posts', 'faz uma pergunta pra mim', 'cria um jogo', 'faz um site pra mim',
    'monta uma planilha de gastos', 'cria um cronograma de estudos', 'faz um texto sobre futebol',
    'monta uma dieta pra mim', 'cria um treino de academia', 'qual a meta de vendas?',
    'como junto dinheiro no cofrinho?', 'o que postar nos stories hoje?',
    'compara esses dois fones pra mim', 'o que é um holograma?', 'como funciona uma armadura medieval?',
    'por que o céu é azul?', 'me conta uma piada',
  ];
  for (const q of proGemini) {
    let r; try { r = await sb.comando(q); } catch (e) { r = 'ERRO ' + e.message; }
    confere('pergunta vai pro Gemini: ' + q, r === null, r === null ? '' : String(r).slice(0, 80));
  }

  // comandos de verdade continuam funcionando na pagina
  const comandos = [
    ['monta uma moto', /Às suas ordens/], ['cria uma moto', /Às suas ordens/],
    ['monta um robô', /Às suas ordens/], ['cria um dragão 3d', /Às suas ordens/],
    ['desmonta ele', /Às suas ordens/], ['meu instagram', /Abrindo teu Instagram/],
    ['marca na agenda amanhã 9h gravar vídeo', /Prévia/],
    ['meta 1000 comissão 5', /200 venda/], ['guardei 50 no cofrinho', /Guardado no cofrinho/],
    ['plano de posts fone bluetooth', /Plano de posts/], ['quem te criou', /Arthur Correia Pereira/],
    ['qualidade alta', /Qualidade Alta/], ['compara 500g 12,90 com 1kg 22,90', /Comparando/],
  ];
  for (const [q, re] of comandos) {
    let r; try { r = await sb.comando(q); } catch (e) { r = 'ERRO ' + e.message; }
    confere('comando continua: ' + q, !!r && re.test(String(r)), String(r || '').slice(0, 80));
  }

  // servidor: perguntas variadas, respostas diferentes (mock ecoa a pergunta)
  const perguntas = ['Por que o céu é azul?', 'Qual a capital do Japão?', 'Escreve um poema sobre Recife', 'Como faço arroz soltinho?'];
  const respostas = [];
  for (const q of perguntas) { const j = await chat(q); respostas.push(j.reply || ''); }
  confere('servidor responde cada pergunta (nao repete)', new Set(respostas).size === perguntas.length && respostas.every((r, i) => r.includes(perguntas[i])), respostas.join(' | ').slice(0, 200));
  const criador = await chat('quem te criou');
  confere('quem te criou no servidor', /Arthur Correia Pereira, o Senhor Chefe/.test(criador.reply || ''));
} finally { filho.kill('SIGKILL'); mockGemini.close(); }

console.log(`teste-v227: ${total - falhas}/${total}`);
process.exit(falhas ? 1 : 0);
