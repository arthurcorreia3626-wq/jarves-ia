// v223 VIGILANCIA "fica de olho em X" (nucleo tarefas sozinha + resultado
// entregue, monitoramento igual ao Muse). Servidor real, Gemini falso,
// memoria temp: criar nao confere na hora (agenda ~6h), duplicada nao
// duplica, teto de 5 ativas, listar, primeira conferencia guarda a foto
// inicial sem aviso, sem mudanca = silencio (nenhum resultado novo),
// mudou = 1 resultado com fontes entregue uma vez e nao repete,
// falha/sem fontes nao inventa mudanca nem apaga o resumo, teto de 4
// conferencias/dia, para de vigiar com lapide (merge do banco nao
// ressuscita copia antiga), tick confere devida sozinha e o aviso nao
// visto chega uma vez no chat seguinte.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let falhas = 0, total = 0;
const confere = (nome, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };

// Gemini falso controlavel: textoAtual vira a resposta da pesquisa.
let textoAtual = 'O fone bluetooth custa R$ 50,00 na loja X.';
let modoFontes = true;
const pedidos = [];
const ehBusca = corpo => /google_?search/i.test(corpo);
const mock = http.createServer((req, res) => {
  let corpo = ''; req.on('data', c => corpo += c);
  req.on('end', () => {
    pedidos.push(corpo);
    const busca = ehBusca(corpo);
    const candidato = { content: { role: 'model', parts: [{ text: busca ? textoAtual : 'Resposta normal de teste.' }] } };
    if (busca && modoFontes) {
      candidato.groundingMetadata = { groundingChunks: [{ web: { uri: 'https://exemplo.com/fonte-fone', title: 'Fonte Fone' } }] };
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [candidato] }));
  });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
