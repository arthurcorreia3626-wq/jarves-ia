// Resposta rápida local da Jarves (v230): velocidade + não repetir.
//
// Medido ao vivo na v229 (2026-12-30 ~19:55-20:05 America/Sao_Paulo):
// saudação/conta simples iam ao Gemini (1,5s a 3,7s) e voltavam quase
// sempre terminando com a mesma frase "Qual é o próximo passo?" — a
// lentidão e a repetição que o Senhor Chefe reclamou em 29-30/12.
// Fato histórico estável ("quem foi o primeiro presidente do Brasil?")
// disparava pesquisa com fontes e travou 38,9s até cair no normal.
//
// Este módulo puro (sem rede) resolve local e na hora o que é
// determinístico: saudação, agradecimento, despedida, hora/data e conta
// matemática (inclusive continuação "e isso vezes 2" usando o último
// resultado da conversa). E limpa a frase repetida do fim da resposta do
// modelo. O que não é determinístico continua indo ao Gemini/pesquisa —
// nada fingido, nenhuma função removida.

export function normalizarRapida(texto) {
  return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function formatarNumero(n) {
  if (!Number.isFinite(n)) return null;
  const arredondado = Math.round(n * 1e10) / 1e10;
  if (Number.isInteger(arredondado)) return String(arredondado);
  return String(arredondado).replace('.', ',');
}

// Avaliador aritmético seguro (descida recursiva): números, + - * / %,
// parênteses e menos unário. Sem eval. Retorna null se não for conta.
export function avaliarExpressao(expr) {
  const s = String(expr || '').replace(/\s+/g, '').replace(/,/g, '.');
  if (!s || s.length > 80 || !/^[-+*/%().0-9]+$/.test(s)) return null;
  if (!/\d/.test(s) || !/[-+*/%]/.test(s.replace(/^-/, ''))) return null;
  let pos = 0;
  function parseExpr() {
    let v = parseTermo();
    while (s[pos] === '+' || s[pos] === '-') { const op = s[pos++]; const d = parseTermo(); v = op === '+' ? v + d : v - d; }
    return v;
  }
  function parseTermo() {
    let v = parseFator();
    while (s[pos] === '*' || s[pos] === '/' || s[pos] === '%') {
      const op = s[pos++]; const d = parseFator();
      if ((op === '/' || op === '%') && d === 0) throw new Error('divisao por zero');
      v = op === '*' ? v * d : op === '/' ? v / d : v % d;
    }
    return v;
  }
  function parseFator() {
    if (s[pos] === '-') { pos++; return -parseFator(); }
    if (s[pos] === '+') { pos++; return parseFator(); }
    if (s[pos] === '(') { pos++; const v = parseExpr(); if (s[pos] !== ')') throw new Error('parentese'); pos++; return v; }
    const m = /^\d+(\.\d+)?/.exec(s.slice(pos));
    if (!m) throw new Error('numero');
    pos += m[0].length;
    return parseFloat(m[0]);
  }
  try {
    const v = parseExpr();
    if (pos !== s.length || !Number.isFinite(v)) return null;
    return v;
  } catch (e) { return null; }
}

// Traduz conta falada ("17 vezes 6", "144 dividido por 12", "10% de 250")
// pra expressão. Só aceita se a frase inteira for a conta (com prefixos
// curtos tipo "quanto é"/"calcula"), pra não sequestrar pergunta normal.
export function contaFalada(texto) {
  let t = normalizarRapida(texto).replace(/[?.!]+$/g, '').trim();
  t = t.replace(/^(jarves[, ]*)?(quanto (e|eh|da|fica)|calcula(r)?|conta|resolve|me diz quanto (e|eh|da))\s+/g, '').trim();
  if (!t || t.length > 80) return null;
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(t)) return null; // data nao e conta
  const pct = /^(\d+(?:[.,]\d+)?)\s*%\s*de\s*(\d+(?:[.,]\d+)?)$/.exec(t);
  if (pct) {
    const v = (parseFloat(pct[1].replace(',', '.')) / 100) * parseFloat(pct[2].replace(',', '.'));
    return Number.isFinite(v) ? v : null;
  }
  const traduzida = t
    .replace(/\bvezes\b|\bx\b/g, '*')
    .replace(/\bdividido por\b|\bdividido\b|\bsobre\b/g, '/')
    .replace(/\bmais\b/g, '+')
    .replace(/\bmenos\b/g, '-')
    .replace(/\bpor cento\b/g, '%');
  if (/[a-z]/.test(traduzida)) return null;
  return avaliarExpressao(traduzida);
}

