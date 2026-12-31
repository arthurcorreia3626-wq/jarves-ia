// v237: voz nao le lista/ajuda inteira + chat rola sozinho.
// Extrai limparPraFalar/resumoPraFalar da pagina servida (template literal:
// escapes dobrados no arquivo, desdobra antes de avaliar) e confere o
// resumo falado; sobe o servidor e confere /health e a pagina.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

let falhas = 0, total = 0;
const confere = (n, ok, extra = '') => { total++; console.log((ok ? 'ok   ' : 'FALHA') + ' ' + n + (extra ? ' ' + extra : '')); if (!ok) falhas++; };
const raiz = new URL('.', import.meta.url).pathname;
const fonte = fs.readFileSync(path.join(raiz, 'index.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));

confere('versao v237 no servidor', fonte.includes("const VERSAO_JARVES='v237'"));
confere('package 1.0.237', pkg.version === '1.0.237');
confere('falar usa resumoPraFalar', (fonte.match(/const limpo=resumoPraFalar\(t\);/g) || []).length === 2);
confere('chat rola no proximo quadro', fonte.includes('requestAnimationFrame(function(){chat.scrollTop=chat.scrollHeight})'));

const linhas = fonte.split('\n');
const limpar = linhas.find(l => l.startsWith('function limparPraFalar')).split('\\\\').join('\\');
const resumo = linhas.find(l => l.startsWith('function resumoPraFalar'));
confere('funcoes achadas na pagina', !!limpar && !!resumo);
const resumoPraFalar = new Function(limpar + '\n' + resumo + '\nreturn resumoPraFalar;')();

const curto = 'Pronto, Senhor Chefe. Alarme marcado para as 7h.';
confere('curto fala inteiro', resumoPraFalar(curto) === curto, resumoPraFalar(curto));

const ajuda = ['Ajuda da Jarves, Senhor Chefe: o que eu sei fazer',
  '- abre o youtube · abre o instagram · abre o mapa',
  '- me lembra de postar o video amanha as 7h',
  '- fica de olho no preco do fone',
  '- trabalha nisso daqui a 1 hora: pesquisar produto',
  '- qualidade economica / equilibrada / alta',
  '- minhas perguntas pendentes · meus lembretes · meus apps'].join('\n');
const faladoAjuda = resumoPraFalar(ajuda);
confere('ajuda/lista nao le inteira', faladoAjuda.length < 300 && !faladoAjuda.includes('perguntas pendentes'), faladoAjuda);
confere('ajuda avisa resto na tela', faladoAjuda.includes('O resto está na tela'));

const longa = Array.from({ length: 12 }, (_, i) => 'Frase numero ' + i + ' explicando o plano com detalhe suficiente para passar do teto falado.').join(' ');
const faladoLonga = resumoPraFalar(longa);
confere('longa sem lista corta ~320 + resto', faladoLonga.length <= 380 && faladoLonga.includes('O resto está na tela') && !faladoLonga.includes('numero 11'), faladoLonga.length + ' chars');
confere('vazio nao fala', resumoPraFalar('') === '' && resumoPraFalar(null) === '');
confere('resumo do resumo nao duplica resto', (resumoPraFalar(faladoAjuda).match(/resto está na tela/g) || []).length === 1);

// servidor de verdade: /health v237 e pagina com resumoPraFalar
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarves-v237-'));
const porta = 18737;
const filho = spawn('node', ['index.js'], { cwd: raiz,
  env: { ...process.env, PORT: String(porta), GEMINI_API_KEY: 'teste', GROQ_API_KEY: '',
    JARVES_MEMORY_FILE: path.join(dir, 'mem.json'), JARVES_DB_URL: '', JARVES_DB_TOKEN: '' },
  stdio: ['ignore', 'pipe', 'pipe'] });
try {
  let health = null;
  for (let i = 0; i < 40 && !health; i++) {
    try { const r = await fetch('http://127.0.0.1:' + porta + '/health'); if (r.ok) health = await r.json(); } catch (e) {}
    if (!health) await new Promise(r => setTimeout(r, 500));
  }
  confere('health v237', !!health && health.versao === 'v237', health && health.versao);
  const pagina = await (await fetch('http://127.0.0.1:' + porta + '/')).text();
  confere('pagina servida tem resumoPraFalar', pagina.includes('function resumoPraFalar'));
  confere('pagina servida rola chat', pagina.includes('requestAnimationFrame(function(){chat.scrollTop=chat.scrollHeight})'));
} finally { filho.kill('SIGKILL'); }

console.log(total - falhas + '/' + total + ' ok');
process.exit(falhas ? 1 : 0);
