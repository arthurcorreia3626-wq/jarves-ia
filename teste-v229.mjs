// v229: central de conexões de todos os apps, estado honesto e fila oficial.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { inventarioConexoes } from './conexoes.js';

let falhas = 0, total = 0;
const confere = (nome, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const espera = ms => new Promise(r => setTimeout(r, ms));
const raiz = new URL('.', import.meta.url).pathname;

// Inventário puro: ativo só com confirmação; nada fingido.
const inv = inventarioConexoes({ versao: 'v229', geminiAtivo: true });
const porId = Object.fromEntries(inv.apps.map(a => [a.id, a]));
confere('inventário cobre 24 apps/serviços', inv.total === 24, 'total=' + inv.total);
confere('Gemini ativo confirmado', porId.gemini.estado === 'ativo');
confere('Google aguardando Render sem fingir conexão', porId.google.estado === 'preparado_aguardando_render');
confere('Gmail/Agenda/Drive/YouTube na mesma fila OAuth', ['gmail','google-calendar','google-drive','youtube'].every(id => porId[id].estado === 'preparado_aguardando_render'));
confere('Groq e banco aguardando Render', porId.groq.estado === 'preparado_aguardando_render' && porId['banco-permanente'].estado === 'preparado_aguardando_render');
confere('APK aguardando aparelho', porId.android.estado === 'aguardando_aparelho');
confere('Mibo/Home aguardando tela oficial', porId.mibo.estado === 'aguardando_tela_oficial' && porId['google-home'].estado === 'aguardando_tela_oficial');
confere('Meta/ML/Shopee rota oficial futura', ['instagram','facebook','threads','whatsapp','mercado-livre','shopee'].every(id => porId[id].estado === 'rota_oficial_futura'));
confere('Renda sem API não finge integração', ['magalu','meliuz','kiwify','99freelas','tm','kwai'].every(id => porId[id].estado === 'somente_abrir_e_preparar'));
confere('fila de ativação com 5 passos', inv.filaAtivacao.length === 5);
confere('regra sem senha no chat', /nunca no chat/.test(inv.regra));
const invGoogle = inventarioConexoes({ googleConfigurado: true });
confere('Google configurado pede confirmação oficial', invGoogle.apps.find(a => a.id === 'google').estado === 'aguardando_confirmacao_oficial');

const mock = http.createServer((req, res) => {
  let c = ''; req.on('data', d => c += d);
  req.on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Resposta do modelo (mock).' }] } }] })); });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v229-'));
const memFile = path.join(dir, 'mem.json');
fs.writeFileSync(memFile, JSON.stringify({ facts: [], pending: [], logs: [], versaoMemoria: 1 }));
const porta = 18729;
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
  confere('health v229', health?.versao === 'v229', JSON.stringify(health?.versao));

  const conexoes = await (await fetch(`http://127.0.0.1:${porta}/conexoes`)).json();
  confere('/conexoes v229 com inventário', conexoes.versao === 'v229' && conexoes.total === 24);
  confere('/conexoes sem segredo', !/teste|GROQ_API_KEY=|GOOGLE_CLIENT_SECRET=/.test(JSON.stringify(conexoes)));
  const contas = await (await fetch(`http://127.0.0.1:${porta}/contas`)).json();
  confere('/contas aponta central', contas.conexoes?.rota === '/conexoes' && contas.conexoes?.total === 24);

  const pagina = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
  const script = pagina.split('<script>')[1].split('</script>')[0];
  const scriptFile = path.join(dir, 'pagina.js');
  fs.writeFileSync(scriptFile, script);
  confere('sintaxe do script da página', spawnSync('node', ['--check', scriptFile]).status === 0);
  confere('página v229 + atalho Conectar apps', pagina.includes("const VERSAO_JARVES='v229'") && pagina.includes('data-cmd="conectar todos os apps"'));

  // Executa o comando real da página com fetch para o servidor de teste.
  const inicio = script.indexOf('async function comandoContasConectadas');
  const fim = script.indexOf('async function comandoIas', inicio);
  const fn = eval('(' + script.slice(inicio, fim).replace('async function comandoContasConectadas', 'async function') + ')');
  const fetchReal = globalThis.fetch;
  globalThis.fetch = (rota, op) => fetchReal(String(rota).startsWith('/') ? `http://127.0.0.1:${porta}${rota}` : rota, op);
  globalThis.window = { open() {} };
  const resposta = await fn('conectar todos os apps', 'conectar todos os apps');
  confere('comando mostra central e estados', /Central de conexões/.test(resposta) && /Gemini: ✅ ativo/.test(resposta) && /Conta Google: 🛠️/.test(resposta));
  confere('comando mostra fila e regra', /Fila de ativação/.test(resposta) && /nunca no chat/.test(resposta));
  const outra = await fn('cria um texto de venda', 'cria um texto de venda');
  confere('pergunta comum não é sequestrada', outra === null);
  globalThis.fetch = fetchReal;

  const chat = async text => (await fetch(`http://127.0.0.1:${porta}/chat`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) })).json();
  const quem = await chat('quem te criou');
  confere('núcleo: quem te criou', /Arthur Correia Pereira/.test(JSON.stringify(quem)));
} finally {
  filho.kill(); mock.close();
}
console.log(`\n${total - falhas}/${total} ok`);
process.exit(falhas ? 1 : 0);