const buscas = () => pedidos.filter(ehBusca).length;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v223-'));
const espera = ms => new Promise(r => setTimeout(r, ms));
let portaSeq = 18723;
async function subir(memInicial, envExtra = {}) {
  const memFile = path.join(dir, 'mem-' + portaSeq + '.json');
  fs.writeFileSync(memFile, JSON.stringify(memInicial));
  const porta = portaSeq++;
  const filho = spawn('node', ['index.js'], {
    cwd: new URL('.', import.meta.url).pathname,
    env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GROQ_API_KEY: '',
      GEMINI_API_BASE_URL: `http://127.0.0.1:${mock.address().port}`,
      JARVES_MEMORY_FILE: memFile, JARVES_DB_URL: '', JARVES_DB_TOKEN: '', JARVES_NEWS_BASE_URL: 'http://127.0.0.1:9/rss/search', ...envExtra }, // v224: noticias fora, sem-fontes deterministico
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let saida = ''; filho.stdout.on('data', d => saida += d); filho.stderr.on('data', d => saida += d);
  let health = null;
  for (let i = 0; i < 60; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`); if (h.ok) { health = await h.json(); break; } } catch {} await espera(200); }
  return {
    porta, memFile, health, filho,
    get: async p => (await fetch(`http://127.0.0.1:${porta}${p}`)).json(),
    post: async (p, corpo) => (await fetch(`http://127.0.0.1:${porta}${p}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })).json(),
    chat: function (text, extra = {}) { return this.post('/chat', { text, ...extra }); },
    parar: async () => { filho.kill('SIGKILL'); await espera(150); },
    saida: () => saida,
  };
}
const memBase = extra => ({ facts: [], pending: [], logs: [], versaoMemoria: 1, ...extra });

try {
  // A) criar/listar/duplicada/conferir/teto/para de vigiar
  let s = await subir(memBase({}));
  confere('health v224', s.health?.versao === 'v224', JSON.stringify(s.health?.versao));
  const pagina = await (await fetch(`http://127.0.0.1:${s.porta}/`)).text();
  const script = pagina.split('<script>')[1].split('</script>')[0];
  const scriptFile = path.join(dir, 'pagina.js'); fs.writeFileSync(scriptFile, script);
  confere('sintaxe do script da pagina', spawnSync('node', ['--check', scriptFile]).status === 0);
  confere('atalho Fica de olho na pagina', pagina.includes('data-cmd="fica de olho no preço do fone bluetooth"'));
  confere('pagina nao intercepta vigilancia (chega ao servidor)', /vigilancia mora no servidor/.test(pagina));

  const buscasAntes = buscas();
  const rCriar = await s.chat('fica de olho no preço do fone bluetooth');
  confere('criar confirma assunto, 6h, so avisa se mudar, Render dorme',
    /De olho em: preço do fone bluetooth/.test(rCriar.reply || '') && /6 em 6h/.test(rCriar.reply || '')
    && /so te aviso se mudar/i.test(rCriar.reply || '') && /dorme sem trafego/.test(rCriar.reply || ''),
    String(rCriar.reply || '').slice(0, 220));
  confere('criar nao confere na hora (sem gastar cota)', buscas() === buscasAntes && (rCriar.vigilancias || []).length === 1);
  const rDup = await s.chat('monitora preço do fone bluetooth');
  confere('duplicada nao duplica e avisa que ja vigia',
    /Ja to vigiando isso/.test(rDup.reply || '') && (rDup.vigilancias || []).length === 1);
  const rLista = await s.chat('minhas vigilâncias');
  confere('listar mostra assunto, ultima/proxima conferencia',
    /preço do fone bluetooth/.test(rLista.reply || '') && /ultima conferencia:/.test(rLista.reply || '')
    && /proxima:/.test(rLista.reply || ''));
  const rLista2 = await s.chat('o que tu tá vigiando');
  confere('"o que tu ta vigiando" tambem lista', /To vigiando 1 assunto/.test(rLista2.reply || ''));

  textoAtual = 'O fone bluetooth custa R$ 50,00 na loja X.';
  const rPrimeira = await s.chat('confere vigilância agora');
  let res = await s.get('/results');
  confere('primeira conferencia guarda foto inicial sem aviso/resultado',
    /Primeira conferencia/.test(rPrimeira.reply || '') && (rPrimeira.reply || '').includes('https://exemplo.com/fonte-fone')
    && (res.results || []).length === 0, String(rPrimeira.reply || '').slice(0, 200));

  textoAtual = 'o fone bluetooth custa r$ 50.00 na loja x!';
  const rSem = await s.chat('confere vigilância agora');
  res = await s.get('/results');
  confere('sem mudanca = silencio, nenhum resultado novo',
    /sem novidade/.test(rSem.reply || '') && (res.results || []).length === 0 && res.naoVistos === 0);

  textoAtual = 'O fone bluetooth caiu para R$ 35,00 na loja X.';
  const rMudou = await s.chat('confere vigilância agora do preço do fone bluetooth');
  res = await s.get('/results');
  confere('mudou = 1 resultado com fontes, aviso entregue uma vez',
    /MUDOU/.test(rMudou.reply || '') && /👁️ Mudou em preço do fone bluetooth:/.test(rMudou.reply || '')
    && (rMudou.reply || '').includes('https://exemplo.com/fonte-fone')
    && (res.results || []).length === 1 && res.naoVistos === 0,
    String(rMudou.reply || '').slice(0, 260));
  const rDepois = await s.chat('cria um texto curto pra loja');
  confere('aviso de mudanca nao repete no chat seguinte',
    !/Mudou em/.test(rDepois.reply || '') && /Resposta normal/.test(rDepois.reply || ''));

  // falha/sem fontes: nao inventa mudanca, nao apaga resumo (4a conferencia)
  modoFontes = false;
  textoAtual = 'O fone bluetooth caiu para R$ 20,00 na loja X.';
  const rFalha = await s.chat('confere vigilância agora');
  modoFontes = true;
  res = await s.get('/results');
  let mem = JSON.parse(fs.readFileSync(s.memFile, 'utf8'));
  confere('falha/sem fontes nao inventa mudanca nem apaga resumo',
    /nao consegui confirmar com fontes/.test(rFalha.reply || '') && (res.results || []).length === 1
    && /35,00/.test(mem.vigilancias?.[0]?.ultimoResumo || '') && !!mem.vigilancias?.[0]?.ultimoErro,
    String(rFalha.reply || '').slice(0, 200));

  const buscasTeto = buscas();
  const rTetoDia = await s.chat('confere vigilância agora');
  confere('teto de 4 conferencias/dia nao pesquisa de novo',
    /ja conferi 4x hoje/.test(rTetoDia.reply || '') && buscas() === buscasTeto);

  const rPara = await s.chat('para de vigiar 1');
  mem = JSON.parse(fs.readFileSync(s.memFile, 'utf8'));
  confere('para de vigiar por numero remove e deixa lapide',
    /Parei de vigiar: preço do fone bluetooth/.test(rPara.reply || '')
    && (rPara.vigilancias || []).length === 0 && (mem.vigilanciasApagadas || []).length === 1);
  const rRecria = await s.chat('vigia preço do fone bluetooth');
  confere('pedir de novo depois da lapide recria', /De olho em:/.test(rRecria.reply || '') && (rRecria.vigilancias || []).length === 1);
  const rParaAssunto = await s.chat('para de vigiar preço do fone bluetooth');
  confere('para de vigiar por assunto remove', /Parei de vigiar/.test(rParaAssunto.reply || '') && (rParaAssunto.vigilancias || []).length === 0);

  for (const a of ['dólar', 'taxa da Shopee', 'frete do Magalu', 'promoção do Méliuz', 'comissão da Kiwify']) {
    await s.chat('fica de olho em ' + a);
  }
  const rTeto = await s.chat('fica de olho em mais um assunto');
  confere('teto de 5 vigilancias ativas', /teto pra nao queimar/.test(rTeto.reply || '') && (rTeto.vigilancias || []).length === 5);
  await s.parar();

  // B) tick confere devida sozinha; aviso nao visto chega uma vez
  const agora = Date.now();
  s = await subir(memBase({
    vigilancias: [{ id: 'vig-teste-tick', assunto: 'preço do fone bluetooth',
      criadaEm: new Date(agora - 86400000).toISOString(), atualizadaEm: new Date(agora - 86400000).toISOString(),
      ultimaConferenciaEm: new Date(agora - 21600000).toISOString(),
      proximaConferenciaEm: new Date(agora - 60000).toISOString(),
      ultimoResumo: 'O fone bluetooth custa R$ 50,00 na loja X.',
      fontes: [{ titulo: 'Fonte Fone', url: 'https://exemplo.com/fonte-fone' }],
      diaConferencias: '', conferenciasDia: 0, ultimaFalhaEm: null, ultimoErro: '' }],
    results: [], resultadosVistosEm: new Date(agora - 3600000).toISOString(),
  }), { JARVES_VIGILANCIA_TICK_MS: '400' });
  textoAtual = 'O fone bluetooth caiu para R$ 35,00 na loja X.';
  res = null;
  for (let i = 0; i < 40; i++) { res = await s.get('/results'); if ((res.results || []).length >= 1) break; await espera(250); }
  confere('tick confere devida sozinha e cria resultado nao visto',
    (res.results || []).length === 1 && res.naoVistos === 1
    && /👁️ Mudou em preço do fone bluetooth:/.test(res.results[0].result || ''),
    JSON.stringify(res && res.results && res.results[0] && res.results[0].result).slice(0, 200));
  const rVolta = await s.chat('cria um texto curto pra loja');
  confere('aviso nao visto chega uma vez quando ele volta',
    /👁️ Mudou em preço do fone bluetooth:/.test(rVolta.reply || '') && rVolta.resultadosAviso?.quantidade === 1);
  const rVolta2 = await s.chat('cria outro texto curto pra loja');
  confere('aviso do tick nao repete', !/Mudou em/.test(rVolta2.reply || ''));
  await s.parar();

  // C) merge do banco permanente: lapide nao ressuscita copia antiga
  const T_ANTIGO = '2026-12-29T10:00:00.000Z', T_LAPIDE = '2026-12-30T10:00:00.000Z';
  const remota = memBase({
    vigilancias: [
      { id: 'vig-velha', assunto: 'preço do fone bluetooth', criadaEm: T_ANTIGO, atualizadaEm: T_ANTIGO,
        proximaConferenciaEm: '2027-01-05T10:00:00.000Z', ultimoResumo: 'resumo velho', fontes: [] },
      { id: 'vig-viva', assunto: 'taxa da Shopee', criadaEm: T_ANTIGO, atualizadaEm: T_ANTIGO,
        proximaConferenciaEm: '2027-01-05T10:00:00.000Z', ultimoResumo: 'taxa atual', fontes: [] },
    ],
  });
  const banco = http.createServer((req, res2) => {
    let corpo = ''; req.on('data', c => corpo += c);
    req.on('end', () => {
      res2.writeHead(200, { 'Content-Type': 'application/json' });
      res2.end(JSON.stringify(req.url === '/get/jarves-memoria' ? { result: JSON.stringify(remota) } : { result: 'OK' }));
    });
  });
  await new Promise(r => banco.listen(0, '127.0.0.1', r));
  const memMerge = path.join(dir, 'mem-merge.json');
  fs.writeFileSync(memMerge, JSON.stringify(memBase({
    vigilancias: [],
    vigilanciasApagadas: [{ chave: 'preco do fone bluetooth', id: 'vig-velha', at: T_LAPIDE }],
  })));
  // spawn assincrono: spawnSync travaria o banco falso deste processo
  const filhoMerge = await new Promise(resolve => {
    const f = spawn('node', ['--input-type=module', '-e',
      "import { sincronizarBancoRemoto, listarVigilancias } from './memory.js'; await sincronizarBancoRemoto(); console.log(JSON.stringify(listarVigilancias().map(v => v.assunto))); process.exit(0);"],
      { cwd: new URL('.', import.meta.url).pathname,
        env: { ...process.env, JARVES_MEMORY_FILE: memMerge,
          JARVES_DB_URL: `http://127.0.0.1:${banco.address().port}`, JARVES_DB_TOKEN: 'teste' } });
    let out = '', err = '';
    f.stdout.on('data', d => out += d); f.stderr.on('data', d => err += d);
    const trava = setTimeout(() => { f.kill('SIGKILL'); resolve({ status: -1, stdout: out, stderr: err + ' timeout' }); }, 20000);
    f.on('close', status => { clearTimeout(trava); resolve({ status, stdout: out, stderr: err }); });
  });
  banco.close();
  confere('merge do banco nao ressuscita removida, mantem a viva',
    filhoMerge.status === 0 && filhoMerge.stdout.includes('taxa da Shopee')
    && !filhoMerge.stdout.includes('fone bluetooth'),
    (filhoMerge.stdout + filhoMerge.stderr).slice(0, 200));
} finally { mock.close(); }
console.log(`teste-v223: ${total - falhas}/${total}`);
if (falhas) process.exit(1);
