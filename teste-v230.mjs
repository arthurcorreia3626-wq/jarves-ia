// v230: velocidade + não repetir. Causa medida ao vivo na v229:
// saudação/conta iam ao Gemini (1,5-3,7s) terminando "Qual é o próximo
// passo?" quase sempre; fato histórico travou 38,9s em pesquisa;
// "e isso vezes 2?" errou. Aqui: local determinístico na hora, frase
// repetida cortada, histórico estável sem pesquisa, comandos antigos ok.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { respostaRapida, limparRepeticao, contaFalada } from './resposta-rapida.js';
import { querPesquisa } from './pesquisa.js';

let falhas = 0, total = 0;
const confere = (nome, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const espera = ms => new Promise(r => setTimeout(r, ms));
const raiz = new URL('.', import.meta.url).pathname;

// --- unidade: resposta rápida ---
confere('conta falada 17 vezes 6 = 102', contaFalada('quanto é 17 vezes 6?') === 102);
confere('conta 144 dividido por 12 = 12', contaFalada('144 dividido por 12') === 12);
confere('conta 25 mais 37 = 62', contaFalada('quanto é 25 mais 37?') === 62);
confere('percentual 10% de 250 = 25', contaFalada('10% de 250') === 25);
confere('expressão (2+3)*4 = 20', contaFalada('(2+3)*4') === 20);
confere('data não é conta', contaFalada('2026-12-30') === null);
confere('pergunta comum não é conta', contaFalada('quanto custa o frete da Shopee?') === null);
confere('divisão por zero não inventa', contaFalada('10 dividido por 0') === null);
const hist = 'Senhor Chefe: quanto é 17 vezes 6?\nJarves: 102, Senhor Chefe.';
confere('continuação vezes 2 = 204', respostaRapida('e isso vezes 2?', { historico: hist })?.reply.startsWith('204'));
confere('continuação sem contexto vai pro Gemini', respostaRapida('e isso vezes 2?', { historico: '' }) === null);
confere('saudação local sem frase-muleta', /Senhor Chefe/.test(respostaRapida('oi jarves')?.reply || '') && !/próximo passo/.test(respostaRapida('oi jarves').reply));
confere('obrigado local', respostaRapida('obrigado jarves')?.tipo === 'agradecimento');
confere('hora local', /\d{2}:\d{2}/.test(respostaRapida('que horas são?')?.reply || ''));
confere('capital estavel local v232', /Brasília/.test(respostaRapida('qual a capital do Brasil?')?.reply || ''));
confere('fato atual nao e sequestrado', respostaRapida('qual a taxa da Shopee hoje?') === null);
confere('pedido de criação não é sequestrado', respostaRapida('cria uma frase de venda pra esponja') === null);

// --- unidade: anti-repetição ---
confere('corta frase-muleta final', limparRepeticao('102, Senhor Chefe. Qual é o próximo passo?') === '102, Senhor Chefe.');
confere('corta variante com nome', limparRepeticao('Pronto.\n\nQual é o próximo passo, Senhor Chefe?') === 'Pronto.');
confere('colapsa sentença duplicada', limparRepeticao('Feito, Senhor Chefe. Feito, Senhor Chefe.') === 'Feito, Senhor Chefe.');
confere('não mexe em resposta normal', limparRepeticao('Brasília é a capital.') === 'Brasília é a capital.');

// --- unidade: pesquisa só quando precisa ---
confere('fato histórico estável não pesquisa', querPesquisa('quem foi o primeiro presidente do Brasil?') === false);
confere('histórico com pedido explícito pesquisa', querPesquisa('pesquisa quem foi o primeiro presidente do Brasil') === true);
confere('cargo atual continua pesquisando', querPesquisa('quem é o presidente da Câmara hoje?') === true);
confere('preço atual continua pesquisando', querPesquisa('quanto custa o frete da Shopee pra afiliado?') === true);
confere('ganhador recente continua pesquisando', querPesquisa('quem foi o ganhador do jogo ontem?') === true);

// --- servidor real com Gemini mock que repete a frase-muleta ---
let chamadasModelo = 0;
const mock = http.createServer((req, res) => {
  let c = ''; req.on('data', d => c += d);
  req.on('end', () => { chamadasModelo++;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Resposta do modelo (mock). Qual é o próximo passo?' }] } }] })); });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v230-'));
const memFile = path.join(dir, 'mem.json');
fs.writeFileSync(memFile, JSON.stringify({ facts: [], pending: [], logs: [], versaoMemoria: 1 }));
const porta = 18730;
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

  const antes = chamadasModelo;
  const oi = await chat('oi jarves');
  confere('saudação local rápida sem modelo', oi.ia === 'local' && oi.rapida === 'saudacao' && chamadasModelo === antes, oi.parede_ms + 'ms');
  const conta = await chat('quanto é 17 vezes 6?');
  confere('conta local 102 sem modelo', conta.reply.startsWith('102') && conta.ia === 'local' && chamadasModelo === antes, conta.parede_ms + 'ms');
  const cont = await chat('e isso vezes 2?');
  confere('continuação pelo episódio = 204', cont.reply.startsWith('204') && cont.ia === 'local', cont.reply.slice(0, 40));
  const obrigado = await chat('obrigado jarves');
  confere('obrigado local sem repetir', obrigado.reply.startsWith('Por nada') && !/próximo passo/.test(obrigado.reply));
  const quem = await chat('quem te criou');
  confere('comando antigo: quem te criou', /Arthur Correia Pereira/.test(quem.reply));
  const comum = await chat('me explica afiliado sem estoque em uma frase');
  confere('pergunta comum vai ao modelo e volta sem frase-muleta',
    chamadasModelo > antes && /Resposta do modelo/.test(comum.reply) && !/próximo passo/.test(comum.reply), comum.reply.slice(0, 60));
  confere('latency_ms honesto presente', typeof comum.latency_ms === 'number' && comum.latency_ms >= 0);

  const conexoes = await (await fetch(`http://127.0.0.1:${porta}/conexoes`)).json();
  confere('comando antigo: /conexoes v230 24 apps', conexoes.versao === 'v232' && conexoes.total === 24);
  const auditoria = await (await fetch(`http://127.0.0.1:${porta}/auditoria`)).json();
  confere('/auditoria v231 com item velocidade', auditoria.versao === 'v232' && JSON.stringify(auditoria.checklist.feito).includes('v230'));

  const pagina = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
  const script = pagina.split('<script>')[1].split('</script>')[0];
  const scriptFile = path.join(dir, 'pagina.js');
  fs.writeFileSync(scriptFile, script);
  confere('sintaxe do script da página', spawnSync('node', ['--check', scriptFile]).status === 0);
  confere('página v232', pagina.includes("const VERSAO_JARVES='v232'"));
} finally {
  filho.kill(); mock.close();
}
console.log(`\n${total - falhas}/${total} ok`);
process.exit(falhas ? 1 : 0);
