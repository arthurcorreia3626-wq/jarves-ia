// v219 memoria continua sobrevive ao reinicio via aparelho: snapshot do
// aparelho sincroniza (POST /memory/continua/sync), servidor zerado
// restaura episodios/semantica/preferencias/correcoes, esquecido nao
// volta de copia antiga, reaprendido mais novo vence a lapide, sync
// repetido nao duplica e payload abusivo fica nos tetos.
// Servidor real com Gemini falso; memoria isolada em tmp, sem rede externa.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let falhas = 0, total = 0;
const confere = (nome, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const T1 = '2026-12-29T10:00:00.000Z', T2 = '2026-12-29T12:00:00.000Z', T3 = '2026-12-29T14:00:00.000Z';

const snapshotAparelho = () => ({
  episodios: [{ id: 'ep-estudo-1', tipo: 'evento', resumo: 'Estudei sozinha: afiliados achadinhos pra casa vendem com video curto', tags: ['afiliados'], importancia: 4, fonte: 'estudo-ocioso', sessionId: 'principal', at: T1 }],
  semantica: [{ id: 'sem-loja', chave: 'nome da loja', texto: 'nome da loja e Achadinhos Pra Casa', valor: 'nome da loja e Achadinhos Pra Casa', confianca: 0.9, fonte: 'explicit', sessionId: 'principal', at: T1, updatedAt: T1 }],
  preferencias: [{ id: 'pref-resposta', chave: 'resposta', valor: 'resposta curta e direta', fonte: 'explicit', sessionId: 'principal', at: T1, updatedAt: T1 }],
  correcoes: [{ id: 'corr-moto', alvo: 'moto azul', antes: 'moto azul', depois: 'moto vermelha', sessionId: 'principal', at: T1 }],
});

const mockGemini = http.createServer((req, res) => {
  let c = ''; req.on('data', x => c += x);
  req.on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Resposta normal de teste.' }] } }] })); });
});
await new Promise(r => mockGemini.listen(0, '127.0.0.1', r));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v219-'));
const espera = ms => new Promise(r => setTimeout(r, ms));
let portaSeq = 18719;
async function subir(memInicial) {
  const memFile = path.join(dir, 'mem-' + portaSeq + '.json');
  fs.writeFileSync(memFile, JSON.stringify(memInicial));
  const porta = portaSeq++;
  const filho = spawn('node', ['index.js'], {
    cwd: new URL('.', import.meta.url).pathname,
    env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste',
      GEMINI_API_BASE_URL: `http://127.0.0.1:${mockGemini.address().port}`,
      JARVES_MEMORY_FILE: memFile, JARVES_DB_URL: '', JARVES_DB_TOKEN: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let saida = ''; filho.stdout.on('data', d => saida += d); filho.stderr.on('data', d => saida += d);
  let health = null;
  for (let i = 0; i < 60; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`); if (h.ok) { health = await h.json(); break; } } catch {} await espera(200); }
  return {
    porta, memFile, health, filho,
    postRaw: async (p, corpo) => { const r = await fetch(`http://127.0.0.1:${porta}${p}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      return { status: r.status, body: await r.json() }; },
    post: async (p, corpo) => (await fetch(`http://127.0.0.1:${porta}${p}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })).json(),
    parar: async () => { filho.kill('SIGKILL'); await espera(150); },
    saida: () => saida,
  };
}
const memVazia = () => ({ facts: [], pending: [], logs: [], versaoMemoria: 1 });

try {
  // --- sync inicial aparelho -> servidor + pagina ---
  let s = await subir(memVazia());
  confere('health v222', s.health?.versao === 'v222', JSON.stringify(s.health?.versao));
  const pagina = await (await fetch(`http://127.0.0.1:${s.porta}/`)).text();
  confere('pagina sincroniza a continua (snapshot + rota + aviso unico)',
    pagina.includes('jarvesMemoriaContinua') && pagina.includes('/memory/continua/sync')
    && pagina.includes('sincronizarMemoriaContinua') && pagina.includes('Memória contínua restaurada')
    && pagina.includes('gravarContinuaLocal'));
  const script = pagina.split('<script>')[1].split('</script>')[0];
  const scriptFile = path.join(dir, 'pagina.js'); fs.writeFileSync(scriptFile, script);
  confere('sintaxe do script da pagina', spawnSync('node', ['--check', scriptFile]).status === 0);

  let r = await s.post('/memory/continua/sync', { memoriaContinua: snapshotAparelho(), esquecidos: [] });
  confere('sync inicial restaura 4 itens (episodio/semantica/preferencia/correcao)',
    r.ok && r.versao === 'v222' && r.restaurados === 4 && r.counts.total === 4, JSON.stringify(r.counts));
  confere('resposta traz a continua fundida', r.memoriaContinua.episodios[0].resumo.includes('Estudei sozinha')
    && r.memoriaContinua.preferencias[0].valor.includes('curta') && r.memoriaContinua.semantica[0].texto.includes('Achadinhos'));
  confere('resposta nao expoe token/contas/idempotency',
    !('contas' in r) && !('idempotency' in r) && !JSON.stringify(r).includes('tokenCifrado'));
  const snapshotSalvo = r.memoriaContinua;

  r = await s.post('/memory/continua/sync', { memoriaContinua: snapshotAparelho(), esquecidos: [] });
  confere('sync repetido idempotente sem duplicar', r.restaurados === 0 && r.counts.total === 4, JSON.stringify(r.counts));
  const memGravada = JSON.parse(fs.readFileSync(s.memFile, 'utf8'));
  confere('continua persistiu no arquivo do servidor', memGravada.memoriaContinua?.episodios?.length === 1
    && memGravada.memoriaContinua?.preferencias?.length === 1);
  await s.parar();

  // --- servidor reiniciado/zerado + snapshot do aparelho restaura ---
  s = await subir(memVazia());
  r = await s.post('/memory/continua/sync', { memoriaContinua: snapshotSalvo, esquecidos: [] });
  confere('servidor zerado restaura do snapshot', r.restaurados === 4 && r.counts.total === 4);
  const recall = await s.post('/memory/recall', { query: 'loja resposta afiliados', limit: 12 });
  const recallTxt = JSON.stringify(recall);
  confere('recall acha o restaurado (loja/preferencia/estudo)',
    recallTxt.includes('Achadinhos Pra Casa') && recallTxt.includes('resposta curta') && recallTxt.includes('Estudei sozinha'));
  r = await s.post('/memory/continua/sync', { memoriaContinua: {}, esquecidos: [] });
  confere('aparelho sem snapshot baixa a continua do servidor', r.restaurados === 0 && r.counts.total === 4
    && r.memoriaContinua.episodios.length === 1);
  await s.parar();

  // --- esquecido nao volta de snapshot antigo ---
  s = await subir({ ...memVazia(), esquecidos: [{ chave: 'segredo da moto azul', at: T2 }] });
  const snapVelho = snapshotAparelho();
  snapVelho.episodios.push({ id: 'ep-segredo', tipo: 'evento', resumo: 'segredo da moto azul guardado', importancia: 3, sessionId: 'principal', at: T1 });
  snapVelho.semantica.push({ id: 'sem-segredo', chave: 'segredo', texto: 'segredo da moto azul', sessionId: 'principal', at: T1, updatedAt: T1 });
  r = await s.post('/memory/continua/sync', { memoriaContinua: snapVelho, esquecidos: [] });
  confere('esquecido nao volta de snapshot antigo', !JSON.stringify(r.memoriaContinua).includes('segredo da moto azul')
    && r.restaurados === 4, 'restaurados=' + r.restaurados);
  // esquecimento feito no aparelho (lapide no pacote) apaga o que ja estava
  r = await s.post('/memory/continua/sync', { memoriaContinua: {}, esquecidos: [{ chave: 'achadinhos pra casa', at: T3 }] });
  confere('lapide do aparelho apaga item do servidor', !JSON.stringify(r.memoriaContinua.semantica).includes('Achadinhos Pra Casa'));
  await s.parar();

  // --- reaprendido com carimbo mais novo vence a lapide ---
  s = await subir({ ...memVazia(), esquecidos: [{ chave: 'cor da moto', at: T2 }] });
  const snapReaprendido = { episodios: [], preferencias: [], correcoes: [],
    semantica: [{ id: 'sem-cor', chave: 'cor da moto', texto: 'cor da moto vermelha', sessionId: 'principal', at: T3, updatedAt: T3 }] };
  r = await s.post('/memory/continua/sync', { memoriaContinua: snapReaprendido, esquecidos: [] });
  confere('reaprendido mais novo vence a lapide', r.memoriaContinua.semantica.some(x => x.texto.includes('vermelha'))
    && r.restaurados === 1);
  confere('lapide vencida sai da resposta', !(r.esquecidos || []).some(e => e.chave === 'cor da moto'));
  const snapAntigo = { semantica: [], preferencias: [], correcoes: [],
    episodios: [{ id: 'ep-cor-velho', tipo: 'evento', resumo: 'cor da moto vermelha anotado antigamente', importancia: 3, sessionId: 'principal', at: T1 }] };
  r = await s.post('/memory/continua/sync', { memoriaContinua: snapAntigo, esquecidos: [] });
  confere('copia anterior ao reaprendizado continua barrada',
    !r.memoriaContinua.episodios.some(x => x.id === 'ep-cor-velho')
    && r.memoriaContinua.semantica.some(x => x.texto.includes('vermelha')));
  await s.parar();

  // --- payload abusivo fica nos tetos, sem campo estranho ---
  s = await subir(memVazia());
  const abusivo = { episodios: Array.from({ length: 600 }, (_, i) => ({
      id: 'ep-abuso-' + i, resumo: 'x'.repeat(5000) + i, token: 'nao-pode-entrar', contas: { google: {} },
      sessionId: 'principal', at: T1 })),
    semantica: [], preferencias: [], correcoes: [], idempotency: [{ key: 'x' }] };
  r = await s.post('/memory/continua/sync', { memoriaContinua: abusivo, esquecidos: [] });
  confere('payload abusivo respeita teto de episodios (500)', r.counts.episodios === 500, JSON.stringify(r.counts));
  confere('texto sanitizado no teto e sem campo estranho',
    r.memoriaContinua.episodios.every(x => x.resumo.length <= 1200 && !('token' in x) && !('contas' in x))
    && !('idempotency' in r));
  const invalido = await s.postRaw('/memory/continua/sync', { memoriaContinua: 'texto' });
  confere('memoriaContinua invalida da 400', invalido.status === 400);
  await s.parar();
} finally { mockGemini.close(); }

console.log(`teste-v219: ${total - falhas}/${total} ok`);
if (falhas) process.exit(1);
