// v222 pergunta de fato pesquisa antes de responder (ordem dele 29/12:
// perguntou -> pesquisa/consulta -> so entao responde, rapido e certo, sem
// fingir). Puro: querPesquisa dispara em fato atual/verificavel sem a
// palavra "pesquisa" e NAO dispara em pessoal/dono, opiniao/criacao, conta,
// continuacao curta, comando de aparelho/app e memoria explicita.
// Servidor real (Gemini falso): fato dispara busca (ferramenta googleSearch
// no pedido) e traz fontes do grounding; opiniao/pessoal/criacao nao
// pesquisam; pesquisa sem fontes avisa sem-fontes; resposta pesquisada
// guarda episodio e entrega aviso de estudo (v218) + resultado nao visto
// (v220) uma vez; historico entra no pedido; tarefa de fundo de fato
// pesquisa e tarefa de criacao nao.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { querPesquisa, comFontes, fontesDaResposta } from './pesquisa.js';

let falhas = 0, total = 0;
const confere = (nome, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };

const positivos = [
  'quanto custa o frete da Shopee?',
  'quem é o presidente da Câmara?',
  'qual é a taxa do Mercado Livre?',
  'quando foi fundada a Shopee?',
  'onde fica a sede do Magalu?',
  'quem foi o fundador do Mercado Livre?',
  'quando começa a promoção do Méliuz?',
  'qual é a regra de comissão da Shopee?',
  'qual é o prazo de entrega do Magalu?',
  'como funciona a comissão da Shopee?',
  'como funciona o frete no Mercado Livre?',
  'como receber comissão na Kiwify?',
  'taxa da Shopee pra afiliado',
  'é verdade que a Shopee cobra taxa do vendedor?',
  'em que ano foi fundada a Shopee?',
  'quanto tempo demora a entrega da Shopee?',
  'pesquisa o preço do fone bluetooth',
  'quais as últimas notícias de afiliados?',
  'qual é o preço do dólar?',
];
const negativos = [
  'quem te criou?',
  'quem sou eu?',
  'qual é meu nome?',
  'quem é teu dono?',
  'o que você acha da taxa da Shopee?',
  'cria um texto sobre quanto custa o frete',
  'escreve 3 ideias de post pra loja',
  'gera uma ideia de post',
  'quanto é 20% de 150?',
  'calcula 3 vezes 20',
  'e isso?',
  'vezes 2',
  'por quê?',
  'abre o YouTube',
  'liga pra minha mãe',
  'lembra que meu pix é meu cpf',
  'o que você lembra de mim?',
  'como funciona um motor?',
  'o que é afiliado?',
  'qual é a melhor plataforma pra mim?',
  'quando você vai me responder?',
  'onde você mora?',
  'que horas são?',
];
const posFalhos = positivos.filter(t => !querPesquisa(t));
confere('fato atual/verificavel pesquisa (' + positivos.length + ' casos)', posFalhos.length === 0, posFalhos.join(' | '));
const negFalhos = negativos.filter(t => querPesquisa(t));
confere('pessoal/opiniao/criacao/conta/continuacao/comando/memoria nao pesquisa (' + negativos.length + ' casos)', negFalhos.length === 0, negFalhos.join(' | '));
confere('comFontes sem fontes avisa sem-fontes', /sem fontes confirmadas/.test(comFontes('Texto.', [])));
confere('comFontes com fontes lista fontes', /Fontes:/.test(comFontes('Texto.', [{ titulo: 'F', url: 'https://exemplo.com/f' }])));
confere('fontesDaResposta le groundingChunks',
  fontesDaResposta({ candidates: [{ groundingMetadata: { groundingChunks: [{ web: { uri: 'https://exemplo.com/a', title: 'A' } }] } }] })[0]?.url === 'https://exemplo.com/a');

// Servidor real com Gemini falso (grounding devolvido no formato do SDK).
let modoFontes = true;
const pedidos = [];
const ehBusca = corpo => /google_?search/i.test(corpo);
const mock = http.createServer((req, res) => {
  let corpo = ''; req.on('data', c => corpo += c);
  req.on('end', () => {
    pedidos.push(corpo);
    const busca = ehBusca(corpo);
    const candidato = { content: { role: 'model', parts: [{ text: busca ? 'Resposta pesquisada de teste.' : 'Resposta normal de teste.' }] } };
    if (busca && modoFontes) {
      candidato.groundingMetadata = { groundingChunks: [{ web: { uri: 'https://exemplo.com/fonte-shopee', title: 'Fonte Shopee' } }] };
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [candidato] }));
  });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
