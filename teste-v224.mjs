// v224: conferencia da vigilancia confirma fontes ao vivo. Caso real da
// v223: grounding voltou texto SEM fontes e a pesquisa encerrava na hora.
// Agora: tenta outro modelo e cai pras noticias buscando pelo assunto
// curto; resumo das noticias falhando entrega a lista real com fontes;
// nada confirmando = falha honesta sem inventar/apagar o resumo.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let falhas = 0, total = 0;
const confere = (nome, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const espera = ms => new Promise(r => setTimeout(r, ms));

let resumoFalha = false;
const ehBusca = corpo => /google_?search/i.test(corpo);
const mockGemini = http.createServer((req, res) => {
  let corpo = ''; req.on('data', c => corpo += c);
  req.on('end', () => {
    if (!ehBusca(corpo) && resumoFalha) { res.writeHead(500, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'falha forcada' } })); }
    // grounding SEM fontes de proposito (o caso real da v223)
    const texto = ehBusca(corpo) ? 'Acho que o fone custa uns R$ 50.' : 'O fone bluetooth custa R$ 50,00 segundo as noticias.';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: texto }] } }] }));
  });
});
await new Promise(r => mockGemini.listen(0, '127.0.0.1', r));

let noticiasVazias = false; const buscasNoticias = [];
const mockNews = http.createServer((req, res) => {
  buscasNoticias.push(decodeURIComponent(new URL(req.url, 'http://x').searchParams.get('q') || ''));
  res.writeHead(200, { 'Content-Type': 'application/rss+xml' });
  res.end(noticiasVazias
    ? '<?xml version="1.0"?><rss><channel></channel></rss>'
    : '<?xml version="1.0"?><rss><channel><item><title>Fone bluetooth por R$ 50 em oferta</title><link>https://exemplo.com/noticia-fone</link><pubDate>Wed, 30 Dec 2026 18:00:00 GMT</pubDate></item></channel></rss>');
});
await new Promise(r => mockNews.listen(0, '127.0.0.1', r));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v224-'));
let portaSeq = 18724;
async function subir() {
  const memFile = path.join(dir, 'mem-' + portaSeq + '.json');
  fs.writeFileSync(memFile, JSON.stringify({ facts: [], pending: [], logs: [], versaoMemoria: 1 }));
  const porta = portaSeq++;
  const filho = spawn('node', ['index.js'], {
    cwd: new URL('.', import.meta.url).pathname,
    env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GROQ_API_KEY: '',
      GEMINI_API_BASE_URL: `http://127.0.0.1:${mockGemini.address().port}`,
      JARVES_NEWS_BASE_URL: `http://127.0.0.1:${mockNews.address().port}/rss/search`,
      JARVES_MEMORY_FILE: memFile, JARVES_DB_URL: '', JARVES_DB_TOKEN: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let health = null;
  for (let i = 0; i < 60; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`); if (h.ok) { health = await h.json(); break; } } catch {} await espera(200); }
  return { porta, health, filho,
    chat: async text => (await fetch(`http://127.0.0.1:${porta}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) })).json(),
    parar: async () => { filho.kill('SIGKILL'); await espera(150); } };
}

try {
  let s = await subir();
  confere('health v226', s.health?.versao === 'v226', JSON.stringify(s.health?.versao));
  const pagina = await (await fetch(`http://127.0.0.1:${s.porta}/`)).text();
  const scriptFile = path.join(dir, 'pagina.js');
  fs.writeFileSync(scriptFile, pagina.split('<script>')[1].split('</script>')[0]);
  confere('sintaxe do script da pagina', spawnSync('node', ['--check', scriptFile]).status === 0);

  await s.chat('fica de olho no preço do fone bluetooth');
  const r1 = await s.chat('confere vigilância agora');
  confere('grounding sem fontes cai pras noticias e guarda foto inicial com fonte',
    /Primeira conferencia/.test(r1.reply || '') && (r1.reply || '').includes('https://exemplo.com/noticia-fone'),
    String(r1.reply || '').slice(0, 240));
  confere('noticias buscadas pelo assunto curto, nao a frase inteira',
    buscasNoticias.some(q => q === 'preço do fone bluetooth') && !buscasNoticias.some(q => /Novidades atuais/.test(q)),
    JSON.stringify(buscasNoticias));

  const r2 = await s.chat('confere vigilância agora');
  confere('segunda conferencia igual = sem novidade, silencio', /sem novidade/.test(r2.reply || ''), String(r2.reply || '').slice(0, 160));

  noticiasVazias = true;
  const r3 = await s.chat('confere vigilância agora');
  const rLista = await s.chat('minhas vigilâncias');
  confere('nada confirma = falha honesta e mantem ultimo resumo',
    /nao consegui confirmar com fontes/.test(r3.reply || '') && /R\$ 50,00/.test(rLista.reply || ''),
    String(r3.reply || '').slice(0, 160));
  await s.parar();

  // resumo das noticias falha: lista real com fontes, sem jogar fora
  noticiasVazias = false; resumoFalha = true;
  s = await subir();
  await s.chat('fica de olho no preço do fone bluetooth');
  const r4 = await s.chat('confere vigilância agora');
  confere('resumo falhando entrega lista real de titulos com fontes',
    /Primeira conferencia/.test(r4.reply || '') && /Fone bluetooth por R\$ 50/.test(r4.reply || '')
    && (r4.reply || '').includes('https://exemplo.com/noticia-fone'),
    String(r4.reply || '').slice(0, 240));
  await s.parar();
} finally { mockGemini.close(); mockNews.close(); }

console.log(`teste-v224: ${total - falhas}/${total}`);
process.exit(falhas ? 1 : 0);
