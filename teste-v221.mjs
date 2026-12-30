// v221 estudo com autoteste: so guarda como aprendido se passar.
// Puro: trava deterministica (numero/% sem fonte, promessa) reprova mesmo
// com veredito APROVADO do modelo; veredito ilegivel reprova.
// Servidor real (Gemini falso, fontes gratis reais): A) 1a tentativa com
// numero inventado reprova, refaz corrigindo e aprova na 2a; B) reprovou
// 2x nao guarda nada e o estudo anterior continua o ultimo.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { avaliarAutotesteEstudo, falhasDeterministicasEstudo } from './estudo-ocioso.js';

let falhas = 0, total = 0;
const confere = (nome, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const fontes = '- Programa de afiliados paga comissao por venda indicada (2026)\n- Video curto ajuda a divulgar produto';
confere('numero inventado reprova mesmo aprovado', avaliarAutotesteEstudo('RESULTADO: APROVADO\nACERTOS: 3/3\nFALHAS: nenhuma', 'A comissao e de 37% por venda.', fontes).aprovado === false);
confere('promessa de lucro reprova', falhasDeterministicasEstudo('Lucro garantido pra ti.', fontes).length > 0);
confere('link inventado reprova', falhasDeterministicasEstudo('Ve em https://exemplo-inventado.com/x', fontes).length > 0);
confere('enumeracao nao e fato inventado', falhasDeterministicasEstudo('1. Divulga. 2. Responde. 3. Repete.', fontes).length === 0);
confere('veredito ilegivel reprova', avaliarAutotesteEstudo('acho que ta bom', 'Resumo limpo.', fontes).aprovado === false);
confere('aprovado 3/3 limpo passa', avaliarAutotesteEstudo('RESULTADO: APROVADO\nACERTOS: 3/3\nFALHAS: nenhuma', 'Comissao por venda indicada; video curto divulga.', fontes).aprovado === true);
confere('reprovado 1/3 nao passa', avaliarAutotesteEstudo('RESULTADO: REPROVADO\nACERTOS: 1/3\nFALHAS: resumo nao responde', 'Resumo limpo.', fontes).aprovado === false);

// Servidor real com roteiro de respostas do Gemini falso.
let roteiro = { resumos: [], vereditos: [] };
const pedidos = [];
const mock = http.createServer((req, res) => {
  let corpo = ''; req.on('data', c => corpo += c);
  req.on('end', () => {
    pedidos.push(corpo);
    const texto = /Autoteste rigoroso/.test(corpo)
      ? (roteiro.vereditos.shift() || 'RESULTADO: APROVADO\nACERTOS: 3/3\nFALHAS: nenhuma')
      : (roteiro.resumos.shift() || 'Aprendizado limpo com base nas fontes.');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: texto }] } }] }));
  });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v221-'));
const espera = ms => new Promise(r => setTimeout(r, ms));
let portaSeq = 18721;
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
  return { porta, memFile, health, filho, saida: () => saida,
    chat: async text => (await fetch(`http://127.0.0.1:${porta}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) })).json(),
    get: async p => (await fetch(`http://127.0.0.1:${porta}${p}`)).json(),
    parar: async () => { filho.kill('SIGKILL'); await espera(150); } };
}
const memBase = extra => ({ facts: [], pending: [], logs: [], versaoMemoria: 1, ...extra });
const APROVADO = 'RESULTADO: APROVADO\nACERTOS: 3/3\nFALHAS: nenhuma';

try {
  // A) inventa numero -> reprova na trava, refaz limpo -> aprova e guarda
  roteiro = { resumos: ['A comissao e de 37% e vende sozinho.', 'Aprendizado limpo refeito com base nas fontes.'],
              vereditos: [APROVADO, APROVADO] };
  let s = await subir(memBase({}));
  confere('health v224', s.health?.versao === 'v224', JSON.stringify(s.health?.versao));
  const pagina = await (await fetch(`http://127.0.0.1:${s.porta}/`)).text();
  const script = pagina.split('<script>')[1].split('</script>')[0];
  const scriptFile = path.join(dir, 'pagina.js'); fs.writeFileSync(scriptFile, script);
  confere('sintaxe do script da pagina', spawnSync('node', ['--check', scriptFile]).status === 0);
  const rA = await s.chat('estuda agora');
  confere('refez e aprovou na 2a tentativa', /Autoteste: aprovado 3\/3 em 2 tentativa/.test(rA.reply || ''), String(rA.reply || '').slice(0, 220));
  confere('correcao citou a falha no pedido', pedidos.some(p => /REPROVOU no autoteste/.test(p) && /37%/.test(p)));
  let mem = JSON.parse(fs.readFileSync(s.memFile, 'utf8'));
  confere('guardou so o resumo aprovado', /Aprendizado limpo refeito/.test(mem.estudoOcioso.ultimoResumo || '')
    && !(mem.memoriaContinua.semantica || []).some(x => /37%/.test(x.texto)));
  confere('ultimoAutoteste aprovado registrado', mem.estudoOcioso.ultimoAutoteste?.aprovado === true
    && mem.estudoOcioso.ultimoAutoteste?.tentativas === 2);
  const rA2 = await s.chat('o que voce estudou?');
  confere('relato mostra autoteste', /Autoteste: aprovado 3\/3/.test(rA2.reply || ''));
  await s.parar();

  // B) reprovou 2x: nao guarda, estudo anterior continua
  roteiro = { resumos: ['Resumo fraco um.', 'Resumo fraco dois.'],
              vereditos: ['RESULTADO: REPROVADO\nACERTOS: 1/3\nFALHAS: nao responde as fontes',
                          'RESULTADO: REPROVADO\nACERTOS: 2/3\nFALHAS: ainda falta'] };
  s = await subir(memBase({ estudoOcioso: { ultimoTema: 'tema anterior', ultimoResumo: 'Estudo anterior aprovado.',
    ultimoEstudoConcluidoEm: '2026-12-29T10:00:00.000Z', estudoVistoEm: '2026-12-29T10:00:00.000Z', fontes: [] } }));
  const rB = await s.chat('estuda agora');
  confere('reprovado 2x nao guarda', /autoteste reprovou 2x/.test(rB.reply || '') && /nao guardei como aprendido/.test(rB.reply || ''), String(rB.reply || '').slice(0, 220));
  mem = JSON.parse(fs.readFileSync(s.memFile, 'utf8'));
  confere('estudo anterior continua o ultimo', mem.estudoOcioso.ultimoResumo === 'Estudo anterior aprovado.');
  confere('reprovacao registrada', mem.estudoOcioso.ultimoAutoteste?.aprovado === false
    && mem.estudoOcioso.ultimoAutoteste?.tentativas === 2);
  confere('nada novo na memoria semantica', !(mem.memoriaContinua?.semantica || []).some(x => /Resumo fraco/.test(x.texto)));
  const st = await s.get('/estudo');
  confere('/estudo expoe autoteste', st.estudo.ultimoAutoteste?.aprovado === false);
  await s.parar();
} finally { mock.close(); }
console.log(`teste-v221: ${total - falhas}/${total}`);
if (falhas) process.exit(1);