// Último resultado numérico que a Jarves deu na conversa (pra continuação).
// historico: texto "Senhor Chefe: ...\nJarves: 102, Senhor Chefe." — pega o
// primeiro número da última fala da Jarves que começa com número.
export function ultimoResultado(historico) {
  const linhas = String(historico || '').split('\n').reverse();
  for (const linha of linhas) {
    const m = /^Jarves:\s*(-?\d+(?:[.,]\d+)?)\b/.exec(linha.trim());
    if (m) return parseFloat(m[1].replace(',', '.'));
  }
  return null;
}

// Continuação curta de conta: "e isso vezes 2", "vezes 2", "e dividido
// por 3", "mais 10" — usa o último resultado; sem contexto, null (Gemini).
export function continuacaoConta(texto, historico) {
  let t = normalizarRapida(texto).replace(/[?.!]+$/g, '').trim();
  t = t.replace(/^(e\s+)?(isso|esse resultado|o resultado|ele|essa conta)?\s*/g, '').trim();
  const m = /^(vezes|dividido( por)?|mais|menos|x|\*|\/|\+|-)\s*(-?\d+(?:[.,]\d+)?)$/.exec(t);
  if (!m) return null;
  const base = ultimoResultado(historico);
  if (base === null) return null;
  const n = parseFloat(m[3].replace(',', '.'));
  const op = m[1];
  let v;
  if (op === 'vezes' || op === 'x' || op === '*') v = base * n;
  else if (op.startsWith('dividido') || op === '/') { if (n === 0) return null; v = base / n; }
  else if (op === 'mais' || op === '+') v = base + n;
  else v = base - n;
  return Number.isFinite(v) ? v : null;
}

function horaSaoPaulo(agora) {
  const partes = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric',
  }).formatToParts(agora);
  const p = Object.fromEntries(partes.map(x => [x.type, x.value]));
  return p;
}