const buscas = () => pedidos.filter(ehBusca).length;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v222-'));
const espera = ms => new Promise(r => setTimeout(r, ms));
let portaSeq = 18722;
async function subir(memInicial) {
  const memFile = path.join(dir, 'mem-' + portaSeq + '.json');
  fs.writeFileSync(memFile, JSON.stringify(memInicial));
  const porta = portaSeq++;
  const filho = spawn('node', ['index.js'], {
    cwd: new URL('.', import.meta.url).pathname,
    env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GROQ_API_KEY: '',
      GEMINI_API_BASE_URL: `http://127.0.0.1:${mock.address().port}`,
      JARVES_MEMORY_FILE: memFile, JARVES_DB_URL: '', JARVES_DB_TOKEN: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let saida = ''; filho.stdout.on('data', d => saida += d); filho.stderr.on('data', d => saida += d);
  let health = null;
  for (let i = 0; i < 60; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`); if (h.ok) { health = await h.json(); break; } } catch {} await espera(200); }
  const api = {
    porta, memFile, health, filho,
    get: async p => (await fetch(`http://127.0.0.1:${porta}${p}`)).json(),
    post: async (p, corpo) => (await fetch(`http://127.0.0.1:${porta}${p}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })).json(),
    chat: (text, extra = {}) => api.post('/chat', { text, ...extra }),
    parar: async () => { filho.kill('SIGKILL'); await espera(150); },
    saida: () => saida,
  };
  return api;
}
const memBase = extra => ({ facts: [], pending: [], logs: [], versaoMemoria: 1, ...extra });
const T1 = '2026-12-29T20:00:00.000Z', T2 = '2026-12-29T22:00:00.000Z';

try {
  // A) fato sem a palavra "pesquisa": busca com historico, fontes,
  //    episodio guardado, avisos v218+v220 uma vez so.
  let s = await subir(memBase({
    estudoOcioso: { ativo: true, dia: '', feitosHoje: 1, total: 1, ultimoUsoEm: T1,
      ultimoEstudoEm: T2, proximoEm: null, ultimoTema: 'afiliados achadinhos pra casa',
      ultimoResumo: 'Aprendi tres coisas uteis sobre afiliados.',
      fontes: [{ titulo: 'Fonte A', url: 'https://exemplo.com/a' }],
      ultimoErro: null, ultimoEstudoConcluidoEm: T2, estudoVistoEm: null,
      estudoVistoDecididoEm: null, estudando: false, atualizadoEm: T2 },
    results: [{ item: 'legenda antiga da loja', result: 'Legenda pronta antiga.', at: T1 },
              { item: 'hashtags da loja', result: '#achadinhos', at: T2 }],
    resultadosVistosEm: T1,
  }));
  confere('health v225', s.health?.versao === 'v225', JSON.stringify(s.health?.versao));
  const pagina = await (await fetch(`http://127.0.0.1:${s.porta}/`)).text();
  const script = pagina.split('<script>')[1].split('</script>')[0];
  const scriptFile = path.join(dir, 'pagina.js'); fs.writeFileSync(scriptFile, script);
  confere('sintaxe do script da pagina', spawnSync('node', ['--check', scriptFile]).status === 0);

  const buscasAntes = buscas();
  const rA = await s.chat('quanto custa o frete da Shopee?', {
    historico: [{ papel: 'eu', texto: 'contexto-unico-v222 da minha loja' },
                { papel: 'jarves', texto: 'anotado, Senhor Chefe' }],
  });
  confere('pergunta de fato dispara pesquisa com ferramenta de busca',
    rA.pesquisa === true && buscas() === buscasAntes + 1, String(rA.reply || '').slice(0, 160));
  confere('resposta pesquisada traz fontes do grounding',
    /Resposta pesquisada de teste\./.test(rA.reply || '') && /Fontes:/.test(rA.reply || '')
    && (rA.reply || '').includes('https://exemplo.com/fonte-shopee') && rA.fontes?.length === 1 && !rA.semFontes);
  confere('historico da conversa entrou no pedido de pesquisa',
    pedidos.some(p => ehBusca(p) && p.includes('contexto-unico-v222')));
  confere('aviso de estudo v218 veio na resposta pesquisada',
    /Enquanto tu tava fora, estudei sozinha: afiliados/.test(rA.reply || '') && rA.estudoAviso?.quando === T2);
  confere('resultado nao visto v220 veio na resposta pesquisada',
    /terminei 1 trabalho/.test(rA.reply || '') && rA.resultadosAviso?.quantidade === 1);
  let mem = JSON.parse(fs.readFileSync(s.memFile, 'utf8'));
  confere('episodio de conversa guardado apos resposta pesquisada',
    (mem.memoriaContinua?.episodios || []).some(e => /quanto custa o frete da Shopee/.test(e.resumo || '')
      && /Resposta pesquisada/.test(e.resumo || '')));
  const rA2 = await s.chat('quem é o presidente da Câmara?');
  confere('segunda pesquisada nao repete avisos',
    rA2.pesquisa === true && !/estudei sozinha/.test(rA2.reply || '')
    && !/terminei 1 trabalho/.test(rA2.reply || '') && !rA2.estudoAviso && !rA2.resultadosAviso);

  // B) opiniao/pessoal/criacao nao pesquisam (rapido/local).
  const buscasB = buscas();
  const rOp = await s.chat('o que você acha da taxa da Shopee?');
  const rDono = await s.chat('quem te criou?');
  const rCria = await s.chat('cria um texto sobre quanto custa o frete');
  confere('opiniao nao pesquisa', !rOp.pesquisa && /Resposta normal/.test(rOp.reply || ''));
  confere('pessoal/dono responde local sem pesquisar', /Arthur Correia Pereira/.test(rDono.reply || '') && !rDono.pesquisa);
  confere('criacao nao pesquisa', !rCria.pesquisa && /Resposta normal/.test(rCria.reply || ''));
  confere('nenhuma busca nova em opiniao/pessoal/criacao', buscas() === buscasB);

  // C) pesquisa sem fontes: aviso claro, nunca finge fonte.
  modoFontes = false;
  const rC = await s.chat('qual é a taxa do Mercado Livre?');
  confere('pesquisa sem fontes avisa sem-fontes',
    rC.pesquisa === true && rC.semFontes === true && (rC.fontes || []).length === 0
    && /sem fontes confirmadas/.test(rC.reply || '') && !/🔎 Fontes:/.test(rC.reply || ''),
    String(rC.reply || '').slice(0, 200));
  modoFontes = true;
  await s.parar();

  // D) tarefa em segundo plano: criacao nao pesquisa, fato pesquisa.
  s = await subir(memBase({}));
  const buscasD = buscas();
  await s.post('/task', { item: 'escreve uma legenda curta pra loja' });
  let res = null;
  for (let i = 0; i < 50; i++) { res = await s.get('/results'); if ((res.results || []).length >= 1) break; await espera(200); }
  confere('tarefa de criacao termina sem pesquisar',
    (res.results || []).length >= 1 && buscas() === buscasD, JSON.stringify((res.results || []).map(x => x.item)));
  await s.post('/task', { item: 'quanto custa o frete da Shopee pra afiliado?' });
  for (let i = 0; i < 50; i++) { res = await s.get('/results'); if ((res.results || []).length >= 2) break; await espera(200); }
  const tarefaFato = (res.results || []).find(x => /quanto custa o frete/.test(x.item || ''));
  confere('tarefa de fato pesquisa e entrega com fontes',
    !!tarefaFato && buscas() === buscasD + 1 && /Resposta pesquisada/.test(tarefaFato.result || '')
    && (tarefaFato.result || '').includes('https://exemplo.com/fonte-shopee'),
    JSON.stringify(tarefaFato && String(tarefaFato.result).slice(0, 200)));
  await s.parar();
} finally { mock.close(); }
console.log(`teste-v222: ${total - falhas}/${total}`);
if (falhas) process.exit(1);
