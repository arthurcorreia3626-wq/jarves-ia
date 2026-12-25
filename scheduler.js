import cron from 'node-cron';
import { getMemory, addLog } from './memory.js';
export function startScheduler(){
  cron.schedule('*/10 * * * *', () => {
    const m = getMemory();
    const open = m.pending.filter(p=>!p.done);
    if(open.length) addLog(`Checagem: ${open.length} pendência(s) aberta(s)`);
  });
}
