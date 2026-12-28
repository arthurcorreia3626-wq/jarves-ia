// v140: banco permanente simulado, sem segredo real. Prova merge de campos
// novos, retry depois de HTTP 500 e envio da gravacao mais recente.
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-banco-teste-'));
const arquivo = path.join(dir, 'memory.json');
fs.writeFileSync(arquivo, JSON.stringify({
  facts: [{ fact: 'fato local', at: '2026-12-28T00:00:00.000Z' }],
  pending: [], logs: [{ log: 'log local' }], versaoMemoria: 2
}));

let tentativasEnvio = 0;
let corpoFinal = null;
const servidor = http.createServer((req, res) => {
  if (req.url === '/get/jarves-memoria') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ result: JSON.stringify({
      facts: [{ fact: 'fato remoto', at: '2026-12-28T01:00:00.000Z' }],
      pending: [], results: [], routines: [], logs: [{ log: 'log remoto' }],
      casa: { aprovacaoGeral: true }, versaoMemoria: 5
    }) }));
    return;
  }
  if (req.url === '/set/jarves-memoria') {
    let corpo = '';
    req.on('data', parte => { corpo += parte; });
    req.on('end', () => {
      tentativasEnvio++;
      if (tentativasEnvio === 1) {
        res.statusCode = 500;
        res.end('falha simulada');
        return;
      }
      corpoFinal = JSON.parse(corpo);
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ result: 'OK' }));
    });
    return;
  }
  res.statusCode = 404;
  res.end();
});

await new Promise(resolve => servidor.listen(0, '127.0.0.1', resolve));
process.env.JARVES_MEMORY_FILE = arquivo;
process.env.JARVES_DB_URL = 'http://127.0.0.1:' + servidor.address().port;
process.env.JARVES_DB_TOKEN = 'token-de-teste-local';

let ok = 0, total = 0;
function confere(nome, cond) {
  total++;
  if (cond) { ok++; console.log('ok -', nome); }
  else console.log('FALHOU -', nome);
}

try {
  const m = await import('./memory.js');
  await m.sincronizarBancoRemoto();
  m.addFact('fato mais recente');
  const durante = m.bancoRemotoStatus();
  confere('envio fica pendente sem bloquear', durante.configurado && durante.pendente);

  const limite = Date.now() + 8000;
  while (!corpoFinal && Date.now() < limite) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  const memoria = m.getMemory();
  const status = m.bancoRemotoStatus();
  confere('retry depois de HTTP 500', tentativasEnvio >= 2 && !!corpoFinal);
  confere('merge preserva fatos local e remoto',
    memoria.facts.some(f => f.fact === 'fato local')
    && memoria.facts.some(f => f.fact === 'fato remoto'));
  confere('merge preserva campo remoto novo e logs',
    memoria.casa && memoria.casa.aprovacaoGeral === true
    && memoria.logs.length === 2);
  confere('retry envia a gravacao mais recente',
    corpoFinal && corpoFinal.facts.some(f => f.fact === 'fato mais recente'));
  confere('status limpa pendencia depois do envio',
    !status.pendente && status.tentativas === 0 && !!status.ultimoEnvio && !status.ultimoErro);
} finally {
  servidor.close();
}

console.log('\n' + ok + '/' + total + ' testes de memoria remota passaram');
if (ok !== total) process.exit(1);
