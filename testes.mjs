// Testes da Jarves (v98): memoria atomica/backup/status sem tocar na memoria real.
import fs from 'fs';
import os from 'os';
import path from 'path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-teste-'));
process.env.JARVES_MEMORY_FILE = path.join(dir, 'memory.json');
const m = await import('./memory.js');

let ok = 0, total = 0;
function confere(nome, cond) { total++; if (cond) { ok++; console.log('ok -', nome); } else console.log('FALHOU -', nome); }

m.addFact('teste fato um');
confere('fato gravado', m.getMemory().facts.length === 1);
m.addFact('teste fato um');
confere('fato duplicado nao entra', m.getMemory().facts.length === 1);
confere('backup .bak existe', fs.existsSync(process.env.JARVES_MEMORY_FILE + '.bak'));
confere('sem arquivo tmp sobrando', !fs.existsSync(process.env.JARVES_MEMORY_FILE + '.tmp'));
confere('versao da memoria sobe', (m.getMemory().versaoMemoria || 0) >= 2);

m.addPending('tarefa de teste');
const pend = m.getMemory().pending.find(x => x.item === 'tarefa de teste');
confere('tarefa nasce pendente', pend && pend.status === 'pendente' && !pend.done);
m.completeTask('tarefa de teste', 'feito');
const feita = m.getMemory().pending.find(x => x.item === 'tarefa de teste');
confere('tarefa concluida com status', feita.done && feita.status === 'concluida');

m.addRoutine('07:00', 'ideias de post');
confere('rotina gravada', m.getMemory().routines.length === 1);
const disparadas = m.checkRoutines('2026-12-28', '07:30');
confere('rotina dispara no horario', disparadas.length === 1);
confere('rotina nao dispara duas vezes no dia', m.checkRoutines('2026-12-28', '08:00').length === 0);

// memoria principal corrompida -> cai pro backup
fs.writeFileSync(process.env.JARVES_MEMORY_FILE, '{quebrado');
confere('backup salva memoria corrompida', m.getMemory().facts.length === 1);

console.log(`\n${ok}/${total} testes passaram`);
if (ok !== total) process.exit(1);
