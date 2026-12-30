// v217 estudo ocioso: limites/pausa (puro), reserva persistente e servidor
// de verdade com Gemini falso + fontes gratis reais (News/Wikipedia).
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { podeEstudar, escolherTema, TEMAS_ESTUDO } from './estudo-ocioso.js';

let falhas = 0;
const confere = (nome, ok, extra = '') => { console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const cfg = { ativo: true, ociosoMin: 10, intervaloMin: 30, maxDia: 6 };
const agora = new Date('2026-12-30T03:00:00Z');
confere('uso recente pausa', podeEstudar({ estado: {}, agora, ultimoUsoMs: agora.getTime() - 60000, cfg }).motivo === 'uso-recente');
confere('chat ativo pausa', podeEstudar({ estado: {}, agora, ultimoUsoMs: 0, chatsAtivos: 1, cfg }).motivo === 'em-uso');
confere('tarefa devida pausa', podeEstudar({ estado: {}, agora, ultimoUsoMs: 0, tarefasDevidas: 2, cfg }).motivo === 'tarefa-pendente');
confere('ocioso libera', podeEstudar({ estado: {}, agora, ultimoUsoMs: agora.getTime() - 11 * 60000, cfg }).pode === true);
confere('teto do dia segura', podeEstudar({ estado: { dia: '2026-12-30', feitosHoje: 6 }, agora, ultimoUsoMs: 0, cfg }).motivo === 'limite-do-dia');
confere('intervalo segura', podeEstudar({ estado: { dia: '2026-12-30', feitosHoje: 1, ultimoEstudoEm: '2026-12-30T02:50:00Z' }, agora, ultimoUsoMs: 0, cfg }).motivo === 'intervalo');
confere('dia novo zera feitos', podeEstudar({ estado: { dia: '2026-12-29', feitosHoje: 6 }, agora, ultimoUsoMs: 0, cfg }).pode === true);
confere('tema gira', escolherTema({ total: 0 }).tema === TEMAS_ESTUDO[0].tema && escolherTema({ total: 1 }).tema === TEMAS_ESTUDO[1].tema);

// Servidor real, Gemini falso, memoria temporaria.
const pedidos = [];
const mock = http.createServer((req, res) => {
  let corpo = ''; req.on('data', c => corpo += c);
  req.on('end', () => {
    pedidos.push(corpo);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    const textoMock=/Autoteste rigoroso/.test(corpo)?'RESULTADO: APROVADO\nACERTOS: 3/3\nFALHAS: nenhuma':'Aprendizado de teste com base nas fontes.';
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: textoMock }] } }] }));
  });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
const memFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v217-')), 'memory.json');
const porta = 18717;
const filho = spawn('node', ['index.js'], {
  cwd: new URL('.', import.meta.url).pathname,
  env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GEMINI_API_BASE_URL: `http://127.0.0.1:${mock.address().port}`, JARVES_MEMORY_FILE: memFile },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let saida = ''; filho.stdout.on('data', d => saida += d); filho.stderr.on('data', d => saida += d);
const espera = ms => new Promise(r => setTimeout(r, ms));
async function chat(text) {
  const r = await fetch(`http://127.0.0.1:${porta}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
  return { status: r.status, json: await r.json() };
}
try {
  let health = null;
  for (let i = 0; i < 50; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`); if (h.ok) { health = await h.json(); break; } } catch {} await espera(200); }
  confere('health v222 com estudo', health && health.versao === 'v222' && health.estudoOcioso && health.estudoOcioso.maxDia === 6, JSON.stringify(health && health.estudoOcioso));
  const st = await (await fetch(`http://127.0.0.1:${porta}/estudo`)).json();
  confere('GET /estudo regra honesta', st.estudo.ativo === true && /Render Free dorme/.test(st.estudo.regra));
  const r0 = await chat('o que voce estudou?');
  confere('status no chat sem gastar Gemini', r0.json.provider === 'local' && pedidos.length === 0);
  const r1 = await chat('estuda agora');
  confere('estuda agora pesquisa e guarda', r1.json.estudo && r1.json.estudo.feitosHoje === 1 && /Fontes:/.test(r1.json.reply), String(r1.json.reply || '').slice(0, 200));
  confere('resumo usou fontes no pedido', pedidos.length >= 1 && /Fontes:/.test(pedidos[pedidos.length - 1]));
  const mem = JSON.parse(fs.readFileSync(memFile, 'utf8'));
  confere('memoria guardou estudo', mem.estudoOcioso.feitosHoje === 1 && (mem.memoriaContinua.semantica || []).some(x => /Estudei sozinha/.test(x.texto)));
  const r2 = await chat('estuda agora');
  confere('segundo seguido segura no intervalo', /intervalo de 30 min/.test(r2.json.reply) && r2.json.estudo.feitosHoje === 1);
  const r3 = await chat('o que voce estudou?');
  confere('relata o que estudou com fonte', /Estudei sozinha/.test(r3.json.reply) && /https?:\/\//.test(r3.json.reply));
} finally { filho.kill('SIGKILL'); mock.close(); }
if (falhas) { console.log('saida servidor:', saida.slice(-800)); process.exit(1); }
console.log('teste-v217: tudo ok');
