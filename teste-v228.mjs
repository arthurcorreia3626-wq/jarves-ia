// v228: APK Android recompilado e alinhado (v176 -> v227, versionCode 227,
// assinado/verificado), versoes internas reais, pararAudio para a voz
// nativa, textos que mandavam baixar jarves.apk v173 atualizados pra v227.
// Inclui a v227 (anti-sequestro de pergunta) sem apagar nada.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

let falhas = 0, total = 0;
const confere = (nome, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const espera = ms => new Promise(r => setTimeout(r, ms));
const raiz = new URL('.', import.meta.url).pathname;
const ler = p => fs.readFileSync(path.join(raiz, p), 'utf8');

// --- fontes Android alinhadas ---
const manifest = ler('android/app/src/main/AndroidManifest.xml');
confere('manifest versionCode 227', manifest.includes('android:versionCode="227"'));
confere('manifest versionName v227', manifest.includes('android:versionName="v227"'));
const ponteAlarme = ler('android/app/src/main/java/com/jarves/ia/PonteAlarme.java');
confere('versaoApp le o pacote real (sem v173 fixo)',
  ponteAlarme.includes('getPackageInfo') && !ponteAlarme.includes('return "v173"'));
const ponteAudio = ler('android/app/src/main/java/com/jarves/ia/PonteAudio.java');
confere('pararAudio para a voz nativa', ponteAudio.includes('vozNativa.stop()'));
confere('fala nativa com id unico', ponteAudio.includes('"jarves-v227-" + System.currentTimeMillis()'));
for (const f of ['MainActivity.java', 'BolhaService.java']) {
  const s = ler('android/app/src/main/java/com/jarves/ia/' + f);
  confere(f + ' abre app=v227', s.includes('app=v227') && !s.includes('app=v173'));
}
const diag = ler('android/app/src/main/java/com/jarves/ia/PonteDiagnostico.java');
confere('diagnostico fallback v227/227', diag.includes('"v227"') && diag.includes('long codigo = 227'));

// --- servidor/pagina sem texto velho mandando baixar v173 ---
const index = ler('index.js');
confere('servidor v228', index.includes("const VERSAO_JARVES='v228'"));
confere('VERSAO_APK_ATUAL v227 nos dois lados',
  (index.match(/const VERSAO_APK_ATUAL='v227'/g) || []).length === 2);
confere('nenhum texto atual manda baixar jarves.apk v173',
  (index.match(/jarves\.apk v173/g) || []).length <= 1,
  'restantes=' + (index.match(/jarves\.apk v173/g) || []).length + ' (historico)');
confere('textos atuais mandam jarves.apk v227',
  (index.match(/jarves\.apk v227/g) || []).length >= 8);

// --- APK embutido = arquivo compilado ---
const apkAssets = ler('apk-assets.js');
confere('apk-assets v227', apkAssets.includes("export const APK_VERSAO='v227'"));
const b64 = apkAssets.match(/APK_BASE64='([^']+)'/)[1];
const apk = Buffer.from(b64, 'base64');
confere('APK embutido e zip valido', apk.subarray(0, 2).toString() === 'PK' && apk.length > 30000,
  apk.length + ' bytes sha256=' + crypto.createHash('sha256').update(apk).digest('hex').slice(0, 16));

// --- servidor de verdade (mock Gemini) ---
import http from 'node:http';
const mock = http.createServer((req, res) => {
  let c = ''; req.on('data', d => c += d);
  req.on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Resposta do modelo (mock).' }] } }] })); });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v228-'));
const memFile = path.join(dir, 'mem.json');
fs.writeFileSync(memFile, JSON.stringify({ facts: [], pending: [], logs: [], versaoMemoria: 1 }));
const porta = 18728;
const filho = spawn('node', ['index.js'], { cwd: raiz,
  env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GROQ_API_KEY: '',
    GEMINI_API_BASE_URL: `http://127.0.0.1:${mock.address().port}`,
    JARVES_MEMORY_FILE: memFile, JARVES_DB_URL: '', JARVES_DB_TOKEN: '' },
  stdio: ['ignore', 'pipe', 'pipe'] });
try {
  let health = null;
  for (let i = 0; i < 60; i++) { try { const h = await fetch(`http://127.0.0.1:${porta}/health`);
    if (h.ok) { health = await h.json(); break; } } catch {} await espera(200); }
  confere('health v228', health?.versao === 'v228', JSON.stringify(health?.versao));
  confere('criador no health', /Arthur Correia Pereira/.test(health?.criador || ''));

  const pagina = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
  const script = pagina.split('<script>')[1].split('</script>')[0];
  const scriptFile = path.join(dir, 'pagina.js');
  fs.writeFileSync(scriptFile, script);
  confere('sintaxe do script da pagina', spawnSync('node', ['--check', scriptFile]).status === 0);
  confere('pagina na mesma versao do servidor', pagina.includes("const VERSAO_JARVES='v228'"));
  confere('pagina manda baixar APK v227 (v173 so no historico)',
    pagina.includes('jarves.apk v227') && (pagina.match(/jarves\.apk v173/g) || []).length <= 1);

  const rApk = await fetch(`http://127.0.0.1:${porta}/jarves.apk`);
  const bufApk = Buffer.from(await rApk.arrayBuffer());
  confere('/jarves.apk 200 + header v227',
    rApk.status === 200 && rApk.headers.get('x-jarves-apk') === 'v227',
    rApk.status + ' ' + rApk.headers.get('x-jarves-apk'));
  confere('/jarves.apk = APK embutido byte a byte', bufApk.equals(apk), bufApk.length + ' bytes');

  const aud = await (await fetch(`http://127.0.0.1:${porta}/auditoria`)).json();
  confere('/auditoria v228 com APK v227',
    aud.versao === 'v228' && JSON.stringify(aud).includes('APK v227'));

  const chat = async text => (await fetch(`http://127.0.0.1:${porta}/chat`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }) })).json();
  const quem = await chat('quem te criou');
  confere('nucleo: quem te criou', /Arthur Correia Pereira/.test(JSON.stringify(quem)),
    JSON.stringify(quem).slice(0, 120));
} finally {
  filho.kill(); mock.close();
}
console.log(`\n${total - falhas}/${total} ok`);
process.exit(falhas ? 1 : 0);