// Resposta local determinística ou null. opcoes: {historico, agora}.
export function respostaRapida(texto, opcoes = {}) {
  const bruto = String(texto || '').trim();
  if (!bruto || bruto.length > 120) return null;
  const t = normalizarRapida(bruto).replace(/[!?.]+$/g, '').trim();
  const agora = opcoes.agora instanceof Date ? opcoes.agora : new Date();

  // Conta (inclui continuação) — antes de qualquer outra coisa.
  const cont = continuacaoConta(bruto, opcoes.historico);
  if (cont !== null) return { tipo: 'conta-continuacao', reply: formatarNumero(cont) + ', Senhor Chefe.' };
  const conta = contaFalada(bruto);
  if (conta !== null) return { tipo: 'conta', reply: formatarNumero(conta) + ', Senhor Chefe.' };

  if (/^(jarves[, ]*)?(oi|ola|eae|e ai|fala|salve)( jarves)?$/.test(t)) {
    const h = Number(horaSaoPaulo(agora).hour);
    const saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    return { tipo: 'saudacao', reply: saud + ', Senhor Chefe. Às suas ordens.' };
  }
  if (/^(jarves[, ]*)?(bom dia|boa tarde|boa noite)( jarves)?$/.test(t)) {
    const saud = t.includes('bom dia') ? 'Bom dia' : t.includes('boa tarde') ? 'Boa tarde' : 'Boa noite';
    return { tipo: 'saudacao', reply: saud + ', Senhor Chefe. Às suas ordens.' };
  }
  if (/^(muito )?(obrigado|obrigada|valeu|brigado)( jarves)?$/.test(t)) {
    return { tipo: 'agradecimento', reply: 'Por nada, Senhor Chefe.' };
  }
  if (/^(tchau|ate mais|ate logo|fui)( jarves)?$/.test(t)) {
    return { tipo: 'despedida', reply: 'Até mais, Senhor Chefe. Fico de olho nas tarefas.' };
  }
  if (/^(jarves[, ]*)?(que horas sao|que hora e|me diz as horas|horas)$/.test(t)) {
    const p = horaSaoPaulo(agora);
    return { tipo: 'hora', reply: 'São ' + p.hour + ':' + p.minute + ', Senhor Chefe (horário de Recife).' };
  }
  if (/^(jarves[, ]*)?(que dia e hoje|qual (e )?a data de hoje|que data e hoje|dia da semana)$/.test(t)) {
    const p = horaSaoPaulo(agora);
    return { tipo: 'data', reply: 'Hoje é ' + p.weekday + ', ' + p.day + '/' + p.month + '/' + p.year + ', Senhor Chefe.' };
  }
  // v231: fato estavel conhecido responde local na hora (teste v229:
  // capital do Japao 2,67s e piada 2,62s no Gemini). So fato que nao
  // muda; cargo/preco/taxa atual continua pesquisando com fontes.
  const CAPITAIS = { brasil: ['do Brasil','Brasília'], japao: ['do Japão','Tóquio'], portugal: ['de Portugal','Lisboa'], argentina: ['da Argentina','Buenos Aires'], franca: ['da França','Paris'], italia: ['da Itália','Roma'], espanha: ['da Espanha','Madri'], alemanha: ['da Alemanha','Berlim'], inglaterra: ['da Inglaterra','Londres'], 'estados unidos': ['dos Estados Unidos','Washington'], eua: ['dos Estados Unidos','Washington'], china: ['da China','Pequim'], russia: ['da Rússia','Moscou'], mexico: ['do México','Cidade do México'], chile: ['do Chile','Santiago'], peru: ['do Peru','Lima'], colombia: ['da Colômbia','Bogotá'], uruguai: ['do Uruguai','Montevidéu'], paraguai: ['do Paraguai','Assunção'], bolivia: ['da Bolívia','Sucre'], venezuela: ['da Venezuela','Caracas'], canada: ['do Canadá','Ottawa'], australia: ['da Austrália','Camberra'], india: ['da Índia','Nova Délhi'], coreia: ['da Coreia do Sul','Seul'], 'coreia do sul': ['da Coreia do Sul','Seul'] };
  const cap = /^(jarves[, ]*)?(qual (e )?a )?capital d[oea]s? ([a-z ]+)$/.exec(t);
  if (cap && CAPITAIS[cap[4].trim()]) {
    const pais = cap[4].trim();
    return { tipo: 'fato-estavel', reply: 'A capital ' + CAPITAIS[pais][0] + ' é ' + CAPITAIS[pais][1] + ', Senhor Chefe.' };
  }
  if (/^(jarves[, ]*)?(conta |me conta |manda )?(uma )?piada( curta| engracada| ai)?$/.test(t)) {
    const PIADAS = [
      'Por que o livro de matemática se suicidou? Porque tinha muitos problemas, Senhor Chefe.',
      'O que o pato falou pra pata? Vem quá, Senhor Chefe.',
      'Por que a vaca foi pro espaço? Pra ver a Via Láctea, Senhor Chefe.',
      'Qual é o contrário de volátil? Vem cá sobrinho, Senhor Chefe.',
      'Por que o jacaré tirou o filho da escola? Porque ele réptil de ano, Senhor Chefe.',
      'O que um tomate foi fazer no banco? Tirar extrato, Senhor Chefe.',
      'Por que o computador foi ao médico? Porque estava com vírus, Senhor Chefe.',
    ];
    const dia = Math.floor(agora.getTime() / 86400000);
    const jaPediu = (String(opcoes.historico || '').match(/piada/gi) || []).length; // v245: pedir de novo nao repete a mesma piada
    return { tipo: 'piada', reply: PIADAS[(dia + jaPediu) % PIADAS.length] };
  }
  if (/^(jarves[, ]*)?por ?que o ceu e azul$/.test(t)) {
    return { tipo: 'fato-estavel', reply: 'Porque a luz do Sol bate no ar e espalha mais a cor azul que as outras, Senhor Chefe — por isso o céu parece azul.' };
  }
  return null;
}

// Anti-repetição na resposta do modelo: corta a frase-muleta final que o
// Gemini repetia em quase toda resposta na v229 ("Qual é o próximo
// passo?") e colapsa sentença idêntica repetida em seguida. Conservador:
// só mexe no fim e em duplicata exata, nunca no conteúdo da resposta.
export function limparRepeticao(reply) {
  let r = String(reply || '').trim();
  if (!r) return r;
  r = r.replace(/^\s*(às suas ordens,?\s*senhor chefe\.?|claro,?\s*senhor chefe\.?|com certeza,?\s*senhor chefe\.?)\s+(?=[A-ZÀ-Ú0-9])/i, '').trim(); // v244: sem frase-muleta no comeco quando ja vem conteudo
  r = r.replace(/[\s\n]*(qual (é|eh|e) o pr[óo]ximo passo(,?\s*senhor chefe)?\?|e agora,?\s*senhor chefe\?|mais alguma coisa(,?\s*senhor chefe)?\?)\s*$/i, '').trim();
  // Sentença duplicada em seguida (ex.: "Feito. Feito.") vira uma só.
  const partes = r.split(/(?<=[.!?])\s+/);
  const limpas = [];
  for (const parte of partes) {
    if (limpas.length && limpas[limpas.length - 1].trim().toLowerCase() === parte.trim().toLowerCase()) continue;
    limpas.push(parte);
  }
  r = limpas.join(' ').trim();
  return r || String(reply || '').trim();
}
