import 'dotenv/config';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { getMemory, addFact, addPending, completeTask, addLog, summary, forgetFact, syncFacts, addRoutine, removeRoutine, setRoutinePaused, syncRoutines, checkRoutines, failTask, syncTasks, iniciarTarefa, bancoRemotoStatus, sincronizarBancoRemoto, contaGoogle, salvarContaGoogle, removerContaGoogle, cancelTask, retryTask, addPendingEtapas, getIdempotencyRecord, putIdempotencyRecord, rememberEpisode, rememberSemantic, rememberPreference, correctContinuousMemory, recallContinuousMemory, syncContinuousMemory, estudoOciosoStatus, marcarUsoJarves, reservarEstudoOcioso, concluirEstudoOcioso, falharEstudoOcioso, marcarEstudoVisto, resultadosNaoVistos, marcarResultadosVistos, listarVigilancias, criarVigilancia, removerVigilancia, concluirConferenciaVigilancia, falharConferenciaVigilancia, vigilanciasDevidas, VIGILANCIA_MAX_ATIVAS, VIGILANCIA_MAX_DIA, listarPerguntasPendentes, guardarPerguntaPendente, perguntasPendentesDevidas, concluirPerguntaPendente, falharPerguntaPendente, cancelarPerguntaPendente, PERGUNTA_PENDENTE_MAX, PERGUNTA_PENDENTE_MAX_TENTATIVAS } from './memory.js'; // v236
import { escolherTema, avaliarAutotesteEstudo } from './estudo-ocioso.js';
import { querPesquisa, comFontes, fontesDaResposta } from './pesquisa.js';
import { extractExplicitMemory } from './memoria-continua.js';
import { createIdempotencyMiddleware, envInt, financialGuard, googleConfirmationGuard, memoryScope, runGeminiThenGroq, safeErrorMessage, sanitizePromptText, mensagemErroAmigavel, providerStatus } from './backend.js'; // v236 providerStatus
import { startScheduler } from './scheduler.js';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { HOLO_ASSETS } from './holo-assets.js';
import { HOLO_OBJ } from './holo-obj-assets.js';
import { APK_BASE64, APK_VERSAO } from './apk-assets.js';
import { inventarioConexoes } from './conexoes.js';
import { respostaRapida, limparRepeticao } from './resposta-rapida.js'; // v230
import { classificarPedido, instrucaoResposta, respostaFraca, instrucaoRefazer, garantirFatoDireto, termoBuscaFato } from './qualidade-resposta.js'; // v231
const app = express();
const VERSAO_JARVES='v238'; // v238: robo vivo interagindo enquanto fala (ordem dele 31/12: 'quero que o robo do jarves interagir comigo enquanto ele fala igual voce'): robo holografico original em SVG leve sobre a foto do painel de cima (colete tatico, circuitos tipo tatuagem, sem laco; foto/fundo e holograma de baixo intactos) com boca sincronizada a amplitude real do audio do servidor (WebAudio analyser no tocarBlob; se o contexto estiver suspenso nao conecta, pra nao silenciar), pulsos de fronteira na voz do aparelho e ritmo silabico estimado na voz nativa; olhos piscam/olham, cabeca inclina/acena, bracos gesticulam falando, mao na orelha ouvindo, mao no queixo + engrenagens pensando, aceno ao tocar no robo; estadoAudio dirige o robo (ouvindo/pensando/falando/pronta), loop rAF so fora do repouso, economica reduz quadros, reduced-motion desliga animacao. Falta ele confirmar no A07 (ouvir + ver junto). v237: voz nao le lista/ajuda inteira + chat rola sozinho (bugs abertos do teste v235: voz lia a lista de ajuda inteira por mais de 30s e o chat nao rolava sozinho): resumoPraFalar na pagina - texto curto fala inteiro como antes; lista/ajuda (muitas linhas/itens) fala so a introducao + 'O resto esta na tela, Senhor Chefe'; resposta longa sem lista fala as primeiras frases ate ~320 caracteres + resto na tela; vale pra voz do servidor, voz do aparelho e voz nativa do APK (falar/falarAparelho), o texto completo continua na tela e nada e removido. Chat: add() rola na hora e de novo no proximo quadro e apos 60ms (layout mudava a altura depois da rolagem sincrona e a mensagem nova ficava fora da vista). Falta ele ouvir/confirmar no A07 - nao anunciar voz pronta sem isso. v236: pergunta pendente nao se perde (nucleo tarefas sozinha: na v235 o erro de cota 429 virou mensagem amigavel, mas a pergunta dele se perdia e ele tinha que mandar de novo): pergunta do /chat que falha por cota 429/timeout do provedor, sem Groq que responda, fica guardada na fila de perguntas pendentes no mesmo documento de memoria das tarefas/resultados (max 5, duplicada nao duplica), o servidor tenta de novo sozinho com espacamento crescente 2/5/10/20/40/60 min ate 6 tentativas no total (chat tem prioridade, uma por vez, sem martelar a cota gratis) e a resposta — ou o aviso honesto rotulado de falha se esgotar — entra em results e e entregue UMA vez pelo mecanismo v220, sem reanunciar; 'minhas perguntas pendentes' lista numerado com tentativas e proxima tentativa, 'cancela pergunta pendente N/todas' cancela com lapide (copia antiga do banco nao ressuscita, resultado ja entregue tambem barra copia antiga no merge); a mensagem de cota/timeout so diz que guardou quando guardou de verdade, e no teto avisa honesto que nao guardou. Foto nao entra na fila (imagem nao fica guardada). Nada removido. v235: lembrete de verdade no aparelho + comando local nao cai no Gemini (bugs achados digitando na v234: 'me lembra de postar o video do Kwai amanha as 7h' virava tarefa sem hora, 'meus lembretes' caia no Gemini e vazava JSON cru do erro 429 de cota, 'abre o youtube' caia no Gemini e ela dizia que nao abre app): comandoAlarme entende 'me lembra de X amanha/hoje/depois de amanha as 7h', 'me lembra daqui a 10 minutos de X', 'meus lembretes' lista numerado com data/hora, 'cancela lembrete 1/todos', sem hora pergunta a hora sem fingir; abrir app aceita 'abre o/a X'; servidor troca erro cru por mensagem amigavel (cota 429/timeout/rede) sem JSON. Nada removido. v234: conta falada na pagina (bug achado testando digitando na v232: 'quanto e 17 vezes 6?' respondia 'Nao entendi a conta' porque comandoCalcula interceptava no aparelho e nao traduzia vezes/mais/menos/dividido, nunca chegando ao respostaRapida do servidor): comandoCalcula agora traduz operacao falada (vezes/multiplicado por, mais, menos, dividido por/sobre, por cento) e numero por extenso simples/composto (dezessete, vinte e cinco, cento e vinte) antes de calcular, no aparelho mesmo, rapido e offline; conta com simbolo e troco como antes, frase sem prefixo de conta nao e sequestrada. Nada removido. v233: agendar trabalho do jeito que ele fala (relativo 'daqui a 10 minutos trabalha nisso: ...'/'trabalha nisso daqui a 1 hora: ...'/'daqui a meia hora', numero por extenso simples, 'depois de amanha as 7h', dia da semana 'segunda-feira as 7h trabalha nisso: ...'/'agenda trabalho sexta as 18h: ...' na proxima ocorrencia, hoje com hora passada vai pra semana que vem com aviso; limite honesto 1 minuto a 7 dias, fora disso responde o limite e nao agenda; so com verbo de trabalho/agenda explicito, frase sem verbo nao agenda; mesmo caminho servidor+copia no aparelho, etapas agendadas relativas tambem; ajuda/capacidades atualizadas sem apagar exemplos antigos. Nada removido. v232: rebase v231+v230 (push concorrente v230 sobrescreveu v231 ao vivo; v232 leva os dois) + lista de noticias nao conta como fato direto. v231: melhorar tudo das falhas do teste tudinho v229 (estrategia curta/generica, fato com fontes sem responder direto, simples lento, voz esperando, holograma referencia videos dele mesa/braços): qualidade-resposta.js classifica e instrui (estrategia=decisao+plano 7 dias frentes reais gratis+medir+criterio, fato=primeira linha direta), resposta fraca de estrategia/complexo refaz 1x, garantirFatoDireto avisa sem valor exato em vez de enrolar, termo oficial na busca de taxa, fato estavel local (capital/piada/ceu), voz busca frases em paralelo e primeira frase curta, palco ganha bracos de montagem laterais+aneis de varredura estilo mesa de oficina (original, sem copiar filme), fundo parado e so objeto gira. Inclui v230 velocidade/nao repetir. Nada removido. v230: velocidade + nao repetir (reclamacao dele 29-30/12 lenta/repete/sem logica; medido ao vivo na v229: saudacao/conta iam ao Gemini 1,5-3,7s e voltavam terminando 'Qual e o proximo passo?' quase sempre, e fato historico estavel disparava pesquisa travando 38,9s): resposta-rapida.js local deterministico (saudacao/agradecimento/despedida/hora/data/conta falada e continuacao 'e isso vezes 2' pelo ultimo resultado) responde na hora sem Gemini, limparRepeticao corta a frase-muleta final e sentenca duplicada da resposta do modelo, pesquisa.js nao pesquisa fato historico estavel sem pedido explicito/sinal recente, timeout de pesquisa 35s->20s, resposta simples com teto menor de tokens, latency_ms honesto do pedido inteiro. Nada removido. v229: central de conexoes de todos os apps (ordem dele 30/12 'permita o Jarves se conectar com todos os meus app'): inventario honesto em conexoes.js + GET /conexoes + /contas expandido + comando 'conectar todos os apps'/'meus apps'/'central de conexoes' + atalho; ativo so o que o servidor confirma (Gemini/Render/GitHub), Google/Gmail/Agenda/Drive/YouTube preparados via OAuth oficial aguardando valores so no Render e confirmacao dele, Groq/banco aguardando Render, APK/Mibo/Google Home aguardando aparelho/tela oficial, Meta/Mercado Livre/Shopee rota oficial futura com app/revisao, demais renda somente abrir/preparar sem fingir integracao; senha/chave nunca no chat. v228: APK Android recompilado e alinhado (nucleo app/assistente no celular): APK v176 -> v227 (versionCode 227, assinado e verificado com apksigner/aapt2, baixavel em /jarves.apk com header X-Jarves-Apk v227), versoes internas velhas corrigidas (versaoApp lia 'v173' fixo com o APK ja na v176 - agora le a versao real do pacote instalado; diagnostico e URLs app=v227), pararAudio para tambem a voz nativa falando (antes so o reconhecedor) e cada fala nativa ganha id unico; textos da pagina/servidor que mandavam baixar o jarves.apk v227 atualizados pra v227 (modo seguranca, descobrir/ligar aparelho, assistente padrao, app android, pacote pros manos); /auditoria atualizado. Falta ele instalar por cima no A07 e falar 'testa celular' - sem isso nao e pronto no aparelho. Inclui a v227 da rodada concorrente sem apagar nada. v227: anti-sequestro de pergunta (reclamacao dele 30/12 'so responde a mesma merda'): comandoPalco era o PRIMEIRO do dispatcher e qualquer 'faz/cria/monta X' desconhecido virava objeto no holograma + 'As suas ordens' sem chegar ao Gemini (texto/estrategia/analise/resumo/cronograma/nome/lista/video/imagem/jogo/site/planilha/dieta/treino...); agora objeto desconhecido so monta com pedido explicito 3d/holograma/palco, objeto fisico conhecido (lista ampliada) continua montando. comandoMarcarAgenda sequestrava todo 'cria X' com a ajuda da agenda: agora so com agenda/compromisso explicito ou data+hora. Ajuda-template nao responde pergunta: meta sem numero, cofrinho/estoque so mencionados, comparador sem numeros e 'o que postar nos stories' vao pro Gemini. Pagina manda historico da conversa + requestId unico no /chat (fio v215 de verdade no aparelho). v226: Prompt Master etapas 1+3 (auditoria atualizada + visual/desempenho no A07 4GB): modos de qualidade grafica REAIS Economica/Equilibrada(padrao)/Alta pelo comando 'qualidade economica/equilibrada/alta' no chat, guardado no aparelho (localStorage jarves-qualidade) e aplicado na hora sem recarregar: particulas do palco 10/42/80 e do projetor 8/26/48, FPS parado 10/20/30 e no toque 30/60/60, resolucao do canvas 0.66x/1x/ate 1.5x, sombra do canvas (shadowBlur) zerada na Economica e 1.6x na Alta, blur/sombras do CSS desligados na Economica e reforcados na Alta; layout robo cima/objeto baixo, fundo parado e pecas reais intactos; 'qualidade' sozinha mostra o modo atual e as opcoes; atalho Qualidade e ajuda atualizados; servidor responde o comando com honestidade (quem muda o grafico e a pagina no aparelho); /auditoria atualizado (APK v176 corrigido, Groq/banco aguardando Render). Inclui a v225 da rodada concorrente sem apagar nada. v225: conferencia nao estoura o tempo (teste real v224 ainda sem fontes: dois grounding seguidos comiam o limite de 35s antes das noticias) — primeiro grounding sem fontes vai DIRETO pras noticias, noticias tem timeout proprio de 10s e a conferencia da vigilancia ganha 60s. v224: conferencia da vigilancia confirma fontes ao vivo (correcao do teste real da v223: grounding voltou texto SEM fontes e a pesquisa retornava na hora, sem tentar o plano B — agora texto sem fontes nao encerra: tenta o outro modelo e cai pras noticias com o assunto curto como termo de busca, nao a frase inteira; se o resumo das noticias falhar, entrega a lista real de titulos com fontes em vez de jogar fora; so devolve sem-fontes se nada confirmar, e a vigilancia continua nao inventando mudanca). v223: VIGILANCIA 'fica de olho em X' (nucleo tarefas sozinha + resultado entregue, monitoramento igual ao Muse): criar/listar/para de vigiar/confere agora no servidor (max 5 ativas, duplicada nao duplica, removida com lapide nao ressuscita no merge do banco); confere de 6 em 6h no tick do servidor (max 4/vigilancia/dia, pausa com chat/tarefa, Render gratis dorme sem trafego = confere quando acordado, sem prometer 24h) pesquisando com fontes pelo caminho v222; primeira conferencia guarda a foto inicial sem aviso, sem mudanca = silencio (so carimbo, nenhum resultado novo), mudou = resultado nao visto v220 'Mudou em X' com fontes avisado uma vez, falha/sem fontes nao inventa mudanca nem apaga o ultimo resumo; atalho na pagina e comandos locais nao interceptam (chegam ao servidor). v222: pergunta de fato pesquisa antes de responder (ordem dele 29/12: perguntou -> pesquisa/consulta -> so entao responde, rapido e certo, sem fingir): querPesquisa virou modulo puro pesquisa.js e dispara tambem em quem e/foi, quando foi/comeca/termina, onde fica, quanto custa/vale, qual e a taxa/regra/lei/prazo/preco e como funciona taxa/comissao/frete/plataforma (Shopee/Mercado Livre/Magalu/Meliuz/Kiwify), com exclusoes pra continuar rapido/local (pessoal/dono, opiniao/criacao, conta, continuacao curta, comando de aparelho/app, memoria explicita); resposta pesquisada passa pelo mesmo fechamento da normal (episodio de conversa, aviso unico de estudo v218, resultado nao visto v220, helper fecharRespostaChat) e leva o historico da conversa; pesquisa sem fontes avisa claro que foi sem fontes (nunca finge fonte), com fontes lista como antes; tarefa em segundo plano usa querPesquisa (nao so a palavra pesquisa), leva contexto das etapas e cai com aviso sem-fontes se a busca falhar. v221: estudo ocioso com autoteste de verdade (ordem dele 29/12: testar ate conseguir, so entao guardar): resumo so vira aprendizado se passar na prova de 3 perguntas das fontes + trava deterministica (numero/%/link sem fonte e promessa de lucro reprovam sem depender do modelo); reprovou refaz 1x corrigindo as falhas e testa de novo, reprovou de novo nao guarda nada e registra a reprovacao (resumo anterior fica); ultimoAutoteste no /estudo e na resposta do chat, merge pelo mais novo. v220: resultado de tarefa/rotina entregue UMA vez de verdade (nucleo trabalho sozinha com resultado entregue): visto mora no servidor (resultadosVistosEm, POST /results/visto idempotente so pra frente, merge do banco pelo maior, migracao com base no resultado mais novo pra nao reanunciar velho); pagina adota o visto do servidor na sync (aparelho novo/cache limpo nao reanuncia), comando 'resultados' marca visto, e resultado pronto nao visto (inclusive falha) entra UMA vez no fim da resposta do chat, igual ao estudo v218. v219: memoria continua sobrevive ao reinicio do Render via aparelho (nucleo memoria): a pagina guarda snapshot da memoria continua (jarvesMemoriaContinua: episodios/semantica/preferencias/correcoes, com teto e versao reduzida se apertar a quota) e sincroniza sozinha ao abrir e no 'sincroniza memoria' (POST /memory/continua/sync, merge com lapides: esquecido nao volta de copia antiga, reaprendido com carimbo mais novo vence); sem banco permanente, deploy/reinicio nao apaga mais o aprendizado (inclusive estudo ocioso) desde que ele abra a Jarves, e avisa uma vez quantas lembrancas restaurou. Banco permanente continua o ideal (sobrevive sem abrir). v218: aviso unico de estudo novo (nucleo trabalho sozinha com resultado entregue): estudo ocioso terminado e nao visto avisa UMA vez sozinha quando ele volta (abre a pagina/volta pra ela/foco, checagem periodica junto do anunciarResultados, ou fim da resposta do chat), com tema/resumo/fontes, e marca visto no servidor (POST /estudo/visto idempotente, carimbo estudoVistoEm so anda pra frente; merge do banco: estudo concluido mais novo e visto maior vencem, copia antiga nao ressuscita aviso visto nem apaga pendente mais novo); 'o que voce estudou' e 'estuda agora' tambem marcam visto; nao interrompe digitacao (espera checagem ociosa). v217: estudo ocioso em segundo plano (ordem dele 29/12 noite): sem uso ha 10 min, sem chat/tarefa, ela pesquisa na internet em fontes gratis (Google News + Wikipedia), resume no Gemini Lite e guarda na memoria continua com fontes; teto 6/dia reservado antes, intervalo 30 min, pausa se ele voltar; comando 'estuda agora' e 'o que voce estudou' no chat, GET /estudo. Render Free dorme sem trafego: estudo roda com servidor acordado, nao 24h continuo. v216: tarefa cancelada e depois refeita nao some na sincronizacao (lapide antiga do cancelamento nao apaga a refeita; carimbo de vida at/refeitaEm no servidor, merge do banco e pagina). v215: conversa com fio e logica (historico das ultimas trocas entra no pedido ao Gemini - antes cada mensagem ia sozinha, ela repetia e respondia sem sentido em continuacao tipo 'e esse resultado vezes 2'); modelo principal flash completo com reserva lite automatica se falhar; temperatura menor e teto de resposta; regra anti-repeticao no treino; resposta local de dono nao sequestra pergunta longa; pagina revalida cache em vez de baixar 628KB toda vez; tarefa de fundo espera o chat. Tarefa cancelada e depois refeita tambem nao some na sincronizacao (lapide antiga de outro aparelho derrubava a refeita pelo id/at antigo no servidor, no merge do banco e ficava guardada na pagina; carimbo de vida mais novo entre criacao e refaz vence lapide anterior nos tres lados e a lapide vencida sai; cancelar de novo com carimbo mais novo continua cancelando). v214: rotina recriada/retomada depois de apagada nao some quando a lapide antiga de outro aparelho sincroniza depois (carimbo de vida mais novo vence na pagina, no servidor e no merge do banco; lapide vencida sai dos dois lados); v213: desligar a conta Google nao volta do banco permanente (lapide googleDesconectadoEm com carimbo; copia antiga ligada nao religa, reconectar depois vale); v212: pedido igual de proposito executa de novo (replay guardado so com codigo unico requestId; sem codigo o hash do corpo repetia a resposta velha por 10 min e engolia guardar/sincronizar de novo; sem codigo so segura duplicado simultaneo; pagina poe codigo unico em todo POST proprio); v211: fato reaprendido nao some na sincronizacao (lapide antiga de outro aparelho ou nao limpa pelo guarda/anota/aprende apagava o fato guardado de novo; reaprendido com carimbo vence lapide antiga, esquecer de novo com carimbo mais novo apaga); v210: rotina criada/retomada depois do horario nao dispara na hora hoje (carimbo at atravessa pagina/sync/servidor; recriada offline depois de apagada nao some na sync); v209: versao unica de verdade - pagina e service worker recebem a versao do servidor (antes pagina fixa v206 x servidor v208 fazia recarregar sozinha em loop); auto-update no maximo 1x por sessao/versao; v208: memoria continua episodica/semantica/preferencia/correcao/esquecimento/recuperacao por contexto; v207: backend Gemini->Groq (timeout/429/5xx), idempotencia persistente, guardrail financeiro, confirmacao Google no servidor, health/persistencia degradada; v206: holograma refeito no padrao da referencia dele (oficina vazia mesa/projetor + moto translucida explodida fundo preto sem bloco branco/duplicacao + robo adulto colete/bermuda/tatuagem no painel); v205: etapa concluida/em erro nao ressuscita da copia aberta antiga do aparelho (mesma etapa rodava de novo queimando cota); v204: resultado antigo do aparelho/banco nao fecha tarefa refeita (refeitaEm); v202: etapas pedidas na pagina nao duplicam mais na sincronizacao (copia local trocada pela tarefa real do servidor)
const VERSAO_APK_ATUAL='v227';
// ===== v98 seguranca/estabilidade =====
// Headers basicos, limite de tamanho, rate limit por IP, bloqueio de POST de
// outra origem (CSRF) e token opcional: se JARVES_TOKEN existir no Render,
// rotas de memoria/tarefas/rotinas exigem o header x-jarves-token. Sem a
// variavel, nada muda pro Senhor Chefe (nao inventamos credencial).
app.disable('x-powered-by');
app.use((req,res,next)=>{
  res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN','Referrer-Policy':'no-referrer','Permissions-Policy':'microphone=(self), camera=(self), geolocation=(self)'});
  next();
});
app.use(express.json({limit:'4mb'}));
// v207 guardrails antes de qualquer rota mutavel. Token (se ligado) vem
// antes do replay idempotente; confirmacao Google e bloqueio financeiro
// valem mesmo chamando a API direto, sem passar pela pagina.
app.use((req,res,next)=>{
  const token=process.env.JARVES_TOKEN;
  const protegida=/^\/(memory|task|tasks|routine|routines|results|google)\b/.test(req.path);
  if(token&&protegida&&req.headers['x-jarves-token']!==token)return res.status(401).json({error:'token da Jarves obrigatorio nesta rota'});
  next();
});
app.use(financialGuard);
app.use(googleConfirmationGuard);
app.use(createIdempotencyMiddleware({getRecord:getIdempotencyRecord,putRecord:putIdempotencyRecord}));
const _limites=new Map();
function limiteRequisicoes(maxPorMinuto){
  return (req,res,next)=>{
    const ip=String(req.headers['x-forwarded-for']||req.ip||'local').split(',')[0].trim();
    const chave=req.path+':'+ip; const agora=Date.now();
    const lista=(_limites.get(chave)||[]).filter(t=>agora-t<60000);
    if(lista.length>=maxPorMinuto) return res.status(429).json({error:'calma, Senhor Chefe: pedidos demais num minuto só. Espera um pouquinho e tenta de novo.'});
    lista.push(agora); _limites.set(chave,lista);
    if(_limites.size>500)_limites.delete(_limites.keys().next().value);
    next();
  };
}
function mesmaOrigem(req,res,next){
  const origem=req.headers.origin;
  if(req.method==='POST'&&origem){
    try{ if(new URL(origem).host!==req.headers.host) return res.status(403).json({error:'pedido de outra origem bloqueado'}); }catch(e){ return res.status(403).json({error:'origem invalida'}); }
  }
  next();
}
function tokenOpcional(req,res,next){
  const token=process.env.JARVES_TOKEN;
  if(token && req.headers['x-jarves-token']!==token) return res.status(401).json({error:'token da Jarves obrigatorio nesta rota'});
  next();
}
app.use(mesmaOrigem);
const _holoCache={};
app.get('/holo/:nome.webp',(req,res,next)=>{
  const nome=String(req.params.nome||'').toLowerCase().replace(/-/g,'');
  if(!HOLO_ASSETS[nome])return next(); // v206: cai pro arquivo publico (robo.webp dava 404)
  if(!_holoCache[nome])_holoCache[nome]=Buffer.from(HOLO_ASSETS[nome],'base64');
  res.set({'Content-Type':'image/webp','Cache-Control':'public, max-age=31536000, immutable','Content-Length':_holoCache[nome].length});
  return res.send(_holoCache[nome]);
});
app.use(express.static(new URL('./public', import.meta.url).pathname));
// v154: APK pra baixar direto da Jarves (antes so existia como arquivo no chat
// e o /jarves.apk dava 404; ele nao achava o arquivo pra instalar).
let _apkCache=null;
app.get('/jarves.apk',(req,res)=>{
  if(!_apkCache)_apkCache=Buffer.from(APK_BASE64,'base64');
  res.set({'Content-Type':'application/vnd.android.package-archive','Content-Disposition':'attachment; filename="jarves.apk"','Content-Length':_apkCache.length,'Cache-Control':'no-store','X-Jarves-Apk':APK_VERSAO});
  return res.send(_apkCache);
});

// Icone PNG da Jarves gerado no servidor (192/512): o Chrome so libera "instalar app"
// com icone PNG nesses tamanhos; so o SVG nao bastava.
const _crcTabela=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function _crc32(buf){let c=0xFFFFFFFF;for(let i=0;i<buf.length;i++)c=_crcTabela[(c^buf[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
function _chunkPng(tipo,dados){const len=Buffer.alloc(4);len.writeUInt32BE(dados.length);const corpo=Buffer.concat([Buffer.from(tipo,'ascii'),dados]);const crc=Buffer.alloc(4);crc.writeUInt32BE(_crc32(corpo));return Buffer.concat([len,corpo,crc])}
const _iconesCache={};
function iconePng(tam){
  if(_iconesCache[tam])return _iconesCache[tam];
  const raw=Buffer.alloc(tam*(1+tam*4));
  const cx=tam/2, cy=tam/2;
  for(let y=0;y<tam;y++){
    let o=y*(1+tam*4); raw[o++]=0;
    for(let x=0;x<tam;x++){
      const dx=(x-cx)/(tam/2), dy=(y-cy)/(tam/2), dist=Math.sqrt(dx*dx+dy*dy);
      let r=11,g=18,b=32; // fundo escuro
      if(dist<0.92&&dist>0.78){r=14;g=165;b=233} // anel azul do holograma
      else if(dist<=0.78){r=17;g=24;b=39}
      // letra J branca no meio (haste + curva embaixo + traco em cima)
      const u=x/tam, v=y/tam;
      const haste=u>0.56&&u<0.70&&v>0.24&&v<0.68;
      const topo=u>0.36&&u<0.70&&v>0.24&&v<0.36;
      const curva=v>0.62&&v<0.76&&u>0.34&&u<0.70&&!(u>0.46&&u<0.56&&v>0.68);
      const pe=u>0.34&&u<0.46&&v>0.56&&v<0.70;
      if(haste||topo||curva||pe){r=249;g=250;b=251}
      raw[o++]=r;raw[o++]=g;raw[o++]=b;raw[o++]=255;
    }
  }
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(tam,0);ihdr.writeUInt32BE(tam,4);ihdr[8]=8;ihdr[9]=6;
  const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),_chunkPng('IHDR',ihdr),_chunkPng('IDAT',zlib.deflateSync(raw,{level:9})),_chunkPng('IEND',Buffer.alloc(0))]);
  _iconesCache[tam]=png; return png;
}
app.get('/icon-192.png',(req,res)=>res.type('image/png').send(iconePng(192)));
app.get('/icon-512.png',(req,res)=>res.type('image/png').send(iconePng(512)));
app.get('/manifest.json',(req,res)=>res.json({name:'Jarves — Minha IA',short_name:'Jarves',start_url:'/',display:'standalone',background_color:'#0b1220',theme_color:'#111827',icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'},{src:'/icon.svg',sizes:'any',type:'image/svg+xml',purpose:'any'}],id:'/',lang:'pt-BR',description:'Jarves, a IA do Senhor Chefe'}));
app.get('/icon.svg',(req,res)=>res.type('image/svg+xml').send('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#111827"/><text x="50" y="68" font-size="54" text-anchor="middle">J</text></svg>'));
// v155: objeto holograma recortado (transparente) — so ele move no toque
const _objCache={};
app.get('/holo-obj/:nome.webp',(req,res)=>{
  const nome=String(req.params.nome||'').replace(/[^a-z0-9-]/gi,'');
  if(!HOLO_OBJ[nome])return res.status(404).json({error:'objeto nao encontrado'});
  if(!_objCache[nome])_objCache[nome]=Buffer.from(HOLO_OBJ[nome],'base64');
  res.set({'Content-Type':'image/webp','Cache-Control':'public, max-age=31536000, immutable','Content-Length':_objCache[nome].length});
  return res.send(_objCache[nome]);
});
app.get('/sw.js',(req,res)=>res.set({'Cache-Control':'no-store, no-cache, must-revalidate','Service-Worker-Allowed':'/'}).type('application/javascript').send("self.addEventListener('install',e=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==('jarves-'+VERSAO_JARVES)).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));self.addEventListener('install',e=>e.waitUntil(caches.open('jarves-'+VERSAO_JARVES).then(c=>c.addAll(['/','/manifest.json','/icon-192.png','/icon-512.png','/holo-obj/moto.webp','/holo-obj/relogio.webp','/holo-obj/bicicleta.webp','/holo-obj/casa.webp','/holo-obj/carro.webp','/holo-obj/robo.webp','/holo/bonequinho.webp?v='+VERSAO_JARVES+'']))));self.addEventListener('fetch',e=>{if(e.request.method==='GET')e.respondWith(fetch(e.request).catch(()=>caches.match(e.request).then(r=>r||caches.match('/'))))});"));
app.get('/', (req,res)=>res.set({'Cache-Control':'no-cache, must-revalidate'}).type('html').send(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#111827"><title>Jarves — Minha IA</title><link rel="manifest" href="/manifest.json"><link rel="icon" href="/icon.svg"><link rel="apple-touch-icon" href="/icon-192.png"><style>*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#0b1220;color:#f9fafb;height:100dvh;display:flex;flex-direction:column}header{padding:16px;background:#111827}header small{display:block;color:#9ca3af}#chat{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:10px}.msg{max-width:88%;padding:12px 14px;border-radius:18px;line-height:1.45;white-space:pre-wrap}.eu{align-self:flex-end;background:#2563eb}.ia{align-self:flex-start;background:#1f2937}form{display:flex;flex-wrap:wrap;gap:8px;padding:12px;background:#111827}#text{flex:1 1 100%;order:-1;border:1px solid #374151;background:#0b1220;color:#fff;border-radius:999px;padding:14px;font-size:16px}button{border:0;border-radius:999px;padding:10px 16px;min-height:44px;background:#22c55e;font-weight:700}#install{display:none;margin:10px 16px 0;padding:12px;background:#14532d;color:#fff}#bolha{position:fixed;right:16px;bottom:92px;width:58px;height:58px;border-radius:50%;background:#2563eb;color:#fff;font-size:26px;box-shadow:0 6px 20px #0008;z-index:9;transition:all .35s}#bolha.escutando{background:#0891b2;box-shadow:0 0 0 6px #22d3ee55,0 0 28px #22d3ee;animation:pulso 1.6s infinite}#bolha.ativa{width:150px;height:150px;font-size:64px;background:radial-gradient(circle,#38bdf8,#1d4ed8);box-shadow:0 0 0 10px #38bdf855,0 0 60px #38bdf8}@keyframes pulso{50%{box-shadow:0 0 0 12px #22d3ee33,0 0 36px #22d3ee}}#escutaBar{display:none;margin:10px 16px 0;padding:12px;border-radius:14px;background:#164e63;color:#ecfeff;position:relative;z-index:2}#escutaBar button{background:#f87171;color:#fff;margin-left:8px}#arq{display:none!important}#atalhos{display:flex;gap:8px;overflow-x:auto;padding:10px 12px;background:#0b1220}#atalhos button{flex:0 0 auto;background:#1f2937;color:#f9fafb;font-weight:600}body{background:radial-gradient(circle at 50% 30%,#0a2a4a,#020617 70%)}h1{color:#38bdf8;text-shadow:0 0 18px #0ea5e9}.msg{border:1px solid #0ea5e955;box-shadow:0 0 14px #0ea5e933;background-color:rgba(31,41,55,.88)}.eu{background-color:rgba(37,99,235,.92)}#holo{position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;opacity:.6}header,#chat,#atalhos,form,#install{position:relative;z-index:1}header,form{background:rgba(17,24,39,.9)}#atalhos{background:rgba(11,18,32,.75)}header{padding:5px 12px;background:rgba(2,12,27,.45);backdrop-filter:blur(4px);display:flex;gap:10px;align-items:baseline}header small{font-size:11px;letter-spacing:1px;color:#7dd3fc}#palco{position:fixed;top:44px;left:12px;z-index:2;pointer-events:none;max-width:70vw}#palcoTitulo,#etapas,#rotulos3d,#fazendo{display:none!important}#holoToque{position:fixed;left:0;right:0;top:calc(40px + 19dvh);bottom:148px;z-index:2;touch-action:none}#holoBotoes{position:fixed;right:10px;bottom:158px;z-index:4;display:flex;gap:8px}#holoBotoes button{width:44px;height:44px;border-radius:50%;background:rgba(8,47,73,.72);border:1px solid #0ea5e988;color:#e0f2fe;font-size:19px;padding:0;min-height:44px}#palcoTitulo{color:#7dd3fc;font-weight:700;text-shadow:0 0 14px #0ea5e9;font-size:15px}#etapas{display:none;margin-top:5px;flex-direction:row;flex-wrap:wrap;gap:3px;max-width:92vw}.etapa{color:#bae6fd;background:rgba(8,47,73,.55);border:1px solid #0ea5e966;border-radius:999px;padding:2px 7px;font-size:10px;width:fit-content;opacity:0;transform:translateX(-8px);transition:all .4s}.etapa.on{opacity:1;transform:none}.etapa.feita{color:#052e16;background:#22d3ee;border-color:#22d3ee;font-weight:700}#telinha{position:fixed;left:8px;bottom:124px;z-index:3;width:min(44vw,240px);background:rgba(2,12,27,.72);border:1px solid #0ea5e988;border-radius:16px;box-shadow:0 0 24px #0ea5e944;backdrop-filter:blur(6px);overflow:hidden}#telinhaTop{display:flex;justify-content:space-between;align-items:center;padding:6px 10px;color:#7dd3fc;font-size:12px;font-weight:700;background:rgba(8,47,73,.6)}#telinhaBtn{background:#164e63;color:#ecfeff;min-height:28px;padding:2px 12px;font-size:14px}#chat{flex:none;height:19dvh;max-height:150px;padding:8px;gap:6px}#telinha.min #chat{display:none}#telinha.grande{width:min(92vw,520px)}#telinha.grande #chat{height:62dvh;max-height:none}.msg{max-width:94%;padding:7px 10px;font-size:13.5px;border-radius:13px}#atalhos{position:fixed;left:0;right:0;bottom:76px;z-index:2;padding:6px 10px;background:transparent}#atalhos button{background:rgba(8,47,73,.72);border:1px solid #0ea5e955;font-size:12px;min-height:34px;padding:5px 11px}form{position:fixed;left:0;right:0;bottom:0;z-index:3;padding:8px 10px calc(8px + env(safe-area-inset-bottom));background:rgba(2,12,27,.78);backdrop-filter:blur(6px);flex-wrap:nowrap;align-items:center}#text{flex:1 1 auto;order:0;padding:11px 14px;min-width:0}form button{min-height:42px;padding:8px 12px}#mic{flex:0 0 auto}#enviar{flex:0 0 auto}#bolha{bottom:190px;right:12px;width:52px;height:52px}#holo{opacity:.95}#holo3d{position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;display:none}#rotulos3d{position:fixed;inset:0;z-index:2;pointer-events:none;overflow:hidden}.rotulo3d{position:absolute;left:0;top:0;background:rgba(2,18,36,.85);border:1px solid rgba(56,189,248,.85);color:#cdefff;border-radius:8px;padding:3px 9px;font-size:11px;font-weight:700;letter-spacing:.4px;white-space:nowrap;opacity:0;box-shadow:0 0 14px rgba(14,165,233,.45)}.rotulo3d.entrando{border-color:#34d399;color:#a7f3d0}#holoFoto{position:fixed;inset:0;width:100%;height:100%;object-fit:contain;object-position:center 30%;z-index:1;pointer-events:none;opacity:0;will-change:clip-path,transform,opacity,filter}#holoFoto.on{opacity:1}#fichaVeiculo{position:fixed;right:8px;top:52px;z-index:3;width:min(40vw,215px);background:rgba(2,18,36,.78);border:1px solid rgba(56,189,248,.85);border-radius:14px;padding:10px 12px;color:#e0f2fe;font-size:12px;line-height:1.55;box-shadow:0 0 24px rgba(14,165,233,.35);backdrop-filter:blur(6px);display:none}#fichaVeiculo b{color:#7dd3fc;font-size:14px}#fichaVeiculo .fonte{color:#93c5fd;font-size:10px;margin-top:6px}#trabalhando{position:fixed;top:36px;left:8px;right:auto;width:min(54vw,300px);height:19dvh;min-height:150px;max-height:190px;box-shadow:0 10px 28px rgba(0,0,0,.42),inset 0 0 0 1px rgba(125,211,252,.16);z-index:2;display:flex;align-items:center;gap:10px;background:rgba(2,12,27,.55);border:1px solid #0ea5e966;border-radius:16px;overflow:hidden;backdrop-filter:blur(5px);pointer-events:none}#trabalhando img{height:100%;width:100%;object-fit:cover;object-position:34% center;background:radial-gradient(circle at 50% 45%,#082f49,#020617 72%)}#fazendo{color:#e0f2fe;font-size:14px;font-weight:700;line-height:1.35;padding-right:10px;text-shadow:0 0 12px #0ea5e9}#fazendo small{display:block;color:#7dd3fc;font-size:11px;letter-spacing:1px;margin-bottom:4px}#labFundo{position:fixed;top:calc(40px + 19dvh);bottom:148px;left:0;right:0;z-index:0;pointer-events:none;background:radial-gradient(ellipse 58% 15% at 50% 90%,rgba(14,165,233,.30),transparent 72%),radial-gradient(circle at 50% 40%,rgba(8,74,140,.34),transparent 64%),linear-gradient(180deg,rgba(2,14,30,.18),rgba(1,7,18,.78));border-top:1px solid rgba(56,189,248,.12)}#labFundo:before{content:'';position:absolute;left:4%;right:4%;bottom:2.5%;height:15%;background:linear-gradient(180deg,rgba(18,52,84,.72),rgba(3,13,27,.94));clip-path:polygon(7% 0,93% 0,100% 78%,0 78%);border-top:1px solid rgba(186,230,253,.35)}#labFundo:after{content:'';position:absolute;left:50%;bottom:9.5%;width:min(52vw,290px);height:32px;transform:translateX(-50%);border:2px solid rgba(56,189,248,.62);border-radius:50%;box-shadow:0 0 30px rgba(14,165,233,.62),inset 0 0 24px rgba(14,165,233,.45);background:radial-gradient(ellipse at center,rgba(224,242,254,.85),rgba(56,189,248,.28) 38%,transparent 72%)}#holoFundoFoto{position:fixed;top:calc(40px + 19dvh);bottom:148px;left:0;right:0;width:100%;height:calc(100dvh - 19dvh - 188px);object-fit:cover;object-position:center 82%;z-index:0;pointer-events:none;opacity:0;filter:blur(5px) brightness(.52) saturate(.82);-webkit-mask-image:linear-gradient(180deg,transparent 46%,#000 74%);mask-image:linear-gradient(180deg,transparent 46%,#000 74%)}#holoFoto,#holoFotoEco{position:fixed;top:calc(40px + 19dvh);bottom:148px;left:0;right:0;width:100%;height:calc(100dvh - 19dvh - 188px);object-fit:contain;object-position:center 44%;pointer-events:none;opacity:0;mix-blend-mode:screen;transform-origin:50% 58%;will-change:transform,opacity}#holoFoto{z-index:2;filter:brightness(1.14) contrast(1.08) drop-shadow(0 18px 24px rgba(14,165,233,.30))}#holoFotoEco{z-index:1;filter:blur(7px) brightness(1.25);opacity:0}#holoFoto.on{opacity:1}#palco{top:calc(40px + 19dvh + 6px)}#fichaVeiculo{display:none!important}#telinha{width:min(34vw,180px);max-height:20dvh}#telinha #chat{height:8.5dvh}#labFundo{left:8px;right:8px;border:1px solid rgba(56,189,248,.22);border-radius:16px;box-shadow:inset 0 0 42px rgba(14,165,233,.12),0 12px 30px rgba(0,0,0,.35)}#holoFoto,#holoFotoEco,#holoFundoFoto{left:8px;right:8px;width:calc(100% - 16px);border-radius:16px}#palco{left:16px}@media(max-width:480px){#foto,#tela,#alarmeBtn{display:none}#telinha{bottom:124px}}body[data-qualidade="economica"] header{backdrop-filter:none;-webkit-backdrop-filter:none}body[data-qualidade="economica"] .msg{box-shadow:none}body[data-qualidade="economica"] h1{text-shadow:none}body[data-qualidade="economica"] #bolha{box-shadow:none}body[data-qualidade="economica"] #palcoTitulo{text-shadow:none}body[data-qualidade="alta"] header{backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}body[data-qualidade="alta"] .msg{box-shadow:0 0 22px #0ea5e955}body[data-qualidade="alta"] h1{text-shadow:0 0 26px #0ea5e9}
/* v238 robo vivo */
#roboVivo{position:absolute;left:2px;bottom:0;height:98%;width:auto;max-width:46%;z-index:3;pointer-events:auto;cursor:pointer;filter:drop-shadow(0 0 10px rgba(56,189,248,.55))}
#trabalhando{position:fixed}
#roboVivo .rv-linha{stroke:#7dd3fc;stroke-width:2;fill:none;stroke-linecap:round}
#roboVivo .rv-tatu{stroke:#38bdf8;stroke-width:1.4;fill:none;opacity:.75;stroke-linecap:round}
#rvCorpo{transform-box:fill-box;transform-origin:50% 100%;animation:rvRespira 3.8s ease-in-out infinite}
#rvCabeca{transform-box:fill-box;transform-origin:50% 88%}
#rvCabecaInner{transform-box:fill-box;transform-origin:50% 88%;transform:rotate(calc(var(--rv-cabeca,0)*1deg)) translateY(calc(var(--rv-boca,0)*1.6px))}
#rvBracoE,#rvBracoD{transform-box:fill-box}
#rvBracoE{transform-origin:88% 8%}
#rvBracoD{transform-origin:12% 8%}
#rvBracoEInner{transform-box:fill-box;transform-origin:88% 8%;transform:rotate(calc(var(--rv-gesto-e,0)*1deg))}
#rvBracoDInner{transform-box:fill-box;transform-origin:12% 8%;transform:rotate(calc(var(--rv-gesto-d,0)*1deg))}
.rv-olho{transform-box:fill-box;transform-origin:center;animation:rvPisca 4.9s infinite}
#rvBoca{transform-box:fill-box;transform-origin:center;transform:scaleY(calc(.16 + var(--rv-boca,0)*1.65))}
#rvNucleo{transform-box:fill-box;transform-origin:center;animation:rvNucleo 2.6s ease-in-out infinite}
.rv-anel{opacity:0;transform-box:fill-box;transform-origin:center}
.rv-onda{opacity:0}
.rv-engrenagem{opacity:0;transform-box:fill-box;transform-origin:center}
body[data-robo="pronta"] #rvCabeca{animation:rvCabecaPronta 5.2s ease-in-out infinite}
body[data-robo="ouvindo"] #rvCabeca{animation:rvCabecaOuvindo 1.7s ease-in-out infinite}
body[data-robo="ouvindo"] #rvBracoE{animation:rvBracoOuvindo .7s ease-out forwards}
body[data-robo="ouvindo"] .rv-anel{animation:rvAnel 1.5s ease-out infinite}
body[data-robo="ouvindo"] .rv-onda{animation:rvOnda 1.5s ease-in-out infinite}
body[data-robo="pensando"] #rvCabeca{animation:rvCabecaPensando 2.4s ease-in-out infinite}
body[data-robo="pensando"] #rvBracoD{animation:rvBracoPensando .7s ease-out forwards}
body[data-robo="pensando"] .rv-engrenagem{opacity:.95;animation:rvGira 2.8s linear infinite}
body[data-robo="pensando"] .rv-olho{transform:translate(2.5px,-2.5px)}
body[data-robo="falando"] #rvCabeca{animation:rvCabecaFalando 1.15s ease-in-out infinite}
body[data-robo="falando"] #rvBracoD{animation:rvBracoDFalando 1.35s ease-in-out infinite}
body[data-robo="falando"] #rvBracoE{animation:rvBracoEFalando 1.7s ease-in-out infinite}
body[data-robo="falando"] .rv-onda{animation:rvOnda 1.1s ease-in-out infinite}
body[data-robo="acenando"] #rvBracoD{animation:rvAcena .55s ease-in-out 3}
body[data-robo="acenando"] #rvCabeca{animation:rvCabecaFalando .8s ease-in-out 2}
body[data-qualidade="economica"] #roboVivo *{animation-duration:6s}
@keyframes rvRespira{50%{transform:scale(1.012,1.02) translateY(-1px)}}
@keyframes rvPisca{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}
@keyframes rvNucleo{50%{transform:scale(1.18);opacity:.75}}
@keyframes rvCabecaPronta{0%,100%{transform:rotate(-1.6deg)}50%{transform:rotate(1.8deg) translateY(1px)}}
@keyframes rvCabecaOuvindo{0%,100%{transform:rotate(-7deg) translate(-2px,1px)}50%{transform:rotate(-4deg) translate(-1px,3px)}}
@keyframes rvCabecaPensando{0%,100%{transform:rotate(6deg) translateY(-1px)}50%{transform:rotate(3deg) translateY(2px)}}
@keyframes rvCabecaFalando{0%,100%{transform:rotate(-2.4deg)}50%{transform:rotate(2.6deg) translateY(1.5px)}}
@keyframes rvBracoOuvindo{to{transform:rotate(-118deg)}}
@keyframes rvBracoPensando{to{transform:rotate(104deg)}}
@keyframes rvBracoDFalando{0%,100%{transform:rotate(6deg)}35%{transform:rotate(-24deg)}65%{transform:rotate(-8deg)}}
@keyframes rvBracoEFalando{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(17deg)}}
@keyframes rvAcena{0%,100%{transform:rotate(-128deg)}50%{transform:rotate(-104deg)}}
@keyframes rvAnel{0%{opacity:.9;transform:scale(.65)}100%{opacity:0;transform:scale(1.5)}}
@keyframes rvOnda{0%,100%{opacity:.15}50%{opacity:.95}}
@keyframes rvGira{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){#roboVivo *{animation:none!important}}
</style></head><body><canvas id="holo"></canvas><div id="labFundo" aria-hidden="true"></div><img id="holoFundoFoto" alt="" aria-hidden="true"><img id="holoFotoEco" alt="" aria-hidden="true"><img id="holoFoto" alt="" aria-hidden="true"><canvas id="holo3d"></canvas><div id="rotulos3d"></div><header><b>⚙️ Jarves</b><small id="reguaHud">${VERSAO_JARVES} · pronta</small></header><div id="trabalhando"><img src="/holo/bonequinho.webp?v=${VERSAO_JARVES}" alt=""><svg id="roboVivo" viewBox="0 0 220 250" role="img" aria-label="Robô Jarves interagindo" title="Toca no robô"><defs><linearGradient id="rvMetal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bae6fd"/><stop offset=".45" stop-color="#38bdf8"/><stop offset="1" stop-color="#075985"/></linearGradient><linearGradient id="rvColete" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#164e63"/><stop offset="1" stop-color="#082f49"/></linearGradient></defs>
<g class="rv-engrenagem"><circle cx="176" cy="34" r="13" fill="none" stroke="#7dd3fc" stroke-width="5" stroke-dasharray="6 5"/><circle cx="176" cy="34" r="4" fill="#bae6fd"/></g>
<g class="rv-engrenagem"><circle cx="198" cy="62" r="9" fill="none" stroke="#38bdf8" stroke-width="4" stroke-dasharray="5 4"/><circle cx="198" cy="62" r="3" fill="#bae6fd"/></g>
<path class="rv-onda rv-linha" d="M178 58 q14 16 0 34"/><path class="rv-onda rv-linha" d="M190 48 q20 26 0 54" style="animation-delay:.25s"/>
<g id="rvCorpo">
<g id="rvBracoE"><g id="rvBracoEInner"><path d="M70 154 L42 196 L34 224" stroke="url(#rvMetal)" stroke-width="17" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path class="rv-tatu" d="M62 166 q-12 12 -18 30 M56 176 q8 4 4 14"/><circle cx="33" cy="228" r="10" fill="url(#rvMetal)"/><path class="rv-linha" d="M27 236 l-4 8 M34 238 l0 9 M41 236 l5 8"/></g></g>
<g id="rvBracoD"><g id="rvBracoDInner"><path d="M150 154 L180 194 L188 222" stroke="url(#rvMetal)" stroke-width="17" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path class="rv-tatu" d="M158 166 q13 12 19 30 M164 176 q-8 4 -4 14"/><circle cx="189" cy="226" r="10" fill="url(#rvMetal)"/><path class="rv-linha" d="M183 234 l-5 8 M190 236 l0 9 M197 234 l4 8"/></g></g>
<path d="M64 250 L70 152 Q110 130 150 152 L156 250 Z" fill="url(#rvColete)" stroke="#7dd3fc" stroke-width="2"/>
<path d="M82 148 L96 196 M138 148 L124 196" stroke="#0ea5e9" stroke-width="7" stroke-linecap="round"/>
<rect x="76" y="202" width="24" height="18" rx="3" fill="#0c4a6e" stroke="#38bdf8"/><rect x="120" y="202" width="24" height="18" rx="3" fill="#0c4a6e" stroke="#38bdf8"/>
<path class="rv-tatu" d="M88 162 q10 10 22 2 q12 8 22-2 M92 188 q18 10 36 0"/>
<circle id="rvNucleo" cx="110" cy="178" r="11" fill="#e0f2fe" stroke="#38bdf8" stroke-width="3"/>
<path d="M64 250 L156 250 L152 228 L68 228 Z" fill="#155e75" opacity=".9"/><path class="rv-tatu" d="M74 240 h72 M110 228 v22"/>
<rect x="99" y="106" width="22" height="24" rx="6" fill="url(#rvMetal)"/>
<g id="rvCabeca"><g id="rvCabecaInner">
<circle class="rv-anel" cx="67" cy="70" r="17" fill="none" stroke="#22d3ee" stroke-width="2"/><circle class="rv-anel" cx="153" cy="70" r="17" fill="none" stroke="#22d3ee" stroke-width="2" style="animation-delay:.4s"/>
<circle cx="67" cy="70" r="10" fill="url(#rvMetal)" stroke="#bae6fd"/><circle cx="153" cy="70" r="10" fill="url(#rvMetal)" stroke="#bae6fd"/>
<path d="M110 12 C142 12 154 38 152 68 C150 96 134 116 110 116 C86 116 70 96 68 68 C66 38 78 12 110 12 Z" fill="url(#rvMetal)" opacity=".92" stroke="#bae6fd" stroke-width="2"/>
<ellipse cx="110" cy="72" rx="31" ry="36" fill="#082f49" opacity=".94"/>
<path class="rv-tatu" d="M84 34 q26-14 52 0 M88 26 q22-10 44 0"/>
<path class="rv-linha" d="M86 58 q10-6 19-1 M115 57 q10-5 19 1"/>
<ellipse class="rv-olho" cx="96" cy="68" rx="6" ry="7" fill="#a5f3fc"/><ellipse class="rv-olho" cx="124" cy="68" rx="6" ry="7" fill="#a5f3fc"/>
<ellipse id="rvBoca" cx="110" cy="94" rx="13" ry="7" fill="#22d3ee"/>
<path class="rv-linha" d="M94 106 q16 7 32 0"/>
</g></g></g></svg><div id="fazendo"><small>⚙️ JARVES TRABALHANDO</small><span id="fazendoTxt">Pronta, Senhor Chefe — manda a ordem que eu mostro em 3D aqui embaixo.</span></div></div><button id="install">Instalar no celular</button><div id="escutaBar">🎙️ <b>Escuta ligada</b> — microfone aberto enquanto a Jarves estiver aberta. Fala <b>“Jarves”</b> que eu acordo.<button type="button" id="escutaOff">Desligar escuta</button></div><div id="fichaVeiculo"></div><div id="palco"><div id="estadoAudio" style="color:#a5f3fc;background:rgba(8,47,73,.65);border:1px solid #22d3ee88;border-radius:999px;padding:4px 12px;font-size:13px;font-weight:700;width:fit-content;margin-bottom:6px">⚙️ Pronta, Senhor Chefe</div><div id="palcoTitulo">🧊 Palco da Jarves — manda “criar” alguma coisa</div><div id="etapas"></div></div><div id="holoToque" aria-hidden="true"></div><div id="holoBotoes"><button type="button" id="holoDesmontar" title="Montar/desmontar">🧩</button><button type="button" id="holoReset" title="Voltar">⟲</button></div><div id="telinha" class="min"><div id="telinhaTop"><span>💬 Conversa</span><span><button type="button" id="telinhaGrande" title="Expandir">⛶</button> <button type="button" id="telinhaBtn" title="Minimizar">–</button></span></div><main id="chat"><div class="msg ia">Fala, Senhor Chefe. Sou tua IA. Manda tua pergunta ou toca num atalho aqui embaixo. Fala “ajuda” que eu mostro tudo que sei fazer.</div></main></div><nav id="atalhos"><button type="button" data-cmd="ajuda">❓ Ajuda</button><button type="button" data-cmd="meu dia">☀️ Meu dia</button><button type="button" data-cmd="minhas 3 ações de hoje">🎯 3 ações de hoje</button><button type="button" data-cmd="que horas são">🕐 Que horas</button><button type="button" data-cmd="meus alarmes">⏰ Meus alarmes</button><button type="button" data-cmd="minhas tarefas">📋 Minhas tarefas</button><button type="button" data-cmd="resultados">✅ Resultados</button><button type="button" data-cmd="avisa quando terminar">🔔 Avisar quando terminar</button><button type="button" data-cmd="cria documento">🗂️ Criar documento no Drive</button><button type="button" data-cmd="agenda trabalho amanhã às 7h: escreve 3 ideias de post pra loja de achadinhos pra casa">🗓️ Agendar trabalho</button><button type="button" data-cmd="o que tu lembra">🧠 Minha memória</button><button type="button" data-cmd="abrir youtube">▶️ YouTube</button><button type="button" data-cmd="meu instagram">📸 Meu Instagram</button><button type="button" data-cmd="minha loja">🛍️ Minha loja</button><button type="button" data-cmd="minha lista">🛒 Lista</button><button type="button" data-cmd="meu saldo">💰 Dinheiro</button><button type="button" data-cmd="calcula 20% de 150">🧮 Conta</button><button type="button" data-cmd="voz">🔊 Voz</button><button type="button" data-cmd="qualidade">🎚️ Qualidade</button><button type="button" data-cmd="meus compromissos">📅 Agenda</button><button type="button" data-cmd="minhas notas">📝 Notas</button><button type="button" data-cmd="meu backup">💾 Backup</button><button type="button" data-cmd="restaurar backup">♻️ Restaurar</button><button type="button" data-cmd="minha conversa">💬 Conversa</button><button type="button" data-cmd="copia conversa">📤 Exportar conversa</button><button type="button" data-cmd="resume esse texto">📝 Resumir texto</button><button type="button" data-cmd="traduz">🌐 Traduzir</button><button type="button" data-cmd="corrige">✍️ Corrigir texto</button><button type="button" data-cmd="hashtags fone bluetooth sem fio">#️⃣ Hashtags</button><button type="button" data-cmd="foco 25 minutos">🎯 Foco 25min</button><button type="button" data-cmd="converte 5 km em milhas">🔁 Conversor</button><button type="button" data-cmd="gera senha">🔐 Senha forte</button><button type="button" data-cmd="anúncio fone bluetooth sem fio 49,90">📣 Anúncio</button><button type="button" data-cmd="roteiro fone bluetooth sem fio 49,90">🎬 Roteiro vídeo</button><button type="button" data-cmd="lucro compro 30 vendo 50">📈 Lucro</button><button type="button" data-cmd="desconto 20% de 150">🏷️ Desconto</button><button type="button" data-cmd="meta 1000 comissão 5">🏆 Meta vendas</button><button type="button" data-cmd="plano de posts">🗓️ Plano posts</button><button type="button" data-cmd="legenda fone bluetooth 49,90">✍️ Legenda</button><button type="button" data-cmd="resposta preço fone bluetooth 49,90">💬 Resposta</button><button type="button" data-cmd="titulo fone bluetooth sem fio 49,90">🔎 Título</button><button type="button" data-cmd="bio achadinhos pra casa">🪪 Bio loja</button><button type="button" data-cmd="descrição youtube fone bluetooth sem fio 49,90">▶️ Descrição YT</button><button type="button" data-cmd="gancho fone bluetooth sem fio 49,90">🎣 Gancho vídeo</button><button type="button" data-cmd="stories fone bluetooth sem fio 49,90">📱 Stories</button><button type="button" data-cmd="minha semana">📊 Semana</button><button type="button" data-cmd="quem te criou">👑 Meu criador</button><button type="button" data-cmd="compara 500g 12,90 com 1kg 22,90">⚖️ Comparar preço</button><button type="button" data-cmd="minhas lojas">🏬 Minhas lojas</button><button type="button" data-cmd="pacote pros manos">📦 Pros manos</button><button type="button" data-cmd="montagem 3d">🧊 Holograma 3D</button><button type="button" data-cmd="sincroniza memória">🔄 Sincroniza memória</button><button type="button" data-cmd="procura aniversário">🔎 Procura</button><button type="button" data-cmd="status">📟 Status</button><button type="button" data-cmd="testa tudo">🩺 Testa tudo</button><button type="button" data-cmd="testa celular">📱 Testa celular</button><button type="button" data-cmd="orçamento vídeo de divulgação 150; capa do vídeo 50">🧾 Orçamento</button><button type="button" data-cmd="cobrança vídeo de divulgação 150">💸 Cobrança</button><button type="button" data-cmd="proposta edição de vídeo 50 em 2 dias">🤝 Proposta</button><button type="button" data-cmd="entrega vídeo de divulgação">✅ Entrega</button><button type="button" data-cmd="recibo vídeo de divulgação 150 pix">🧾 Recibo</button><button type="button" data-cmd="meus fiados">📒 Fiados</button><button type="button" data-cmd="minhas vendas">💵 Vendas</button><button type="button" data-cmd="minhas contas">📄 Contas</button><button type="button" data-cmd="meus pedidos">📦 Pedidos</button><button type="button" data-cmd="meus clientes">👥 Clientes</button><button type="button" data-cmd="meus links">🔗 Meus links</button><button type="button" data-cmd="taxa vendo 100 taxa 14% frete 20 custo 40">🧮 Taxa anúncio</button><button type="button" data-cmd="meu placar">🏅 Placar</button><button type="button" data-cmd="meu estoque">📦 Estoque</button><button type="button" data-cmd="meu cofrinho">🐷 Cofrinho</button><button type="button" data-cmd="minhas ideias">💡 Ideias</button><button type="button" data-cmd="meus aniversários">🎂 Aniversários</button><button type="button" data-cmd="status whatsapp fone bluetooth sem fio 49,90">📲 Status Whats</button><button type="button" data-cmd="link whatsapp 81999998888 quero o fone bluetooth">🔗 Link Whats</button><button type="button" data-cmd="pix copia e cola loja@exemplo.com 49,90 fone bluetooth">💠 Pix copia e cola</button><button type="button" data-cmd="oferta de 79,90 por 49,90 fone bluetooth sem fio">🔥 Oferta pronta</button><button type="button" data-cmd="cupom fone bluetooth 49,90 desconto 10% codigo CHEFE10 validade 7 dias">🎟️ Cupom pronto</button><button type="button" data-cmd="sorteio fone bluetooth sem fio em 7 dias">🎁 Sorteio pronto</button><button type="button" data-cmd="instalar jarves">📲 Instalar app</button><button type="button" data-cmd="minha fila">📥 Minha fila</button><button type="button" data-cmd="testar voz">🎙️ Testar voz</button><button type="button" data-cmd="voz masculina">🎩 Voz mordomo</button><button type="button" data-cmd="ativar escuta">👂 Ativar escuta</button><button type="button" data-cmd="ler minha tela">🖥️ Ler minha tela</button><button type="button" data-cmd="app android">📱 App Android</button><button type="button" data-cmd="alarme em 1 minuto pra testar">⏰ Alarme 1min</button><button type="button" data-cmd="assistente padrão">🤖 Assistente padrão</button><button type="button" data-cmd="conectar casa tudo">🏠 Conectar casa tudo</button><button type="button" data-cmd="administrar casa">🏠 Administrar casa</button><button type="button" data-cmd="conectar mibo">📷 Mibo Smart</button><button type="button" data-cmd="vincular google home">🏠 Google Home</button><button type="button" data-cmd="minhas câmeras">📷 Minhas câmeras</button><button type="button" data-cmd="minha casa">🏠 Minha casa</button><button type="button" data-cmd="descobrir aparelhos">🏠 Descobrir aparelhos</button><button type="button" data-cmd="ligar tv">💡 Ligar aparelho</button><button type="button" data-cmd="criar uma moto">🧊 Criar 3D</button><button type="button" data-cmd="pesquisa com fontes fone bluetooth mais vendido hoje">🔎 Pesquisa com fontes</button><button type="button" data-cmd="trabalha nisso: escreve 3 ideias de post pra loja de achadinhos pra casa">🛠️ Trabalha nisso</button><button type="button" data-cmd="trabalha em etapas: escreve a legenda do fone bluetooth; escreve as hashtags; escreve o roteiro do vídeo">🪜 Trabalha em etapas</button><button type="button" data-cmd="todo dia às 7h trabalha nisso: escreve 3 ideias de post pra loja de achadinhos pra casa">🔁 Rotina 7h</button><button type="button" data-cmd="toda segunda às 7h trabalha nisso: escreve o plano de posts da semana pra loja de achadinhos pra casa">🔁 Rotina segunda 7h</button><button type="button" data-cmd="todo dia 5 às 9h trabalha nisso: confere as contas e o resumo do mês da loja">🔁 Rotina mensal dia 5</button><button type="button" data-cmd="minhas rotinas">🔁 Minhas rotinas</button><button type="button" data-cmd="fica de olho no preço do fone bluetooth">👁️ Fica de olho</button><button type="button" data-cmd="minhas vigilâncias">👁️ Minhas vigilâncias</button><button type="button" data-cmd="pausa rotina 1">⏸️ Pausar rotina 1</button><button type="button" data-cmd="retoma rotina 1">▶️ Retomar rotina 1</button><button type="button" data-cmd="ativar modo segurança">🛡️ Modo segurança</button><button type="button" data-cmd="minhas ias">🤖 Minhas IAs</button><button type="button" data-cmd="atualizar jarves">🔄 Atualizar Jarves</button><button type="button" data-cmd="conectar todos os apps">🔗 Conectar apps</button><button type="button" data-cmd="contas conectadas">🔗 Contas conectadas</button><button type="button" data-cmd="memória permanente">🧠 Memória permanente</button><button type="button" data-cmd="agenda google">📅 Agenda Google</button><button type="button" data-cmd="meus emails">📧 Meus emails</button><button type="button" data-cmd="meus arquivos">🗂️ Meus arquivos</button><button type="button" data-cmd="meu canal">▶️ Meu canal</button><button type="button" data-cmd="meu google">🌐 Meu Google</button><button type="button" data-cmd="marca na agenda">📅 Marcar na agenda</button><button type="button" data-cmd="manda email">📧 Mandar email</button></nav><button id="bolha" title="Falar com a Jarves">⚙️</button><form id="form"><input id="text" placeholder="Escreve aqui..." autocomplete="off"><button type="button" id="mic" title="Falar">🎤 Áudio</button><button type="button" id="foto" title="Mandar foto">📷</button><input type="file" id="arq" accept="image/*" hidden><button type="button" id="tela" title="Ler minha tela">🖥️</button><button type="button" id="alarmeBtn" title="Alarme">⏰</button><button type="submit" id="enviar">Enviar ➤</button></form><script>
// v226 (Prompt Master etapa 3): modos de qualidade grafica reais e leves
// pro Galaxy A07 4GB. Padrao Equilibrada = comportamento de antes.
// Economica corta particulas/FPS/resolucao/sombras/blur; Alta reforca.
// Fica guardado no aparelho (localStorage) e aplica na hora, sem recarregar.
var JARVES_QUALIDADES={
 economica:{rotulo:'Econômica',particulas:10,particulasProjetor:8,msParado:100,msToque:33,resolucao:0.66,fatorSombra:0,descricao:'leve pro celular fraco: 10 partículas, ~10fps parado e ~30fps no toque, canvas em 0,66x, sem blur nem sombras'},
 equilibrada:{rotulo:'Equilibrada',particulas:42,particulasProjetor:26,msParado:50,msToque:16,resolucao:1,fatorSombra:1,descricao:'padrão: 42 partículas, ~20fps parado e ~60fps no toque, canvas em 1x, blur e sombras normais'},
 alta:{rotulo:'Alta',particulas:80,particulasProjetor:48,msParado:33,msToque:16,resolucao:1.5,fatorSombra:1.6,descricao:'bonita e mais pesada: 80 partículas, ~30fps parado e ~60fps no toque, canvas até 1,5x, blur e sombras reforçados'}
};
var jarvesQualidadeModo='equilibrada';
try{var _qSalva=localStorage.getItem('jarves-qualidade');if(_qSalva&&JARVES_QUALIDADES[_qSalva])jarvesQualidadeModo=_qSalva}catch(e){}
var jarvesQualidade=JARVES_QUALIDADES[jarvesQualidadeModo];
function aplicarQualidade(modo){
 if(!JARVES_QUALIDADES[modo])modo='equilibrada';
 jarvesQualidadeModo=modo;jarvesQualidade=JARVES_QUALIDADES[modo];
 try{localStorage.setItem('jarves-qualidade',modo)}catch(e){}
 try{if(document.body)document.body.dataset.qualidade=modo}catch(e){}
 try{if(window.__jarvesHoloResize)window.__jarvesHoloResize()}catch(e){}
 return jarvesQualidade;
}
function comandoQualidade(v,t){
 var tn=String(t||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[!?.]+$/,'').trim();
 var m=/^(?:qualidade(?: grafica)?|modo grafico|grafico)(?:\\s+(economica|equilibrada|alta))?$/.exec(tn);
 if(!m&&/^(?:modo|qualidade) (?:economico|economica|leve)$/.test(tn))m=[tn,'economica'];
 if(!m)return null;
 if(!m[1]){
  var atual=JARVES_QUALIDADES[jarvesQualidadeModo];
  return '🎚️ Qualidade gráfica atual: '+atual.rotulo+' ('+atual.descricao+'), Senhor Chefe.'+String.fromCharCode(10)
   +'Pra trocar, fala: “qualidade economica” (leve, economiza bateria), “qualidade equilibrada” (padrão) ou “qualidade alta” (mais bonita, mais pesada). Fica guardado neste aparelho.';
 }
 var q=aplicarQualidade(m[1]);
 return '🎚️ Qualidade '+q.rotulo+' ligada, Senhor Chefe — '+q.descricao+'. Já apliquei na hora e guardei neste aparelho; o robô em cima, o objeto embaixo e o fundo parado continuam iguais.';
}
try{if(document.body)document.body.dataset.qualidade=jarvesQualidadeModo}catch(e){}
try{['moto','bicicleta','casa','carro'].forEach(function(n){const _pre=new Image();_pre.src='/holo-obj/'+n+'.webp'})}catch(e){}iniciarHolo();sincronizarMemoria(true);setTimeout(function(){verificarVersaoNova()},1200);setInterval(function(){verificarVersaoNova()},30000);document.addEventListener('visibilitychange',function(){if(!document.hidden)verificarVersaoNova()});sincronizarRotinas();setTimeout(function(){anunciarResultados()},1200);setInterval(function(){anunciarResultados()},45000);(function(){const tl=document.getElementById('telinha'),b=document.getElementById('telinhaBtn'),g=document.getElementById('telinhaGrande');if(b)b.onclick=function(){tl.classList.toggle('min');b.textContent=tl.classList.contains('min')?'+':'–'};if(g)g.onclick=function(){tl.classList.remove('min');tl.classList.toggle('grande')};})();(function(){var f=document.getElementById('fazendoTxt'),e=document.getElementById('estadoAudio'),t=document.getElementById('palcoTitulo');function upd(){var v=(t&&/Montando|Demonstrando|conclu/i.test(t.textContent))?t.textContent:((e&&e.textContent)||'');if(f&&v)f.textContent=v.replace(/^[^A-Za-zÀ-ú]+/,'')}try{new MutationObserver(upd).observe(e,{childList:true,characterData:true,subtree:true});new MutationObserver(upd).observe(t,{childList:true,characterData:true,subtree:true})}catch(x){}upd();})();const chat=document.getElementById('chat'),form=document.getElementById('form'),text=document.getElementById('text');function gravarHistorico(t,c){try{if(!t||t==='Pensando...')return;const h=JSON.parse(localStorage.getItem('jarves-historico')||'[]');h.push({t:t,c:c,at:Date.now()});localStorage.setItem('jarves-historico',JSON.stringify(h.slice(-100)))}catch(e){}}function add(t,c,guardar){const d=document.createElement('div');d.className='msg '+c;d.textContent=t;chat.appendChild(d);chat.scrollTop=chat.scrollHeight;try{requestAnimationFrame(function(){chat.scrollTop=chat.scrollHeight});setTimeout(function(){chat.scrollTop=chat.scrollHeight},60)}catch(e){} /* v237 rola sozinho */if(guardar!==false)gravarHistorico(t,c);return d}(function(){try{const h=JSON.parse(localStorage.getItem('jarves-historico')||'[]');if(h.length){chat.innerHTML='';h.forEach(function(m){add(m.t,m.c==='eu'?'eu':'ia',false)});add('↩️ Voltei, Senhor Chefe — restaurei nossa conversa anterior ('+h.length+' mensagens guardadas neste aparelho). Fala “limpar conversa” pra apagar.','ia',false)}}catch(e){}})();function vozesPtBr(){try{return (speechSynthesis.getVoices()||[]).filter(function(v){return /^pt/i.test(v.lang||'')})}catch(e){return[]}}
function generoVoz(v){const n=((v.name||'')+' '+(v.voiceURI||'')).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');if(/(^|[^a-z])(male|masculin[oa]|homem)([^a-z]|$)/.test(n))return 'masculina';if(/(^|[^a-z])(female|feminin[oa]|mulher)([^a-z]|$)/.test(n))return 'feminina';if(/(wavenet|neural2|standard|studio)-[bd]([^a-z]|$)/.test(n))return 'masculina';if(/(wavenet|neural2|standard|studio)-[ac]([^a-z]|$)/.test(n))return 'feminina';if(/antonio|donato|fabio|humberto|julio|nicolau|valerio|felipe|rafael|daniel|ricardo|bruno|carlos|paulo|lucas|thiago|gabriel|miguel|pedro|joao|marcos|andre|fernando|rodrigo|diego|leandro|vinicius|eduardo|gustavo|henrique|alexandre|roberto|sergio|jorge|luiz|francisco|manuel|duarte|cristiano/.test(n))return 'masculina';if(/francisca|thalita|brenda|elza|giovanna|leila|leticia|manuela|yara|luciana|camila|vitoria|fernanda|maria|julia|beatriz|larissa|amanda|patricia|aline|carla|renata|tatiane|vanessa|priscila|debora|raquel|simone|adriana|cristina|fabiana|mariana|gabriela|natalia|ines|joana|marta|rita|sofia|helena|alice|laura|clara/.test(n))return 'feminina';return ''}
function pontosVoz(v){const n=((v.name||'')+' '+(v.voiceURI||'')).toLowerCase();let p=0;const lang=(v.lang||'').toLowerCase().replace('_','-');if(lang==='pt-br')p+=50;else if(lang.indexOf('pt')===0)p+=25;const g=generoVoz(v);if(g==='masculina')p+=600;else if(g==='feminina')p-=600;if(/natural|neural/.test(n))p+=60;if(/google/.test(n))p+=40;if(/microsoft/.test(n))p+=35;if(/premium|enhanced|wavenet|studio/.test(n))p+=30;if(v.localService===false)p+=10;if(/espeak|robot|compact|eloquence/.test(n))p-=80;return p}
function vozesOrdenadas(){return vozesPtBr().slice().sort(function(a,b){return pontosVoz(b)-pontosVoz(a)})}
function melhorVoz(){const lista=vozesOrdenadas();if(!lista.length)return null;let salva='',manual='';try{salva=localStorage.getItem('jarves-voz-escolhida')||'';manual=localStorage.getItem('jarves-voz-manual')||''}catch(e){}if(salva){const achada=lista.filter(function(v){return v.voiceURI===salva||v.name===salva})[0];if(achada&&(manual==='1'||generoVoz(achada)!=='feminina'))return achada}return lista[0]}
function nomeVozAtual(){const v=melhorVoz();return v?v.name:'voz padrão do aparelho'}
try{if('speechSynthesis' in window){speechSynthesis.getVoices();speechSynthesis.onvoiceschanged=function(){speechSynthesis.getVoices()}}}catch(e){}
function limparPraFalar(t){return String(t||'').replace(/https?:\\/\\/\\S+/g,'o link').replace(/[*_#>~]/g,'').replace(/[\\u{1F000}-\\u{1FAFF}\\u{2600}-\\u{27BF}\\u{FE0F}]/gu,'').replace(/\\s+/g,' ').trim()}
function resumoPraFalar(t){try{const bruto=String(t||'');const limpo=limparPraFalar(bruto);if(!limpo)return '';const linhas=bruto.split(String.fromCharCode(10)).map(function(l){return l.trim()}).filter(Boolean);const itens=(bruto.match(/(^| )([-*•·]|[0-9]+[.)]) /g)||[]).length+(bruto.split('·').length-1);const resto='O resto está na tela, Senhor Chefe.';if(limpo.length<=320&&itens<3&&linhas.length<4)return limpo;if(itens>=3||linhas.length>=5){let intro=limparPraFalar(linhas[0]||limpo);if(intro.length<40&&linhas[1])intro=(intro+' '+limparPraFalar(linhas[1])).trim();if(intro.length>220){let c=intro.lastIndexOf(' ',220);intro=intro.slice(0,c>80?c:220).trim()}return intro+(/[.!?…]$/.test(intro)?' ':'. ')+resto}const frases=limpo.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g)||[limpo];let falado='';for(let i=0;i<frases.length;i++){const f=frases[i].trim();if(falado&&(falado.length+f.length+1)>320)break;falado=(falado+' '+f).trim()}if(!falado)falado=limpo.slice(0,320);return falado+(/[.!?…]$/.test(falado)?' ':'. ')+resto}catch(e){return limparPraFalar(t).slice(0,320)}}
// v238: robo vivo — boca/gestos sincronizados com ouvir/pensar/falar.
var roboVivoEstado='pronta',roboBocaAtual=0,roboFalaAte=0,roboFalaInicio=0,roboAnalisador=null,roboDadosAudio=null,roboRafId=0,roboUltimoQuadro=0,roboPulsoAte=0;
function roboEl(){return document.getElementById('roboVivo')}
function roboDefinirEstado(modo){try{if(['ouvindo','pensando','falando','pronta','acenando'].indexOf(modo)<0)modo='pronta';roboVivoEstado=modo;document.body.dataset.robo=modo;const el=roboEl();if(el)el.dataset.estado=modo;if(modo!=='falando')roboFalaAte=0;roboIniciarLoop()}catch(e){}}
function roboEstimativaMs(texto){const n=String(texto||'').length;return Math.min(30000,Math.max(900,n*62))}
function roboFalarTexto(texto){try{roboFalaInicio=Date.now();roboFalaAte=roboFalaInicio+roboEstimativaMs(texto);roboDefinirEstado('falando')}catch(e){}}
function roboPulsoBoca(){roboPulsoAte=Date.now()+260;roboIniciarLoop()}
function roboNivelAudio(agora){try{if(roboAnalisador&&roboDadosAudio){roboAnalisador.getByteTimeDomainData(roboDadosAudio);let soma=0;for(let i=0;i<roboDadosAudio.length;i++){const d=(roboDadosAudio[i]-128)/128;soma+=d*d}const rms=Math.sqrt(soma/roboDadosAudio.length);return Math.min(1,rms*4.2)}}catch(e){}
 if(roboVivoEstado==='falando'&&agora<roboFalaAte){const t=(agora-roboFalaInicio)/1000;const silaba=Math.abs(Math.sin(t*13.5))*Math.abs(Math.sin(t*3.7+1));return .18+silaba*.82}
 if(agora<roboPulsoAte)return .9;return 0}
function roboQuadro(ts){roboRafId=0;const el=roboEl();if(!el)return;const economica=(typeof jarvesQualidadeModo!=='undefined'&&jarvesQualidadeModo==='economica');const intervalo=economica?100:33;
 if(ts-roboUltimoQuadro<intervalo){roboRafId=requestAnimationFrame(roboQuadro);return}roboUltimoQuadro=ts;const agora=Date.now();
 const alvo=document.hidden?0:roboNivelAudio(agora);roboBocaAtual+=(alvo-roboBocaAtual)*(alvo>roboBocaAtual?.55:.28);if(roboBocaAtual<.015)roboBocaAtual=0;
 const t=agora/1000;const falando=roboVivoEstado==='falando';
 el.style.setProperty('--rv-boca',roboBocaAtual.toFixed(3));
 el.style.setProperty('--rv-cabeca',(falando?Math.sin(t*4.4)*2.2*roboBocaAtual:0).toFixed(2));
 el.style.setProperty('--rv-gesto-d',(falando?Math.sin(t*5.1)*9*roboBocaAtual:0).toFixed(2));
 el.style.setProperty('--rv-gesto-e',(falando?Math.cos(t*4.2)*7*roboBocaAtual:0).toFixed(2));
 if(roboVivoEstado!=='pronta'||roboBocaAtual>0)roboRafId=requestAnimationFrame(roboQuadro)}
function roboIniciarLoop(){try{if(!roboRafId&&!document.hidden)roboRafId=requestAnimationFrame(roboQuadro)}catch(e){}}
function roboLigarAudio(audio){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return false;if(!window.__jarvesCtxAudio)window.__jarvesCtxAudio=new AC();const ctx=window.__jarvesCtxAudio;if(ctx.state==='suspended'){const pr=ctx.resume();if(pr&&pr.catch)pr.catch(function(){})}if(ctx.state!=='running')return false;
 const fonte=ctx.createMediaElementSource(audio);const an=ctx.createAnalyser();an.fftSize=256;an.smoothingTimeConstant=.55;fonte.connect(an);an.connect(ctx.destination);roboAnalisador=an;roboDadosAudio=new Uint8Array(an.fftSize);roboIniciarLoop();return true}catch(e){return false}}
try{document.addEventListener('visibilitychange',function(){if(!document.hidden)roboIniciarLoop()});
 const _rv=roboEl();if(_rv)_rv.addEventListener('click',function(){roboDefinirEstado('acenando');setTimeout(function(){if(roboVivoEstado==='acenando')roboDefinirEstado('pronta')},1750);try{if(typeof falar==='function')falar('Às suas ordens, Senhor Chefe.')}catch(e){}});
 document.body.dataset.robo='pronta'}catch(e){}

function falarAparelho(t,forcar){try{if(!forcar&&localStorage.getItem('jarves-voz')==='off'){estadoAudio('pronta');return}const limpo=resumoPraFalar(t); /* v237 */if(!limpo){estadoAudio('pronta');return}const voz=melhorVoz();const partes=limpo.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g)||[limpo];let fila=[];partes.forEach(function(p){p=p.trim();while(p.length>180){let corte=p.lastIndexOf(' ',180);if(corte<60)corte=180;fila.push(p.slice(0,corte).trim());p=p.slice(corte).trim()}if(p)fila.push(p)});const generoAtual=voz?generoVoz(voz):'';fila.slice(0,12).forEach(function(p){const u=new SpeechSynthesisUtterance(p);u.lang='pt-BR';if(voz)u.voice=voz;u.pitch=generoAtual==='masculina'?0.82:(generoAtual==='feminina'?0.78:0.8);u.rate=1.22;u.volume=1;u.onstart=function(){roboFalarTexto(p)};u.onboundary=function(){roboPulsoBoca()};u.onend=function(){if(!speechSynthesis.speaking&&!speechSynthesis.pending)estadoAudio('pronta')};u.onerror=function(){estadoAudio('pronta')};speechSynthesis.speak(u)})}catch(e){}}

function fonteVoz(){try{return localStorage.getItem('jarves-voz-fonte')||'servidor'}catch(e){return 'servidor'}}
let filaAudioServidor=Promise.resolve();
function estadoAudio(modo,detalhe){try{const el=document.getElementById('estadoAudio');if(!el)return;const mapa={ouvindo:'👂 Ouvindo…',pensando:'🧠 Pensando…',falando:'🎙️ Falando…',pronta:'⚙️ Pronta, Senhor Chefe'};el.textContent=(mapa[modo]||mapa.pronta)+(detalhe?' '+detalhe:'');window.__jarvesEstadoAudio=modo;if(typeof roboDefinirEstado==='function')roboDefinirEstado(modo)}catch(e){}}
const cacheAudioCliente=new Map();
function dividirFala(limpo){const frases=limpo.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g)||[limpo];const partes=[];frases.forEach(function(f){f=f.trim();while(f.length>110){let corte=f.lastIndexOf(',',110);if(corte<50)corte=f.lastIndexOf(' ',110);if(corte<50)corte=110;partes.push(f.slice(0,corte+1).trim());f=f.slice(corte+1).trim()}if(f)partes.push(f)});/* v231: primeira frase curta = comeca a falar antes */if(partes.length&&partes[0].length>64){let c=partes[0].lastIndexOf(',',64);if(c<28)c=partes[0].lastIndexOf(' ',64);if(c>=28){partes.splice(0,1,partes[0].slice(0,c+1).trim(),partes[0].slice(c+1).trim())}}return partes.slice(0,10)}
function buscarAudio(texto,tentativa){tentativa=tentativa||0;if(cacheAudioCliente.has(texto))return cacheAudioCliente.get(texto);const promessa=fetch('/voz',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:texto})}).then(async function(r){if(!r.ok)throw new Error('voz servidor '+r.status);const blob=await r.blob();if(!blob||blob.size<1000)throw new Error('audio vazio');blob.__voz=r.headers.get('X-Jarves-Voz')||'';return blob});cacheAudioCliente.set(texto,promessa);if(cacheAudioCliente.size>40)cacheAudioCliente.delete(cacheAudioCliente.keys().next().value);const comRetry=promessa.catch(function(e){cacheAudioCliente.delete(texto);if(tentativa>=1)throw e;return new Promise(function(r){setTimeout(r,800)}).then(function(){return buscarAudio(texto,tentativa+1)})});cacheAudioCliente.set(texto,comRetry);return comRetry}
function tocarBlob(blob){return new Promise(function(resolve,reject){const url=URL.createObjectURL(blob);const audio=new Audio(url);audio.volume=1;audio.playbackRate=/Antonio/.test(blob.__voz||'')?1:1.15;try{audio.preservesPitch=true}catch(e){}window.__jarvesAudioAtual=audio;roboLigarAudio(audio);let feito=false;const fim=function(){if(!feito){feito=true;try{URL.revokeObjectURL(url)}catch(e){}resolve()}};const falha=function(e){if(!feito){feito=true;try{URL.revokeObjectURL(url)}catch(x){}reject(e||new Error('play bloqueado'))}};audio.onended=function(){roboAnalisador=null;fim()};audio.onerror=function(e){roboAnalisador=null;falha(e)};setTimeout(fim,60000);try{const pr=audio.play();if(pr&&pr.catch)pr.catch(falha)}catch(e){falha(e)}})}
function falarReserva(t){try{if(window.JarvesAudio&&window.JarvesAudio.falarNativo){roboFalarTexto(t);window.JarvesAudio.falarNativo(String(t||'').slice(0,600));setTimeout(function(){if(roboVivoEstado==='falando')estadoAudio('pronta')},roboEstimativaMs(t));return}}catch(e){}falarAparelho(t,true)}
function desbloquearAudio(){try{const AC=window.AudioContext||window.webkitAudioContext;if(AC){if(!window.__jarvesCtxAudio)window.__jarvesCtxAudio=new AC();if(window.__jarvesCtxAudio.state==='suspended')window.__jarvesCtxAudio.resume()}}catch(e){}try{if('speechSynthesis' in window)speechSynthesis.getVoices()}catch(e){}}
function falar(t,forcar){try{if(!/^\\W*(as suas ordens|pronto|feito|ok|entendido)/i.test(String(t||'')))mostrarCenaAssunto(t);if(!forcar&&localStorage.getItem('jarves-voz')==='off'){estadoAudio('pronta');return}const limpo=resumoPraFalar(t); /* v237 */if(!limpo){estadoAudio('pronta');return}roboFalarTexto(limpo);estadoAudio('falando');if(fonteVoz()==='aparelho'||(typeof navigator!=='undefined'&&navigator.onLine===false)){falarReserva(limpo);setTimeout(function(){if(roboVivoEstado==='falando'&&Date.now()>=roboFalaAte)estadoAudio('pronta')},roboEstimativaMs(limpo)+300);return}const partes=dividirFala(limpo.slice(0,600));const promessas=partes.map(function(parte){return buscarAudio(parte)});/* v231: busca todas as frases em paralelo (antes em fila), toca em ordem */filaAudioServidor=filaAudioServidor.then(async function(){for(let i=0;i<partes.length;i++){try{const blob=await promessas[i];estadoAudio('falando');await tocarBlob(blob)}catch(e){falarReserva(partes[i]);await new Promise(function(r){setTimeout(r,400)})}}estadoAudio('pronta')})}catch(e){}}
let alarmes=[];try{alarmes=JSON.parse(localStorage.getItem('jarves-alarmes')||'[]')}catch(e){alarmes=[]}
function salvarAlarmes(){try{localStorage.setItem('jarves-alarmes',JSON.stringify(alarmes))}catch(e){}}
function apitar(){try{const ctx=new (window.AudioContext||window.webkitAudioContext)();[0,400,800].forEach(function(d){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=880;o.connect(g);g.connect(ctx.destination);g.gain.value=0.25;o.start(ctx.currentTime+d/1000);o.stop(ctx.currentTime+d/1000+0.3)})}catch(e){} if(navigator.vibrate)navigator.vibrate([300,150,300])}
function dispararAlarme(a){mostrarCena('alarme',a.label||'alarme');alarmes=alarmes.filter(function(x){return x.id!==a.id});salvarAlarmes();const msg='⏰ ALARME, Senhor Chefe! '+(a.label||'Chegou a hora.');add(msg,'ia');falar(msg,true);apitar();try{if('Notification' in window&&Notification.permission==='granted')new Notification('Jarves — Alarme',{body:a.label||'Chegou a hora, Senhor Chefe.'})}catch(e){}}
function temAppAndroid(){try{return !!(window.JarvesAndroid&&window.JarvesAndroid.agendarAlarme)}catch(e){return false}}
function alarmeNativo(at,label){try{if(temAppAndroid())return window.JarvesAndroid.agendarAlarme(String(at),label||'')==='ok'}catch(e){} return false}
function agendarAlarme(at,label){const a={id:Date.now()+Math.random(),at:at,label:label||'',nativo:alarmeNativo(at,label||'')};alarmes.push(a);salvarAlarmes();setTimeout(function(){dispararAlarme(a)},Math.max(0,at-Date.now()));try{if('Notification' in window&&Notification.permission==='default')Notification.requestPermission()}catch(e){} return a}
function textoAlarmeFechado(){return temAppAndroid()?'Mesmo com o app fechado eu toco: vibro, toco o despertador e abro na tua tela. Pode fechar a Jarves tranquilo.':'Deixa a Jarves aberta ou instalada que eu apito, falo e mando notificação. Com o app Android novo eu toco mesmo fechada — fala “app android”.'}
alarmes.slice().forEach(function(a){if(a.at>Date.now()){alarmeNativo(a.at,a.label||'');setTimeout(function(){dispararAlarme(a)},a.at-Date.now())}else dispararAlarme(a)});
function horaTxt(ts){return new Date(ts).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}
async function comandoAlarme(v,t){
 if(t.startsWith('alarme tocou')){const rot=v.replace(/^alarme tocou:?\\s*/i,'');const msg='⏰ ALARME, Senhor Chefe! '+(rot||'Chegou a hora.');apitar();return msg+' Tava marcado e eu toquei mesmo com o app fechado. Manda o próximo.'}
 if(t.includes('cancelar alarme')||t.includes('cancela o alarme')||t.includes('apagar alarme')){const n=alarmes.length;alarmes=[];salvarAlarmes();try{if(temAppAndroid())window.JarvesAndroid.cancelarAlarmes()}catch(e){}return n?'Cancelei '+n+' alarme(s), Senhor Chefe — inclusive os do app fechado. Recarrega a página pra valer de vez no timer daqui.':'Nenhum alarme pra cancelar, Senhor Chefe.'}
 if(t.includes('meus alarmes')||t.includes('quais alarmes')){const f=alarmes.filter(function(a){return a.at>Date.now()});return f.length?'Teus alarmes: '+f.map(function(a){return horaTxt(a.at)+(a.label?' ('+a.label+')':'')}).join('; '):'Nenhum alarme marcado, Senhor Chefe. Fala: alarme em 5 minutos, ou alarme às 7:30.'}
 // v235: lembrete com data/hora de verdade, no aparelho (nunca cai no Gemini)
 const tn=t.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 function dataTxtL(ts){const d=new Date(ts);const hoje=new Date();const amanha=new Date(Date.now()+864e5);const dia=d.toDateString()===hoje.toDateString()?'hoje':(d.toDateString()===amanha.toDateString()?'amanhã':d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}));return dia+' às '+horaTxt(ts)}
 function futurosL(){return alarmes.filter(function(a){return a.at>Date.now()}).sort(function(a,b){return a.at-b.at})}
 if(tn.includes('meus lembretes')||tn==='lembretes'||tn.includes('quais lembretes')){const f=futurosL();const NL=String.fromCharCode(10);return f.length?'🔔 Teus lembretes, Senhor Chefe:'+NL+f.map(function(a,i){return (i+1)+'. '+dataTxtL(a.at)+(a.label?' — '+a.label:'')}).join(NL)+NL+'Pra cancelar um: “cancela lembrete 1”.':'Nenhum lembrete marcado, Senhor Chefe. Fala: “me lembra de postar o vídeo amanhã às 7h”.'}
 if(tn.includes('cancela lembrete')||tn.includes('cancelar lembrete')||tn.includes('apaga lembrete')){const f=futurosL();if(!f.length)return 'Nenhum lembrete pra cancelar, Senhor Chefe.';let alvo=null;if(tn.includes('todos'))alvo=f;else{const nm=tn.match(/lembrete\\s+(\\d+)/);const idx=nm?parseInt(nm[1],10)-1:0;if(idx<0||idx>=f.length)return 'Não achei esse número, Senhor Chefe. Fala “meus lembretes” pra ver a lista numerada.';alvo=[f[idx]]}const ids=alvo.map(function(a){return a.id});alarmes=alarmes.filter(function(a){return ids.indexOf(a.id)<0});salvarAlarmes();try{if(temAppAndroid()){window.JarvesAndroid.cancelarAlarmes();futurosL().forEach(function(a){alarmeNativo(a.at,a.label||'')})}}catch(e){}return '🔕 Cancelei '+alvo.length+' lembrete(s), Senhor Chefe'+(alvo.length===1&&alvo[0].label?': '+alvo[0].label:'')+'.'}
 if(/^(me lembra|lembra de|me avisa|lembrete\\b)/.test(tn)){
  let rotulo=v.replace(/^(me lembra de|me lembra|lembra de|me avisa de|me avisa|lembrete:?)/i,'').trim();
  let at=null,quandoTxt='';
  let mr=tn.match(/(?:daqui a|em)\\s+(\\d+)\\s*(segundo|minuto|hora|dia)/);
  if(!mr&&tn.includes('meia hora')){at=Date.now()+30*60000;quandoTxt='daqui a meia hora'}
  else if(mr){const n=parseInt(mr[1],10);const mult=mr[2]==='segundo'?1000:mr[2]==='minuto'?60000:mr[2]==='hora'?3600000:86400000;at=Date.now()+n*mult;quandoTxt='daqui a '+n+' '+mr[2]+(n>1?'s':'')}
  else{const mh=tn.match(/(?:as|para as|pras)\\s*(\\d{1,2})(?:[:h](\\d{2}))?/);
   if(mh){const d=new Date();let dias=tn.includes('depois de amanha')?2:(tn.includes('amanha')?1:0);d.setDate(d.getDate()+dias);d.setHours(parseInt(mh[1],10),parseInt(mh[2]||'0',10),0,0);
    if(d.getTime()<=Date.now()){if(tn.includes('hoje'))return 'Essa hora já passou hoje, Senhor Chefe. Quer pra amanhã às '+horaTxt(d.getTime())+'? Fala: “me lembra de '+(rotulo.replace(/\\s*(hoje|amanha|amanhã).*$/i,'').trim()||'isso')+' amanhã às '+horaTxt(d.getTime())+'”.';d.setDate(d.getDate()+1)}
    at=d.getTime();quandoTxt=dataTxtL(at)}}
  rotulo=rotulo.replace(/(^|\\s)(daqui a|em)\\s+\\d+\\s*(segundos?|minutos?|horas?|dias?)(?![a-z])/i,' ').replace(/(^|\\s)daqui a meia hora(?![a-z])/i,' ').replace(/(^|\\s)(depois de amanhã|depois de amanha|amanhã|amanha|hoje)(?![a-zà-ÿ])/i,' ').replace(/(^|\\s)(às|as|para as|pras)\\s*\\d{1,2}([:h]\\d{2})?h?(?![0-9])/i,' ').replace(/\\s+/g,' ').trim().replace(/^de\\s+/i,'').replace(/[\\s,;:.-]+$/,'').trim();
  if(!at)return '🔔 Te lembro sim, Senhor Chefe — mas que horas? Fala assim: “me lembra de '+(rotulo||'postar o vídeo')+' amanhã às 7h” ou “me lembra daqui a 10 minutos de '+(rotulo||'tirar o bolo')+'”. Sem hora eu não finjo que marquei.';
  if(!rotulo)rotulo='lembrete';
  agendarAlarme(at,rotulo);
  return '🔔 Lembrete marcado, Senhor Chefe: '+rotulo+' — '+quandoTxt+'. '+textoAlarmeFechado()+' Fala “meus lembretes” pra ver a lista.';
 }
 const labelM=v.match(/\\b(?:para|pra)\\s+(.+)$/i);const label=labelM?labelM[1].trim():'';
 let m=t.match(/(?:em|daqui a)\\s+(\\d+)\\s*(segundo|minuto|hora)/);
 if(m&&(t.includes('alarme')||t.includes('despertador')||t.includes('me lembra')||t.includes('me acorda'))){const n=parseInt(m[1],10);const mult=m[2]==='segundo'?1000:m[2]==='minuto'?60000:3600000;const at=Date.now()+n*mult;agendarAlarme(at,label);return '⏰ Alarme marcado pras '+horaTxt(at)+' (daqui a '+n+' '+m[2]+(n>1?'s':'')+')'+(label?', pra '+label:'')+', Senhor Chefe. '+textoAlarmeFechado()}
 m=t.match(/(?:às|as|para as|pras)\\s*(\\d{1,2})(?:[:h](\\d{2}))?/);
 if(m&&(t.includes('alarme')||t.includes('despertador')||t.includes('me acorda'))){const d=new Date();d.setHours(parseInt(m[1],10),parseInt(m[2]||'0',10),0,0);if(d.getTime()<=Date.now())d.setDate(d.getDate()+1);agendarAlarme(d.getTime(),label);return '⏰ Alarme marcado pras '+horaTxt(d.getTime())+(label?', pra '+label:'')+', Senhor Chefe. '+textoAlarmeFechado()}
 if(t.includes('alarme')||t.includes('despertador'))return 'Fala assim, Senhor Chefe: “alarme em 5 minutos” ou “alarme às 7:30 pra acordar”. '+textoAlarmeFechado();
 if(t.startsWith('guarda ')||t.startsWith('anota ')){const f=v.replace(/^(guarda|anota) /i,'');const m=JSON.parse(localStorage.getItem('jarvesMemoria')||'[]');m.push(f);localStorage.setItem('jarvesMemoria',JSON.stringify(m));try{const _ch=function(x){return String(x).toLowerCase().trim().replace(/\\s+/g,' ')};const _lap=JSON.parse(localStorage.getItem('jarvesEsquecidos')||'[]').filter(function(e){const _e=String((e&&e.chave)||e||'');return !(_ch(f)===_e||_ch(f).indexOf(_e)>=0)});localStorage.setItem('jarvesEsquecidos',JSON.stringify(_lap))}catch(e){} // v211: reaprender limpa lapide tambem no guarda/anota/aprende
 try{await fetch('/memory/fact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fact:f})})}catch(e){}return 'Guardado na memória, Senhor Chefe — mesmo offline: '+f}if(t.includes('o que tu lembra')||t.includes('minha memória')){const m=JSON.parse(localStorage.getItem('jarvesMemoria')||'[]');return m.length?'Eu lembro: '+m.join('; '):'Ainda não guardei nada aqui, Senhor Chefe.'}if(t.includes('quem sou eu')||t.includes('meu nome')||t.includes('como eu me chamo'))return 'Tu é Arthur Correia Pereira, o Senhor Chefe — meu criador e dono.';if(t.includes('quem te criou')||t.includes('quem criou voce')||t.includes('quem criou você')||t.includes('teu dono')||t.includes('seu dono')||t.includes('teu criador')||t.includes('seu criador')||t.includes('quem é teu dono')||t.includes('quem e teu dono'))return 'Quem me criou e é meu dono é Arthur Correia Pereira, o Senhor Chefe. Eu sou a Jarves, a IA dele.';if(t.startsWith('aprende que ')||t.startsWith('aprender que ')){const f=v.replace(/^aprend(e|er) que /i,'');const m=JSON.parse(localStorage.getItem('jarvesMemoria')||'[]');m.push(f);localStorage.setItem('jarvesMemoria',JSON.stringify(m));try{const _ch=function(x){return String(x).toLowerCase().trim().replace(/\\s+/g,' ')};const _lap=JSON.parse(localStorage.getItem('jarvesEsquecidos')||'[]').filter(function(e){const _e=String((e&&e.chave)||e||'');return !(_ch(f)===_e||_ch(f).indexOf(_e)>=0)});localStorage.setItem('jarvesEsquecidos',JSON.stringify(_lap))}catch(e){} // v211: reaprender limpa lapide tambem no guarda/anota/aprende
 return 'Aprendido e guardado, Senhor Chefe: '+f}if(t.startsWith('criar código ')||t.startsWith('criar codigo ')){const c=v.split(' ').slice(2).join(' ');localStorage.setItem('jarvesCodigo',c);return 'Código do dono criado e guardado só neste celular, Senhor Chefe.'}if(t.startsWith('sou eu ')){const c=v.split(' ').slice(2).join(' ');if(c&&c===localStorage.getItem('jarvesCodigo')){localStorage.setItem('jarvesDono','1');return 'Modo dono ligado, Senhor Chefe. Agora eu sei que é tu, meu criador.'}return 'Código errado. Modo visita.'}if(t==='sou eu'||t.includes('modo dono'))return localStorage.getItem('jarvesCodigo')?'Fala: sou eu + teu código, Senhor Chefe.':'Primeiro cria teu código: criar código + uma palavra só tua.';if(t.includes('modo visita')){localStorage.removeItem('jarvesDono');return 'Modo visita, Senhor Chefe.'}if(t.includes('impressão digital')||t.includes('impressao digital')||t.includes('minha digital')){try{if(!localStorage.getItem('jarvesDigital')){const c=await navigator.credentials.create({publicKey:{challenge:new Uint8Array(32),rp:{name:'Jarves'},user:{id:new Uint8Array([1,2,3]),name:'senhor-chefe',displayName:'Senhor Chefe'},pubKeyCredParams:[{type:'public-key',alg:-7}],authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required'}}});localStorage.setItem('jarvesDigital','1');localStorage.setItem('jarvesDono','1');return 'Digital cadastrada, Senhor Chefe. Agora ela sabe que o dono é tu.'}await navigator.credentials.get({publicKey:{challenge:new Uint8Array(32),userVerification:'required'}});localStorage.setItem('jarvesDono','1');return 'Digital reconhecida, Senhor Chefe. Modo dono ligado.'}catch(e){return 'Não consegui ler a digital aqui, Senhor Chefe. Tenta de novo ou usa teu código.'}}if(t==='holograma'||t==='armadura'||t==='monta a armadura')return 'Às suas ordens, Senhor Chefe.';if(t.includes('autonomia'))return 'Autonomia total do dono, Senhor Chefe: eu te conto tudo que faço e executo tuas ordens.';return null} // v227: catch-all 'monta X' removido (sequestrava estrategia/cronograma/dieta/plano); palco monta objeto conhecido

function comandoLista(v,t){
 let lista=[];try{lista=JSON.parse(localStorage.getItem('jarves-lista')||'[]')}catch(e){lista=[]}
 function salva(){try{localStorage.setItem('jarves-lista',JSON.stringify(lista))}catch(e){}}
 function mostra(){return lista.length?'🛒 Tua lista, Senhor Chefe: '+lista.map(function(x,i){return (i+1)+'. '+x}).join(' | '):'Tua lista tá vazia, Senhor Chefe. Fala: adiciona leite na lista.'}
 if(t==='minha lista'||t==='lista de compras'||t==='ver lista'||t==='mostra a lista')return mostra();
 if(t==='limpa lista'||t==='limpar lista'||t==='apagar lista'||t==='apaga a lista'){const n=lista.length;lista=[];salva();return n?'Lista limpa, Senhor Chefe. Tirei '+n+' item(ns).':'A lista já estava vazia, Senhor Chefe.'}
 let item='';
 if(t.startsWith('lista:'))item=v.slice(6);
 else if(t.startsWith('adiciona ')||t.startsWith('adicionar ')||t.startsWith('coloca ')||t.startsWith('bota ')){
   item=v.replace(/^(adiciona|adicionar|coloca|bota)\\s+/i,'').replace(/^na lista\\s+/i,'').replace(/\\s+na lista$/i,'');
 }
 if(item){
   const novos=item.split(/[,;]/).map(function(x){return x.trim()}).filter(function(x){return x});
   if(!novos.length)return 'Me diz o que entra na lista, Senhor Chefe. Ex: adiciona leite na lista.';
   const entrou=[];
   novos.forEach(function(x){if(!lista.some(function(y){return y.toLowerCase()===x.toLowerCase()})){lista.push(x);entrou.push(x)}});
   salva();
   return (entrou.length?'Adicionei na lista: '+entrou.join(', ')+'. ':'Isso já estava na lista, Senhor Chefe. ')+mostra();
 }
 let tirar='';
 if(t.startsWith('tira ')||t.startsWith('tirar ')||t.startsWith('remove ')||t.startsWith('remover ')||t.startsWith('apaga ')){
   tirar=v.replace(/^(tira|tirar|remove|remover|apaga)\\s+/i,'').replace(/\\s+da lista$/i,'');
 }else if(t.startsWith('comprei ')){tirar=v.slice(8)}
 if(tirar){
   const antes=lista.length;
   lista=lista.filter(function(x){return x.toLowerCase()!==tirar.toLowerCase()});
   if(lista.length===antes)return 'Não achei “'+tirar+'” na lista, Senhor Chefe. '+mostra();
   salva();return 'Tirei “'+tirar+'” da lista. '+mostra();
 }
 return null;
}
function comandoDinheiro(v,t){
 let mov=[];try{mov=JSON.parse(localStorage.getItem('jarves-dinheiro')||'[]')}catch(e){mov=[]}
 function salva(){try{localStorage.setItem('jarves-dinheiro',JSON.stringify(mov))}catch(e){}}
 function brl(x){return 'R$ '+x.toFixed(2).replace('.',',')}
 function resumo(){
   const hoje=new Date().toDateString();
   let g=0,e=0,gHoje=0;
   mov.forEach(function(x){if(x.tipo==='gasto'){g+=x.valor;if(new Date(x.at).toDateString()===hoje)gHoje+=x.valor}else e+=x.valor});
   return '💰 Teu dinheiro, Senhor Chefe: entrou '+brl(e)+' | saiu '+brl(g)+' | saldo '+brl(e-g)+' | gasto de hoje '+brl(gHoje)+'.';
 }
 if(t==='meu saldo'||t==='saldo'||t==='quanto gastei'||t==='meu dinheiro')return resumo()+(mov.length?' Fala “meus gastos” pra ver os lançamentos.':' Fala: gastei 20 no mercado, ou ganhei 50.');
 if(t==='meus gastos'||t==='meus lancamentos'||t==='meus lançamentos'){
   if(!mov.length)return 'Nenhum lançamento ainda, Senhor Chefe. Fala: gastei 20 no mercado.';
   const ult=mov.slice(-10).map(function(x){return (x.tipo==='gasto'?'➖ ':'➕ ')+brl(x.valor)+(x.desc?' '+x.desc:'')+' ('+new Date(x.at).toLocaleDateString('pt-BR')+')'}).join(' | ');
   return 'Últimos lançamentos: '+ult+'. '+resumo();
 }
 if(t==='limpa gastos'||t==='limpar gastos'||t==='apaga meus gastos'){const n=mov.length;mov=[];salva();return n?'Apaguei '+n+' lançamento(s), Senhor Chefe. Começando do zero.':'Já estava zerado, Senhor Chefe.'}
 if(t.includes('apaga último')||t.includes('apaga ultimo')||t.includes('desfaz')){const x=mov.pop();if(!x)return 'Nada pra apagar, Senhor Chefe.';salva();return 'Apaguei o último: '+(x.tipo==='gasto'?'gasto':'entrada')+' de '+brl(x.valor)+(x.desc?' '+x.desc:'')+'. '+resumo()}
 let tipo='';
 if(t.startsWith('gastei ')||t.startsWith('gasto de ')||t.startsWith('paguei '))tipo='gasto';
 else if(t.startsWith('ganhei ')||t.startsWith('recebi ')||t.startsWith('entrou '))tipo='entrada';
 if(!tipo)return null;
 const m=v.match(/(\\d+(?:[.,]\\d{1,2})?)/);
 if(!m)return 'Me diz o valor, Senhor Chefe. Ex: gastei 20 no mercado.';
 const valor=parseFloat(m[1].replace(',','.'));
 if(!(valor>0))return 'Valor inválido, Senhor Chefe. Ex: gastei 20 no mercado.';
 let desc=v.replace(/^(gastei|gasto de|paguei|ganhei|recebi|entrou)\\s+/i,'').replace(m[1],'').trim().replace(/^(reais\\s+)?(no|na|com|de|em|pra|para)\\s+/i,'').trim();
 mov.push({tipo:tipo,valor:valor,desc:desc,at:Date.now()});salva();
 return (tipo==='gasto'?'Anotei o gasto: ➖ ':'Anotei a entrada: ➕ ')+brl(valor)+(desc?' '+desc:'')+'. '+resumo();
}
function comandoCalcula(v,t){
 function fmt(x){return String(Math.round(x*100)/100).replace('.',',')}
 if(t.startsWith('troco')){
   const ns=v.match(/\\d+(?:[.,]\\d{1,2})?/g);
   if(!ns||ns.length<2)return 'Fala assim, Senhor Chefe: troco de 50 paguei 37 (primeiro o dinheiro que tu deu, depois o preço).';
   const deu=parseFloat(ns[0].replace(',','.')),preco=parseFloat(ns[1].replace(',','.'));
   if(preco>deu)return 'O preço R$ '+fmt(preco)+' é maior que os R$ '+fmt(deu)+', Senhor Chefe. Falta R$ '+fmt(preco-deu)+'.';
   return '🧮 Troco, Senhor Chefe: deu R$ '+fmt(deu)+', preço R$ '+fmt(preco)+', troco R$ '+fmt(deu-preco)+'.';
 }
 let expr='';
 if(t.startsWith('calcula ')||t.startsWith('calcular ')||t.startsWith('conta '))expr=v.replace(/^(calcula|calcular|conta)\\s+/i,'');
 else if(t.startsWith('quanto é ')||t.startsWith('quanto e ')||t.startsWith('quanto dá ')||t.startsWith('quanto da '))expr=v.replace(/^quanto (é|e|dá|da)\\s+/i,'');
 else if(/^\\d+(?:[.,]\\d+)?\\s*%\\s+de\\s+\\d/.test(t))expr=v;
 else return null;
 expr=expr.trim().replace(/\\?+$/,'');
 let falada=(' '+expr.toLowerCase()+' ').replace(/ por cento /g,' % ');
 const nums={zero:0,um:1,uma:1,dois:2,duas:2,tres:3,'três':3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12,treze:13,quatorze:14,catorze:14,quinze:15,dezesseis:16,dezessete:17,dezoito:18,dezenove:19,vinte:20,trinta:30,quarenta:40,cinquenta:50,sessenta:60,setenta:70,oitenta:80,noventa:90,cem:100,cento:100,mil:1000};
 for(const k in nums)falada=falada.split(' '+k+' ').join(' '+nums[k]+' ');
 falada=falada.replace(/ dividido por /g,' / ').replace(/ dividida por /g,' / ').replace(/ multiplicado por /g,' * ').replace(/ multiplicada por /g,' * ').replace(/ vezes /g,' * ').replace(/ mais /g,' + ').replace(/ menos /g,' - ').replace(/ sobre /g,' / ');
 falada=falada.replace(/(\\d)\\s+e\\s+(\\d)/g,'$1 + $2');
 const pct=falada.trim().match(/^(\\d+(?:[.,]\\d+)?)\\s*%\\s+de\\s+(\\d+(?:[.,]\\d+)?)$/i);
 if(pct){const pc=parseFloat(pct[1].replace(',','.')),base=parseFloat(pct[2].replace(',','.'));return '🧮 '+fmt(pc)+'% de '+fmt(base)+' = '+fmt(base*pc/100)+', Senhor Chefe.'}
 const e=falada.replace(/,/g,'.').replace(/x/g,'*').replace(/÷/g,'/').replace(/\\s+/g,'');
 if(!/^[0-9+\\-*/.()]+$/.test(e)||!/[0-9]/.test(e))return 'Não entendi a conta, Senhor Chefe. Ex: calcula 20% de 150, quanto é 12 x 8, ou troco de 50 paguei 37.';
 let r;try{r=Function('return ('+e+')')()}catch(err){return 'Conta inválida, Senhor Chefe. Ex: calcula 12 x 8.'}
 if(typeof r!=='number'||!isFinite(r))return 'Essa conta não fecha, Senhor Chefe (divisão por zero?).';
 return '🧮 '+expr+' = '+fmt(r)+', Senhor Chefe.';
}
function comandoNota(v,t){
 function ler(){try{return JSON.parse(localStorage.getItem('jarves-notas')||'[]')}catch(e){return []}}
 function gravar(a){try{localStorage.setItem('jarves-notas',JSON.stringify(a))}catch(e){}}
 if(t==='minhas notas'||t==='notas'||t==='ver notas'){
   const n=ler();
   return n.length?'📝 Tuas notas, Senhor Chefe:'+String.fromCharCode(10)+n.map(function(x,i){return (i+1)+'. '+x.texto}).join(String.fromCharCode(10)):'📝 Nenhuma nota ainda, Senhor Chefe. Fala assim: anota comprar parafuso.';
 }
 if(t==='limpa notas'||t==='limpar notas'||t==='apaga notas'||t==='apagar notas'){gravar([]);return '📝 Notas apagadas, Senhor Chefe.'}
 let m=t.match(/^(apaga|apagar|tira|tirar|remove|remover)( a)? nota (.+)$/);
 if(m){
   const alvo=m[3].trim();const antes=ler();const depois=antes.filter(function(x){return x.texto.toLowerCase().indexOf(alvo)<0});
   gravar(depois);
   return depois.length<antes.length?'📝 Apaguei a nota “'+alvo+'”, Senhor Chefe.':'📝 Não achei nota com “'+alvo+'”, Senhor Chefe. Fala “minhas notas” pra ver.';
 }
 m=v.match(/^(anota|anotar|nota|nova nota|guarda nota)[: ]+(.+)$/i);
 if(m){
   const texto=m[2].trim();if(!texto)return null;
   const n=ler();n.push({texto:texto,at:Date.now()});gravar(n);
   return '📝 Anotado, Senhor Chefe: “'+texto+'” ('+n.length+' nota(s) guardada(s), mesmo offline).';
 }
 return null;
}
function comandoBackup(v,t){
 if(!(t==='meu backup'||t==='backup'||t==='faz backup'||t==='fazer backup'||t==='faz meu backup'||t==='exportar'||t==='exporta tudo'||t==='exportar tudo'))return null;
 function ler(k,d){try{const x=JSON.parse(localStorage.getItem(k)||'null');return x===null?d:x}catch(e){return d}}
 const dados={
  geradoEm:new Date().toISOString(),
  lista:ler('jarves-lista',[]),
  dinheiro:ler('jarves-dinheiro',[]),
  notas:ler('jarves-notas',[]),
  compromissos:ler('jarves-compromissos',[]),
  alarmes:ler('jarves-alarmes',[]),
  memoria:ler('jarvesMemoria',[]),
  conversa:ler('jarves-historico',[]),
  vendas:ler('jarves-vendas',[]),
  fiados:ler('jarves-fiados',[]),
  contas:ler('jarves-contas',[]),
  pedidos:ler('jarves-pedidos',[]),
  clientes:ler('jarves-clientes',[]),
  links:ler('jarves-links',[]),
  feitos:ler('jarves-feitos',[]),
  estoque:ler('jarves-estoque',[]),
  cofrinho:ler('jarves-cofrinho',[]),
  ideias:ler('jarves-ideias',[]),
  aniversarios:ler('jarves-aniversarios',[]),
  casa:ler('jarves-casa',[]),cameras:ler('jarves-cameras',[]),
  cofrinhoMeta:(function(){try{return Number(localStorage.getItem('jarves-cofrinho-meta')||0)||0}catch(e){return 0}})(),
  voz:(function(){try{return localStorage.getItem('jarves-voz')||'on'}catch(e){return 'on'}})()
 };
 function brl(x){return 'R$ '+Number(x||0).toFixed(2).replace('.',',')}
 function quando(ts){return new Date(ts).toLocaleString('pt-BR')}
 const L=[];
 L.push('JARVES — BACKUP DO SENHOR CHEFE');
 L.push('Gerado em: '+quando(Date.now()));
 L.push('');
 L.push('LISTA DE COMPRAS ('+dados.lista.length+')');
 dados.lista.forEach(function(x,i){L.push((i+1)+'. '+x)});
 L.push('');
 L.push('DINHEIRO ('+dados.dinheiro.length+' movimento(s))');
 dados.dinheiro.forEach(function(x){L.push('- '+quando(x.at)+' · '+(x.tipo==='gasto'?'gastou':'ganhou')+' '+brl(x.valor)+(x.desc?' · '+x.desc:''))});
 L.push('');
 L.push('NOTAS ('+dados.notas.length+')');
 dados.notas.forEach(function(x,i){L.push((i+1)+'. '+x.texto)});
 L.push('');
 L.push('COMPROMISSOS ('+dados.compromissos.length+')');
 dados.compromissos.forEach(function(x){L.push('- '+quando(x.at)+' — '+x.texto)});
 L.push('');
 L.push('ALARMES ('+dados.alarmes.length+')');
 dados.alarmes.forEach(function(x){L.push('- '+quando(x.at)+(x.label?' — '+x.label:''))});
 L.push('');
 L.push('MEMÓRIA ('+dados.memoria.length+')');
 dados.memoria.forEach(function(x,i){L.push((i+1)+'. '+(typeof x==='string'?x:JSON.stringify(x)))});
 L.push('');
 L.push('CONVERSA ('+dados.conversa.length+' mensagens guardadas)');
 L.push('');
 L.push('VENDAS ('+dados.vendas.length+')');
 dados.vendas.forEach(function(x){L.push('- '+(x.data||'')+' · '+x.produto+' · '+brl(x.valor)+(x.comissao?' · comissão '+brl(x.comissao):''))});
 L.push('');
 L.push('FIADOS A RECEBER ('+dados.fiados.length+')');
 dados.fiados.forEach(function(x){L.push('- '+x.nome+' · '+x.servico+' · '+brl(x.valor)+' · desde '+(x.data||''))});
 L.push('');
 L.push('CONTAS A PAGAR ('+dados.contas.length+')');
 dados.contas.forEach(function(x){L.push('- '+x.conta+' · '+brl(x.valor)+(x.vencimento?' · vence '+x.vencimento.split('-').reverse().join('/'):' · sem vencimento'))});
 L.push('');
 L.push('PEDIDOS ABERTOS ('+dados.pedidos.length+')');
 dados.pedidos.forEach(function(x){L.push('- '+x.nome+' · '+x.item+' · '+brl(x.valor)+(x.entrega?' · entrega '+x.entrega.split('-').reverse().join('/'):' · sem data de entrega'))});
 L.push('');
 L.push('CLIENTES ('+dados.clientes.length+')');
 dados.clientes.forEach(function(x){L.push('- '+x.nome+(x.fone?' · '+x.fone:' · sem telefone')+(x.interesse?' · quer: '+x.interesse:'')+' · desde '+(x.data||''))});
 L.push('');
 L.push('LINKS GUARDADOS ('+dados.links.length+')');
 dados.links.forEach(function(x){L.push('- '+x.nome+': '+x.url)});
 L.push('');
 L.push('FEITOS DO PLACAR ('+(dados.feitos||[]).length+')');
 (dados.feitos||[]).forEach(function(x){L.push('- '+quando(x.at)+' · '+x.tipo+' — '+x.texto)});
 L.push('');
 L.push('ESTOQUE ('+(dados.estoque||[]).length+' produto(s))');
 (dados.estoque||[]).forEach(function(x){L.push('- '+x.produto+' · '+x.qtd+' unidade(s)'+(x.custo?' · custo '+brl(x.custo)+' cada':'')+(x.qtd<=2?' · ⚠️ ESTOQUE BAIXO':''))});
 L.push('');
 L.push('COFRINHO ('+(dados.cofrinho||[]).length+' movimento(s)'+(dados.cofrinhoMeta?' · meta '+brl(dados.cofrinhoMeta):'')+')');
 (dados.cofrinho||[]).forEach(function(x){L.push('- '+quando(x.at)+' · '+(x.tipo==='tirou'?'tirou ':'guardou ')+brl(x.valor)+(x.desc?' · '+x.desc:''))});
 L.push('');
 L.push('IDEIAS ('+(dados.ideias||[]).length+')');
 (dados.ideias||[]).forEach(function(x,i){L.push((i+1)+'. '+(x.feita?'[feita] ':'[aberta] ')+x.texto)});
 L.push('');
 L.push('ANIVERSÁRIOS ('+(dados.aniversarios||[]).length+')');
 (dados.aniversarios||[]).forEach(function(x){L.push('- '+x.nome+' · '+String(x.dia).padStart(2,'0')+'/'+String(x.mes).padStart(2,'0')+(x.ano?'/'+x.ano:''))});
 L.push('');
 L.push('Voz: '+dados.voz);
 L.push('');
 L.push('JARVES-BACKUP-JSON: '+JSON.stringify(dados));
 const texto=L.join(String.fromCharCode(10));
 let baixou=false,copiou=false;
 try{
   const blob=new Blob([texto],{type:'text/plain;charset=utf-8'});
   const url=URL.createObjectURL(blob);
   const a=document.createElement('a');
   a.href=url;a.download='jarves-backup-'+new Date().toISOString().slice(0,10)+'.txt';
   document.body.appendChild(a);a.click();a.remove();
   setTimeout(function(){URL.revokeObjectURL(url)},4000);
   baixou=true;
 }catch(e){}
 try{
   if(typeof navigator!=='undefined'&&navigator.clipboard&&navigator.clipboard.writeText){
     navigator.clipboard.writeText(texto);copiou=true;
   }
 }catch(e){}
 return '💾 Backup pronto, Senhor Chefe: '+dados.lista.length+' item(ns) da lista, '+dados.dinheiro.length+' movimento(s) de dinheiro, '+dados.notas.length+' nota(s), '+dados.compromissos.length+' compromisso(s), '+dados.alarmes.length+' alarme(s), '+dados.memoria.length+' memória(s), '+dados.vendas.length+' venda(s), '+dados.fiados.length+' fiado(s) e '+dados.contas.length+' conta(s) a pagar e '+dados.pedidos.length+' pedido(s) aberto(s) e '+dados.clientes.length+' cliente(s) e '+dados.links.length+' link(s) guardado(s) e '+(dados.feitos||[]).length+' feito(s) do placar e '+(dados.estoque||[]).length+' produto(s) no estoque e '+(dados.cofrinho||[]).length+' movimento(s) do cofrinho e '+(dados.ideias||[]).length+' ideia(s) e '+(dados.aniversarios||[]).length+' aniversário(s). '+(baixou?'Baixei o arquivo jarves-backup de hoje no teu aparelho. ':'Não consegui baixar o arquivo aqui. ')+(copiou?'Também copiei o texto, é só colar onde tu quiser guardar.':'Guarda o arquivo baixado.')+' Funciona mesmo offline.';
}
function comandoRestaurar(v,t){
 function aplicar(dados){
  if(!dados||typeof dados!=='object')return null;
  const mapa=[['lista','jarves-lista'],['dinheiro','jarves-dinheiro'],['notas','jarves-notas'],['compromissos','jarves-compromissos'],['alarmes','jarves-alarmes'],['memoria','jarvesMemoria'],['conversa','jarves-historico'],['vendas','jarves-vendas'],['fiados','jarves-fiados'],['contas','jarves-contas'],['pedidos','jarves-pedidos'],['clientes','jarves-clientes'],['links','jarves-links'],['feitos','jarves-feitos'],['estoque','jarves-estoque'],['cofrinho','jarves-cofrinho'],['ideias','jarves-ideias'],['aniversarios','jarves-aniversarios'],['casa','jarves-casa'],['cameras','jarves-cameras']];
  let achou=false;const cont=[];
  mapa.forEach(function(par){const val=dados[par[0]];if(Array.isArray(val)){achou=true;try{localStorage.setItem(par[1],JSON.stringify(val))}catch(e){}cont.push(val.length+' '+par[0])}});
  if(!achou)return null;
  if(dados.cofrinhoMeta){try{localStorage.setItem('jarves-cofrinho-meta',String(dados.cofrinhoMeta))}catch(e){}}
  if(dados.voz==='on'||dados.voz==='off'){try{localStorage.setItem('jarves-voz',dados.voz)}catch(e){}}
  if(Array.isArray(dados.alarmes)){alarmes=dados.alarmes.filter(function(a){return a&&a.at>Date.now()});salvarAlarmes();alarmes.forEach(function(a){setTimeout(function(){dispararAlarme(a)},a.at-Date.now())})}
  return '♻️ Backup restaurado, Senhor Chefe: '+cont.join(', ')+'. Já vale neste aparelho, mesmo offline. Fala “meu dia” pra conferir tudo junto.';
 }
 function doTexto(texto){
  const i=texto.indexOf('JARVES-BACKUP-JSON:');
  const bruto=i>=0?texto.slice(i+19).trim():texto.trim();
  try{return aplicar(JSON.parse(bruto))}catch(e){return null}
 }
 if(t.indexOf('jarves-backup-json:')>=0||t==='restaurar'||t.startsWith('restaurar:')||t.startsWith('restaurar ')){
  if(t==='restaurar backup'||t==='restaurar meu backup'||t==='restaurar'){
   try{
    const inp=document.createElement('input');inp.type='file';inp.accept='.txt,text/plain';
    inp.onchange=function(){const f=inp.files&&inp.files[0];if(!f)return;const rd=new FileReader();rd.onload=function(){const r=doTexto(String(rd.result||''));const msg=r||'♻️ Não achei backup válido nesse arquivo, Senhor Chefe. Escolhe o arquivo jarves-backup que eu baixei.';add(msg,'ia');falar(msg)};rd.readAsText(f)};
    document.body.appendChild(inp);inp.click();inp.remove();
   }catch(e){}
   return '♻️ Escolhe o arquivo jarves-backup que eu baixei, Senhor Chefe, que eu restauro lista, dinheiro, notas, compromissos, alarmes, memória, vendas, fiados e contas aqui. Ou cola o texto do backup inteiro aqui no chat que eu restauro também.';
  }
  const r=doTexto(v.replace(/^restaurar:?\\s*/i,''));
  return r||'♻️ Não consegui ler esse backup, Senhor Chefe. Cola o texto inteiro do arquivo jarves-backup (com a linha JARVES-BACKUP-JSON) ou fala “restaurar backup” e escolhe o arquivo.';
 }
 return null;
}
function comandoResumoTexto(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='📝 Resumo de texto offline, Senhor Chefe: cola assim — “resume esse texto:” e o texto grande depois dos dois pontos. Eu devolvo as frases principais, os números/datas que achei e copio o resumo pra tu colar onde quiser. Nada sai deste aparelho.';
 if(t==='resume esse texto'||t==='resumir esse texto'||t==='resumo desse texto'||t==='resume texto'||t==='resumir texto')return ajuda;
 const m=v.match(/^\\s*(resume|resumir|resumi|resumo)\\s+(esse|este|desse|deste|o)?\\s*texto\\s*[:\\-]?\\s*/i)||v.match(/^\\s*resume\\s*[:\\-]\\s*/i);
 if(!m)return null;
 const texto=v.slice(m[0].length).trim();
 if(texto.length<80)return '📝 Esse texto tá curto demais pra resumir, Senhor Chefe ('+texto.length+' letras). Cola um texto maior depois de “resume esse texto:” que eu tiro as frases principais.'+NL+ajuda;
 const frases=texto.replace(/\\s+/g,' ').match(/[^.!?;]+[.!?;]?/g).map(function(f){return f.trim()}).filter(function(f){return f.split(/\\s+/).length>=4});
 const palavras=texto.split(/\\s+/).filter(Boolean);
 if(frases.length<3)return '📝 Achei só '+frases.length+' frase(s) e '+palavras.length+' palavras, Senhor Chefe — já tá curto, não tem o que cortar sem perder o sentido. Cola um texto com mais frases que eu resumo.';
 const parar={a:1,o:1,e:1,de:1,da:1,do:1,das:1,dos:1,em:1,no:1,na:1,nos:1,nas:1,um:1,uma:1,uns:1,umas:1,que:1,para:1,pra:1,por:1,com:1,sem:1,se:1,ao:1,aos:1,os:1,as:1,foi:1,ser:1,esta:1,este:1,isso:1,como:1,mais:1,muito:1,ja:1,nao:1,tem:1,sao:1,era:1,ele:1,ela:1,seu:1,sua:1,meu:1,minha:1,tu:1,voce:1,quando:1,tambem:1,sobre:1,entre:1,depois:1,antes:1,porque:1,entao:1,assim:1,onde:1,qual:1,quem:1,pode:1,vai:1,ter:1,disse:1,segundo:1};
 function limpar(p){return p.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9]/g,'')}
 const freq={};
 palavras.forEach(function(p){const w=limpar(p);if(w.length>3&&!parar[w])freq[w]=(freq[w]||0)+1});
 const notas=frases.map(function(f,i){
  const ws=f.split(/\\s+/).map(limpar).filter(function(w){return w.length>3&&!parar[w]});
  let nota=0;ws.forEach(function(w){nota+=freq[w]||0});
  nota=ws.length?nota/Math.sqrt(ws.length):0;
  if(i===0)nota*=1.35;if(i===frases.length-1)nota*=1.15;
  if(/r\\$|\\d{1,2}\\/\\d{1,2}|\\d+%|\\d{2}:\\d{2}/i.test(f))nota*=1.3;
  if(f.split(/\\s+/).length>45)nota*=0.75;
  return {f:f,i:i,nota:nota};
 });
 const quantas=frases.length>12?5:3;
 const escolhidas=notas.slice().sort(function(a,b){return b.nota-a.nota}).slice(0,quantas).sort(function(a,b){return a.i-b.i});
 const resumo=escolhidas.map(function(x){return '• '+x.f}).join(NL);
 const achados=[];
 (texto.match(/r\\$\\s?[\\d.,]+|\\d{1,2}\\/\\d{1,2}(\\/\\d{2,4})?|\\d{1,2}:\\d{2}|\\d+([.,]\\d+)?%/gi)||[]).forEach(function(x){const limpo=x.trim();if(achados.indexOf(limpo)<0&&achados.length<10)achados.push(limpo)});
 const palavrasResumo=resumo.split(/\\s+/).filter(Boolean).length;
 const corte=Math.max(0,Math.round(100-(palavrasResumo/palavras.length)*100));
 const leitura=Math.max(1,Math.round(palavras.length/180));
 let saida='📝 Resumo pronto, Senhor Chefe — de '+palavras.length+' palavras ('+frases.length+' frases, uns '+leitura+' min de leitura) pra '+palavrasResumo+' palavras, corte de '+corte+'%:'+NL+NL+resumo;
 if(achados.length)saida+=NL+NL+'🔢 Números e datas que achei: '+achados.join(' · ');
 saida+=NL+NL+'Copiei o resumo pra tu colar onde quiser. Feito offline aqui no aparelho, sem mandar o texto pra lugar nenhum.';
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(resumo+(achados.length?NL+'Números e datas: '+achados.join(' · '):''))}catch(e){}
 return saida;
}
async function comandoTraduzir(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='🌐 Tradutor, Senhor Chefe: fala “traduz pra inglês: bom dia, tudo bem?” ou “traduz pra espanhol: quanto custa?” ou “como se fala obrigado em inglês”. Sem dizer a língua (“traduz: hello my friend”) eu detecto sozinha: português vira inglês e o resto vira português. A tradução vem copiada pra tu colar. Frases básicas (oi, obrigado, bom dia, quanto custa...) eu traduzo até sem internet.';
 if(t==='traduz'||t==='traduzir'||t==='tradutor'||t==='traduz isso'||t==='traduzir isso')return ajuda;
 const linguas={ingles:'inglês',espanhol:'espanhol',portugues:'português'};
 function semAcento(x){return x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'')}
 let lingua=null,texto=null;
 let m=v.match(/^\\s*traduz(?:ir)?\\s+(?:pra|para|pro)\\s+(ingl[eê]s|espanhol|portugu[eê]s)\\s*[:\\-]?\\s*([\\s\\S]+)$/i);
 if(m){lingua=linguas[semAcento(m[1])];texto=m[2].trim()}
 if(!texto){m=v.match(/^\\s*como se (?:fala|diz)\\s+([\\s\\S]+?)\\s+em\\s+(ingl[eê]s|espanhol|portugu[eê]s)\\s*\\??$/i);if(m){texto=m[1].trim();lingua=linguas[semAcento(m[2])]}}
 if(!texto){m=v.match(/^\\s*traduz(?:ir)?\\s*[:\\-]\\s*([\\s\\S]+)$/i);if(m)texto=m[1].trim()}
 if(!texto)return null;
 if(texto.length>1500)return '🌐 Texto grande demais pra traduzir de uma vez, Senhor Chefe ('+texto.length+' letras, máximo 1500). Manda em partes que eu traduzo.';
 const basicas={'oi':{ingles:'hi',espanhol:'hola'},'ola':{ingles:'hello',espanhol:'hola'},'obrigado':{ingles:'thank you',espanhol:'gracias'},'obrigada':{ingles:'thank you',espanhol:'gracias'},'bom dia':{ingles:'good morning',espanhol:'buenos días'},'boa tarde':{ingles:'good afternoon',espanhol:'buenas tardes'},'boa noite':{ingles:'good night',espanhol:'buenas noches'},'tudo bem':{ingles:'how are you?',espanhol:'¿cómo estás?'},'quanto custa':{ingles:'how much does it cost?',espanhol:'¿cuánto cuesta?'},'por favor':{ingles:'please',espanhol:'por favor'},'desculpa':{ingles:'sorry',espanhol:'perdón'},'tchau':{ingles:'bye',espanhol:'adiós'},'sim':{ingles:'yes',espanhol:'sí'},'nao':{ingles:'no',espanhol:'no'},'te amo':{ingles:'I love you',espanhol:'te quiero'},'feliz aniversario':{ingles:'happy birthday',espanhol:'feliz cumpleaños'}};
 const chave=semAcento(texto).replace(/[!?.]+$/,'').trim();
 const destino=lingua?semAcento(lingua):null;
 if(destino&&basicas[chave]&&basicas[chave][destino]){
  const trad=basicas[chave][destino];
  try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(trad)}catch(e){}
  return '🌐 “'+texto+'” em '+lingua+', Senhor Chefe:'+NL+NL+trad+NL+NL+'Copiei pra tu colar. (frase básica, traduzida aqui no aparelho, sem internet)';
 }
 const instrucao=lingua?('Traduza o texto abaixo para '+lingua+'. Responda SOMENTE com a tradução, sem explicação, sem aspas e sem repetir o original:'+NL+NL+texto):('Se o texto abaixo estiver em português, traduza para inglês; se estiver em outra língua, traduza para português brasileiro. Responda SOMENTE com a tradução, sem explicação, sem aspas e sem repetir o original:'+NL+NL+texto);
 try{
  const r=await fetch('/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:instrucao})});
  const dados=await r.json().catch(function(){return {}});
  if(!r.ok||!dados.reply)throw new Error(dados.error||('servidor '+r.status));
  const trad=String(dados.reply).trim();
  try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(trad)}catch(e){}
  return '🌐 Tradução'+(lingua?' pra '+lingua:'')+', Senhor Chefe:'+NL+NL+trad+NL+NL+'Copiei pra tu colar onde quiser.';
 }catch(e){
  return '🌐 Não consegui traduzir agora, Senhor Chefe — meu cérebro precisa de internet pra texto fora das frases básicas e ele não respondeu ('+e.message+'). Confere a internet e manda de novo que eu traduzo na hora.';
 }
}
async function comandoCorrigir(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='✍️ Corrigir texto, Senhor Chefe: fala “corrige: eu vendo achadinho pra casa chama no zap” ou “melhora esse texto: ...” ou “deixa bonito: ...” que eu devolvo o texto corrigido e bonito, copiado pra tu colar onde quiser (WhatsApp, Instagram, proposta). Eu mantenho o sentido e os valores, não invento nada.';
 if(t==='corrige'||t==='corrigir'||t==='corrigir texto'||t==='melhora esse texto'||t==='deixa bonito')return ajuda;
 const m=v.match(/^\\s*(?:corrige|corrigir|melhora esse texto|melhora o texto|deixa bonito|arruma esse texto)\\s*[:\\-]\\s*([\\s\\S]+)$/i);
 if(!m)return null;
 const texto=m[1].trim();
 if(texto.length<3)return ajuda;
 if(texto.length>1500)return '✍️ Texto grande demais pra corrigir de uma vez, Senhor Chefe ('+texto.length+' letras, máximo 1500). Manda em partes que eu corrijo.';
 const instrucao='Corrija o português e deixe o texto abaixo claro, bonito e natural, mantendo o mesmo sentido, os mesmos valores, preços e informações — não invente nada e não acrescente promessa nova. Responda SOMENTE com o texto corrigido, sem explicação e sem aspas:'+NL+NL+texto;
 try{
  const r=await fetch('/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:instrucao})});
  const dados=await r.json().catch(function(){return {}});
  if(!r.ok||!dados.reply)throw new Error(dados.error||('servidor '+r.status));
  const pronto=String(dados.reply).trim();
  try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(pronto)}catch(e){}
  return '✍️ Texto corrigido, Senhor Chefe:'+NL+NL+pronto+NL+NL+'Copiei pra tu colar onde quiser.';
 }catch(e){
  return '✍️ Não consegui corrigir agora, Senhor Chefe — meu cérebro precisa de internet pra isso e ele não respondeu ('+e.message+'). Confere a internet e manda de novo que eu corrijo na hora.';
 }
}

function comandoHashtags(v,t){
 const NL=String.fromCharCode(10);
 if(!(t==='hashtags'||t==='hashtag'||t==='tags'||t.startsWith('hashtags ')||t.startsWith('hashtag ')||t.startsWith('tags ')))return null;
 const produto=v.replace(/^(hashtags?|tags)\\s*:?\\s*/i,'').trim();
 if(!produto)return '#️⃣ Hashtags prontas, Senhor Chefe: fala “hashtags fone bluetooth sem fio” que eu monto o bloco de hashtags do produto e já copio pra tu colar no post (Instagram, Kwai, YouTube). Funciona offline, sem gastar internet.';
 const limpo=function(x){return x.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\\s+/g,' ').trim()};
 const parar=['de','do','da','dos','das','pra','para','com','sem','em','no','na','o','a','um','uma','e'];
 const palavras=limpo(produto).replace(/(^| )sem fio( |$)/g,'$1semfio$2').split(' ').filter(function(p){return p.length>1&&parar.indexOf(p)<0});
 if(!palavras.length)return '#️⃣ Me diz o produto, Senhor Chefe: “hashtags organizador de cozinha” que eu monto e copio o bloco pronto.';
 const tags=[];const por=function(x){x='#'+x;if(tags.indexOf(x)<0)tags.push(x)};
 por(palavras.join(''));
 palavras.forEach(por);
 if(palavras.length>1)por(palavras.slice(0,2).join(''));
 ['achadinhos','achadinhospracasa','achadinhosdodia','ofertasdodia','promocao','comprasonline','lojaonline','utilidadesdomesticas','casaorganizada','dicasdecasa','recife','pernambuco'].forEach(por);
 const bloco=tags.slice(0,15).join(' ');
 const curto=tags.slice(0,5).join(' ');
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(bloco)}catch(e){}
 return '#️⃣ Hashtags prontas pra “'+produto+'”, Senhor Chefe — bloco principal já copiado, é só colar no post:'+NL+NL+bloco+NL+NL+'Versão curta (legenda limpa):'+NL+curto+NL+NL+'Dica: usa o bloco principal no Instagram/Kwai e a curta no título do YouTube.';
}
function comandoHistorico(v,t){
 if(t==='limpar conversa'||t==='limpa conversa'||t==='apaga conversa'||t==='apagar conversa'||t==='limpar historico'||t==='limpar histórico'||t==='esquece a conversa'){
  try{localStorage.removeItem('jarves-historico')}catch(e){}
  try{chat.innerHTML=''}catch(e){}
  try{window.__jarvesNaoGravar=true}catch(e){}
  return '🧹 Conversa apagada deste aparelho, Senhor Chefe. Começamos do zero — lista, dinheiro, notas, compromissos, alarmes e memória continuam guardados.';
 }
 if(t==='copia conversa'||t==='copiar conversa'||t==='exporta conversa'||t==='exportar conversa'||t==='baixa conversa'||t==='baixar conversa'||t==='copia nossa conversa'||t==='manda nossa conversa'){
  let h=[];try{h=JSON.parse(localStorage.getItem('jarves-historico')||'[]')}catch(e){}
  if(!h.length)return '💬 Ainda não tem conversa guardada aqui pra exportar, Senhor Chefe. Conversa comigo um pouco e fala “copia conversa” de novo.';
  const NL=String.fromCharCode(10);
  const texto=['JARVES — conversa com o Senhor Chefe (Arthur Correia Pereira)','Exportado em '+new Date().toLocaleString('pt-BR')+' · '+h.length+' mensagem(ns)',''].concat(h.map(function(m){const hora=m.at?new Date(m.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';return '['+hora+'] '+(m.c==='eu'?'Senhor Chefe: ':'Jarves: ')+String(m.t)})).join(NL);
  try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
  try{const b=new Blob([texto],{type:'text/plain;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='jarves-conversa.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},2000)}catch(e){}
  return '📤 Conversa exportada, Senhor Chefe: copiei as '+h.length+' mensagem(ns) e baixei o arquivo jarves-conversa.txt. Cola onde quiser (WhatsApp, pros manos) ou manda o arquivo. Funciona offline e nada sai daqui sem tu colar/mandar.';
 }
 if(t==='minha conversa'||t==='historico'||t==='histórico'||t==='minhas conversas'||t.includes('nossa conversa')){
  let h=[];try{h=JSON.parse(localStorage.getItem('jarves-historico')||'[]')}catch(e){}
  if(!h.length)return '💬 Ainda não tem conversa guardada aqui, Senhor Chefe. A partir de agora eu guardo as últimas 100 mensagens neste aparelho, mesmo offline.';
  const ult=h.slice(-5).map(function(m){return (m.c==='eu'?'Tu: ':'Jarves: ')+String(m.t).slice(0,90)}).join(String.fromCharCode(10));
  return '💬 Tenho '+h.length+' mensagem(ns) guardada(s) neste aparelho, Senhor Chefe. Últimas:'+String.fromCharCode(10)+ult+String.fromCharCode(10)+'Fechar e abrir não apaga mais. “limpar conversa” apaga.';
 }
 return null;
}
function comandoFoco(v,t){
 function ler(){try{return JSON.parse(localStorage.getItem('jarves-foco')||'null')}catch(e){return null}}
 function gravar(x){try{if(x)localStorage.setItem('jarves-foco',JSON.stringify(x));else localStorage.removeItem('jarves-foco')}catch(e){}}
 function falta(ms){const seg=Math.max(0,Math.round(ms/1000));const m=Math.floor(seg/60),s2=seg%60;return m>0?m+'min'+(s2?' '+s2+'s':''):s2+'s'}
 if(t==='para o foco'||t==='parar foco'||t==='cancela o foco'||t==='cancelar foco'||t==='encerra o foco'){
  const f=ler();gravar(null);
  try{alarmes=alarmes.filter(function(a){return String(a.label||'').indexOf('Foco acabou')!==0});salvarAlarmes()}catch(e){}
  return f?'🎯 Foco cancelado, Senhor Chefe. Recarrega a página pra valer de vez no apito.':'🎯 Nenhum foco rodando, Senhor Chefe. Fala: foco 25 minutos.';
 }
 if(t==='meu foco'||t==='foco'||t.includes('quanto falta pro foco')||t.includes('quanto falta para o foco')){
  const f=ler();
  if(!f||f.endsAt<=Date.now()){if(f)gravar(null);return '🎯 Nenhum foco rodando, Senhor Chefe. Fala: foco 25 minutos pra trabalhar sem parar.'}
  return '🎯 Foco rodando, Senhor Chefe: '+(f.label?f.label+' — ':'')+'faltam '+falta(f.endsAt-Date.now())+', acaba às '+horaTxt(f.endsAt)+'. “para o foco” cancela.';
 }
 const m=t.match(/^(foco|timer|cronômetro|cronometro|temporizador)( de| por)?\\s+(\\d+)\\s*(segundos?|minutos?|min|horas?|h)\\b/);
 if(m){
  const n=parseInt(m[3],10);
  const mult=m[4].indexOf('segundo')===0?1000:(m[4]==='h'||m[4].indexOf('hora')===0)?3600000:60000;
  if(!n||n*mult>12*3600000)return '🎯 Tempo estranho, Senhor Chefe. Fala assim: foco 25 minutos.';
  const labelM=v.match(/\\b(?:pra|para)\\s+(.+)$/i);const label=labelM?labelM[1].trim():'';
  const endsAt=Date.now()+n*mult;
  gravar({label:label,endsAt:endsAt,startedAt:Date.now()});
  try{alarmes=alarmes.filter(function(a){return String(a.label||'').indexOf('Foco acabou')!==0});salvarAlarmes();agendarAlarme(endsAt,'Foco acabou'+(label?': '+label:'')+'. Descansa um pouco, Senhor Chefe.')}catch(e){}
  return '🎯 Foco ligado, Senhor Chefe: '+n+' '+m[4]+(label?' pra '+label:'')+', acaba às '+horaTxt(endsAt)+'. Deixa a Jarves aberta que eu apito e falo quando acabar. “meu foco” mostra quanto falta.';
 }
 if(/^(foco|timer|cronômetro|cronometro|temporizador)\\b/.test(t))return '🎯 Fala assim, Senhor Chefe: “foco 25 minutos pra postar vídeo”. Eu conto o tempo e apito falando quando acabar.';
 return null;
}
function comandoLojas(v,t){
 const NL=String.fromCharCode(10);
 const minhas={
  magalu:['tua loja Magalu','https://www.magazinevoce.com.br/magazineachadinhopralar/'],
  estampas:['tua loja de estampas T&M','https://studio.tempersonalizados.com.br/loja/achadinho-pra-lar'],
  kiwify:['teu Kiwify (pack do afiliado)','https://kiwify.app/0OQPvkd'],
  ebook:['teu e-book O Paraíso Fantástico','https://pay.kiwify.com.br/pKLli35'],
  meliuz:['teu link Méliuz','https://www.meliuz.com.br/i/ref_08f86760?ref_source=81'],
  freelas:['teu perfil 99Freelas','https://www.99freelas.com.br/user/arthur-achadinhos'],
  instagram:['teu Instagram','https://instagram.com/malvado.1998'],
  youtube:['teu YouTube','https://youtube.com/@achadinhospracasa-081']
 };
 const sites={
  'mercado livre':['Mercado Livre','https://www.mercadolivre.com.br'],
  magalu:['Magalu','https://www.magazinevoce.com.br/magazineachadinhopralar/'],
  'magazine luiza':['Magalu','https://www.magazinevoce.com.br/magazineachadinhopralar/'],
  kiwify:['Kiwify','https://kiwify.com.br'],
  meliuz:['Méliuz','https://www.meliuz.com.br'],
  'méliuz':['Méliuz','https://www.meliuz.com.br'],
  '99freelas':['99Freelas','https://www.99freelas.com.br'],
  '99 freelas':['99Freelas','https://www.99freelas.com.br'],
  shopee:['Shopee','https://shopee.com.br'],
  estampas:['tua loja de estampas T&M','https://studio.tempersonalizados.com.br/loja/achadinho-pra-lar']
 };
 function abrir(par){window.open(par[1],'_blank');return 'Abrindo '+par[0]+', Senhor Chefe: '+par[1]}
 if(t==='minhas lojas'||t==='minhas frentes'||t==='onde eu vendo'){
  return ['🏬 Tuas lojas e frentes, Senhor Chefe:',
   '🛍️ Magalu (Achadinho Pra Lar): '+minhas.magalu[1],
   '👕 Estampas T&M (Achadinho Pra Lar): '+minhas.estampas[1],
   '📦 Kiwify — Pack do Afiliado Iniciante: '+minhas.kiwify[1],
   '📖 Kiwify — e-book O Paraíso Fantástico: '+minhas.ebook[1],
   '💸 Méliuz (teu link de indicação): '+minhas.meliuz[1],
   '🧑‍💻 99Freelas (teu perfil): '+minhas.freelas[1],
   '📸 Instagram: '+minhas.instagram[1],
   '▶️ YouTube: '+minhas.youtube[1],
   'Fala “abrir mercado livre”, “meu kiwify”, “minha loja de estampas” que eu abro direto.'].join(NL);
 }
 if(t==='minha loja'||t==='minha loja magalu')return abrir(minhas.magalu);
 if(t==='minha loja de estampas'||t==='minha loja de camiseta'||t==='minha loja t&m')return abrir(minhas.estampas);
 if(t==='meu kiwify')return abrir(minhas.kiwify);
 if(t==='meu ebook'||t==='meu e-book'||t==='meu livro')return abrir(minhas.ebook);
 if(t==='meu meliuz'||t==='meu méliuz')return abrir(minhas.meliuz);
 if(t==='meu 99freelas'||t==='meu 99 freelas')return abrir(minhas.freelas);
 const m=/^(abrir|abre|abri)\\s+(.+)$/.exec(t);
 if(m&&sites[m[2].trim()])return abrir(sites[m[2].trim()]);
 return null;
}
let holoLigado=true,holoInicio=Date.now(),holoMontagem=null;
let sugestaoPendente=null,holoGiroExtra=0;
// v151: holograma interativo leve (toque) — girar/zoom/arrastar/pecas
let holoToque={giro:0,inclin:0,zoom:1,panX:0,panY:0,explodido:0,explodidoAlvo:0,soltas:{},velGiro:0,velInclin:0,tocando:false,ultimoUso:0};
let holoToqueInfo=null; // {ancoras,total} da montagem atual p/ toque na peca

// ===== v89: demonstração no palco pra cada ação/resposta =====
// Tudo que ela fala e tudo que ele manda fazer aparece desenhado atrás, no
// palco grande, com etapas nomeadas uma a uma; a conversa fica na telinha.
let holoCena=null;
const CENAS={
 casa:{titulo:'🏠 Conectando com a casa',etapas:['1 · Procurando a casa no Wi-Fi','2 · Ligando nos aparelhos','3 · Conferindo permissão','4 · Aparelho respondeu','✅ Casa no palco']},
 criar:{titulo:'🧊 Montando no palco',etapas:['1 · Base','2 · Estrutura','3 · Encaixes','4 · Energia','5 · Acabamento','✅ Pronto']},
 alarme:{titulo:'⏰ Alarme no palco',etapas:['1 · Ouvindo a hora','2 · Girando os ponteiros','3 · Travando o despertador','✅ Alarme marcado']},
 loja:{titulo:'🛒 Loja e vendas no palco',etapas:['1 · Abrindo a vitrine','2 · Mostrando o produto','3 · Contando as moedas','✅ Loja no palco']},
 pesquisa:{titulo:'🔎 Pesquisando no palco',etapas:['1 · Lançando a busca','2 · Varrendo as fontes','3 · Juntando o que achou','✅ Pesquisa pronta']},
 mapa:{titulo:'🗺️ Rota no palco',etapas:['1 · Achando o lugar','2 · Traçando a rota','3 · Marcando o destino','✅ Rota pronta']},
 ligacao:{titulo:'📞 Ligação no palco',etapas:['1 · Discando','2 · Chamando','3 · Ligação aberta','✅ Ligando']},
 foto:{titulo:'🖥️ Lendo a tela/foto',etapas:['1 · Abrindo a moldura','2 · Varrendo a imagem','3 · Entendendo o que tem','✅ Leitura pronta']},
 memoria:{titulo:'🧠 Memória no palco',etapas:['1 · Abrindo os nós','2 · Ligando as lembranças','3 · Guardando no lugar','✅ Memória ligada']},
 tarefa:{titulo:'✅ Tarefas no palco',etapas:['1 · Abrindo a lista','2 · Marcando o que foi feito','3 · Deixando o próximo passo','✅ Tudo anotado']},
 voz:{titulo:'🎙️ Ouvindo e falando',etapas:['1 · Onda de som acendeu','2 · Entendendo a fala','3 · Respondendo em voz','✅ Te ouvi, Senhor Chefe']},
 status:{titulo:'📟 Sistema no palco',etapas:['1 · Lendo os medidores','2 · Conferindo cada frente','3 · Fechando o painel','✅ Status pronto']},
 generico:{titulo:'⚙️ Jarves trabalhando',etapas:['1 · Núcleo acendeu','2 · Pensando no pedido','3 · Fazendo a parte dela','✅ Pronto, Senhor Chefe']}
};
function normCena(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
function cenaDoAssunto(texto){
 const t=normCena(texto).replace(/^(jarves|ei jarves|oi jarves|por favor|pfv|oi|ola)[,\\s]+/,'');
 if(/(^|\\b)(criar|montar|cria|monta|crie|monte|construir|construa|desenhar|desenha|desenhe|projetar|projete|fazer|faca|fassa|fasa|faz|quero ver|me mostra|mostra|mostre)\\s/.test(t)||/\\b(montando|montagem|peca por peca|holograma)\\b/.test(t))return 'criar';
 if(/\\b(minha casa|administrar casa|painel da casa|cameras?|casa no wi|wi-?fi|aparelho|permitir|bloquear|tv|roteador|eletrodomestico|conectando com a casa|modo seguranca|proteja o celeiro|emergencia|190)\\b/.test(t))return 'casa';
 if(/\\b(alarmes?|despertador|acordar|lembrete de hora)\\b/.test(t))return 'alarme';
 if(/\\b(pesquis|procura na internet|busca na internet|fontes|noticias|cotacao|clima|previsao)\\b/.test(t))return 'pesquisa';
 if(/\\b(mapa|rota|endereco|como chegar|navegacao|gps)\\b/.test(t))return 'mapa';
 if(/\\b(ligar para|ligando|ligacao|telefone|chamar no whatsapp)\\b/.test(t))return 'ligacao';
 if(/\\b(ler (a |minha )?tela|lendo (a |tua )?tela|foto|imagem|camera|print)\\b/.test(t))return 'foto';
 if(/\\b(memoria|lembra|lembrar|guarda isso|esquece|o que tu sabe de mim)\\b/.test(t))return 'memoria';
 if(/\\b(lojas?|vendas?|vendi|comissao|shopee|mercado livre|magalu|kiwify|meliuz|estampa|camiseta|produto|oferta|cupom|sorteio|pix|dinheiro|cofrinho|fiado|estoque|cliente|pedido)\\b/.test(t))return 'loja';
 if(/\\b(status|sistema|versao|servidor|progresso|pacote pros manos|o que falta)\\b/.test(t))return 'status';
 if(/\\b(tarefa|rotina|todo dia|compromisso|meu dia|minha semana|lista|nota|ideia|aniversario|conta a pagar|placar|fila offline)\\b/.test(t))return 'tarefa';
 if(/\\b(voz|audio|escuta|escutando|o que manda|falar|falando)\\b/.test(t))return 'voz';
 return 'generico';
}
function mostrarCena(tipo,detalhe){
 // v159: a confirmacao curta ("As suas ordens") caia em cena generica e
 // apagava o objeto pedido (relogio/casa sumiam, ficava so a bola/robo).
 if(holoToque.tocando)return; // v167: arrastando, cena nao troca nem some
 if(holoMontagem&&tipo!=='criar')return; // v167: objeto montado fica estavel ate nova ordem de criar
 const cena=CENAS[tipo]||CENAS.generico;
 const agora=Date.now();
 if(holoCena&&holoCena.tipo===tipo&&agora-holoCena.inicio<7000){holoCena.detalhe=String(detalhe||holoCena.detalhe||'');return}
 holoLigado=true;holoInicio=agora;
 holoCena={tipo:tipo,titulo:cena.titulo,detalhe:String(detalhe||''),inicio:agora};
 holoFotoCena=chaveFotoHolo(String(detalhe||''))||({casa:'casa',alarme:'alarme',loja:'loja',mapa:'mapa',ligacao:'celular',foto:'camera',status:'robo',voz:'robo',memoria:'robo',tarefa:'relogio',pesquisa:'mapa',generico:'robo'}[tipo]||'');
 if(tipo!=='criar')mostrarFichaHolo(holoFotoCena);
 if(tipo!=='criar'){holoMontagem=null;esconderMoto3D()}
 try{localStorage.setItem('jarves-holo','on')}catch(e){}
 // silencio do palco: a cena 3D azul roda atras sem titulo, etapa nem aviso
}
function mostrarCenaAssunto(texto){mostrarCena(cenaDoAssunto(texto),texto)}
function desenharCena(ctx,tipo,cx,cy,esc,t,p,detalhe){
 const azul='rgba(125,211,252,0.95)',claro='rgba(186,230,253,0.95)',verde='rgba(52,211,153,0.95)',vermelho='rgba(248,113,113,0.95)',amarelo='rgba(251,191,36,0.95)';
 ctx.lineWidth=3;ctx.strokeStyle=azul;ctx.fillStyle=claro;
 function linha(x1,y1,x2,y2,cor){ctx.strokeStyle=cor||azul;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
 function circ(x,y,r,cor,cheio){ctx.strokeStyle=cor||azul;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();if(cheio){ctx.fillStyle=cor||azul;ctx.fill()}}
 function txt(s,x,y,cor,tam){return} // silencio do palco: cena sem texto
 const u=esc/100;
 if(tipo==='casa'){
  linha(cx-70*u,cy-10*u,cx,cy-75*u);linha(cx,cy-75*u,cx+70*u,cy-10*u);
  ctx.strokeRect(cx-52*u,cy-10*u,104*u,78*u);ctx.strokeRect(cx-14*u,cy+22*u,28*u,46*u);
  for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(cx,cy-88*u,(16+i*15)*u,Math.PI*1.18,Math.PI*1.82);ctx.strokeStyle=i/3<p?verde:azul;ctx.stroke()}
  circ(cx,cy-88*u,5*u,verde,true);
  const bloq=/bloquead|sem permissao|nao permitido/.test(normCena(detalhe));
  [[-95,45,'TV'],[95,45,'LUZ'],[0,105,'SOM']].forEach(function(d,i){const on=p>(i+1)/4;circ(cx+d[0]*u,cy+d[1]*u,17*u,bloq?vermelho:(on?verde:azul),on&&!bloq);txt(d[2],cx+d[0]*u,cy+d[1]*u+5*u,bloq?vermelho:claro,12);linha(cx,cy+30*u,cx+d[0]*u,cy+d[1]*u,on&&!bloq?verde:azul)});
  txt(bloq?'APARELHO BLOQUEADO — ESPERANDO PERMISSÃO':'CONECTANDO COM A CASA...',cx,cy+150*u,bloq?vermelho:verde,15);
 }else if(tipo==='alarme'){
  circ(cx,cy,72*u,azul);circ(cx,cy,6*u,verde,true);
  const ang=-Math.PI/2+p*Math.PI*2;linha(cx,cy,cx+Math.cos(ang)*52*u,cy+Math.sin(ang)*52*u,verde);
  linha(cx,cy,cx+34*u,cy-30*u,claro);
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2;linha(cx+Math.cos(a)*62*u,cy+Math.sin(a)*62*u,cx+Math.cos(a)*70*u,cy+Math.sin(a)*70*u)}
  ctx.beginPath();ctx.arc(cx-58*u,cy-62*u,20*u,Math.PI*0.7,Math.PI*1.7);ctx.stroke();
  ctx.beginPath();ctx.arc(cx+58*u,cy-62*u,20*u,Math.PI*1.3,Math.PI*2.3);ctx.stroke();
  txt(p>=1?'ALARME MARCADO':'GIRANDO OS PONTEIROS...',cx,cy+118*u,verde,15);
 }else if(tipo==='loja'){
  ctx.strokeRect(cx-78*u,cy-18*u,156*u,88*u);
  for(let i=0;i<6;i++){ctx.beginPath();ctx.arc(cx-65*u+i*26*u,cy-18*u,13*u,0,Math.PI);ctx.strokeStyle=i%2?verde:azul;ctx.stroke()}
  linha(cx-84*u,cy-42*u,cx+84*u,cy-42*u);linha(cx-84*u,cy-42*u,cx-78*u,cy-18*u);linha(cx+84*u,cy-42*u,cx+78*u,cy-18*u);
  ctx.strokeRect(cx-30*u,cy+8*u,60*u,62*u);
  [[-105,-55],[105,-70],[88,58],[-92,66]].forEach(function(d,i){const sobe=Math.sin(t*2+i)*6*u;circ(cx+d[0]*u,cy+d[1]*u+sobe,17*u,amarelo);txt('R$',cx+d[0]*u,cy+d[1]*u+sobe+5*u,amarelo,13)});
  txt('VITRINE ABERTA — MOEDAS CONTADAS',cx,cy+118*u,verde,15);
 }else if(tipo==='pesquisa'){
  circ(cx-18*u,cy-18*u,52*u,azul);linha(cx+20*u,cy+20*u,cx+72*u,cy+72*u,verde);
  for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(cx-18*u,cy-18*u,(70+i*24+Math.sin(t*3)*4)*u,0,Math.PI*2);ctx.strokeStyle='rgba(56,189,248,'+(0.55-i*0.15)+')';ctx.stroke()}
  [[-105,55],[0,88],[105,40]].forEach(function(d,i){const on=p>(i+1)/4;circ(cx+d[0]*u,cy+d[1]*u,13*u,on?verde:azul,on);txt('FONTE '+(i+1),cx+d[0]*u,cy+d[1]*u+34*u,on?verde:claro,12)});
  txt('VARRER FONTES DE VERDADE',cx,cy+140*u,verde,15);
 }else if(tipo==='mapa'){
  ctx.setLineDash([8,7]);ctx.beginPath();ctx.moveTo(cx-100*u,cy+70*u);ctx.bezierCurveTo(cx-40*u,cy-60*u,cx+45*u,cy+55*u,cx+92*u,cy-58*u);ctx.strokeStyle=verde;ctx.stroke();ctx.setLineDash([]);
  circ(cx-100*u,cy+70*u,11*u,azul,true);txt('TU',cx-100*u,cy+98*u,claro,13);
  const dx=cx+92*u,dy=cy-58*u;circ(dx,dy,16*u,vermelho);linha(dx,dy+16*u,dx,dy+42*u,vermelho);circ(dx,dy,5*u,vermelho,true);txt('DESTINO',dx,dy-28*u,vermelho,13);
  txt('ROTA TRAÇADA NO PALCO',cx,cy+128*u,verde,15);
 }else if(tipo==='ligacao'){
  ctx.beginPath();ctx.arc(cx,cy,58*u,Math.PI*0.85,Math.PI*1.95);ctx.lineWidth=13*u;ctx.strokeStyle=verde;ctx.stroke();ctx.lineWidth=3;
  circ(cx-56*u,cy+22*u,17*u,verde,true);circ(cx+40*u,cy-48*u,17*u,verde,true);
  for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(cx+42*u,cy-50*u,(24+i*18)*u,-0.7,0.9);ctx.strokeStyle=i/3<p?verde:azul;ctx.stroke()}
  txt('CHAMANDO...',cx,cy+112*u,verde,16);
 }else if(tipo==='foto'){
  const w=150*u,h=104*u,x=cx-w/2,y=cy-h/2;
  [[x,y,1,1],[x+w,y,-1,1],[x,y+h,1,-1],[x+w,y+h,-1,-1]].forEach(function(c){linha(c[0],c[1],c[0]+c[2]*34*u,c[1],verde);linha(c[0],c[1],c[0],c[1]+c[3]*34*u,verde)});
  const sy=y+((t*45)%104)*u;linha(x+8*u,sy,x+w-8*u,sy,verde);
  for(let i=0;i<4;i++)linha(x+22*u,y+(24+i*20)*u,x+w-(34+i*13)*u,y+(24+i*20)*u,'rgba(125,211,252,0.55)');
  txt('LENDO A TELA LINHA POR LINHA',cx,cy+96*u,verde,15);
 }else if(tipo==='memoria'){
  const nos=[[0,-72],[-88,-18],[88,-18],[-58,62],[58,62],[0,18]];
  nos.forEach(function(n,i){if(i>0)linha(cx,cy+18*u,cx+n[0]*u,cy+n[1]*u,p>i/6?verde:azul)});
  nos.forEach(function(n,i){circ(cx+n[0]*u,cy+n[1]*u,i===5?19*u:14*u,i===5?verde:azul,p>i/6)});
  txt('LEMBRANÇAS LIGADAS',cx,cy+118*u,verde,15);
 }else if(tipo==='tarefa'){
  ctx.strokeRect(cx-66*u,cy-82*u,132*u,164*u);ctx.strokeRect(cx-26*u,cy-98*u,52*u,28*u);
  for(let i=0;i<4;i++){const yy=cy-42*u+i*36*u;ctx.strokeRect(cx-48*u,yy-11*u,22*u,22*u);if(p>(i+1)/5){linha(cx-45*u,yy,cx-39*u,yy+7*u,verde);linha(cx-39*u,yy+7*u,cx-28*u,yy-8*u,verde)}linha(cx-14*u,yy,cx+46*u,yy,'rgba(125,211,252,0.6)')}
  txt('LISTA MARCADA NO PALCO',cx,cy+118*u,verde,15);
 }else if(tipo==='voz'){
  for(let i=0;i<17;i++){const hgt=(18+Math.abs(Math.sin(t*5+i*0.75))*72)*u;linha(cx+(i-8)*13*u,cy-hgt/2,cx+(i-8)*13*u,cy+hgt/2,i%3?azul:verde)}
  circ(cx,cy,86*u,'rgba(56,189,248,0.45)');
  txt('OUVINDO / FALANDO CONTIGO',cx,cy+122*u,verde,15);
 }else if(tipo==='status'){
  for(let i=0;i<5;i++){const yy=cy-66*u+i*34*u;ctx.strokeRect(cx-92*u,yy-11*u,184*u,22*u);ctx.fillStyle=i%2?verde:azul;ctx.fillRect(cx-92*u,yy-11*u,184*u*Math.min(1,p*(0.55+i*0.13)),22*u)}
  txt('MEDIDORES DO SISTEMA',cx,cy+122*u,verde,15);
 }else{
  for(let r=0;r<3;r++)circ(cx,cy,(42+r*30+Math.sin(t*3+r)*4)*u,r===1?verde:azul);
  circ(cx,cy,(15+4*Math.sin(t*4))*u,verde,true);
  for(let i=0;i<6;i++){const a=t*0.9+i*Math.PI/3;circ(cx+Math.cos(a)*104*u,cy+Math.sin(a)*104*u,8*u,azul,p>i/6)}
  txt('NÚCLEO TRABALHANDO',cx,cy+140*u,verde,15);
 }
}

function pecasDoObjeto(nome){
 const n=normCena(nome);
 if(veiculoDoPedido(nome)||/\\b(moto|motocicleta|motinha)\\b/.test(n))return ['Rodas cravudas','Quadro e mola','Motor alto','Tanque e abas','Garfo e guidão','Farol pequeno','Escape alto','Banco longo'];
 if(/\\b(carro|automovel|veiculo)\\b/.test(n))return ['Rodas','Chassi','Motor','Carroceria','Portas','Faróis','Vidros','Acabamento'];
 if(/\\b(casa|predio|apartamento)\\b/.test(n))return ['Fundação','Paredes','Telhado','Porta','Janelas','Energia','Acabamento'];
 if(/\\b(robo|armadura|jarves)\\b/.test(n))return ['Base e pés','Perna esquerda','Perna direita','Tronco e colete','Braço esquerdo','Braço direito','Cabeça','Engrenagens internas','Núcleo de energia'];
 if(/\\b(bicicleta|bike)\\b/.test(n))return ['Rodas','Quadro','Guidão','Banco','Pedais','Corrente','Acabamento'];
 if(/\\b(aviao|aeronave|drone)\\b/.test(n))return ['Fuselagem','Asas','Motores','Cauda','Cabine','Trem de pouso','Acabamento'];
 if(/\\b(barco|navio|lancha)\\b/.test(n))return ['Casco','Convés','Motor','Cabine','Mastro','Leme','Acabamento'];
 if(/\\b(celular|telefone|smartphone)\\b/.test(n))return ['Corpo','Tela','Câmera','Botões','Alto-falante','Bateria','Acabamento'];
 if(/\\b(foguete|nave|espaconave)\\b/.test(n))return ['Corpo','Ponta','Janela','Asas','Motor','Fogo','Acabamento'];
 if(/\\b(geladeira|freezer)\\b/.test(n))return ['Corpo','Porta do freezer','Porta de baixo','Puxadores','Prateleiras','Motor','Acabamento'];
 if(/\\b(tv|televisao|televisor)\\b/.test(n))return ['Tela','Moldura','Imagem','Base','Botões','Som','Acabamento'];
 if(/\\b(ventilador)\\b/.test(n))return ['Base','Coluna','Motor','Hélices','Grade','Botões','Acabamento'];
 if(/\\b(capacete)\\b/.test(n))return ['Casco','Viseira','Forro','Queixeira','Alça e fecho','Acabamento'];
 if(/\\b(cadeira|poltrona)\\b/.test(n))return ['Pernas','Assento','Encosto','Apoios de braço','Almofada','Acabamento'];
 if(/\\b(mesa|escrivaninha)\\b/.test(n))return ['Pernas','Tampo','Gaveta','Puxador','Objetos em cima','Acabamento'];
 if(/\\b(sofa)\\b/.test(n))return ['Base','Assentos','Encosto','Braços','Almofadas','Pés','Acabamento'];
 if(/\\b(cama)\\b/.test(n))return ['Estrutura','Cabeceira','Colchão','Travesseiros','Cobertor','Pés','Acabamento'];
 if(/\\b(computador|notebook|pc)\\b/.test(n))return ['Base e teclado','Tela','Imagem na tela','Mouse','Câmera','Acabamento'];
 if(/\\b(relogio)\\b/.test(n))return ['Caixa','Mostrador','Números','Ponteiros','Vidro','Acabamento'];
 if(/\\b(ar-condicionado|ar condicionado)\\b/.test(n))return ['Corpo','Saída de ar','Aletas','Display','Controle remoto','Vento gelado','Acabamento'];
 if(/\\b(fogao)\\b/.test(n))return ['Corpo','Bocas','Grades','Forno','Botões','Chama','Acabamento'];
 if(/\\b(maquina de lavar|lavadora|maquina de roupas)\\b/.test(n))return ['Corpo','Tampa','Tambor','Painel','Botões','Água e roupas','Acabamento'];
 if(/\\b(camera de seguranca|camera|webcam)\\b/.test(n))return ['Corpo','Lente','Sensor','Infravermelho','Suporte','Conexao Wi-Fi','Acabamento'];
 if(/\\b(roteador|modem|wi-?fi)\\b/.test(n))return ['Corpo','Antenas','Portas','Luzes de sinal','Ondas Wi-Fi','Acabamento'];
 if(/\\b(tomada|interruptor|plug)\\b/.test(n))return ['Corpo','Pinos','Botao','Medidor de energia','Conexao Wi-Fi','Acabamento'];
 if(/\\b(loja|vitrine|produto)\\b/.test(n))return ['Vitrine','Prateleiras','Produtos','Precos','Caixa','Acabamento'];
 if(/\\b(alarme|despertador)\\b/.test(n))return ['Corpo','Mostrador','Hora marcada','Botoes','Som do alarme','Acabamento'];
 if(/\\b(cidade|maquete|predios|bairro)\\b/.test(n))return ['Base da maquete','Ruas e avenidas','Quarteirões','Prédios e torres','Ponte e rio','Painéis de dados','Acabamento'];
 if(/\\b(mapa|rota)\\b/.test(n))return ['Ruas','Quarteiroes','Rota','Destino','Sinais','Acabamento'];
 return ['Base','Estrutura','Encaixes','Energia','Detalhes','Acabamento'];
}

// v112: mordomo antecipa o proximo passo (sugere, nao age sozinho em coisa
// importante). Ao concluir a montagem, oferece UMA sugestao; "sim" executa.
function sugestaoDoObjeto(nome){
 const n=normCena(nome);
 if(/\\b(moto|motocicleta)\\b/.test(n))return {texto:'criar um capacete pra acompanhar a moto',comando:'criar um capacete'};
 if(/\\b(carro|automovel)\\b/.test(n))return {texto:'criar uma moto de trilha do lado do carro',comando:'criar uma moto'};
 if(/\\b(casa|predio)\\b/.test(n))return {texto:'abrir o painel da casa pra ver os aparelhos do Wi-Fi',comando:'administrar casa'};
 if(/\\b(celular|telefone|computador|notebook)\\b/.test(n))return {texto:'testar tudo pra conferir se estou de pe',comando:'testa tudo'};
 if(/\\b(robo|armadura|jarves)\\b/.test(n))return {texto:'mostrar meu status completo',comando:'status'};
 if(/\\b(cidade|maquete|mapa)\\b/.test(n))return {texto:'criar uma casa dentro dessa cidade',comando:'criar uma casa'};
 if(/\\b(loja|vitrine|produto)\\b/.test(n))return {texto:'abrir minhas lojas pra conferir as frentes',comando:'minhas lojas'};
 if(/\\b(camera|roteador|tomada|geladeira|tv|fogao|maquina de lavar)\\b/.test(n))return {texto:'abrir o painel da casa e ver o que tá no Wi-Fi',comando:'administrar casa'};
 return {texto:'girar o holograma pra ver de outro angulo',comando:'girar holograma'};
}
function agendarSugestao(nome,totalPecas){return; // silencio do palco: sem aviso de pronto nem sugestao falada
 const sug=sugestaoDoObjeto(nome);
 setTimeout(function(){
  if(!holoMontagem||normCena(holoMontagem.nome)!==normCena(nome))return;
  sugestaoPendente=sug;
  add('🎩 Pronto, Senhor Chefe. Se me permite antecipar: quer que eu '+sug.texto+'? Fala “sim” que eu faço, ou manda outra ordem.','ia');
 },totalPecas*380+600);
}

// v114: consulta de veiculo por marca/modelo — holograma fotorealista do
// modelo (asset original sem logo) + ficha no cantinho com dados pesquisados
// em 2026-12-28 (fontes citadas no painel; sem inventar numero).
const VEICULOS=[
 {chaves:['honda 160','cg 160','cg160','honda cg','titan 160','fan 160','start 160'],nome:'Honda CG 160',asset:'moto160',tipo:'Street 160',dados:[['Motor','162,7 cm³ flex'],['Potência','14,7 cv (etanol)'],['Torque','1,43 kgf.m'],['Consumo','~45,9 km/l gasolina (Instituto Mauá)'],['Autonomia','~640 km (tanque cheio)'],['Tanque','14 L'],['Peso','~120 kg'],['Câmbio','5 marchas'],['Preço ref.','R$ 16.194 a R$ 19.230 (linha 2025, sem frete)']],fonte:'Ficha Honda via imprensa especializada, consultada 28/12/2026'},
 {chaves:['bros 160','bros','nxr 160'],nome:'Honda NXR 160 Bros',asset:'moto',tipo:'Trail 160',dados:[['Motor','162,7 cm³ flex'],['Potência','14,3 cv (etanol)'],['Torque','1,45 kgf.m'],['Consumo','40+ km/l gasolina (relatos)'],['Tanque','12 L'],['Peso seco','125 kg'],['Câmbio','5 marchas'],['Preço ref.','~R$ 22.400 (2026)']],fonte:'Manual/ficha Honda via comparativos, 28/12/2026'},
 {chaves:['xre 190','xre190'],nome:'Honda XRE 190',asset:'moto190',tipo:'Trail 190',dados:[['Motor','184,4 cm³ flex'],['Potência','16,0 cv (etanol)'],['Torque','1,66 kgf.m'],['Tanque','12 L'],['Peso seco','128 kg'],['Câmbio','5 marchas'],['Preço ref.','~R$ 24.530 (2026, sem frete)']],fonte:'Manual/ficha Honda via comparativos, 28/12/2026'},
 {chaves:['factor 150','yamaha factor','fazer 150'],nome:'Yamaha Factor 150',asset:'moto160',tipo:'Street 150',dados:[['Motor','149 cm³ flex'],['Potência','12,4 cv (etanol)'],['Torque','1,30 kgf.m'],['Consumo','até 55,3 km/l (Instituto Mauá)'],['Tanque','15,4 L'],['Peso','133 kg'],['Câmbio','5 marchas']],fonte:'Ficha Yamaha via imprensa, 28/12/2026'},
 {chaves:['crosser 150','yamaha crosser'],nome:'Yamaha Crosser 150',asset:'moto',tipo:'Trail 150',dados:[['Motor','149 cm³ flex'],['Potência','12,4 cv (etanol)'],['Torque','1,30 kgf.m'],['Tanque','12 L'],['Peso','~131 kg'],['Câmbio','5 marchas']],fonte:'Ficha Yamaha via comparativos, 28/12/2026'},
 {chaves:['pop 110','honda pop'],nome:'Honda Pop 110i',asset:'moto160',tipo:'Street 110',dados:[['Motor','109,5 cm³'],['Potência','8,4 cv'],['Torque','0,95 kgf.m'],['Tanque','4,2 L'],['Peso','88 kg'],['Câmbio','4 marchas']],fonte:'Ficha Honda via comparativos, 28/12/2026'}
];
function veiculoDoPedido(texto){const n=' '+normCena(texto)+' ';for(const v of VEICULOS){for(const c of v.chaves){if(n.includes(c))return v}}return null}
function mostrarFichaVeiculo(v){
 const el=document.getElementById('fichaVeiculo');if(el){el.style.display='none';el.innerHTML=''}
 if(!v){return}
 el.dataset.base='';el.innerHTML='<b>🏍️ '+v.nome+'</b><br><span style="color:#93c5fd">'+v.tipo+' · holograma</span><br>'+v.dados.map(function(d){return '• '+d[0]+': <b style="font-size:12px;color:#fff">'+d[1]+'</b>'}).join('<br>')+'<div class="fonte">Fonte: '+v.fonte+'. Velocidade máxima não divulgada pelo fabricante — não invento.</div>';
 try{localStorage.setItem('jarves-veiculo',JSON.stringify(v))}catch(e){}
}
function atualizarFichaPeca(nome,pecas,i){return; // silencio do palco: sem status de construcao
 const el=document.getElementById('fichaVeiculo');if(!el)return;
 const pct=Math.round((i+1)/pecas.length*100);
 const prox=i+1<pecas.length?pecas[i+1]:'concluído';
 let slot=document.getElementById('pecaAtual');
 if(!slot){slot=document.createElement('div');slot.id='pecaAtual';el.appendChild(slot)}
 slot.innerHTML='<span style="color:#7dd3fc;font-size:11px">🧩 '+(i+1)+'/'+pecas.length+' · <b style="font-size:11px;color:#fff">'+pecas[i]+'</b></span>';
 el.style.display='block';
}
function montarNoPalco(nome){
 if(holoMontagem&&normCena(holoMontagem.nome)===normCena(nome))return holoMontagem.pecas; // v167: nao reinicia/some
 holoResetToque();
 const pecas=pecasDoObjeto(nome);
 holoCena={tipo:'criar',titulo:'🧊 Montando: '+nome,detalhe:nome,inicio:Date.now()};
 holoLigado=true;holoInicio=Date.now();
 holoMontagem={nome:nome,pecas:pecas,inicio:Date.now(),veiculo:veiculoDoPedido(nome)};if(chaveModelo3D(nome)==='moto'){holoToque.explodidoAlvo=0.34;holoToque.explodido=0.34}holoFotoCena='';if(holoMontagem.veiculo)mostrarFichaVeiculo(holoMontagem.veiculo);else mostrarFichaHolo(chaveFotoHolo(nome));
 try{localStorage.setItem('jarves-holo','on')}catch(e){}
 // silencio do palco: monta em 3D azul atras, sem narrar peca nem etapa
 return pecas;
}

// ===== v151: toque no holograma (leve, sem biblioteca, sem narrar) =====
// 1 dedo arrastar = girar | pinca = zoom | 2 dedos arrastar = mover
// toque numa peca = solta/encaixa | toque duplo = desmonta/monta tudo
function holoResetToque(){holoToque.giro=0;holoToque.inclin=0;holoToque.zoom=1;holoToque.panX=0;holoToque.panY=0;holoToque.explodidoAlvo=0;holoToque.soltas={};holoToque.velGiro=0;holoToque.velInclin=0}
function holoAlternarDesmontar(){holoToque.explodidoAlvo=holoToque.explodidoAlvo>0.5?0:1;if(holoToque.explodidoAlvo===0)holoToque.soltas={}}
function iniciarToqueHolo(){
 const el=document.getElementById('holoToque');if(!el||el.dataset.ligado)return;el.dataset.ligado='1';
 const pts=new Map();let ultimoToque=0,ultimoX=0,ultimoY=0,inicioX=0,inicioY=0,inicioT=0,pincaDist=0,pincaZoom=1,centroX=0,centroY=0,moveu=false;
 function distPinca(){const a=[...pts.values()];return Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)}
 function centroPinca(){const a=[...pts.values()];return [(a[0].x+a[1].x)/2,(a[0].y+a[1].y)/2]}
 el.addEventListener('pointerdown',function(e){e.preventDefault();
  try{el.setPointerCapture(e.pointerId)}catch(x){}pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
  holoToque.tocando=true;holoToque.velGiro=0;holoToque.ultimoUso=Date.now();moveu=false;
  inicioX=ultimoX=e.clientX;inicioY=ultimoY=e.clientY;inicioT=Date.now();
  if(pts.size===2){pincaDist=distPinca()||1;pincaZoom=holoToque.zoom;const c=centroPinca();centroX=c[0];centroY=c[1]}
 });
 el.addEventListener('pointermove',function(e){e.preventDefault();
  if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});holoToque.ultimoUso=Date.now();
  if(Math.hypot(e.clientX-inicioX,e.clientY-inicioY)>9)moveu=true;
  if(pts.size===1){
   const dx=e.clientX-ultimoX,dy=e.clientY-ultimoY;ultimoX=e.clientX;ultimoY=e.clientY;
   holoToque.giro=(holoToque.giro+dx*0.55)%360;
   holoToque.inclin=(holoToque.inclin-dy*0.55)%360; // v191: vertical 360 de verdade (frente/cima/costas/baixo), sem trava
   holoToque.velGiro=holoToque.velGiro*0.55+dx*0.55*0.45;
   holoToque.velInclin=(holoToque.velInclin||0)*0.55+(-dy*0.55)*0.45;
  }else if(pts.size===2){
   holoToque.zoom=Math.max(0.6,Math.min(2.6,pincaZoom*(distPinca()/pincaDist)));
   const c=centroPinca();holoToque.panX=Math.max(-160,Math.min(160,holoToque.panX+(c[0]-centroX)));holoToque.panY=Math.max(-160,Math.min(160,holoToque.panY+(c[1]-centroY)));centroX=c[0];centroY=c[1];
  }
 });
 function fim(e){
  const eraToque=pts.size===1&&!moveu&&(Date.now()-inicioT<350);
  pts.delete(e.pointerId);if(pts.size===0)holoToque.tocando=false;
  if(!eraToque)return;
  const agora=Date.now();
  if(agora-ultimoToque<320){ultimoToque=0;holoAlternarDesmontar();return}
  ultimoToque=agora;
  // toque numa peca do modelo 3D: ponto projetado mais perto do dedo
  if(holoToqueInfo&&holoToqueInfo.ancorasPx){
   let melhor=-1,melhorD=76;
   for(let i=0;i<holoToqueInfo.total;i++){
    const a=holoToqueInfo.ancorasPx[i];if(!a)continue;
    const d=Math.hypot(e.clientX-a[0],e.clientY-a[1]);
    if(d<melhorD){melhorD=d;melhor=i}
   }
   if(melhor>=0)holoToque.soltas[melhor]=!holoToque.soltas[melhor];
   return;
  }
  // toque numa peca: ancora mais perto (mesma conta do desenho explodido)
  if(holoMontagem&&holoToqueInfo&&holoToqueInfo.ancoras){
   const W=window.innerWidth,H=window.innerHeight,centro=[0.50,0.42];let melhor=-1,melhorD=64;
   for(let i=0;i<holoToqueInfo.total;i++){
    const a=holoToqueInfo.ancoras[Math.min(i,holoToqueInfo.ancoras.length-1)];
    let dx=a[0]-centro[0],dy=a[1]-centro[1];const mod=Math.hypot(dx,dy)||0.001;dx/=mod;dy/=mod;
    const q=(holoToque.qPeca&&holoToque.qPeca[i]!=null)?holoToque.qPeca[i]:1;
    const ex=Math.max(W*0.10,Math.min(W*0.90,(a[0]+dx*0.20)*W)),ey=Math.max(H*0.15,Math.min(H*0.63,(a[1]+dy*0.16)*H));
    const fx=a[0]*W+dx*34,fy=a[1]*H+dy*26;
    const lx=ex+(fx-ex)*q,ly=ey+(fy-ey)*q;
    const d=Math.hypot(e.clientX-lx,e.clientY-ly);
    if(d<melhorD){melhorD=d;melhor=i}
   }
   if(melhor>=0)holoToque.soltas[melhor]=!holoToque.soltas[melhor];
  }
 }
 el.addEventListener('pointerup',fim);el.addEventListener('pointercancel',fim);el.addEventListener('lostpointercapture',function(e){pts.delete(e.pointerId);if(pts.size===0)holoToque.tocando=false});
 const bd=document.getElementById('holoDesmontar'),br=document.getElementById('holoReset');
 if(bd)bd.onclick=function(){holoAlternarDesmontar()};
 if(br)br.onclick=function(){holoResetToque()};
}
iniciarToqueHolo();

// v114: holograma fotorealista original (asset do servidor) revelado por
// varredura do projetor, peca a peca, com HUD de dados por cima. Objeto sem
// asset cai no desenho 3D/2D atual.
const HOLO_FOTOS={moto160:'/holo/moto160.webp',moto190:'/holo/moto190.webp',moto:'/holo/moto.webp',capacete:'/holo/capacete.webp',carro:'/holo/carro.webp',robo:'/holo/robo.webp',armadura:'/holo/robo.webp',jarves:'/holo/robo.webp',casa:'/holo/casa.webp',celular:'/holo/celular.webp',geladeira:'/holo/geladeira.webp',tv:'/holo/tv.webp',fogao:'/holo/fogao.webp',maquinalavar:'/holo/maquinalavar.webp',bicicleta:'/holo/bicicleta.webp',aviao:'/holo/aviao.webp',barco:'/holo/barco.webp',camera:'/holo/camera.webp',roteador:'/holo/roteador.webp',tomada:'/holo/tomada.webp',loja:'/holo/loja.webp',alarme:'/holo/alarme.webp',mapa:'/holo/mapa.webp',relogio:'/holo/relogio.webp',cidade:'/holo/cidade.webp'};
const FICHAS_HOLO={
 casa:['🏠 Casa no holograma',['Estado','no palco, peça por peça'],['Aparelhos','só mexo com tua permissão'],['Próximo passo','fala “administrar casa”']],
 celular:['📱 Celular no holograma',['Tela','acesa no palco'],['Uso','comando, foto e leitura de tela'],['Próximo passo','fala “ler minha tela”']],
 geladeira:['🧊 Geladeira no holograma',['Tipo','frost free, duas portas'],['Casa','só comando com aparelho permitido'],['Próximo passo','fala “descobrir aparelhos”']],
 tv:['📺 TV no holograma',['Tela','grande, imagem holográfica'],['Casa','ligar/desligar só se permitida'],['Próximo passo','fala “permitir tv”']],
 fogao:['🔥 Fogão no holograma',['Bocas','4 bocas + forno'],['Segurança','nunca ligo gás sozinha'],['Próximo passo','tu confirma na cozinha']],
 maquinalavar:['🌀 Máquina de lavar',['Tipo','frontal, tambor no palco'],['Casa','só comando com aparelho permitido'],['Próximo passo','fala “minha casa”']],
 bicicleta:['🚲 Bicicleta no holograma',['Quadro','leve, rodas no palco'],['Uso','montagem peça por peça'],['Próximo passo','fala “girar holograma”']],
 aviao:['✈️ Avião no holograma',['Fuselagem','asas e motores no palco'],['Uso','demonstração visual'],['Próximo passo','fala “girar holograma”']],
 barco:['⛵ Barco no holograma',['Casco','convés e motor no palco'],['Uso','demonstração visual'],['Próximo passo','fala “girar holograma”']],
 camera:['📷 Câmera de segurança',['Estado','cadastro nas tuas 3 câmeras'],['Privacidade','imagem só com tua permissão'],['Próximo passo','fala “minhas câmeras”']],
 roteador:['📶 Roteador / Wi-Fi da casa',['Rede','procuro aparelhos conectados'],['Permissão','um por um, tu é o cabeça'],['Próximo passo','fala “descobrir aparelhos”']],
 tomada:['🔌 Tomada inteligente',['Comando','ligar/desligar com confirmação'],['Permissão','só aparelho permitido'],['Próximo passo','fala “permitir tomada”']],
 loja:['🛍️ Loja no holograma',['Vitrine','produtos no palco'],['Regra','nada publica sem tua aprovação'],['Próximo passo','fala “minhas lojas”']],
 alarme:['⏰ Alarme no holograma',['Estado','hora marcada no palco'],['App fechado','toca e vibra no Android'],['Próximo passo','fala “meus alarmes”']],
 cidade:['🏙️ Cidade em maquete 3D azul',['Prédios','torres translúcidas bem definidas'],['Ruas','avenidas, ponte e rio no palco'],['Próximo passo','manda um endereço ou fala “criar uma casa”']],
 mapa:['🗺️ Mapa / cidade no holograma',['Rota','ruas e destino no palco'],['Uso','demonstração da rota'],['Próximo passo','manda o endereço']],
 relogio:['⌚ Relógio no holograma',['Hora','leitura real no HUD'],['Uso','alarme e rotina'],['Próximo passo','fala “que horas são”']],
 carro:['🚗 Carro no holograma',['Carroceria','montagem peça por peça'],['Uso','demonstração visual'],['Próximo passo','fala “girar holograma”']],
 capacete:['⛑️ Capacete no holograma',['Casco','viseira e forro no palco'],['Uso','par da moto'],['Próximo passo','fala “criar uma moto”']],
 robo:['🤖 Jarves no holograma',['Núcleo','cérebro Gemini + comando'],['Dono','Arthur Correia Pereira'],['Próximo passo','fala “status”']],
 moto:['🏍️ Moto de trilha no holograma',['Suspensão','alta, pneu cravudo'],['Uso','montagem peça por peça'],['Próximo passo','pergunta um modelo, ex.: Honda 160']]
};
let holoFotoAtual='',holoFotoErro={},holoFotoCena='',holoFotoCarregando='';
const HOLO_OBJETOS={alarme:1,aviao:1,barco:1,bicicleta:1,camera:1,capacete:1,carro:1,casa:1,celular:1,fogao:1,geladeira:1,loja:1,mapa:1,maquinalavar:1,moto:1,moto160:1,moto190:1,relogio:1,robo:1,roteador:1,tomada:1,tv:1,cidade:'mapa'};
function chaveFotoHolo(nome){
 const v=veiculoDoPedido(nome);if(v)return v.asset;
 const n=normCena(nome);
 if(/\\b(camera de seguranca|cameras?|webcam)\\b/.test(n))return 'camera';
 if(/\\b(roteador|modem|wi-?fi|internet da casa)\\b/.test(n))return 'roteador';
 if(/\\b(tomada|interruptor|plug)\\b/.test(n))return 'tomada';
 if(/\\b(maquina de lavar|lavadora|maquina de roupas)\\b/.test(n))return 'maquinalavar';
 if(/\\b(geladeira|freezer)\\b/.test(n))return 'geladeira';
 if(/\\b(fogao|cooktop)\\b/.test(n))return 'fogao';
 if(/\\b(tv|televisao|televisor)\\b/.test(n))return 'tv';
 if(/\\b(celular|smartphone|telefone)\\b/.test(n))return 'celular';
 if(/\\b(bicicleta|bike|magrela|ciclismo)\\b/.test(n))return 'bicicleta';
 if(/\\b(aviao|aeronave|drone)\\b/.test(n))return 'aviao';
 if(/\\b(barco|navio|lancha)\\b/.test(n))return 'barco';
 if(/\\b(lojas?|vitrine|produto|shopee|mercado livre|magalu|kiwify|meliuz|vendas?|oferta|cupom)\\b/.test(n))return 'loja';
 if(/\\b(alarme|despertador)\\b/.test(n))return 'alarme';
 if(/\\b(cidade|maquete|predios|bairro)\\b/.test(n))return 'cidade';
 if(/\\b(mapa|rota|endereco|gps)\\b/.test(n))return 'mapa';
 if(/\\b(relogio|smartwatch|que horas)\\b/.test(n))return 'relogio';
 if(/\\b(casa|predio|apartamento|administrar casa|minha casa|aparelhos?)\\b/.test(n))return 'casa';
 if(/\\b(moto|motocicleta|motinha|motoca)\\b/.test(n))return 'moto';
 if(/\\b(capacete)\\b/.test(n))return 'capacete';
 if(/\\b(carro|automovel|veiculo)\\b/.test(n))return 'carro';
 if(/\\b(robo|armadura|jarves)\\b/.test(n))return 'robo';
 return '';
}
function mostrarFichaHolo(chave){
 // v153: sem ficha narrando a tela — holograma atras, silencio.
 const el=document.getElementById('fichaVeiculo');if(el){el.style.display='none';el.innerHTML=''}
}
function esconderFotoHolo(){['holoFoto','holoFotoEco','holoFundoFoto'].forEach(function(id){const el=document.getElementById(id);if(el){el.classList.remove('on');el.style.opacity='0'}});const vol=document.getElementById('holoVolume');if(vol)vol.style.opacity='0';holoFotoAtual='';holoFotoCarregando='';esconderMoto3D();if(typeof esconderPecasFoto==='function')esconderPecasFoto();}

// v122: montagem em vista explodida (pedido dele com a foto de referencia):
// pecas separadas flutuando ao redor do holograma fotorealista, cada uma com
// nomezinho pequeno e linha guia fina, entrando e encaixando uma por uma;
// depois de montado fica so o nomezinho pequeno de cada peca, tela limpa.
const ANCORAS_EXPLODIDAS={
 moto:[[.27,.50],[.52,.40],[.50,.52],[.48,.36],[.67,.30],[.74,.39],[.35,.41],[.34,.33]],
 moto160:[[.27,.50],[.52,.40],[.50,.52],[.48,.36],[.67,.30],[.74,.39],[.35,.41],[.34,.33]],
 moto190:[[.27,.50],[.52,.40],[.50,.52],[.48,.36],[.67,.30],[.74,.39],[.35,.41],[.34,.33]],
 bicicleta:[[.31,.48],[.50,.40],[.66,.32],[.40,.32],[.50,.53],[.41,.50],[.58,.38]],
 casa:[[.50,.57],[.50,.45],[.50,.31],[.50,.51],[.38,.42],[.64,.39],[.59,.31]],
 cidade:[[.50,.58],[.42,.52],[.35,.45],[.52,.34],[.68,.47],[.73,.31],[.30,.35]],
 carro:[[.32,.50],[.50,.47],[.64,.44],[.50,.40],[.48,.42],[.72,.44],[.52,.36],[.38,.38]],
 capacete:[[.50,.42],[.60,.40],[.44,.46],[.58,.48],[.46,.52],[.52,.34]],
 robo:[[.50,.56],[.46,.50],[.50,.42],[.38,.42],[.50,.32],[.50,.44],[.60,.36]]
};
function desenharPecasExplodidas(ctx,chave,pecas,p,t){
 if(!pecas||!pecas.length)return;
 holoToqueInfo={chave:chave,total:pecas.length,ancoras:null};
 const W=window.innerWidth,H=window.innerHeight,total=pecas.length;
 const centro=[0.50,0.42];
 holoToqueInfo.ancoras=ANCORAS_EXPLODIDAS[chave]||null;
 const ancoras=ANCORAS_EXPLODIDAS[chave]||pecas.map(function(_,i){
  const a=-Math.PI/2+i/total*Math.PI*2;
  return [centro[0]+Math.cos(a)*0.19,centro[1]+Math.sin(a)*0.13];
 });
 ctx.save();
 ctx.font='600 10px system-ui';
 for(let i=0;i<total;i++){
  const a=ancoras[Math.min(i,ancoras.length-1)];
  const ax=a[0]*W,ay=a[1]*H;
  // posicao explodida: afastada do centro, flutuando devagar
  let dx=a[0]-centro[0],dy=a[1]-centro[1];
  const mod=Math.sqrt(dx*dx+dy*dy)||0.001;dx/=mod;dy/=mod;
  const flutua=Math.sin(t*1.3+i*1.7)*5;
  const ex=Math.max(W*0.10,Math.min(W*0.90,(a[0]+dx*0.20)*W));
  const ey=Math.max(H*0.15,Math.min(H*0.63,(a[1]+dy*0.16)*H))+flutua;
  // q: 0 esperando explodida, 0..1 entrando/encaixando, 1 encaixada
  const qBase=Math.max(0,Math.min(1,p*total-i));
  if(holoToque.qPeca==null)holoToque.qPeca={};
  const qAlvo=holoToque.soltas[i]?0:qBase;
  const qAnt=holoToque.qPeca[i]==null?qAlvo:holoToque.qPeca[i];
  const q=qAnt+(qAlvo-qAnt)*0.14;holoToque.qPeca[i]=q;
  const suave=q*q*(3-2*q);
  // depois de encaixar, o nomezinho fica pertinho da peca (nao em cima dela)
  const fx=ax+dx*34,fy=ay+dy*26+Math.sin(t*1.1+i)*2;
  const prof=Math.sin(holoToque.giro*Math.PI/180)*((i%3)-1)*22;const lx=Math.max(24,Math.min(W-24,ex+(fx-ex)*suave+prof)),ly=Math.max(24,Math.min(H*0.66,ey+(fy-ey)*suave+Math.cos(holoToque.giro*Math.PI/180)*((i%2)?-8:8)));
  const entrando=q>0&&q<1,esperando=q===0;
  const alfa=esperando?0.55:0.95;
  // linha guia fina do nomezinho ate a peca
  ctx.strokeStyle=entrando?'rgba(52,211,153,'+(0.9*alfa)+')':'rgba(125,211,252,'+(0.55*alfa)+')';
  ctx.lineWidth=1;ctx.setLineDash(esperando?[3,4]:[]);
  ctx.beginPath();ctx.moveTo(lx,ly);ctx.lineTo(ax,ay);ctx.stroke();ctx.setLineDash([]);
  // pontinho no encaixe
  ctx.fillStyle=entrando?'rgba(52,211,153,0.98)':'rgba(186,230,253,'+(0.9*alfa)+')';
  ctx.beginPath();ctx.arc(ax,ay,entrando?3.4:2.2,0,Math.PI*2);ctx.fill();
  // no da peca tocavel (sem texto): circulo azul, verde quando solta/entrando
  const soltaPeca=!!holoToque.soltas[i];
  ctx.beginPath();ctx.arc(lx,ly,soltaPeca?13:9,0,Math.PI*2);
  ctx.fillStyle=soltaPeca?'rgba(52,211,153,0.28)':'rgba(14,165,233,0.22)';ctx.fill();
  ctx.strokeStyle=soltaPeca?'rgba(52,211,153,0.98)':'rgba(125,211,252,0.9)';ctx.lineWidth=1.6;ctx.stroke();
  ctx.beginPath();ctx.arc(lx,ly,2.6,0,Math.PI*2);ctx.fillStyle='rgba(224,242,254,0.98)';ctx.fill();
 }
 ctx.restore();
}


// v161: palco fixo estilo laboratorio da referencia (sem copiar imagem):
// mesa com projetor circular, feixe de luz, paineis tecnicos laterais com
// grade/esquema e pecas flutuantes ao redor. Tudo desenhado no canvas 2D
// atras do objeto WebGL: o fundo NAO gira nem move com o toque — so o
// objeto 3D gira 360. Leve: linhas e gradientes, sem imagem nova.
function desenharPalcoLab(ctx,chave,t){
 const W=window.innerWidth,H=window.innerHeight;
 const moto=chave==='moto';
 ctx.save();
 // oficina escura ao fundo (prateleiras/janela, bem apagado)
 ctx.fillStyle='rgba(4,18,34,0.55)';ctx.fillRect(0,H*0.24,W,H*0.58);
 ctx.strokeStyle='rgba(56,189,248,0.10)';ctx.lineWidth=1;
 for(let i=0;i<4;i++){const y=H*(0.30+i*0.09);ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W*0.20,y);ctx.moveTo(W*0.80,y);ctx.lineTo(W,y);ctx.stroke();
  for(let j=0;j<4;j++){ctx.strokeRect(W*(0.02+j*0.045),y-H*0.045,W*0.032,H*0.045);ctx.strokeRect(W*(0.82+j*0.045),y-H*0.045,W*0.032,H*0.045);}}
 // mesa do projetor (trapezio fixo) + tampo com reflexo
 const mesaY=H*0.662;
 // sombra da mesa no chao da oficina
 ctx.fillStyle='rgba(0,4,12,0.55)';ctx.beginPath();ctx.ellipse(W/2,H*0.845,W*0.46,H*0.020,0,0,Math.PI*2);ctx.fill();
 // pernas da mesa (fisica, fundo fixo)
 ctx.fillStyle='rgba(6,20,38,0.97)';
 [[0.075,0.115],[0.885,0.925]].forEach(function(perna){
  ctx.beginPath();ctx.moveTo(W*perna[0],H*0.762);ctx.lineTo(W*perna[1],H*0.762);
  ctx.lineTo(W*(perna[1]-0.012),H*0.842);ctx.lineTo(W*(perna[0]+0.012),H*0.842);ctx.closePath();ctx.fill();
  ctx.strokeStyle='rgba(125,211,252,0.28)';ctx.lineWidth=1;ctx.stroke();});
 ctx.fillRect(W*0.10,H*0.812,W*0.80,H*0.012); // travessa entre pernas
 // frente da mesa com gaveta e puxador
 const gradFrente=ctx.createLinearGradient(0,H*0.742,0,H*0.800);
 gradFrente.addColorStop(0,'rgba(13,38,64,0.98)');gradFrente.addColorStop(1,'rgba(3,13,27,0.98)');
 ctx.fillStyle=gradFrente;ctx.beginPath();
 ctx.moveTo(W*0.015,H*0.742);ctx.lineTo(W*0.985,H*0.742);ctx.lineTo(W*0.965,H*0.800);ctx.lineTo(W*0.035,H*0.800);ctx.closePath();ctx.fill();
 ctx.strokeStyle='rgba(125,211,252,0.40)';ctx.lineWidth=1.2;ctx.stroke();
 ctx.strokeStyle='rgba(125,211,252,0.30)';ctx.lineWidth=1;
 ctx.strokeRect(W*0.36,H*0.752,W*0.28,H*0.036); // gaveta central
 ctx.fillStyle='rgba(186,230,253,0.85)';ctx.fillRect(W*0.465,H*0.767,W*0.07,3); // puxador
 ctx.strokeRect(W*0.06,H*0.752,W*0.24,H*0.036);ctx.strokeRect(W*0.70,H*0.752,W*0.24,H*0.036);
 // tampo em perspectiva com reflexo do projetor
 const gradMesa=ctx.createLinearGradient(0,mesaY,0,H*0.745);
 gradMesa.addColorStop(0,'rgba(10,32,56,0.96)');gradMesa.addColorStop(0.55,'rgba(18,52,84,0.97)');gradMesa.addColorStop(1,'rgba(8,28,50,0.98)');
 ctx.fillStyle=gradMesa;ctx.beginPath();
 ctx.moveTo(W*0.10,mesaY);ctx.lineTo(W*0.90,mesaY);ctx.lineTo(W*0.985,H*0.742);ctx.lineTo(W*0.015,H*0.742);ctx.closePath();ctx.fill();
 ctx.strokeStyle='rgba(186,230,253,0.55)';ctx.lineWidth=1.4;ctx.stroke();
 ctx.strokeStyle='rgba(56,189,248,0.16)';ctx.lineWidth=1;
 for(let i=1;i<5;i++){const yy=mesaY+(H*0.742-mesaY)*i/5;ctx.beginPath();ctx.moveTo(W*(0.10-0.085*i/5),yy);ctx.lineTo(W*(0.90+0.085*i/5),yy);ctx.stroke();}
 // paineis de controle embutidos no tampo (esq/dir do projetor)
 [[0.13,0.705],[0.76,0.705]].forEach(function(pad){
  ctx.fillStyle='rgba(3,18,36,0.85)';ctx.beginPath();
  ctx.moveTo(W*pad[0],H*pad[1]);ctx.lineTo(W*(pad[0]+0.11),H*pad[1]);ctx.lineTo(W*(pad[0]+0.125),H*(pad[1]+0.028));ctx.lineTo(W*(pad[0]-0.015),H*(pad[1]+0.028));ctx.closePath();ctx.fill();
  ctx.strokeStyle='rgba(125,211,252,0.5)';ctx.stroke();
  ctx.fillStyle='rgba(125,211,252,0.8)';
  for(let i=0;i<3;i++)ctx.fillRect(W*(pad[0]+0.012+i*0.034),H*(pad[1]+0.009),W*0.022,3);});
 // disco projetor com aneis e nucleo brilhante
 const px=W/2,py=H*0.700;
 const pulso=0.85+0.15*Math.sin(t*2.2);
 for(let i=3;i>=1;i--){
  ctx.beginPath();ctx.ellipse(px,py,W*0.135*i,H*0.019*i,0,0,Math.PI*2);
  ctx.strokeStyle='rgba(56,189,248,'+(0.28+0.18*i)+')';ctx.lineWidth=i===1?2.4:1.4;ctx.stroke();
 }
 const gradNucleo=ctx.createRadialGradient(px,py,2,px,py,W*0.13);
 gradNucleo.addColorStop(0,'rgba(224,242,254,'+(0.95*pulso)+')');
 gradNucleo.addColorStop(0.35,'rgba(56,189,248,0.55)');
 gradNucleo.addColorStop(1,'rgba(56,189,248,0)');
 ctx.fillStyle=gradNucleo;ctx.beginPath();ctx.ellipse(px,py,W*0.13,H*0.026,0,0,Math.PI*2);ctx.fill();
 // feixe do projetor subindo ate o objeto
 const gradFeixe=ctx.createLinearGradient(0,py,0,H*0.40);
 gradFeixe.addColorStop(0,'rgba(56,189,248,0.20)');gradFeixe.addColorStop(1,'rgba(56,189,248,0)');
 ctx.fillStyle=gradFeixe;ctx.beginPath();
 ctx.moveTo(px-W*0.10,py);ctx.lineTo(px+W*0.10,py);ctx.lineTo(px+W*0.30,H*0.40);ctx.lineTo(px-W*0.30,H*0.40);ctx.closePath();ctx.fill();
 // painel tecnico (grade + esquema generico + linha guia), sem texto
 function painel(x,y,w,h,espelho){
  ctx.fillStyle='rgba(3,22,42,0.62)';ctx.fillRect(x,y,w,h);
  ctx.strokeStyle='rgba(125,211,252,0.55)';ctx.lineWidth=1.1;ctx.strokeRect(x,y,w,h);
  ctx.strokeStyle='rgba(56,189,248,0.16)';ctx.lineWidth=1;
  for(let gx=x+8;gx<x+w-4;gx+=9){ctx.beginPath();ctx.moveTo(gx,y+3);ctx.lineTo(gx,y+h-3);ctx.stroke();}
  for(let gy=y+8;gy<y+h-4;gy+=9){ctx.beginPath();ctx.moveTo(x+3,gy);ctx.lineTo(x+w-3,gy);ctx.stroke();}
  ctx.strokeStyle='rgba(186,230,253,0.85)';ctx.lineWidth=1.4;ctx.beginPath();
  const pts=[[0.18,0.72],[0.34,0.40],[0.52,0.55],[0.66,0.30],[0.84,0.48]];
  pts.forEach(function(q,i){const qx=x+(espelho?1-q[0]:q[0])*w,qy=y+q[1]*h;if(i===0)ctx.moveTo(qx,qy);else ctx.lineTo(qx,qy);});
  ctx.stroke();
  ctx.beginPath();ctx.arc(x+w*(espelho?0.30:0.70),y+h*0.68,Math.min(w,h)*0.13,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.arc(x+w*(espelho?0.70:0.30),y+h*0.68,Math.min(w,h)*0.10,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle='rgba(186,230,253,0.8)';
  for(let i=0;i<3;i++)ctx.fillRect(x+7,y+7+i*7,w*(0.34-i*0.07),2);
 }
 if(moto){
  painel(W*0.025,H*0.335,W*0.150,H*0.110,false);
  painel(W*0.825,H*0.320,W*0.150,H*0.120,true);
  painel(W*0.035,H*0.545,W*0.135,H*0.105,true);
  painel(W*0.830,H*0.545,W*0.135,H*0.095,false);
 }else{
  painel(W*0.030,H*0.350,W*0.185,H*0.145,false);
  painel(W*0.785,H*0.350,W*0.185,H*0.145,true);
 }
 // pecas flutuantes explodidas ao redor (silhuetas tecnicas, fundo fixo)
 if(moto){
  ctx.strokeStyle='rgba(186,230,253,0.80)';ctx.fillStyle='rgba(56,189,248,0.16)';ctx.lineWidth=1.5;
  function flutua(i){return Math.sin(t*1.5+i*1.9)*4}
  // banco flutuando (curva)
  ctx.beginPath();ctx.moveTo(W*0.255,H*0.360+flutua(0));ctx.quadraticCurveTo(W*0.33,H*0.338+flutua(0),W*0.405,H*0.365+flutua(0));
  ctx.quadraticCurveTo(W*0.33,H*0.382+flutua(0),W*0.255,H*0.360+flutua(0));ctx.fill();ctx.stroke();
  // carenagem lateral
  ctx.beginPath();ctx.moveTo(W*0.700,H*0.400+flutua(1));ctx.lineTo(W*0.775,H*0.368+flutua(1));ctx.lineTo(W*0.795,H*0.440+flutua(1));ctx.lineTo(W*0.720,H*0.462+flutua(1));ctx.closePath();ctx.fill();ctx.stroke();
  // paralama alto
  ctx.beginPath();ctx.arc(W*0.715,H*0.520+flutua(2),W*0.075,Math.PI*1.08,Math.PI*1.82);ctx.stroke();
  ctx.beginPath();ctx.arc(W*0.715,H*0.520+flutua(2),W*0.058,Math.PI*1.08,Math.PI*1.82);ctx.stroke();
  // amortecedor (mola em zigzag)
  ctx.beginPath();const ax=W*0.205,ay=H*0.500+flutua(3);
  ctx.moveTo(ax,ay-26);ctx.lineTo(ax,ay-18);
  for(let i=0;i<6;i++)ctx.lineTo(ax+(i%2?7:-7),ay-14+i*7);
  ctx.lineTo(ax,ay+30);ctx.stroke();
  ctx.beginPath();ctx.arc(ax,ay-30,5,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.arc(ax,ay+34,5,0,Math.PI*2);ctx.stroke();
  // linhas guia tracejadas das pecas ate o objeto
  ctx.strokeStyle='rgba(125,211,252,0.45)';ctx.lineWidth=1;ctx.setLineDash([3,4]);
  [[W*0.34,H*0.38,W*0.42,H*0.47],[W*0.74,H*0.44,W*0.62,H*0.50],[W*0.205,H*0.53,W*0.34,H*0.57]].forEach(function(l){
   ctx.beginPath();ctx.moveTo(l[0],l[1]);ctx.lineTo(l[2],l[3]);ctx.stroke();});
  ctx.setLineDash([]);
  ctx.font='700 8.5px system-ui';ctx.textAlign='center';ctx.fillStyle='rgba(186,230,253,0.88)';
  ctx.fillText('BANCO',W*0.33,H*0.330+flutua(0));
  ctx.fillText('CARENAGEM',W*0.748,H*0.356+flutua(1));
  ctx.fillText('AMORTECEDOR',W*0.205,H*0.452+flutua(3));
 }
 // particulas de luz subindo do projetor (deterministicas, sem custo)
 ctx.fillStyle='rgba(165,243,252,0.75)';
 for(let i=0;i<jarvesQualidade.particulasProjetor;i++){
  const fx=((i*37)%100)/100,fy=((i*53)%100)/100;
  const sobe=((t*0.05+fy)%1);
  const x=px+(fx-0.5)*W*0.55*(0.4+sobe),y=py-sobe*H*0.34;
  ctx.globalAlpha=0.15+0.55*(1-sobe);
  ctx.fillRect(x,y,1.8,1.8);
 }
 ctx.globalAlpha=1;
 ctx.restore();
}


// v171 4D realista: mesa projetor limpa e fixa; so objeto WebGL gira.
function desenharMesaProjetor4D(ctx,t){
 const W=window.innerWidth,H=window.innerHeight,topo=H*0.665,frente=H*0.755;
 ctx.save();
 // v192 oficina fixa estilo referencia (original): parede, janela, prateleiras,
 // ferramentas e paineis tecnicos parados; so o objeto 3D gira/desmonta.
 let parede=ctx.createLinearGradient(0,H*0.24,0,H*0.72);parede.addColorStop(0,'rgba(5,18,34,0.88)');parede.addColorStop(0.55,'rgba(7,28,48,0.72)');parede.addColorStop(1,'rgba(3,12,24,0.92)');
 ctx.fillStyle=parede;ctx.fillRect(0,H*0.24,W,H*0.50);
 ctx.strokeStyle='rgba(56,189,248,0.13)';ctx.lineWidth=1;
 for(let i=0;i<6;i++){ctx.beginPath();ctx.moveTo(W*i/5,H*0.24);ctx.lineTo(W*i/5,H*0.72);ctx.stroke();}
 ctx.fillStyle='rgba(14,58,92,0.50)';ctx.fillRect(W*0.025,H*0.285,W*0.17,H*0.19);
 ctx.strokeStyle='rgba(125,211,252,0.42)';ctx.strokeRect(W*0.025,H*0.285,W*0.17,H*0.19);
 ctx.strokeStyle='rgba(186,230,253,0.22)';
 for(let i=1;i<6;i++){ctx.beginPath();ctx.moveTo(W*0.025,H*(0.285+i*0.032));ctx.lineTo(W*0.195,H*(0.285+i*0.032));ctx.stroke();}
 ctx.beginPath();ctx.moveTo(W*0.11,H*0.285);ctx.lineTo(W*0.11,H*0.475);ctx.stroke();
 [0.025,0.815].forEach(function(x0){
  for(let pr=0;pr<3;pr++){const y=H*(0.52+pr*0.062);
   ctx.strokeStyle='rgba(125,211,252,0.34)';ctx.beginPath();ctx.moveTo(W*x0,y);ctx.lineTo(W*(x0+0.16),y);ctx.stroke();
   for(let cx=0;cx<4;cx++){ctx.fillStyle='rgba(10,42,70,'+(0.42+((pr+cx)%3)*0.12)+')';
    ctx.fillRect(W*(x0+0.008+cx*0.039),y-H*0.043,W*0.031,H*0.043);
    ctx.strokeStyle='rgba(56,189,248,0.25)';ctx.strokeRect(W*(x0+0.008+cx*0.039),y-H*0.043,W*0.031,H*0.043);}}
 });
 ctx.fillStyle='rgba(4,24,44,0.72)';ctx.fillRect(W*0.835,H*0.285,W*0.14,H*0.20);
 ctx.strokeStyle='rgba(125,211,252,0.40)';ctx.strokeRect(W*0.835,H*0.285,W*0.14,H*0.20);
 ctx.strokeStyle='rgba(186,230,253,0.62)';ctx.lineWidth=2;ctx.lineCap='round';
 for(let i=0;i<4;i++){const x=W*(0.858+i*0.031);ctx.beginPath();ctx.moveTo(x,H*0.315);ctx.lineTo(x,H*0.43);ctx.stroke();
  ctx.beginPath();ctx.arc(x,H*0.305,4,0,Math.PI*2);ctx.stroke();}
 ctx.lineWidth=1;
 [0.24,0.76].forEach(function(x0){ctx.strokeStyle='rgba(186,230,253,0.55)';ctx.beginPath();ctx.moveTo(W*x0,H*0.24);ctx.lineTo(W*x0,H*0.272);ctx.stroke();
  ctx.fillStyle='rgba(186,230,253,0.88)';ctx.fillRect(W*(x0-0.055),H*0.272,W*0.11,3);
  let halo=ctx.createRadialGradient(W*x0,H*0.28,2,W*x0,H*0.28,W*0.16);halo.addColorStop(0,'rgba(125,211,252,0.20)');halo.addColorStop(1,'rgba(125,211,252,0)');
  ctx.fillStyle=halo;ctx.beginPath();ctx.arc(W*x0,H*0.28,W*0.16,0,Math.PI*2);ctx.fill();});
 function painelTec(x,y,w,h,esp){
  ctx.fillStyle='rgba(3,24,46,0.66)';ctx.fillRect(x,y,w,h);
  ctx.strokeStyle='rgba(125,211,252,0.62)';ctx.lineWidth=1.1;ctx.strokeRect(x,y,w,h);
  ctx.strokeStyle='rgba(56,189,248,0.17)';ctx.lineWidth=1;
  for(let gx=x+8;gx<x+w-3;gx+=9){ctx.beginPath();ctx.moveTo(gx,y+3);ctx.lineTo(gx,y+h-3);ctx.stroke();}
  for(let gy=y+8;gy<y+h-3;gy+=9){ctx.beginPath();ctx.moveTo(x+3,gy);ctx.lineTo(x+w-3,gy);ctx.stroke();}
  ctx.strokeStyle='rgba(186,230,253,0.88)';ctx.lineWidth=1.4;ctx.beginPath();
  [[0.16,0.70],[0.34,0.38],[0.52,0.56],[0.68,0.30],[0.86,0.50]].forEach(function(q,i){
   const qx=x+(esp?1-q[0]:q[0])*w,qy=y+q[1]*h;if(i===0)ctx.moveTo(qx,qy);else ctx.lineTo(qx,qy);});
  ctx.stroke();
  ctx.beginPath();ctx.arc(x+w*(esp?0.30:0.70),y+h*0.70,Math.min(w,h)*0.13,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.arc(x+w*(esp?0.72:0.28),y+h*0.70,Math.min(w,h)*0.10,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle='rgba(186,230,253,0.85)';
  for(let i=0;i<3;i++)ctx.fillRect(x+7,y+7+i*7,w*(0.36-i*0.08),2);
 }
 painelTec(W*0.025,H*0.505,W*0.145,H*0.105,false);
 painelTec(W*0.830,H*0.505,W*0.145,H*0.105,true);
 ctx.fillStyle='rgba(0,3,10,0.62)';ctx.beginPath();ctx.ellipse(W/2,H*0.835,W*0.44,H*0.018,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='rgba(5,17,32,0.98)';
 [[0.10,0.145],[0.855,0.90]].forEach(function(q){ctx.beginPath();ctx.moveTo(W*q[0],frente);ctx.lineTo(W*q[1],frente);ctx.lineTo(W*(q[1]-0.012),H*0.83);ctx.lineTo(W*(q[0]+0.012),H*0.83);ctx.closePath();ctx.fill();});
 ctx.fillRect(W*0.13,H*0.802,W*0.74,4);
 let g=ctx.createLinearGradient(0,topo,0,frente);g.addColorStop(0,'rgba(16,48,78,0.98)');g.addColorStop(1,'rgba(4,18,36,0.99)');
 ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(W*0.14,topo);ctx.lineTo(W*0.86,topo);ctx.lineTo(W*0.97,frente);ctx.lineTo(W*0.03,frente);ctx.closePath();ctx.fill();
 ctx.strokeStyle='rgba(186,230,253,0.62)';ctx.lineWidth=1.4;ctx.stroke();
 ctx.fillStyle='rgba(3,14,28,0.98)';ctx.fillRect(W*0.03,frente,W*0.94,H*0.045);
 ctx.strokeStyle='rgba(125,211,252,0.34)';ctx.strokeRect(W*0.38,frente+7,W*0.24,H*0.028);
 ctx.fillStyle='rgba(186,230,253,0.9)';ctx.fillRect(W*0.47,frente+H*0.019,W*0.06,3);
 const px=W/2,py=H*0.708,pulso=0.88+0.12*Math.sin(t*2.1);
 for(let i=3;i>=1;i--){ctx.beginPath();ctx.ellipse(px,py,W*0.125*i,H*0.016*i,0,0,Math.PI*2);ctx.strokeStyle='rgba(56,189,248,'+(0.30+0.18*i)+')';ctx.lineWidth=i===1?2.6:1.4;ctx.stroke();}
 ctx.strokeStyle='rgba(186,230,253,0.72)';ctx.lineWidth=1.2;
 for(let i=0;i<48;i++){const a=i/48*Math.PI*2,r1=i%4===0?0.365:0.385;
  ctx.beginPath();ctx.moveTo(px+Math.cos(a)*W*r1,py+Math.sin(a)*H*0.047);ctx.lineTo(px+Math.cos(a)*W*0.405,py+Math.sin(a)*H*0.052);ctx.stroke();}
 [[0.10],[0.80]].forEach(function(pad){ctx.fillStyle='rgba(3,20,38,0.88)';
  ctx.beginPath();ctx.moveTo(W*pad[0],H*0.692);ctx.lineTo(W*(pad[0]+0.10),H*0.692);ctx.lineTo(W*(pad[0]+0.115),H*0.722);ctx.lineTo(W*(pad[0]-0.015),H*0.722);ctx.closePath();ctx.fill();
  ctx.strokeStyle='rgba(125,211,252,0.55)';ctx.stroke();ctx.fillStyle='rgba(125,211,252,0.85)';
  for(let i=0;i<3;i++)ctx.fillRect(W*(pad[0]+0.012+i*0.030),H*0.702,W*0.020,3);});
 let n=ctx.createRadialGradient(px,py,2,px,py,W*0.12);n.addColorStop(0,'rgba(240,249,255,'+pulso+')');n.addColorStop(.35,'rgba(56,189,248,.58)');n.addColorStop(1,'rgba(56,189,248,0)');
 ctx.fillStyle=n;ctx.beginPath();ctx.ellipse(px,py,W*0.12,H*0.023,0,0,Math.PI*2);ctx.fill();
 let f=ctx.createLinearGradient(0,py,0,H*0.38);f.addColorStop(0,'rgba(56,189,248,.18)');f.addColorStop(1,'rgba(56,189,248,0)');
 ctx.fillStyle=f;ctx.beginPath();ctx.moveTo(px-W*.09,py);ctx.lineTo(px+W*.09,py);ctx.lineTo(px+W*.27,H*.38);ctx.lineTo(px-W*.27,H*.38);ctx.closePath();ctx.fill();
 // v231 referencia videos dele (mesa de oficina + bracos de montagem,
 // desenho original sem copiar filme): dois bracos roboticos laterais
 // articulados apontando pro objeto, aneis de varredura subindo do
 // projetor e grade holografica na mesa. Fundo parado, so objeto gira.
 [0,1].forEach(function(lado){
  const dir=lado?1:-1, bx=px+dir*W*0.44, by=H*0.70;
  const balanco=Math.sin(t*0.9+lado*2.1)*H*0.006;
  const cotoveloX=px+dir*W*0.40, cotoveloY=H*0.52+balanco;
  const garraX=px+dir*W*0.27, garraY=H*0.47+balanco*1.6;
  ctx.strokeStyle='rgba(14,42,72,0.98)';ctx.lineWidth=Math.max(7,W*0.018);ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(cotoveloX,cotoveloY);ctx.lineTo(garraX,garraY);ctx.stroke();
  ctx.strokeStyle='rgba(125,211,252,0.75)';ctx.lineWidth=1.6;
  ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(cotoveloX,cotoveloY);ctx.lineTo(garraX,garraY);ctx.stroke();
  [[bx,by],[cotoveloX,cotoveloY]].forEach(function(j){
   ctx.beginPath();ctx.arc(j[0],j[1],Math.max(6,W*0.016),0,Math.PI*2);
   ctx.fillStyle='rgba(8,30,54,0.98)';ctx.fill();ctx.strokeStyle='rgba(186,230,253,0.9)';ctx.lineWidth=1.6;ctx.stroke();
   ctx.beginPath();ctx.arc(j[0],j[1],2.4,0,Math.PI*2);ctx.fillStyle='rgba(186,230,253,0.95)';ctx.fill();});
  // garra de dois dedos + feixe fino ate o objeto
  ctx.strokeStyle='rgba(186,230,253,0.9)';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(garraX,garraY);ctx.lineTo(garraX-dir*W*0.030,garraY-H*0.016);
  ctx.moveTo(garraX,garraY);ctx.lineTo(garraX-dir*W*0.030,garraY+H*0.016);ctx.stroke();
  ctx.strokeStyle='rgba(56,189,248,0.35)';ctx.lineWidth=1;ctx.setLineDash([3,5]);
  ctx.beginPath();ctx.moveTo(garraX-dir*W*0.03,garraY);ctx.lineTo(px+dir*W*0.10,H*0.50);ctx.stroke();ctx.setLineDash([]);
  // base do braco na mesa
  ctx.fillStyle='rgba(6,24,44,0.98)';ctx.beginPath();ctx.ellipse(bx,by+4,W*0.045,H*0.010,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='rgba(125,211,252,0.6)';ctx.stroke();
 });
 // aneis de varredura subindo do projetor (leitura do objeto)
 for(let i=0;i<3;i++){
  const sobe=((t*0.14+i/3)%1), ry=py-sobe*H*0.30, rw=W*(0.13+sobe*0.17);
  ctx.beginPath();ctx.ellipse(px,ry,rw,H*(0.014+sobe*0.020),0,0,Math.PI*2);
  ctx.strokeStyle='rgba(56,189,248,'+(0.55*(1-sobe)+0.08)+')';ctx.lineWidth=1.6;ctx.stroke();
 }
 // grade holografica projetada no tampo
 ctx.strokeStyle='rgba(56,189,248,0.20)';ctx.lineWidth=1;
 for(let i=-4;i<=4;i++){ctx.beginPath();ctx.moveTo(px+i*W*0.055,H*0.678);ctx.lineTo(px+i*W*0.085,H*0.738);ctx.stroke();}
 for(let i=0;i<4;i++){const gy=H*(0.686+i*0.016),gw=W*(0.24+i*0.045);ctx.beginPath();ctx.moveTo(px-gw,gy);ctx.lineTo(px+gw,gy);ctx.stroke();}
 ctx.restore();
}
// v174: desmontar de verdade em TODO objeto conhecido — o recorte e
// fatiado em regioes sem sobreposicao (uma por peca) e cada fatia afasta
// na direcao dela ao desmontar (botao/toque duplo) ou ao tocar na peca;
// montado, volta a foto unica. Sem fatia sobreposta = sem fantasma.
function regioesPecasFoto(chave,total){
 if(chave==='casa')return [
  [0,0.68,1,1,0,42],
  [0,0.34,0.45,0.52,-46,-8],
  [0,0,1,0.34,0,-50],
  [0.30,0.52,0.70,0.68,0,20],
  [0.45,0.34,1,0.52,46,-12],
  [0,0.52,0.30,0.68,-42,18],
  [0.70,0.52,1,0.68,42,18]];
 if(chave==='relogio')return [
  [0.78,0.08,1,0.64,48,-10],
  [0.42,0.14,0.78,0.38,0,-44],
  [0.42,0.38,0.78,0.64,0,34],
  [0.42,0.64,1,1,16,50],
  [0,0.08,0.42,0.64,-48,-14],
  [0,0.64,0.42,1,-42,44]];
 if(chave.indexOf('moto')===0)return [
  [0,0.62,1,1,0,44],
  [0.30,0.34,0.52,0.62,-16,16],
  [0.52,0.34,0.68,0.62,18,16],
  [0.38,0,0.68,0.34,0,-48],
  [0.68,0,0.86,0.62,36,-26],
  [0.86,0,1,0.62,54,-14],
  [0,0.34,0.30,0.62,-50,8],
  [0,0,0.38,0.34,-42,-36]];
 const regs=[];
 for(let i=0;i<total;i++){
  regs.push([0,i/total,1,(i+1)/total,(i%2?46:-46),(i-(total-1)/2)*22]);
 }
 return regs;
}
function esconderPecasFoto(){
 const c=document.getElementById('holoPecasFoto');if(c)c.style.display='none';
 const h=document.getElementById('holoHora');if(h)h.style.display='none';
}
function garantirPecasFoto(total,src){
 let c=document.getElementById('holoPecasFoto');
 if(!c){
  c=document.createElement('div');c.id='holoPecasFoto';
  c.style.cssText='position:fixed;inset:0;z-index:2;pointer-events:none;display:none';
  document.body.appendChild(c);
 }
 while(c.children.length<total){
  const im=document.createElement('img');im.alt='';im.setAttribute('aria-hidden','true');
  im.style.cssText='position:fixed;top:calc(40px + 19dvh);bottom:148px;left:0;right:0;width:100%;height:calc(100dvh - 19dvh - 188px);object-fit:contain;object-position:center 44%;pointer-events:none;mix-blend-mode:screen;transform-origin:50% 58%;opacity:0';
  c.appendChild(im);
 }
 for(let i=0;i<c.children.length;i++){
  const im=c.children[i];
  if(i<total&&src&&im.dataset.src!==src){im.dataset.src=src;im.src=src}
  if(i>=total)im.style.opacity='0';
 }
 return c;
}
function mostrarHoraHolo(mostrar){
 let h=document.getElementById('holoHora');
 if(!mostrar){if(h)h.style.display='none';return}
 if(!h){
  h=document.createElement('div');h.id='holoHora';
  h.style.cssText='position:fixed;left:50%;bottom:172px;transform:translateX(-50%);z-index:3;pointer-events:none;background:rgba(2,18,36,0.88);border:1.5px solid rgba(56,189,248,0.9);border-radius:999px;padding:5px 22px;color:#f0f9ff;font:800 32px system-ui;letter-spacing:3px;text-shadow:0 0 16px rgba(56,189,248,0.9);box-shadow:0 0 24px rgba(14,165,233,0.45)';
  document.body.appendChild(h);
 }
 const txt=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
 if(h.textContent!==txt)h.textContent=txt;
 h.style.display='block';
}
function desenharFotoHolo(ctx,cx,cy,esc,t,p){
 // v174: moto continua como estava (boa). Relogio/casa e demais objetos:
 // UMA camada do objeto so — o fundo vira so a mesa/projetor de baixo
 // (mascara corta a parte do objeto da cena, que duplicava) e o eco
 // borrado deslocado saiu (era o fantasma). Relogio maior, nitido e com
 // a hora real grande e legivel. Desmontar separa as fatias das pecas.
 const chave=holoMontagem?chaveFotoHolo(holoMontagem.nome):holoFotoCena;
 const objChave=chave?(HOLO_OBJETOS[chave]===1?chave:HOLO_OBJETOS[chave]):'';
 if(chave&&HOLO_FOTOS[chave]&&objChave&&!holoFotoErro[chave]){
  const img=document.getElementById('holoFoto'),eco=document.getElementById('holoFotoEco'),fundo=document.getElementById('holoFundoFoto');
  if(!img)return false;
  esconderMoto3D();
  const vol=document.getElementById('holoVolume');if(vol)vol.style.opacity='0';
  const ehMoto=chave.indexOf('moto')===0;
  if(fundo){
   if(fundo.dataset.chave!==chave){fundo.dataset.chave=chave;fundo.src=HOLO_FOTOS[chave]+'?v=206'}
   if(ehMoto){
    fundo.style.opacity=String(Math.min(0.98,0.35+p*0.63));
    fundo.style.filter='brightness(0.92) saturate(1.06) contrast(1.05)';
    const mascara='linear-gradient(180deg,transparent 0,#000 6%,#000 94%,transparent 100%)';
    fundo.style.webkitMaskImage=mascara;fundo.style.maskImage=mascara;
    fundo.style.objectPosition='center 46%';
   }else{
    fundo.style.opacity=String(Math.min(0.82,0.25+p*0.57));
    fundo.style.filter='blur(5px) brightness(0.52) saturate(0.85)';
    const mascaraMesa='linear-gradient(180deg,transparent 52%,#000 78%)';
    fundo.style.webkitMaskImage=mascaraMesa;fundo.style.maskImage=mascaraMesa;
    fundo.style.objectPosition='center 82%';
   }
  }
  if(holoFotoAtual!==chave&&holoFotoCarregando!==chave){
   holoFotoCarregando=chave;
   const pre=new Image();
   pre.onload=function(){
    if(holoFotoCarregando!==chave)return;
    img.src=pre.src;if(eco)eco.src=pre.src;
    holoFotoAtual=chave;holoFotoCarregando='';
   };
   pre.onerror=function(){holoFotoCarregando='';if(!holoFotoAtual)holoFotoErro[chave]=true};
   pre.src='/holo-obj/'+objChave+'.webp?v=206';
   if(!img.src){img.src=pre.src;if(eco)eco.src=pre.src;holoFotoAtual=chave}
  }
  const suave=p*p*(3-2*p);
  const flutua=p>=1?Math.sin(t*1.2)*4:0;
  const rad=holoToque.giro*Math.PI/180;
  const giroSuave=Math.sin(rad)*34;
  const inclSuave=Math.max(-22,Math.min(22,holoToque.inclin*0.48));
  const deslocX=Math.sin(rad)*38+holoToque.panX;
  const deslocY=(1-Math.cos(rad))*14+holoToque.inclin*0.38+holoToque.panY;
  const boost=chave==='relogio'?1.14:(chave==='casa'?1.06:1);
  const escala=(0.99-suave*0.01)*holoToque.zoom*boost;
  img.style.filter=chave==='relogio'?'brightness(1.28) contrast(1.20) saturate(1.12) drop-shadow(0 14px 20px rgba(14,165,233,0.35))':(chave==='casa'?'brightness(1.18) contrast(1.14) saturate(1.10) drop-shadow(0 14px 20px rgba(14,165,233,0.32))':'');
  const opacidade=Math.min(1,0.25+p*0.85);
  const topoRevela=Math.max(0,(1-suave)*100);
  img.classList.add('on');
  img.style.opacity=String(opacidade);
  img.style.clipPath='inset('+topoRevela+'% 0 0 0)';
  img.style.transform='perspective(760px) translate('+deslocX+'px,'+(((1-suave)*18+flutua)+deslocY)+'px) rotateY('+giroSuave+'deg) rotateX('+inclSuave+'deg) scale('+escala+')';
  if(eco){
   if(ehMoto){
    eco.style.opacity=String(Math.min(0.14,p*0.14));
    eco.style.clipPath=img.style.clipPath;
    eco.style.transform='perspective(760px) translate('+(deslocX*-0.55)+'px,'+(((1-suave)*18+flutua)+deslocY*-0.4+10)+'px) rotateY('+(giroSuave*-0.45)+'deg) rotateX('+(inclSuave*-0.4)+'deg) scale('+(escala*1.035)+')';
   }else{
    eco.style.opacity='0';
   }
  }
  const totalPecas=holoMontagem?holoMontagem.pecas.length:0;
  const baseExplodido=ehMoto?0.34:0;
  const sepGlobal=Math.max(0,Math.min(1,(holoToque.explodido-baseExplodido)/(1-baseExplodido)));
  if(!holoToque.sepPeca)holoToque.sepPeca={};
  let maxSep=sepGlobal;
  const seps=[];
  for(let i=0;i<totalPecas;i++){
   const alvo=Math.max(sepGlobal,holoToque.soltas[i]?1:0);
   const ant=holoToque.sepPeca[i]==null?alvo:holoToque.sepPeca[i];
   const sep=ant+(alvo-ant)*0.18;holoToque.sepPeca[i]=sep;seps.push(sep);
   if(sep>maxSep)maxSep=sep;
  }
  if(false&&totalPecas&&maxSep>0.03&&img.src){ // v191: fatia/quebra-cabeca desligado pra sempre; sem WebGL fica a foto inteira + rotulos das pecas
   const cont=garantirPecasFoto(totalPecas,img.src);
   cont.style.display='block';
   img.style.opacity='0';
   const bw=img.clientWidth||window.innerWidth,bh=img.clientHeight||window.innerHeight;
   const nw=img.naturalWidth||480,nh=img.naturalHeight||322;
   const escImg=Math.min(bw/nw,bh/nh),cw=nw*escImg,ch=nh*escImg;
   const ox=(bw-cw)/2,oy=(bh-ch)*0.44;
   const regs=regioesPecasFoto(chave,totalPecas);
   // v176: peca sem corte — ao explodir o conjunto encolhe (margem pras
   // fatias afastarem) e cada fatia e travada dentro da tela (6px de
   // margem), entao banco/garfo/roda nunca saem cortados na borda.
   const escalaPecas=escala*(1-0.20*maxSep);
   for(let i=0;i<totalPecas;i++){
    const fatia=cont.children[i],r=regs[Math.min(i,regs.length-1)],sep=seps[i];
    const cima=Math.max(oy+r[1]*ch,bh*topoRevela/100);
    fatia.style.clipPath='inset('+cima+'px '+(bw-(ox+r[2]*cw))+'px '+(bh-(oy+r[3]*ch))+'px '+(ox+r[0]*cw)+'px)';
    fatia.style.filter=img.style.filter;
    fatia.style.opacity=String(opacidade);
    let tx=deslocX+r[4]*0.72*sep,ty=((1-suave)*18+flutua)+deslocY+r[5]*0.72*sep;
    const esq=ox+r[0]*cw,dir=ox+r[2]*cw,top=oy+r[1]*ch,base=oy+r[3]*ch;
    const cx0=bw*0.5,cy0=bh*0.58;
    const esqE=cx0+(esq-cx0)*escalaPecas,dirE=cx0+(dir-cx0)*escalaPecas;
    const topE=cy0+(top-cy0)*escalaPecas,baseE=cy0+(base-cy0)*escalaPecas;
    if(esqE+tx<6)tx=6-esqE;
    if(dirE+tx>bw-6)tx=bw-6-dirE;
    if(topE+ty<6)ty=6-topE;
    if(baseE+ty>bh-6)ty=bh-6-baseE;
    fatia.style.transform='perspective(760px) translate('+tx+'px,'+ty+'px) rotateY('+giroSuave+'deg) rotateX('+inclSuave+'deg) scale('+escalaPecas+')';
   }
  }else{
   const cont=document.getElementById('holoPecasFoto');if(cont)cont.style.display='none';
  }
  mostrarHoraHolo(chave==='relogio'&&p>0.55);
  const W=window.innerWidth,H=window.innerHeight,yScan=H*(1-suave);
  if(p<1){
   const grad=ctx.createLinearGradient(0,yScan,0,H);
   grad.addColorStop(0,'rgba(56,189,248,0.20)');grad.addColorStop(1,'rgba(56,189,248,0)');
   ctx.fillStyle=grad;ctx.fillRect(0,yScan,W,H-yScan);
   ctx.fillStyle='rgba(165,243,252,0.95)';ctx.shadowColor='#22d3ee';ctx.shadowBlur=18*jarvesQualidade.fatorSombra;
   ctx.fillRect(0,yScan-1,W,2);ctx.shadowBlur=0;
  }
  if(holoMontagem)desenharPecasExplodidas(ctx,chave,holoMontagem.pecas,Math.max(0,Math.min(1,p*(1-holoToque.explodido*0.85))),t);
  return true;
 }
 esconderPecasFoto();
 let chaveModelo=chaveModelo3D(holoMontagem?holoMontagem.nome:(holoFotoCena||'robo'));
 if(chaveModelo==='generico')chaveModelo='robo';
 desenharMesaProjetor4D(ctx,t);
 if(desenharObjeto3D(ctx,chaveModelo,p,t)){
  ['holoFoto','holoFotoEco','holoFundoFoto'].forEach(function(id){const el=document.getElementById(id);if(el){el.classList.remove('on');el.style.opacity='0'}});
  const volF=document.getElementById('holoVolume');if(volF)volF.style.opacity='0';
  return true;
 }
 return false;
}
function desenharCriacao(ctx,cx,cy,esc,t,p){
 // v191: objeto pedido = modelo 3D REAL primeiro (pecas do objeto +
 // giro 360 frente/costas/cima/baixo, fundo parado). A foto 2D antiga
 // fatiava a TELA em quebra-cabeca e nao tinha costas: virou so fallback
 // pra aparelho sem WebGL.
 esconderPecasFoto();
 let chaveModelo=chaveModelo3D(holoMontagem.nome);
 if(chaveModelo==='generico')chaveModelo='robo';
 desenharMesaProjetor4D(ctx,t);
 if(desenharObjeto3D(ctx,chaveModelo,p,t)){
  ['holoFoto','holoFotoEco','holoFundoFoto'].forEach(function(id){const el=document.getElementById(id);if(el){el.classList.remove('on');el.style.opacity='0'}});
  const volF=document.getElementById('holoVolume');if(volF)volF.style.opacity='0';
  return;
 }
 if(desenharFotoHolo(ctx,cx,cy,esc,t,p))return;
 esconderFotoHolo();
 if(/\\b(moto|motocicleta|motinha)\\b/.test(normCena(holoMontagem.nome))&&desenharMoto3D(Date.now())){
  return;
 }
 esconderMoto3D();
 const u=esc/100,azul='rgba(125,211,252,0.95)',claro='rgba(186,230,253,0.95)',verde='rgba(52,211,153,0.95)',amarelo='rgba(251,191,36,0.95)';
 const nome=normCena(holoMontagem.nome),total=holoMontagem.pecas.length;
 function tem(i){return p>=(i+0.25)/total}
 function cor(i){return p>=(i+1)/total?'rgba(56,189,248,0.98)':verde}
 function voo(i){const q=Math.max(0,Math.min(1,p*total-i));const e=1-q;return [e*e*(i%2?150:-150),-e*e*130]}
 // v108: volume holografico — copia de fundo deslocada (profundidade), linha fina brilhante e preenchimento translucido
 function linha(x1,y1,x2,y2,i,grossura){const d=voo(i);ctx.lineCap='round';
  ctx.strokeStyle='rgba(2,80,140,0.55)';ctx.lineWidth=(grossura||2.2)*u;ctx.shadowBlur=0;ctx.beginPath();ctx.moveTo(cx+(x1+d[0]+5)*u,cy+(y1+d[1]-4)*u);ctx.lineTo(cx+(x2+d[0]+5)*u,cy+(y2+d[1]-4)*u);ctx.stroke();
  ctx.strokeStyle=cor(i);ctx.lineWidth=(grossura||2.2)*u;ctx.shadowColor=cor(i);ctx.shadowBlur=10*jarvesQualidade.fatorSombra;ctx.beginPath();ctx.moveTo(cx+(x1+d[0])*u,cy+(y1+d[1])*u);ctx.lineTo(cx+(x2+d[0])*u,cy+(y2+d[1])*u);ctx.stroke();ctx.shadowBlur=0}
 function circ(x,y,r,i,cheio){const d=voo(i);
  ctx.strokeStyle='rgba(2,80,140,0.5)';ctx.lineWidth=2*u;ctx.beginPath();ctx.arc(cx+(x+d[0]+5)*u,cy+(y+d[1]-4)*u,r*u,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.arc(cx+(x+d[0])*u,cy+(y+d[1])*u,r*u,0,Math.PI*2);ctx.fillStyle=cheio?cor(i):'rgba(14,165,233,0.10)';ctx.fill();
  ctx.strokeStyle=cor(i);ctx.lineWidth=2.2*u;ctx.shadowColor=cor(i);ctx.shadowBlur=10*jarvesQualidade.fatorSombra;ctx.stroke();ctx.shadowBlur=0}
 function ret(x,y,w,h,i){const d=voo(i);
  ctx.strokeStyle='rgba(2,80,140,0.5)';ctx.lineWidth=1.8*u;ctx.strokeRect(cx+(x+d[0]+5)*u,cy+(y+d[1]-4)*u,w*u,h*u);
  ctx.fillStyle='rgba(14,165,233,0.12)';ctx.fillRect(cx+(x+d[0])*u,cy+(y+d[1])*u,w*u,h*u);
  ctx.strokeStyle=cor(i);ctx.lineWidth=2.2*u;ctx.shadowColor=cor(i);ctx.shadowBlur=10*jarvesQualidade.fatorSombra;ctx.strokeRect(cx+(x+d[0])*u,cy+(y+d[1])*u,w*u,h*u);ctx.shadowBlur=0}
 function caminho(pts,i,fechar,preencher,grossura){const d=voo(i);ctx.lineJoin='round';ctx.lineCap='round';
  ctx.beginPath();pts.forEach(function(q,k){const X=cx+(q[0]+d[0])*u,Y=cy+(q[1]+d[1])*u;if(k===0)ctx.moveTo(X,Y);else ctx.lineTo(X,Y)});if(fechar)ctx.closePath();
  if(preencher){ctx.fillStyle='rgba(14,165,233,0.16)';ctx.fill()}
  ctx.strokeStyle=cor(i);ctx.lineWidth=(grossura||2.2)*u;ctx.shadowColor=cor(i);ctx.shadowBlur=10*jarvesQualidade.fatorSombra;ctx.stroke();ctx.shadowBlur=0}
 function curva(x1,y1,c1x,c1y,c2x,c2y,x2,y2,i,preencher,grossura){const d=voo(i);ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(cx+(x1+d[0])*u,cy+(y1+d[1])*u);ctx.bezierCurveTo(cx+(c1x+d[0])*u,cy+(c1y+d[1])*u,cx+(c2x+d[0])*u,cy+(c2y+d[1])*u,cx+(x2+d[0])*u,cy+(y2+d[1])*u);
  if(preencher){ctx.closePath();ctx.fillStyle='rgba(14,165,233,0.16)';ctx.fill()}
  ctx.strokeStyle=cor(i);ctx.lineWidth=(grossura||2.2)*u;ctx.shadowColor=cor(i);ctx.shadowBlur=10*jarvesQualidade.fatorSombra;ctx.stroke();ctx.shadowBlur=0}
 function elipse(x,y,rx,ry,rot,i,preencher){const d=voo(i);
  ctx.beginPath();ctx.ellipse(cx+(x+d[0])*u,cy+(y+d[1])*u,rx*u,ry*u,rot||0,0,Math.PI*2);
  if(preencher){ctx.fillStyle='rgba(14,165,233,0.16)';ctx.fill()}
  ctx.strokeStyle=cor(i);ctx.lineWidth=2.2*u;ctx.shadowColor=cor(i);ctx.shadowBlur=10*jarvesQualidade.fatorSombra;ctx.stroke();ctx.shadowBlur=0}
 function arco(x,y,r,a1,a2,i,grossura){const d=voo(i);ctx.lineCap='round';ctx.beginPath();ctx.arc(cx+(x+d[0])*u,cy+(y+d[1])*u,r*u,a1,a2);ctx.strokeStyle=cor(i);ctx.lineWidth=(grossura||2.4)*u;ctx.shadowColor=cor(i);ctx.shadowBlur=10*jarvesQualidade.fatorSombra;ctx.stroke();ctx.shadowBlur=0}
 function ponto(x,y,i,r){circ(x,y,r||3,i,true)}
 function txtDisplay(i){ctx.font='700 15px system-ui';ctx.textAlign='center';ctx.fillStyle=cor(i);ctx.fillText('18°',cx+92*u,cy-60*u)}
 function rotulo(i,x,y,ax,ay){if(!tem(i))return;if(ax!==undefined){ctx.beginPath();ctx.arc(cx+ax*u,cy+ay*u,3,0,Math.PI*2);ctx.fillStyle=claro;ctx.fill()}}
 if(/\\b(moto|motocicleta|motinha)\\b/.test(nome)){
  // v108: moto holografica detalhada, peca por peca, com volume
  const girando=p>=1?t*0.9:0;
  function roda(wx,i){
   circ(wx,58,43,i);circ(wx,58,35,i);circ(wx,58,26,i);circ(wx,58,15,i);circ(wx,58,6,i,true);
   for(let k=0;k<12;k++){const a=girando+k*Math.PI/6;linha(wx+Math.cos(a)*7,58+Math.sin(a)*7,wx+Math.cos(a)*25,58+Math.sin(a)*25,i,1.1)}
   for(let k=0;k<6;k++){const a=k*Math.PI/3+0.4;ponto(wx+Math.cos(a)*11,58+Math.sin(a)*11,i,2)}
   arco(wx,58,47,Math.PI*1.12,Math.PI*1.88,i,3);
  }
  if(tem(0)){roda(-106,0);roda(112,0);rotulo(0,-106,128,-106,96)}
  if(tem(1)){ // quadro tubular + balanca + amortecedor + corrente
   linha(-106,58,-34,2,1,3);linha(-106,58,-16,44,1,2.6);linha(-34,2,42,-14,1,3);linha(42,-14,66,-2,1,3);
   linha(-34,2,-8,50,1,2.6);linha(-8,50,42,-14,1,2.2);linha(-52,-16,30,-24,1,2.2);linha(-52,-16,-34,2,1,2.4);
   linha(-58,-12,-96,44,1,2.6);for(let k=0;k<6;k++){const q=k/6;linha(-58-38*q+(k%2?6:-6),-12+56*q,-58-38*(q+0.16)+(k%2?-6:6),-12+56*(q+0.16),1,1.2)}
   ctx.setLineDash([5,4]);linha(-100,48,-14,34,1,1.6);linha(-100,68,-14,52,1,1.6);ctx.setLineDash([]);circ(-12,43,10,1);
   linha(-20,66,-38,98,1,2.2);linha(-38,98,-26,98,1,2.2);
   rotulo(1,-66,-38,-40,-6)}
  if(tem(2)){ // motor com aletas, cilindro e tampas
   caminho([[-30,22],[26,22],[34,38],[28,62],[-24,62],[-32,40]],2,true,true);
   for(let k=0;k<5;k++)linha(-26,30+k*7,28,30+k*7,2,1.1);
   caminho([[2,22],[16,-16],[36,-10],[26,22]],2,true,true);
   for(let k=0;k<4;k++)linha(6+k*2,12-k*8,32-k,16-k*8,2,1.1);
   circ(-8,44,13,2);circ(-8,44,6,2,true);circ(18,48,9,2);
   for(let k=0;k<6;k++){const a=k*Math.PI/3;ponto(-8+Math.cos(a)*10,44+Math.sin(a)*10,2,1.6)}
   linha(-2,62,14,74,2,2);linha(14,74,26,74,2,2.6);
   rotulo(2,2,96,0,58)}
  if(tem(3)){ // tanque curvo com tampa e brilho
   curva(-46,-18,-28,-40,30,-42,58,-22,3,false,2.8);
   curva(58,-22,40,-6,-18,-2,-46,-18,3,true,2.4);
   curva(-38,-24,-16,-38,26,-38,48,-24,3,false,1.2);
   elipse(18,-38,9,4,-0.1,3,true);circ(18,-40,3,3,true);
   curva(-30,-12,0,-4,30,-8,50,-18,3,false,1.1);
   rotulo(3,8,-66,10,-34)}
  if(tem(4)){ // garfo, guidao, espelhos, painel
   linha(66,-2,112,58,4,3);linha(74,-8,120,52,4,2.4);linha(58,-16,76,-10,4,3);
   linha(66,-2,58,-34,4,2.8);curva(58,-34,44,-52,30,-50,18,-44,4,false,2.8);
   linha(18,-44,6,-40,4,4);linha(58,-34,76,-50,4,2.2);linha(76,-50,88,-44,4,3.4);
   linha(44,-46,34,-72,4,1.8);elipse(30,-78,13,8,-0.4,4,true);
   linha(70,-44,84,-68,4,1.8);elipse(88,-74,13,8,0.4,4,true);
   caminho([[52,-40],[74,-44],[76,-30],[54,-26]],4,true,true);circ(64,-35,5,4);
   curva(70,-28,92,-6,104,26,108,48,4,false,1.2);
   rotulo(4,34,-104,40,-52)}
  if(tem(5)){ // farol com lente, setas e feixe
   caminho([[78,-30],[100,-38],[104,-12],[80,-6]],5,true,true);
   elipse(101,-25,7,13,0.15,5,true);circ(101,-25,4,5,true);
   arco(101,-25,10,-1.2,1.2,5,1.4);
   linha(84,-40,92,-52,5,1.8);elipse(95,-55,7,4,0.3,5,true);
   linha(86,-4,96,6,5,1.8);elipse(99,9,7,4,0.3,5,true);
   ctx.beginPath();ctx.moveTo(cx+108*u,cy-25*u);ctx.lineTo(cx+168*u,cy-52*u);ctx.lineTo(cx+168*u,cy+4*u);ctx.closePath();
   ctx.fillStyle='rgba(251,191,36,'+(0.30+0.10*Math.sin(t*5))+')';ctx.fill();
   rotulo(5,128,-72,101,-25)}
  if(tem(6)){ // escapamento: coletor curvo + ponteira
   curva(30,30,52,52,30,70,-6,74,6,false,3);
   curva(-6,74,-44,80,-84,76,-112,66,6,false,3);
   caminho([[-118,46],[-66,54],[-60,72],[-112,70],[-126,56]],6,true,true);
   elipse(-122,58,5,10,0.2,6,true);
   linha(-100,50,-98,68,6,1.4);linha(-82,53,-80,71,6,1.4);
   curva(24,38,42,56,24,66,-2,68,6,false,1.2);
   rotulo(6,-84,108,-88,74)}
  if(tem(7)){ // banco, rabeta, lanterna, pedaleira
   curva(-96,-26,-70,-38,-44,-30,-38,-20,7,false,2.8);
   curva(-38,-20,-60,-12,-88,-14,-96,-26,7,true,2.2);
   for(let k=0;k<5;k++)linha(-86+k*11,-29+k, -84+k*11,-18+k,7,1);
   caminho([[-96,-26],[-122,-16],[-126,-4],[-98,-10]],7,true,true);
   elipse(-124,-10,5,7,0.3,7,true);
   linha(-44,-14,-70,30,7,2.2);linha(-98,-10,-106,58,7,1.6);
   linha(-16,66,-34,72,7,3);linha(38,62,54,68,7,3);
   rotulo(7,-96,-58,-72,-28)}
 }else if(/\\b(carro|automovel|veiculo)\\b/.test(nome)){
  if(tem(0)){circ(-82,58,30,0);circ(84,58,30,0);rotulo(0,-82,108)}
  if(tem(1)){linha(-125,58,125,58,1);rotulo(1,0,84)}
  if(tem(2)){ret(52,8,52,34,2);rotulo(2,78,-4)}
  if(tem(3)){linha(-128,42,-95,-8,3);linha(-95,-8,30,-14,3);linha(30,-14,70,-52,3);linha(128,42,112,-6,3);linha(112,-6,70,-52,3);linha(-128,42,128,42,3);rotulo(3,-88,-30)}
  if(tem(4)){ret(-58,-6,58,48,4);circ(-14,20,5,4,true);rotulo(4,-29,-20)}
  if(tem(5)){circ(116,18,12,5);circ(-118,20,10,5);rotulo(5,116,-8)}
  if(tem(6)){linha(-48,-8,22,-12,6);linha(22,-12,58,-44,6);linha(-48,-8,-30,-44,6);linha(-30,-44,58,-44,6);rotulo(6,8,-60)}
  if(tem(7)){linha(-128,42,-140,58,7);linha(128,42,142,58,7);rotulo(7,0,-84)}
 }else if(/\\b(casa|predio|apartamento)\\b/.test(nome)){
  if(tem(0)){linha(-105,82,105,82,0);rotulo(0,0,106)}
  if(tem(1)){ret(-78,-18,156,100,1);rotulo(1,-104,34)}
  if(tem(2)){linha(-98,-18,0,-88,2);linha(0,-88,98,-18,2);rotulo(2,0,-104)}
  if(tem(3)){ret(-18,26,36,56,3);circ(10,56,4,3,true);rotulo(3,0,12)}
  if(tem(4)){ret(-62,4,34,34,4);ret(30,4,34,34,4);rotulo(4,66,-6)}
  if(tem(5)){circ(0,-52,13,5,true);rotulo(5,44,-48)}
  if(tem(6)){linha(-78,82,-96,98,6);linha(78,82,96,98,6);rotulo(6,0,-126)}
 }else if(/\\b(bicicleta|bike)\\b/.test(nome)){
  if(tem(0)){circ(-95,58,42,0);circ(100,58,42,0);circ(-95,58,7,0,true);circ(100,58,7,0,true);rotulo(0,-95,122)}
  if(tem(1)){linha(-95,58,-28,-32,1);linha(-28,-32,52,-26,1);linha(52,-26,100,58,1);linha(-28,-32,4,58,1);linha(4,58,52,-26,1);rotulo(1,-60,-52)}
  if(tem(2)){linha(52,-26,66,-58,2);linha(44,-62,88,-56,2);rotulo(2,88,-76)}
  if(tem(3)){linha(-52,-40,-6,-42,3);linha(-28,-32,-30,-40,3);rotulo(3,-58,-58)}
  if(tem(4)){circ(4,58,15,4);linha(4,58,24,78,4);linha(4,58,-16,40,4);rotulo(4,4,96)}
  if(tem(5)){linha(-95,52,2,46,5);linha(-95,64,2,70,5);rotulo(5,-52,90)}
  if(tem(6)){circ(112,-2,10,6);rotulo(6,112,-26)}
 }else if(/\\b(robo|armadura|jarves)\\b/.test(nome)){
  if(tem(0)){ctx.beginPath();ctx.ellipse(cx,cy+112*u,78*u,17*u,0,0,Math.PI*2);ctx.strokeStyle=cor(0);ctx.lineWidth=3.4;ctx.stroke();rotulo(0,0,142)}
  if(tem(1)){linha(-24,34,-34,104,1);linha(24,34,34,104,1);ret(-52,100,38,13,1);ret(16,100,38,13,1);rotulo(1,-76,76)}
  if(tem(2)){ret(-52,-52,104,88,2);linha(-52,-18,52,-18,2);rotulo(2,-82,-34)}
  if(tem(3)){linha(-52,-42,-92,18,3);linha(52,-42,92,18,3);circ(-96,28,13,3);circ(96,28,13,3);rotulo(3,100,-8)}
  if(tem(4)){ret(-34,-112,68,56,4);circ(-15,-86,7,4,true);circ(15,-86,7,4,true);linha(-16,-68,16,-68,4);rotulo(4,0,-128)}
  if(tem(5)){circ(0,-4,19,5);circ(0,-4,9,5,true);rotulo(5,64,2)}
  if(tem(6)){linha(-52,-52,0,-70,6);linha(52,-52,0,-70,6);rotulo(6,86,-62)}
 }else if(/\\b(celular|telefone|smartphone)\\b/.test(nome)){
  if(tem(0)){ret(-52,-112,104,224,0);rotulo(0,-86,0)}
  if(tem(1)){ret(-42,-92,84,168,1);linha(-42,-40,42,-40,1);linha(-42,16,42,16,1);rotulo(1,78,-60)}
  if(tem(2)){circ(0,-102,6,2,true);ret(-30,-84,24,24,2);rotulo(2,66,-96)}
  if(tem(3)){linha(52,-58,52,-22,3);linha(52,-6,52,26,3);rotulo(3,84,-36)}
  if(tem(4)){linha(-20,96,20,96,4);rotulo(4,0,126)}
  if(tem(5)){ret(-26,36,52,34,5);rotulo(5,72,58)}
  if(tem(6)){circ(0,86,8,6);rotulo(6,-72,96)}
 }else if(/\\b(foguete|nave|espaconave)\\b/.test(nome)){
  if(tem(0)){linha(-34,72,-34,-34,0);linha(34,72,34,-34,0);linha(-34,72,34,72,0);rotulo(0,-72,24)}
  if(tem(1)){linha(-34,-34,0,-112,1);linha(0,-112,34,-34,1);rotulo(1,0,-128)}
  if(tem(2)){circ(0,-16,17,2);circ(0,-16,7,2,true);rotulo(2,58,-20)}
  if(tem(3)){linha(-34,34,-78,92,3);linha(-78,92,-34,92,3);linha(34,34,78,92,3);linha(78,92,34,92,3);rotulo(3,92,74)}
  if(tem(4)){ret(-20,72,40,24,4);rotulo(4,66,92)}
  if(tem(5)){linha(-16,100,0,146+Math.sin(t*9)*10,5);linha(16,100,0,146+Math.sin(t*9)*10,5);linha(-7,100,0,128,5);linha(7,100,0,128,5);rotulo(5,-52,126)}
  if(tem(6)){linha(-34,8,34,8,6);rotulo(6,64,12)}
 }else if(/\\b(aviao|aeronave|drone)\\b/.test(nome)){
  if(tem(0)){linha(-135,18,95,18,0);linha(-135,18,-105,-6,0);linha(-105,-6,70,-10,0);linha(70,-10,118,10,0);linha(118,10,95,18,0);rotulo(0,-70,-28)}
  if(tem(1)){linha(-18,16,-62,86,1);linha(-62,86,-22,88,1);linha(-22,88,26,16,1);linha(-6,8,-34,-58,1);linha(-34,-58,-8,-60,1);linha(-8,-60,30,6,1);rotulo(1,-74,112)}
  if(tem(2)){ret(-52,44,34,22,2);circ(-35,55,8,2,true);ret(-44,-52,30,20,2);rotulo(2,14,72)}
  if(tem(3)){linha(-132,16,-152,-48,3);linha(-152,-48,-122,-50,3);linha(-122,-50,-112,14,3);linha(-126,18,-150,52,3);linha(-150,52,-116,50,3);rotulo(3,-146,-70)}
  if(tem(4)){linha(46,-10,78,-8,4);linha(52,2,88,4,4);circ(62,-4,5,4,true);circ(76,-3,5,4,true);rotulo(4,66,-30)}
  if(tem(5)){linha(-58,20,-72,52,5);circ(-74,58,11,5);linha(44,20,36,50,5);circ(34,56,11,5);rotulo(5,-20,88)}
  if(tem(6)){for(let k=0;k<5;k++)circ(-96+k*34,4,6,6);rotulo(6,0,-84)}
 }else if(/\\b(barco|navio|lancha)\\b/.test(nome)){
  if(tem(0)){linha(-128,42,128,42,0);linha(128,42,92,86,0);linha(92,86,-88,86,0);linha(-88,86,-128,42,0);rotulo(0,0,112)}
  if(tem(1)){linha(-128,42,128,42,1);linha(-104,60,104,60,1);rotulo(1,-128,30)}
  if(tem(2)){ret(58,58,34,24,2);circ(75,70,8,2);rotulo(2,116,78)}
  if(tem(3)){ret(-58,-8,86,50,3);ret(-44,4,22,20,3);ret(-12,4,22,20,3);rotulo(3,-15,-28)}
  if(tem(4)){linha(48,42,48,-96,4);linha(48,-96,104,34,4);linha(104,34,48,34,4);linha(48,-70,-6,34,4);linha(-6,34,48,34,4);rotulo(4,48,-118)}
  if(tem(5)){linha(-96,86,-112,112,5);ret(-126,106,26,18,5);rotulo(5,-116,142)}
  if(tem(6)){for(let k=0;k<4;k++){ctx.beginPath();ctx.arc(cx+(-110+k*72)*u,cy+118*u,26*u,Math.PI*1.08,Math.PI*1.92);ctx.strokeStyle=cor(6);ctx.lineWidth=3;ctx.stroke()}rotulo(6,96,142)}
 }else if(/\\b(geladeira|freezer)\\b/.test(nome)){
  if(tem(0)){ret(-56,-118,112,236,0);rotulo(0,-92,-60)}
  if(tem(1)){linha(-56,-38,56,-38,1);ret(-44,-106,88,56,1);rotulo(1,92,-76)}
  if(tem(2)){ret(-44,-26,88,132,2);rotulo(2,92,44)}
  if(tem(3)){linha(40,-92,40,-52,3);linha(40,-14,40,38,3);rotulo(3,86,-26)}
  if(tem(4)){linha(-44,16,44,16,4);linha(-44,58,44,58,4);circ(-24,4,9,4);ret(6,-6,24,20,4);circ(-16,46,8,4);rotulo(4,-92,38)}
  if(tem(5)){ret(-36,122,72,20,5);for(let k=0;k<5;k++)linha(-26+k*14,142,-26+k*14,152,5);rotulo(5,84,140)}
  if(tem(6)){circ(0,-88,7,6,true);linha(-56,-118,56,-118,6);rotulo(6,0,-140)}
 }else if(/\\b(tv|televisao|televisor)\\b/.test(nome)){
  if(tem(0)){ret(-128,-82,256,148,0);rotulo(0,-128,-104)}
  if(tem(1)){ret(-140,-94,280,172,1);rotulo(1,112,-104)}
  if(tem(2)){circ(-52,-18,30,2);linha(-118,52,-52,-2,2);linha(-52,-2,6,34,2);linha(6,34,62,-30,2);linha(62,-30,118,52,2);rotulo(2,0,28)}
  if(tem(3)){linha(0,78,0,104,3);linha(-62,110,62,110,3);rotulo(3,86,110)}
  if(tem(4)){circ(96,58,5,4,true);circ(112,58,5,4,true);rotulo(4,104,40)}
  if(tem(5)){for(let k=0;k<3;k++){ctx.beginPath();ctx.arc(cx+128*u,cy-10*u,(18+k*17)*u,-0.8,0.8);ctx.strokeStyle=cor(5);ctx.lineWidth=3;ctx.stroke()}rotulo(5,150,44)}
  if(tem(6)){linha(-140,-94,-140,-112,6);linha(140,-94,140,-112,6);rotulo(6,0,-128)}
 }else if(/\\b(ventilador)\\b/.test(nome)){
  if(tem(0)){ctx.beginPath();ctx.ellipse(cx,cy+116*u,66*u,15*u,0,0,Math.PI*2);ctx.strokeStyle=cor(0);ctx.lineWidth=3.4;ctx.stroke();rotulo(0,-92,120)}
  if(tem(1)){linha(-10,112,-10,42,1);linha(10,112,10,42,1);rotulo(1,44,82)}
  if(tem(2)){ret(-24,8,48,40,2);rotulo(2,62,30)}
  if(tem(3)){for(let k=0;k<3;k++){const a=t*7+k*Math.PI*2/3;ctx.beginPath();ctx.ellipse(cx+Math.cos(a)*46*u,cy+(-42+Math.sin(a)*46)*u,34*u,15*u,a,0,Math.PI*2);ctx.strokeStyle=cor(3);ctx.lineWidth=3.4;ctx.stroke()}circ(0,-42,13,3,true);rotulo(3,-104,-92)}
  if(tem(4)){circ(0,-42,92,4);circ(0,-42,66,4);for(let k=0;k<8;k++){const a=k*Math.PI/4;linha(Math.cos(a)*14,-42+Math.sin(a)*14,Math.cos(a)*92,-42+Math.sin(a)*92,4)}rotulo(4,104,-120)}
  if(tem(5)){circ(-26,104,7,5,true);circ(0,104,7,5);circ(26,104,7,5);rotulo(5,74,106)}
  if(tem(6)){for(let k=0;k<3;k++){ctx.beginPath();ctx.arc(cx+118*u,cy+(-80+k*38)*u,20*u,-0.9,0.9);ctx.strokeStyle=cor(6);ctx.lineWidth=3;ctx.stroke()}rotulo(6,142,36)}
 }else if(/\\b(cadeira|poltrona)\\b/.test(nome)){
  if(tem(0)){linha(-52,30,-60,112,0);linha(52,30,60,112,0);linha(-58,78,58,78,0);rotulo(0,-88,96)}
  if(tem(1)){ret(-68,8,136,24,1);rotulo(1,0,-8)}
  if(tem(2)){linha(-58,8,-66,-96,2);linha(58,8,66,-96,2);linha(-66,-96,66,-96,2);linha(-62,-52,62,-52,2);rotulo(2,0,-116)}
  if(tem(3)){linha(-68,-28,-86,-28,3);linha(-86,-28,-80,14,3);linha(68,-28,86,-28,3);linha(86,-28,80,14,3);rotulo(3,112,-34)}
  if(tem(4)){ret(-56,-44,112,46,4);circ(-28,-21,7,4,true);circ(28,-21,7,4,true);rotulo(4,0,52)}
  if(tem(5)){linha(-72,118,72,118,5);circ(-60,124,7,5);circ(60,124,7,5);rotulo(5,0,146)}
 }else if(/\\b(mesa|escrivaninha)\\b/.test(nome)){
  if(tem(0)){linha(-102,-6,-112,108,0);linha(102,-6,112,108,0);linha(-108,66,108,66,0);rotulo(0,-112,92)}
  if(tem(1)){ret(-128,-34,256,28,1);rotulo(1,0,-52)}
  if(tem(2)){ret(28,-6,82,44,2);rotulo(2,69,58)}
  if(tem(3)){linha(52,16,86,16,3);circ(69,16,5,3,true);rotulo(3,118,20)}
  if(tem(4)){ret(-92,-78,44,44,4);circ(-70,-100,15,4);ret(-8,-66,58,32,4);linha(-8,-50,50,-50,4);rotulo(4,-70,-128)}
  if(tem(5)){linha(-128,116,128,116,5);rotulo(5,0,140)}
 }else if(/\\b(sofa)\\b/.test(nome)){
  if(tem(0)){ret(-126,18,252,58,0);rotulo(0,0,98)}
  if(tem(1)){ret(-104,-2,98,34,1);ret(6,-2,98,34,1);rotulo(1,-54,-20)}
  if(tem(2)){ret(-112,-84,224,66,2);linha(0,-84,0,-18,2);rotulo(2,0,-104)}
  if(tem(3)){ret(-140,-52,34,96,3);ret(106,-52,34,96,3);rotulo(3,126,-70)}
  if(tem(4)){ret(-88,-70,54,42,4);ret(34,-70,54,42,4);rotulo(4,62,-92)}
  if(tem(5)){linha(-104,76,-110,102,5);linha(104,76,110,102,5);rotulo(5,-112,122)}
  if(tem(6)){linha(-140,112,140,112,6);rotulo(6,0,136)}
 }else if(/\\b(cama)\\b/.test(nome)){
  if(tem(0)){ret(-132,26,264,42,0);rotulo(0,0,92)}
  if(tem(1)){ret(-142,-88,30,156,1);linha(-142,-44,-112,-44,1);rotulo(1,-112,-110)}
  if(tem(2)){ret(-112,-6,238,34,2);rotulo(2,44,-26)}
  if(tem(3)){ret(-100,-42,62,34,3);ret(-26,-42,62,34,3);rotulo(3,-66,-60)}
  if(tem(4)){linha(18,-6,126,-6,4);linha(18,28,126,28,4);linha(48,-6,48,28,4);linha(88,-6,88,28,4);rotulo(4,84,52)}
  if(tem(5)){linha(-116,68,-122,98,5);linha(116,68,122,98,5);rotulo(5,122,118)}
  if(tem(6)){linha(-142,108,142,108,6);rotulo(6,0,132)}
 }else if(/\\b(computador|notebook|pc)\\b/.test(nome)){
  if(tem(0)){ret(-104,58,208,24,0);for(let k=0;k<6;k++)linha(-84+k*30,66,-64+k*30,66,0);rotulo(0,0,108)}
  if(tem(1)){ret(-96,-104,192,162,1);rotulo(1,-118,-70)}
  if(tem(2)){ret(-80,-88,160,130,2);circ(-38,-44,22,2);linha(-80,24,-30,-16,2);linha(-30,-16,14,12,2);linha(14,12,52,-38,2);linha(52,-38,80,24,2);rotulo(2,0,28)}
  if(tem(3)){ctx.beginPath();ctx.ellipse(cx+128*u,cy+66*u,24*u,15*u,0,0,Math.PI*2);ctx.strokeStyle=cor(3);ctx.lineWidth=3.4;ctx.stroke();linha(128,52,128,66,3);rotulo(3,128,104)}
  if(tem(4)){circ(0,-96,6,4,true);rotulo(4,62,-96)}
  if(tem(5)){linha(-116,92,116,92,5);circ(0,70,7,5);rotulo(5,-96,122)}
 }else if(/\\b(relogio)\\b/.test(nome)){
  if(tem(0)){circ(0,-6,96,0);circ(0,-6,84,0);rotulo(0,-104,-86)}
  if(tem(1)){circ(0,-6,68,1);rotulo(1,104,62)}
  if(tem(2)){for(let k=0;k<12;k++){const a=k*Math.PI/6;linha(Math.cos(a)*56,-6+Math.sin(a)*56,Math.cos(a)*64,-6+Math.sin(a)*64,2)}rotulo(2,0,-122)}
  if(tem(3)){const a=-Math.PI/2+Math.sin(t*1.4)*0.9;linha(0,-6,Math.cos(a)*52,-6+Math.sin(a)*52,3);linha(0,-6,34,22,3);circ(0,-6,7,3,true);rotulo(3,76,-52)}
  if(tem(4)){linha(-52,-58,-14,-84,4);linha(-40,-38,-4,-66,4);rotulo(4,-76,-24)}
  if(tem(5)){linha(-70,104,70,104,5);circ(0,116,10,5);rotulo(5,0,146)}
 }else if(/\\b(ar-condicionado|ar condicionado)\\b/.test(nome)){
  if(tem(0)){ret(-132,-92,264,92,0);rotulo(0,-96,-112)}
  if(tem(1)){ret(-116,-34,232,22,1);rotulo(1,0,12)}
  if(tem(2)){for(let k=0;k<5;k++)linha(-104+k*48,-12,-88+k*48,8,2);rotulo(2,-104,36)}
  if(tem(3)){ret(70,-78,44,24,3);txtDisplay(3);rotulo(3,92,-96)}
  if(tem(4)){ret(58,44,42,86,4);circ(79,66,11,4);circ(67,96,6,4,true);circ(91,96,6,4);rotulo(4,79,152)}
  if(tem(5)){for(let k=0;k<3;k++){ctx.beginPath();ctx.arc(cx+(-72+k*58)*u,cy+52*u,30*u,Math.PI*1.05,Math.PI*1.75);ctx.strokeStyle=cor(5);ctx.lineWidth=3.2;ctx.stroke()}rotulo(5,-72,102)}
  if(tem(6)){linha(-132,-92,132,-92,6);circ(-112,-70,6,6,true);rotulo(6,0,-128)}
 }else if(/\\b(fogao)\\b/.test(nome)){
  if(tem(0)){ret(-86,-58,172,178,0);rotulo(0,-112,40)}
  if(tem(1)){circ(-44,-34,24,1);circ(44,-34,24,1);circ(-44,4,18,1);circ(44,4,18,1);rotulo(1,0,-78)}
  if(tem(2)){linha(-72,-34,-16,-34,2);linha(-44,-62,-44,-6,2);linha(16,-34,72,-34,2);linha(44,-62,44,-6,2);rotulo(2,112,-34)}
  if(tem(3)){ret(-64,34,128,72,3);linha(-64,48,64,48,3);rotulo(3,0,86)}
  if(tem(4)){for(let k=0;k<4;k++)circ(-54+k*36,-84,11,4);rotulo(4,0,-112)}
  if(tem(5)){for(let k=0;k<2;k++){const fx=k?44:-44;linha(fx,-34,fx-10,-58-Math.sin(t*9+k)*5,5);linha(fx,-34,fx+10,-58-Math.cos(t*8+k)*5,5);linha(fx,-34,fx,-66-Math.sin(t*11+k)*6,5)}rotulo(5,112,-72)}
  if(tem(6)){linha(-86,132,86,132,6);rotulo(6,0,154)}
 }else if(/\\b(maquina de lavar|lavadora|maquina de roupas)\\b/.test(nome)){
  if(tem(0)){ret(-82,-104,164,224,0);rotulo(0,-108,-60)}
  if(tem(1)){ret(-82,-104,164,34,1);rotulo(1,0,-126)}
  if(tem(2)){circ(0,34,58,2);circ(0,34,44,2);rotulo(2,104,84)}
  if(tem(3)){ret(-64,-62,128,30,3);rotulo(3,104,-48)}
  if(tem(4)){circ(-38,-47,11,4);circ(6,-47,7,4,true);circ(34,-47,7,4);circ(58,-47,7,4);rotulo(4,-70,-86)}
  if(tem(5)){for(let k=0;k<5;k++)circ(-34+k*17,52+Math.sin(t*4+k)*7,11,5);linha(-40,20,40,20,5);rotulo(5,0,112)}
  if(tem(6)){linha(-82,132,82,132,6);circ(-58,124,7,6);circ(58,124,7,6);rotulo(6,0,154)}
 }else{
  const verts=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
  const arestas=[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
  const ang=t*0.45,ca=Math.cos(ang),sa=Math.sin(ang);
  const pts=verts.map(function(v){const x=v[0]*ca-v[2]*sa,z=v[0]*sa+v[2]*ca,f=3.2/(3.2+z);return [cx+x*esc*0.72*f,cy+(v[1]*0.72)*esc*f]});
  arestas.forEach(function(e,i){const idx=Math.min(total-1,Math.floor(i/arestas.length*total));if(!tem(idx))return;ctx.strokeStyle=cor(idx);ctx.lineWidth=2.6;ctx.beginPath();ctx.moveTo(pts[e[0]][0],pts[e[0]][1]);ctx.lineTo(pts[e[1]][0],pts[e[1]][1]);ctx.stroke()});
  pts.forEach(function(q){ctx.beginPath();ctx.arc(q[0],q[1],4,0,Math.PI*2);ctx.fillStyle=claro;ctx.fill()});
  rotulo(Math.min(total-1,Math.floor(p*total)),0,-112);
 }
 if(p>=1){ctx.beginPath();ctx.ellipse(cx,cy+104*u,(150+Math.sin(t*4)*10)*u,26*u,0,0,Math.PI*2);ctx.strokeStyle=verde;ctx.lineWidth=3;ctx.shadowColor=verde;ctx.shadowBlur=16*jarvesQualidade.fatorSombra;ctx.stroke();ctx.shadowBlur=0}
}
// ===== v108: holograma 3D de verdade (WebGL proprio, sem CDN, leve) =====
// Moto procedural com formas reais: tanque esculpido por perfil, mola
// helicoidal volta a volta, pneu volumoso, motor em bloco, tubo de escape.
// Se WebGL falhar, cai pro desenho 2D que ja existia (fallback).
function gerarMoto3D(){
 const partes=[];for(let i=0;i<8;i++)partes.push({pos:[],nor:[],cor:[],idx:[],linhas:[]});
 function sub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]}
 function soma(a,b){return [a[0]+b[0],a[1]+b[1],a[2]+b[2]]}
 function esc(a,s){return [a[0]*s,a[1]*s,a[2]*s]}
 function cruz(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
 function norm(a){const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}
 function base(dir){const d=norm(dir);const ref=Math.abs(d[1])>0.9?[1,0,0]:[0,1,0];const u=norm(cruz(ref,d));const v=cruz(d,u);return [u,v,d]}
 function vert(P,p,n,c){P.pos.push(p[0],p[1],p[2]);P.nor.push(n[0],n[1],n[2]);P.cor.push(c);return P.pos.length/3-1}
 function quad(P,a,b,c,d,na,nb,nc,nd,cor){const i0=vert(P,a,na,cor),i1=vert(P,b,nb,cor),i2=vert(P,c,nc,cor),i3=vert(P,d,nd,cor);P.idx.push(i0,i1,i2,i0,i2,i3)}
 function linha(P,a,b){P.linhas.push(a[0],a[1],a[2],b[0],b[1],b[2])}
 // tubo entre dois pontos (quadro, garfo, guidao, raios...)
 function tubo(pi,a,b,r,cor,seg){
  const P=partes[pi];seg=seg||10;const bs=base(sub(b,a)),u=bs[0],v=bs[1];
  let ant=null,antN=null;
  for(let i=0;i<=seg;i++){const t=i/seg*Math.PI*2;const n=soma(esc(u,Math.cos(t)),esc(v,Math.sin(t)));
   const pa=soma(a,esc(n,r)),pb=soma(b,esc(n,r));
   if(ant){quad(P,ant[0],pa,pb,ant[1],antN,n,n,antN,cor);
    if(i%2===0)linha(P,pa,pb);}
   ant=[pa,pb];antN=n;}
  linha(P,a,b);
 }
 // tubo curvo por pontos de controle (escape, guidao, corrente)
 function tuboCurvo(pi,pts,r,cor,seg,fechar){
  const P=partes[pi];seg=seg||8;
  function catmull(p0,p1,p2,p3,t){const t2=t*t,t3=t2*t;return [0,1,2].map(function(k){return 0.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3)})}
  const caminho=[];const n=pts.length;
  const total=fechar?n:n-1;
  for(let s=0;s<total;s++){
   const p1=pts[s%n],p2=pts[(s+1)%n];
   const p0=fechar?pts[(s-1+n)%n]:pts[Math.max(0,s-1)];
   const p3=fechar?pts[(s+2)%n]:pts[Math.min(n-1,s+2)];
   const passos=7;
   for(let i=0;i<passos;i++)caminho.push(catmull(p0,p1,p2,p3,i/passos));
  }
  if(!fechar)caminho.push(pts[n-1]);
  const m=caminho.length;let ant=null,antN=null;
  for(let i=0;i<(fechar?m+1:m);i++){
   const c=caminho[i%m];
   const prox=caminho[(i+1)%m],antes=caminho[(i-1+m)%m];
   const dir=fechar||i<m-1?sub(prox,c):sub(c,antes);
   const bs=base(dir),u=bs[0],v=bs[1];
   const anel=[],normais=[];
   for(let j=0;j<=seg;j++){const t=j/seg*Math.PI*2;const nn=soma(esc(u,Math.cos(t)),esc(v,Math.sin(t)));anel.push(soma(c,esc(nn,r)));normais.push(nn)}
   if(ant){for(let j=0;j<seg;j++)quad(P,ant[j],anel[j],anel[j+1],ant[j+1],antN[j],normais[j],normais[j+1],antN[j+1],cor);
    if(i%3===0)for(let j=0;j<seg;j+=2)linha(P,anel[j],anel[j+1]);}
   ant=anel;antN=normais;
  }
 }
 // toro no plano XY (pneu, aro) eixo Z
 function toro(pi,c,R,r,cor,segA,segB){
  const P=partes[pi];segA=segA||36;segB=segB||14;let ant=null,antN=null;
  for(let i=0;i<=segA;i++){const a=i/segA*Math.PI*2;const centro=[c[0]+Math.cos(a)*R,c[1]+Math.sin(a)*R,c[2]];
   const anel=[],normais=[];
   for(let j=0;j<=segB;j++){const b=j/segB*Math.PI*2;
    const n=[Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b)];
    anel.push(soma(centro,esc(n,r)));normais.push(n);}
   if(ant){for(let j=0;j<segB;j++)quad(P,ant[j],anel[j],anel[j+1],ant[j+1],antN[j],normais[j],normais[j+1],antN[j+1],cor);
    if(i%3===0)for(let j=0;j<segB;j+=2)linha(P,anel[j],anel[j+1]);}
   ant=anel;antN=normais;}
 }
 // esfera escalada (tanque auxiliar, espelho, carter)
 function esfera(pi,c,rx,ry,rz,cor,segA,segB){
  const P=partes[pi];segA=segA||20;segB=segB||14;let ant=null,antN=null;
  for(let i=0;i<=segA;i++){const a=i/segA*Math.PI;const anel=[],normais=[];
   for(let j=0;j<=segB;j++){const b=j/segB*Math.PI*2;
    const p=[c[0]+Math.sin(a)*Math.cos(b)*rx,c[1]+Math.cos(a)*ry,c[2]+Math.sin(a)*Math.sin(b)*rz];
    const n=norm([Math.sin(a)*Math.cos(b)/rx,Math.cos(a)/ry,Math.sin(a)*Math.sin(b)/rz]);
    anel.push(p);normais.push(n);}
   if(ant){for(let j=0;j<segB;j++)quad(P,ant[j],anel[j],anel[j+1],ant[j+1],antN[j],normais[j],normais[j+1],antN[j+1],cor);
    if(i%2===0)for(let j=0;j<segB;j+=3)linha(P,anel[j],anel[j+1]);}
   ant=anel;antN=normais;}
 }
 // caixa orientada por eixos locais (motor, aletas, painel)
 function caixa(pi,c,ex,ey,ez,cor){
  const P=partes[pi];
  const cantos=[];
  for(let i=0;i<8;i++){const sx=i&1?1:-1,sy=i&2?1:-1,sz=i&4?1:-1;
   cantos.push(soma(c,soma(esc(ex,sx),soma(esc(ey,sy),esc(ez,sz)))));}
  const faces=[[0,1,3,2,[0,0,-1]],[5,4,6,7,[0,0,1]],[4,0,2,6,[-1,0,0]],[1,5,7,3,[1,0,0]],[2,3,7,6,[0,1,0]],[4,5,1,0,[0,-1,0]]];
  const eixos=[ex,ey,ez];
  faces.forEach(function(f){
   let n=[0,0,0];for(let k=0;k<3;k++)n=soma(n,esc(norm(eixos[k]),f[4][k]));n=norm(n);
   quad(P,cantos[f[0]],cantos[f[1]],cantos[f[2]],cantos[f[3]],n,n,n,n,cor);
   linha(P,cantos[f[0]],cantos[f[1]]);linha(P,cantos[f[1]],cantos[f[2]]);linha(P,cantos[f[2]],cantos[f[3]]);linha(P,cantos[f[3]],cantos[f[0]]);
  });
 }
 function caixaSimples(pi,c,sx,sy,sz,cor,giroZ){
  const g=giroZ||0,co=Math.cos(g),si=Math.sin(g);
  caixa(pi,c,[co*sx/2,si*sx/2,0],[-si*sy/2,co*sy/2,0],[0,0,sz/2],cor);
 }
 // cilindro com tampas (cubo da roda, farol, ponteira, tampa do tanque)
 function cilindro(pi,a,b,r1,r2,cor,seg){
  const P=partes[pi];seg=seg||18;const bs=base(sub(b,a)),u=bs[0],v=bs[1],d=bs[2];
  let ant=null,antN=null;
  for(let i=0;i<=seg;i++){const t=i/seg*Math.PI*2;const n=soma(esc(u,Math.cos(t)),esc(v,Math.sin(t)));
   const pa=soma(a,esc(n,r1)),pb=soma(b,esc(n,r2));
   if(ant){quad(P,ant[0],pa,pb,ant[1],antN,n,n,antN,cor);if(i%2===0)linha(P,pa,pb);}
   ant=[pa,pb];antN=n;}
  // tampas em leque
  [[a,r1,esc(d,-1)],[b,r2,d]].forEach(function(tampa){
   const centro=tampa[0],r=tampa[1],n=tampa[2];let antP=null;
   for(let i=0;i<=seg;i++){const t=i/seg*Math.PI*2;const nn=soma(esc(u,Math.cos(t)),esc(v,Math.sin(t)));
    const p=soma(centro,esc(nn,r));
    if(antP){const i0=vert(P,centro,n,cor),i1=vert(P,antP,n,cor),i2=vert(P,p,n,cor);P.idx.push(i0,i1,i2);linha(P,centro,p);}
    antP=p;}
  });
 }
 // tanque esculpido: perfil ao longo do X, secao eliptica que afina nas pontas
 function tanque(pi){
  const P=partes[pi];
  // [x, centroY, raioY, raioZ] — bico fino atras, barriga no meio, ombro na frente
  const perfil=[[-0.48,1.76,0.015,0.02],[-0.40,1.78,0.07,0.09],[-0.22,1.81,0.11,0.14],[0.02,1.84,0.13,0.17],[0.26,1.86,0.13,0.17],[0.48,1.84,0.11,0.14],[0.64,1.79,0.07,0.09],[0.74,1.72,0.03,0.04],[0.78,1.68,0.01,0.015]];
  const seg=22;let ant=null,antN=null;
  perfil.forEach(function(sec,si){
   const anel=[],normais=[];
   for(let j=0;j<=seg;j++){const t=j/seg*Math.PI*2;
    // achata embaixo (tunel do quadro) e levanta o lombo
    let y=Math.sin(t)*sec[2];if(y<0)y*=0.55;
    const p=[sec[0],sec[1]+y,Math.cos(t)*sec[3]];
    const n=norm([0,Math.sin(t)/Math.max(sec[2],0.03),Math.cos(t)/Math.max(sec[3],0.03)]);
    anel.push(p);normais.push(n);}
   if(ant){for(let j=0;j<seg;j++)quad(P,ant[j],anel[j],anel[j+1],ant[j+1],antN[j],normais[j],normais[j+1],antN[j+1],1);
    for(let j=0;j<seg;j+=2)linha(P,anel[j],anel[j+1]);
    // linha de cintura do tanque dos dois lados
    linha(P,anel[0],ant[0]);linha(P,anel[Math.floor(seg/2)],ant[Math.floor(seg/2)]);}
   ant=anel;antN=normais;
  });
  // tampa do tanque + gargalo
  cilindro(pi,[0.24,1.97,0],[0.24,2.02,0],0.06,0.07,1,16);
  cilindro(pi,[0.24,2.02,0],[0.24,2.05,0],0.05,0.05,0,16);
  // emblema lateral dos dois lados
  [0.175,-0.175].forEach(function(z){cilindro(pi,[0.10,1.84,z*0.94],[0.10,1.84,z],0.06,0.06,2,18);});
 }
 // mola helicoidal volta a volta entre dois pontos (amortecedor de verdade)
 function mola(pi,a,b,raioMola,voltas,fio,cor){
  const bs=base(sub(b,a)),u=bs[0],v=bs[1];
  const pts=[];const passos=voltas*16;
  for(let i=0;i<=passos;i++){const t=i/passos;const ang=t*voltas*Math.PI*2;
   const centro=soma(a,esc(sub(b,a),t));
   const r=raioMola*(0.82+0.18*Math.sin(Math.min(1,Math.min(t,1-t)*6)*Math.PI/2));
   pts.push(soma(centro,soma(esc(u,Math.cos(ang)*r),esc(v,Math.sin(ang)*r))));}
  // tubo fino seguindo a helice, segmento a segmento
  for(let i=0;i<pts.length-1;i++)tubo(pi,pts[i],pts[i+1],fio,cor,6);
 }
 // faixa curva (paralama) sobre a roda
 function paralama(pi,c,R,largura,a1,a2,cor){
  const P=partes[pi];const seg=18;let ant=null;
  for(let i=0;i<=seg;i++){const a=a1+(a2-a1)*i/seg;
   const dir=[Math.cos(a),Math.sin(a),0];
   const meio=soma(c,esc(dir,R));
   const p1=soma(meio,[0,0,-largura/2]),p2=soma(meio,[0,0,largura/2]);
   const p1b=soma(c,esc(dir,R-0.035));p1b[2]=-largura/2;
   const p2b=soma(c,esc(dir,R-0.035));p2b[2]=largura/2;
   if(ant){quad(P,ant[0],p1,p2,ant[1],ant[4],dir,dir,ant[4],cor);
    quad(P,p1,ant[0],ant[2],p1b,dir,ant[4],ant[4],dir,cor);
    quad(P,ant[1],p2,p2b,ant[3],ant[4],dir,dir,ant[4],cor);
    if(i%3===0){linha(P,p1,p2);}}
   ant=[p1,p2,p1b,p2b,dir];}
 }
 const CY=0,BR=1,AM=2,ES=3; // ciano, brilhante, ambar, escuro
 // ===== v110: MOTO DE TRILHA MODERNA (proporcoes de verdade) =====
 // Dianteira maior e fina (21"), traseira menor e larga (18"), suspensao
 // alta, banco longo reto subindo, tanque estreito, escape alto.
 const EIXO_D=[1.45,0.80,0],EIXO_T=[-1.40,0.72,0];
 // ---------- 0 RODAS CRAVUDAS ----------
 function rodaTrilha(c,Rpneu,tuboPneu,Raro,larguraCravo,nCravos,discoR){
  toro(0,c,Rpneu,tuboPneu,CY,44,14);                 // pneu fino e alto
  toro(0,c,Raro,0.032,BR,40,8);                      // aro
  cilindro(0,[c[0],c[1],-0.10],[c[0],c[1],0.10],0.075,0.075,BR,16); // cubo
  for(let k=0;k<20;k++){const a=k/20*Math.PI*2;      // raios cruzados finos
   tubo(0,[c[0]+Math.cos(a)*0.06,c[1]+Math.sin(a)*0.06,(k%2?0.065:-0.065)],
          [c[0]+Math.cos(a+0.42)*Raro,c[1]+Math.sin(a+0.42)*Raro,0],0.009,BR,5);}
  cilindro(0,[c[0],c[1],0.105],[c[0],c[1],0.13],discoR,discoR,BR,28); // disco
  for(let k=0;k<10;k++){const a=k/10*Math.PI*2;
   cilindro(0,[c[0]+Math.cos(a)*discoR*0.72,c[1]+Math.sin(a)*discoR*0.72,0.128],[c[0]+Math.cos(a)*discoR*0.72,c[1]+Math.sin(a)*discoR*0.72,0.14],0.02,0.02,ES,8);}
  // CRAVOS de trilha: blocos altos alternando centro e laterais
  const Rext=Rpneu+tuboPneu;
  for(let k=0;k<nCravos;k++){const a=k/nCravos*Math.PI*2;
   const zc=(k%3-1)*larguraCravo*0.34;
   caixaSimples(0,[c[0]+Math.cos(a)*(Rext+0.015),c[1]+Math.sin(a)*(Rext+0.015),zc],
     0.115,0.075,larguraCravo*0.52,k%2?BR:CY,a+Math.PI/2);
   if(k%2===0){const a2=a+Math.PI/nCravos;
    [-1,1].forEach(function(lado){
     caixaSimples(0,[c[0]+Math.cos(a2)*(Rext-0.01),c[1]+Math.sin(a2)*(Rext-0.01),lado*larguraCravo*0.46],
       0.10,0.065,0.055,CY,a2+Math.PI/2);});}
  }
 }
 rodaTrilha(EIXO_D,0.665,0.115,0.50,0.20,30,0.24);   // dianteira 21 fina
 rodaTrilha(EIXO_T,0.555,0.145,0.395,0.27,26,0.19);  // traseira 18 larga
 // coroa traseira grande
 cilindro(0,[-1.40,0.72,-0.175],[-1.40,0.72,-0.145],0.215,0.215,BR,26);
 for(let k=0;k<20;k++){const a=k/20*Math.PI*2;
  tubo(0,[-1.40+Math.cos(a)*0.215,0.72+Math.sin(a)*0.215,-0.16],[-1.40+Math.cos(a)*0.255,0.72+Math.sin(a)*0.255,-0.16],0.015,BR,4);}
 // ---------- 1 QUADRO + BALANCA LONGA + MONOAMORTECEDOR + CORRENTE ----------
 tubo(1,[0.90,2.04,0],[0.99,1.84,0],0.055,CY,12);             // caixa de direcao
 tubo(1,[0.90,2.02,0],[-0.34,1.80,0],0.048,CY,10);            // espinha inclinada
 tubo(1,[0.97,1.86,0],[0.34,0.86,0],0.05,CY,10);              // tubo descendente
 tubo(1,[0.34,0.86,0],[-0.36,0.72,0],0.038,CY,10);            // berco alto (vao livre)
 tubo(1,[-0.36,0.72,0],[-0.34,1.80,0],0.04,CY,10);
 [0.14,-0.14].forEach(function(z){
  tubo(1,[-0.34,1.78,z*0.55],[-1.30,1.88,z],0.03,CY,8);      // subquadro subindo
  tubo(1,[-0.36,0.96,z],[-1.30,1.84,z],0.026,CY,8);          // diagonal do subquadro
  tubo(1,[-0.30,0.90,z],[-1.40,0.72,z],0.045,CY,10);         // BALANCA LONGA
  tubo(1,[-0.30,1.02,z],[-1.38,0.82,z],0.032,CY,8);
  tubo(1,[0.88,1.98,z*0.5],[0.36,1.06,z],0.026,CY,8);        // bracos laterais
  caixaSimples(1,[-0.30,0.94,z],0.20,0.26,0.045,CY,0.15);    // placa do pivo
 });
 // MONOAMORTECEDOR central com mola helicoidal volta a volta
 (function(){
  const topo=[-0.40,1.74,0],baseA=[-0.80,0.94,0];
  cilindro(1,topo,soma(topo,esc(sub(baseA,topo),0.34)),0.058,0.064,BR,14);
  tubo(1,soma(topo,esc(sub(baseA,topo),0.34)),baseA,0.028,BR,8);
  mola(1,soma(topo,esc(sub(baseA,topo),0.08)),soma(topo,esc(sub(baseA,topo),0.94)),0.125,8,0.028,BR);
  cilindro(1,[topo[0],topo[1],-0.04],[topo[0],topo[1],0.04],0.05,0.05,CY,12);
  tubo(1,baseA,[-0.55,0.80,0],0.034,CY,8);                    // linkagem
  tubo(1,[-0.55,0.80,0],[-0.34,0.84,0],0.03,CY,8);
 })();
 // corrente fechada pinhao->coroa (guia de corrente na balanca)
 tuboCurvo(1,[[-0.20,1.04,-0.16],[-0.80,0.99,-0.16],[-1.40,0.96,-0.16],[-1.63,0.72,-0.16],[-1.40,0.49,-0.16],[-0.80,0.55,-0.16],[-0.20,0.72,-0.16],[-0.08,0.88,-0.16]],0.027,BR,6,true);
 cilindro(1,[-0.20,0.88,-0.19],[-0.20,0.88,-0.13],0.115,0.115,BR,16); // pinhao
 caixaSimples(1,[-1.18,0.60,-0.16],0.34,0.07,0.09,CY,-0.12);  // guia da corrente
 tubo(1,[-0.42,0.78,0.17],[-0.72,0.05,0.34],0.028,CY,8);     // cavalete lateral
 tubo(1,[-0.72,0.05,0.34],[-0.57,0.05,0.40],0.028,CY,8);
 // ---------- 2 MOTOR COMPACTO ALTO + PROTETOR ----------
 esfera(2,[0.02,0.94,0],0.37,0.29,0.25,CY,22,16);
 caixaSimples(2,[0.04,0.92,0],0.68,0.46,0.44,CY,0);
 [0.235,-0.235].forEach(function(z){
  cilindro(2,[-0.10,0.94,z>0?0.19:-0.25],[-0.10,0.94,z],0.185,0.185,BR,22);
  cilindro(2,[0.24,0.88,z>0?0.19:-0.25],[0.24,0.88,z],0.115,0.115,BR,18);
  for(let k=0;k<6;k++){const a=k/6*Math.PI*2;
   cilindro(2,[-0.10+Math.cos(a)*0.145,0.94+Math.sin(a)*0.145,z],[-0.10+Math.cos(a)*0.145,0.94+Math.sin(a)*0.145,z+(z>0?0.025:-0.025)],0.017,0.017,BR,6);}
 });
 const dirCil=norm([0.42,1,0]);                               // cilindro bem inclinado
 for(let k=0;k<6;k++){const c=soma([0.18,1.12,0],esc(dirCil,k*0.08));
  caixaSimples(2,c,0.46,0.036,0.38,k%2?CY:BR,-0.40);}
 caixaSimples(2,soma([0.18,1.12,0],esc(dirCil,0.54)),0.50,0.14,0.42,BR,-0.40); // cabecote
 caixaSimples(2,[-0.38,1.24,0],0.34,0.44,0.36,CY,0.10);       // caixa de ar sob o banco
 tuboCurvo(2,[[-0.24,1.30,0],[0.04,1.38,0],[0.30,1.42,0]],0.07,CY,10,false);
 // protetor de motor (skid plate) inclinado + laterais
 caixaSimples(2,[0.02,0.66,0],0.82,0.045,0.46,BR,0.06);
 caixaSimples(2,[0.42,0.76,0],0.34,0.045,0.44,BR,0.62);
 [0.24,-0.24].forEach(function(z){caixaSimples(2,[0.02,0.74,z],0.78,0.20,0.03,CY,0.06);});
 // radiadores nas laterais da frente do motor
 [0.26,-0.26].forEach(function(z){
  caixaSimples(2,[0.60,1.42,z],0.30,0.52,0.055,CY,-0.28);
  for(let k=0;k<5;k++)tubo(2,[0.50+k*0.045,1.24+k*0.02,z+(z>0?0.035:-0.035)],[0.66+k*0.02,1.62,z+(z>0?0.035:-0.035)],0.011,BR,5);
 });
 // ---------- 3 TANQUE ESTREITO + ABAS LATERAIS (shrouds) ----------
 tanque(3);
 [0.27,-0.27].forEach(function(z){
  // aba triangular apontando pra frente e pra baixo, marca da trilha moderna
  caixaSimples(3,[0.50,1.70,z],0.66,0.20,0.022,CY,-0.42);
  caixaSimples(3,[0.34,1.56,z*1.04],0.56,0.18,0.024,BR,-0.55);
  tubo(3,[0.82,1.50,z],[0.10,1.86,z*0.72],0.02,BR,6);        // vinco da aba
  caixaSimples(3,[-0.62,1.66,z*0.92],0.52,0.24,0.024,CY,0.22); // tampa lateral traseira
 });
 // ---------- 4 GARFO INVERTIDO LONGO + GUIDAO LARGO + PROTETOR DE MAO ----------
 [0.16,-0.16].forEach(function(z){
  tubo(4,[0.86,2.10,z],[1.18,1.38,z],0.062,BR,14);           // bengala grossa (invertido)
  tubo(4,[1.18,1.38,z],[1.45,0.80,z],0.042,CY,12);           // haste fina embaixo
  cilindro(4,[1.13,1.50,z],[1.20,1.32,z],0.072,0.072,CY,14);  // retentor
  caixaSimples(4,[1.34,1.06,z+(z>0?0.055:-0.055)],0.10,0.62,0.025,CY,-0.47); // protetor da bengala
 });
 tubo(4,[0.93,1.88,-0.19],[0.93,1.88,0.19],0.05,CY,10);       // mesa inferior
 tubo(4,[0.86,2.10,-0.19],[0.86,2.10,0.19],0.05,CY,10);       // mesa superior
 tubo(4,[0.86,2.10,-0.08],[0.80,2.24,-0.08],0.032,BR,8);      // risers
 tubo(4,[0.86,2.10,0.08],[0.80,2.24,0.08],0.032,BR,8);
 tuboCurvo(4,[[0.66,2.26,-0.74],[0.74,2.30,-0.48],[0.80,2.26,-0.18],[0.80,2.25,0],[0.80,2.26,0.18],[0.74,2.30,0.48],[0.66,2.26,0.74]],0.03,BR,10,false); // GUIDAO LARGO
 caixaSimples(4,[0.80,2.26,0],0.13,0.11,0.30,CY,0);           // espuma do guidao
 [0.74,-0.74].forEach(function(z){
  tubo(4,[0.66,2.26,z],[0.52,2.24,z+(z>0?0.16:-0.16)],0.047,ES,10); // manopla
  tubo(4,[0.70,2.22,z*0.86],[0.92,2.14,z*0.97],0.013,BR,6);        // manete
  // PROTETOR DE MAO: haste + concha
  tuboCurvo(4,[[0.74,2.28,z*0.80],[0.94,2.30,z*0.98],[1.00,2.24,z*1.10],[0.86,2.16,z*1.12]],0.018,CY,6,false);
  caixaSimples(4,[0.92,2.25,z*1.06],0.24,0.15,0.026,CY,-0.18);
  tuboCurvo(4,[[0.80,2.20,z*0.28],[1.00,1.92,z*0.55],[1.16,1.40,z*0.80],[1.38,0.92,z*0.92]],0.015,ES,6,false); // cabo
 });
 caixaSimples(4,[0.74,2.18,0],0.16,0.10,0.24,CY,-0.35);       // painel pequeno
 [0.72,-0.72].forEach(function(z){ // espelhos retrovisores com volume
  tubo(4,[0.70,2.28,z*0.72],[0.62,2.52,z],0.018,BR,6);
  esfera(4,[0.60,2.56,z],0.075,0.11,0.16,CY,14,10);
  esfera(4,[0.65,2.56,z],0.035,0.085,0.125,BR,12,8);
 });
 // NUMBER PLATE dianteira inclinada (placa de numero da trilha)
 caixaSimples(4,[1.06,2.00,0],0.05,0.66,0.54,CY,-0.42);
 caixaSimples(4,[1.09,2.01,0],0.03,0.52,0.42,BR,-0.42);
 tubo(4,[0.94,2.24,-0.20],[1.02,2.26,0.20],0.016,BR,6);
 // PARALAMA DIANTEIRO ALTO, longe do pneu, ponta levantada
 paralama(4,EIXO_D,0.98,0.26,Math.PI*0.18,Math.PI*0.78,CY);
 caixaSimples(4,[1.98,1.58,0],0.48,0.03,0.20,BR,-0.22);      // ponta do paralama
 // ---------- 5 FAROL PEQUENO + FEIXE ----------
 cilindro(5,[1.10,1.66,0],[1.24,1.62,0],0.095,0.11,CY,18);    // carcaca pequena
 cilindro(5,[1.24,1.62,0],[1.28,1.61,0],0.10,0.10,AM,18);     // lente
 [0.20,-0.20].forEach(function(z){
  tubo(5,[1.08,1.60,z*0.5],[1.14,1.58,z],0.02,CY,6);
  esfera(5,[1.16,1.58,z],0.04,0.038,0.055,AM,10,8);          // seta pequena
 });
 (function(){const P=partes[5];const seg=18;let ant=null;
  for(let i=0;i<=seg;i++){const t=i/seg*Math.PI*2;
   const p1=[1.29,1.61+Math.cos(t)*0.085,Math.sin(t)*0.085];
   const p2=[2.38,1.24+Math.cos(t)*0.33,Math.sin(t)*0.33];
   if(ant)quad(P,ant[0],p1,p2,ant[1],[1,0,0],[1,0,0],[1,0,0],[1,0,0],4);
   ant=[p1,p2];}})();
 // ---------- 6 ESCAPE ALTO LATERAL ----------
 tuboCurvo(6,[[0.58,1.42,0.14],[0.72,1.16,0.22],[0.58,0.92,0.28],[0.10,0.86,0.30],[-0.38,1.02,0.30],[-0.72,1.34,0.29]],0.055,BR,12,false); // coletor subindo
 cilindro(6,[-0.72,1.36,0.29],[-1.52,1.72,0.29],0.095,0.115,CY,20); // ponteira ALTA
 cilindro(6,[-1.52,1.72,0.29],[-1.59,1.75,0.29],0.078,0.078,ES,18); // boca
 for(let k=0;k<5;k++){const x=-0.88-k*0.11;                   // furos do protetor termico
  cilindro(6,[x,1.44+k*0.045,0.385],[x,1.44+k*0.045,0.405],0.018,0.018,ES,8);}
 tubo(6,[-1.05,1.52,0.27],[-1.02,1.84,0.16],0.022,CY,8);      // suporte no subquadro
 // ---------- 7 BANCO LONGO RETO + RABETA + PARALAMA TRASEIRO LEVANTADO ----------
 (function(){ // banco de trilha: longo, estreito, reto e subindo ate a rabeta
  const P=partes[7];
  const perfil=[[-1.42,1.94,0.02,0.035],[-1.28,1.93,0.055,0.10],[-1.00,1.90,0.07,0.13],[-0.64,1.87,0.075,0.14],[-0.28,1.84,0.07,0.13],[0.06,1.82,0.055,0.11],[0.30,1.80,0.03,0.07],[0.42,1.77,0.012,0.03]];
  const seg=18;let ant=null,antN=null;
  perfil.forEach(function(sec){
   const anel=[],normais=[];
   for(let j=0;j<=seg;j++){const t=j/seg*Math.PI*2;
    let y=Math.sin(t)*sec[2];if(y<0)y*=0.30;
    anel.push([sec[0],sec[1]+y,Math.cos(t)*sec[3]]);
    normais.push(norm([0,Math.sin(t)/Math.max(sec[2],0.03),Math.cos(t)/Math.max(sec[3],0.03)]));}
   if(ant){for(let j=0;j<seg;j++)quad(P,ant[j],anel[j],anel[j+1],ant[j+1],antN[j],normais[j],normais[j+1],antN[j+1],CY);
    for(let j=0;j<seg;j+=2)linha(P,anel[j],anel[j+1]);}
   ant=anel;antN=normais;});
  for(let k=0;k<9;k++){const x=-1.24+k*0.17;                 // frisos do banco
   linha(P,[x,1.975-k*0.009,-0.09],[x,1.975-k*0.009,0.09]);}
 })();
 // rabeta fina levantada + lanterna pequena
 caixaSimples(7,[-1.58,1.90,0],0.52,0.035,0.20,CY,0.20);
 caixaSimples(7,[-1.50,1.82,0],0.44,0.03,0.16,BR,0.34);
 esfera(7,[-1.80,1.97,0],0.035,0.045,0.07,AM,10,8);
 // paralama traseiro acompanhando a roda, terminando alto
 paralama(7,EIXO_T,0.84,0.28,Math.PI*0.52,Math.PI*1.06,CY);
 [0.36,-0.36].forEach(function(z){                            // pedaleiras largas dentadas
  tubo(7,[-0.08,0.84,z*0.55],[-0.06,0.76,z],0.03,CY,8);
  caixaSimples(7,[-0.06,0.75,z+(z>0?0.08:-0.08)],0.34,0.04,0.16,BR,0);
  for(let k=0;k<6;k++)caixaSimples(7,[-0.20+k*0.056,0.785,z+(z>0?0.08:-0.08)],0.03,0.035,0.15,CY,0);
 });
 tubo(7,[0.14,0.80,0.30],[0.36,0.72,0.44],0.02,BR,6);         // pedal de freio
 tubo(7,[0.08,0.84,-0.30],[0.30,0.92,-0.46],0.02,BR,6);       // pedal de cambio
 return partes;
}
const ANCORAS_MOTO3D=[[1.45,0.12,0,'RODAS CRAVUDAS'],[-0.62,1.30,0.2,'MONOAMORTECEDOR + MOLA'],[0.02,0.62,0,'MOTOR ALTO'],[0.30,2.14,0,'TANQUE ESTREITO'],[0.80,2.44,0,'GUIDÃO LARGO'],[1.20,1.80,0,'FAROL PEQUENO'],[-1.20,1.86,0.3,'ESCAPE ALTO'],[-0.80,2.10,0,'BANCO LONGO']];
let holo3d=null;
function prepararHolo3D(){
 if(holo3d)return holo3d.ok;
 const cv=document.getElementById('holo3d');
 if(!cv){holo3d={ok:false};return false}
 let gl=null;
 try{gl=cv.getContext('webgl',{alpha:true,antialias:true})||cv.getContext('experimental-webgl',{alpha:true})}catch(e){}
 if(!gl){holo3d={ok:false};return false}
 const vs='attribute vec3 p;attribute vec3 n;attribute float c;uniform mat4 mvp;uniform mat4 modelo;varying vec3 vn;varying vec3 vp;varying float vc;void main(){vec4 mundo=modelo*vec4(p,1.0);vp=mundo.xyz;vn=normalize(mat3(modelo)*n);vc=c;gl_Position=mvp*vec4(p,1.0);}';
 const fs='precision mediump float;varying vec3 vn;varying vec3 vp;varying float vc;uniform vec3 corBase;uniform float alfa;uniform float tempo;void main(){vec3 N=normalize(vn);if(!gl_FrontFacing)N=-N;vec3 V=normalize(vec3(0.0,0.18,1.0));float fres=pow(1.0-abs(dot(N,V)),2.2);vec3 luz=normalize(vec3(-0.45,0.85,0.65));vec3 luz2=normalize(vec3(0.65,0.25,0.45));float dif=max(dot(N,luz),0.0);float dif2=max(dot(N,luz2),0.0)*0.35;float ao=0.72+0.28*clamp(N.y*0.5+0.5,0.0,1.0);float scan=0.985+0.015*sin(vp.y*120.0-tempo*4.0);vec3 cor=corBase;float a=alfa;float metal=0.55;if(vc>3.5){cor=vec3(1.0,0.72,0.25);a=alfa*0.20;metal=0.1;}else if(vc>2.5){cor=vec3(0.015,0.07,0.13);metal=0.25;}else if(vc>1.5){cor=vec3(1.0,0.55,0.10);metal=0.35;}else if(vc>0.5){cor=mix(corBase,vec3(0.88,0.97,1.0),0.62);metal=0.9;}vec3 Hv=normalize(luz+V);float spec=pow(max(dot(N,Hv),0.0),72.0)*(0.45+metal);float spec2=pow(max(dot(N,normalize(luz2+V)),0.0),28.0)*0.25;vec3 final=cor*(0.30+0.88*dif+dif2)*ao*scan+corBase*(fres*0.95+0.10)+vec3(0.90,0.97,1.0)*(spec+spec2+fres*0.22);gl_FragColor=vec4(final,min(a*(0.94+0.10*fres),1.0));}';
 function compila(tipo,src){const s=gl.createShader(tipo);gl.shaderSource(s,src);gl.compileShader(s);return gl.getShaderParameter(s,gl.COMPILE_STATUS)?s:null}
 const sv=compila(gl.VERTEX_SHADER,vs),sf=compila(gl.FRAGMENT_SHADER,fs);
 if(!sv||!sf){holo3d={ok:false};return false}
 const prog=gl.createProgram();gl.attachShader(prog,sv);gl.attachShader(prog,sf);gl.linkProgram(prog);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){holo3d={ok:false};return false}
 const geo=gerarMoto3D();
 const buffers=geo.map(function(P){
  function buf(dados,tipo){const b=gl.createBuffer();gl.bindBuffer(tipo,b);gl.bufferData(tipo,dados,gl.STATIC_DRAW);return b}
  return {pos:buf(new Float32Array(P.pos),gl.ARRAY_BUFFER),nor:buf(new Float32Array(P.nor),gl.ARRAY_BUFFER),
   cor:buf(new Float32Array(P.cor),gl.ARRAY_BUFFER),idx:buf(new Uint32Array(P.idx),gl.ELEMENT_ARRAY_BUFFER),
   nIdx:P.idx.length,linhas:buf(new Float32Array(P.linhas),gl.ARRAY_BUFFER),nLinhas:P.linhas.length/3};
 });
 const ext=gl.getExtension('OES_element_index_uint');
 holo3d={ok:true,cv:cv,gl:gl,prog:prog,buffers:buffers,
  loc:{p:gl.getAttribLocation(prog,'p'),n:gl.getAttribLocation(prog,'n'),c:gl.getAttribLocation(prog,'c'),
   mvp:gl.getUniformLocation(prog,'mvp'),modelo:gl.getUniformLocation(prog,'modelo'),
   corBase:gl.getUniformLocation(prog,'corBase'),alfa:gl.getUniformLocation(prog,'alfa'),tempo:gl.getUniformLocation(prog,'tempo')}};
 return true;
}
function matrizPerspectiva(fov,aspecto,perto,longe){
 const f=1/Math.tan(fov/2),nf=1/(perto-longe);
 return [f/aspecto,0,0,0, 0,f,0,0, 0,0,(longe+perto)*nf,-1, 0,0,2*longe*perto*nf,0];
}
function multiplicaMatriz(a,b){
 const r=new Array(16);
 for(let c=0;c<4;c++)for(let l=0;l<4;l++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+l]*b[c*4+k];r[c*4+l]=s}
 return r;
}
function desenharMoto3D(agora){
 if(!holoMontagem||!/moto|motocicleta|motinha/.test(normCena(holoMontagem.nome)))return false;
 if(!prepararHolo3D())return false;
 const cv=holo3d.cv,gl=holo3d.gl;
 const dpr=Math.min(2,window.devicePixelRatio||1);
 const W=window.innerWidth,H=window.innerHeight;
 if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
 cv.style.display='block';
 gl.viewport(0,0,cv.width,cv.height);
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 gl.useProgram(holo3d.prog);
 const t=(agora-holoMontagem.inicio)/1000;
 const total=holoMontagem.pecas.length;
 const p=Math.max(0,Math.min(1,(agora-holoMontagem.inicio)/(total*380)));
 const giro=-0.33+Math.sin(t*0.35)*0.14+(p<1?(1-p)*0.22:0);
 const cg=Math.cos(giro),sg=Math.sin(giro);
 const inclinacao=0.10+Math.sin(t*0.5)*0.02;
 const ci=Math.cos(inclinacao),si=Math.sin(inclinacao);
 // camera: moto grande no palco, acima da telinha
 const escala=W<560?0.86:1.0;
 const vista=[escala,0,0,0, 0,escala,0,0, 0,0,1,0, 0,-0.92,-5.6,1];
 const rotY=[cg,0,-sg,0, 0,1,0,0, sg,0,cg,0, 0,0,0,1];
 const rotX=[1,0,0,0, 0,ci,si,0, 0,-si,ci,0, 0,0,0,1];
 const base=multiplicaMatriz(vista,multiplicaMatriz(rotX,rotY));
 const proj=matrizPerspectiva(0.72,W/H,0.1,30);
 const loc=holo3d.loc;
 gl.uniform1f(loc.tempo,t);
 const rotulos=document.getElementById('rotulos3d');
 for(let i=0;i<total;i++){
  const q=Math.max(0,Math.min(1,p*total-i));
  if(q<=0)continue;
  const suave=q*q*(3-2*q);
  const entra=1-suave;
  const dx=entra*(i%2?1.6:-1.6),dy=entra*1.5,dz=entra*-0.8;
  const s=0.55+0.45*suave;
  const modelo=[s,0,0,0, 0,s,0,0, 0,0,s,0, dx,dy-0.98,dz,1];
  const mundo=multiplicaMatriz(base,modelo);
  gl.uniformMatrix4fv(loc.modelo,false,new Float32Array(mundo));
  gl.uniformMatrix4fv(loc.mvp,false,new Float32Array(multiplicaMatriz(proj,mundo)));
  const entrando=q<1;
  gl.uniform3f(loc.corBase,entrando?0.25:0.10,entrando?0.95:0.72,entrando?0.62:1.0);
  const B=holo3d.buffers[i];
  gl.bindBuffer(gl.ARRAY_BUFFER,B.pos);gl.enableVertexAttribArray(loc.p);gl.vertexAttribPointer(loc.p,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,B.nor);gl.enableVertexAttribArray(loc.n);gl.vertexAttribPointer(loc.n,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,B.cor);gl.enableVertexAttribArray(loc.c);gl.vertexAttribPointer(loc.c,1,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,B.idx);
  gl.depthMask(false);
  gl.uniform1f(loc.alfa,0.30*suave);
  gl.drawElements(gl.TRIANGLES,B.nIdx,gl.UNSIGNED_INT,0);
  gl.depthMask(true);
  gl.uniform1f(loc.alfa,0.60*suave);
  gl.bindBuffer(gl.ARRAY_BUFFER,B.linhas);gl.vertexAttribPointer(loc.p,3,gl.FLOAT,false,0,0);
  gl.disableVertexAttribArray(loc.n);gl.vertexAttrib3f(loc.n,0,0,1);
  gl.disableVertexAttribArray(loc.c);gl.vertexAttrib1f(loc.c,1);
  gl.drawArrays(gl.LINES,0,B.nLinhas);
 }
 // rotulos projetados das pecas ja montadas
 if(rotulos){
  if(rotulos.children.length!==total){rotulos.innerHTML='';for(let i=0;i<total;i++){const d=document.createElement('div');d.className='rotulo3d';d.textContent=ANCORAS_MOTO3D[i][3];rotulos.appendChild(d)}}
  const mvp=multiplicaMatriz(proj,base);
  for(let i=0;i<total;i++){
   const el=rotulos.children[i];const q=Math.max(0,Math.min(1,p*total-i));
   if(q<0.55){el.style.opacity='0';continue}
   const a=ANCORAS_MOTO3D[i];
   const v=[a[0],a[1]-0.98,a[2],1];const r=[0,0,0,0];
   for(let l=0;l<4;l++){let s=0;for(let k=0;k<4;k++)s+=mvp[k*4+l]*v[k];r[l]=s}
   const x=(r[0]/r[3]*0.5+0.5)*W,y=(-r[1]/r[3]*0.5+0.5)*H;
   el.style.opacity=String(Math.min(1,(q-0.55)*2.4));
   el.style.transform='translate(-50%,-50%) translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)';
   el.classList.toggle('entrando',q<1);
  }
 }
 return true;
}
function esconderMoto3D(){
 const cv=document.getElementById('holo3d');if(cv)cv.style.display='none';
 const r=document.getElementById('rotulos3d');if(r)r.innerHTML='';
}


// ===== v158: objeto 3D REAL tocavel (WebGL procedural, sem foto/papel) =====
// Ordem do Senhor Chefe (28/12/2026 noite): a foto empilhada ainda parecia
// papel ao girar. Agora cada objeto e um modelo 3D procedural com volume de
// verdade — frente, lado e tras em qualquer angulo 360 — montado peca por
// peca, desmontavel no toque (botao, toque duplo e toque na peca), com o
// fundo do laboratorio parado. Leve: sem biblioteca, poucos milhares de
// triangulos por objeto, buffers em cache por objeto. Se o WebGL falhar,
// cai na foto antiga (fallback), nunca em tela vazia.
function chaveModelo3D(nome){
 const n=normCena(nome||'');
 if(veiculoDoPedido(n)||/\\b(moto|motocicleta|motinha|motoca)\\b/.test(n))return 'moto';
 if(/\\b(relogio|smartwatch|que horas)\\b/.test(n))return 'relogio';
 if(/\\b(alarme|despertador)\\b/.test(n))return 'alarme';
 if(/\\b(bicicleta|bike|magrela)\\b/.test(n))return 'bicicleta';
 if(/\\b(carro|automovel|veiculo)\\b/.test(n))return 'carro';
 if(/\\b(cidade|maquete|predios|bairro)\\b/.test(n))return 'cidade';
 if(/\\b(mapa|rota|gps)\\b/.test(n))return 'mapa';
 if(/\\b(casa|predio|apartamento|sofa|cama|cadeira|mesa|ventilador|ar-condicionado|ar condicionado)\\b/.test(n)){
  if(/\\b(sofa)\\b/.test(n))return 'sofa';
  if(/\\b(cama)\\b/.test(n))return 'cama';
  if(/\\b(cadeira|poltrona)\\b/.test(n))return 'cadeira';
  if(/\\b(mesa|escrivaninha)\\b/.test(n))return 'mesa';
  if(/\\b(ventilador)\\b/.test(n))return 'ventilador';
  if(/\\b(ar-condicionado|ar condicionado)\\b/.test(n))return 'arcondicionado';
  return 'casa';
 }
 if(/\\b(celular|smartphone|telefone)\\b/.test(n))return 'celular';
 if(/\\b(computador|notebook|pc)\\b/.test(n))return 'computador';
 if(/\\b(geladeira|freezer)\\b/.test(n))return 'geladeira';
 if(/\\b(tv|televisao|televisor)\\b/.test(n))return 'tv';
 if(/\\b(fogao|cooktop)\\b/.test(n))return 'fogao';
 if(/\\b(maquina de lavar|lavadora|maquina de roupas)\\b/.test(n))return 'maquinalavar';
 if(/\\b(aviao|aeronave|drone)\\b/.test(n))return 'aviao';
 if(/\\b(foguete|nave|espaconave)\\b/.test(n))return 'foguete';
 if(/\\b(barco|navio|lancha)\\b/.test(n))return 'barco';
 if(/\\b(camera de seguranca|cameras?|webcam|foto)\\b/.test(n))return 'camera';
 if(/\\b(roteador|modem|wi-?fi)\\b/.test(n))return 'roteador';
 if(/\\b(tomada|interruptor|plug)\\b/.test(n))return 'tomada';
 if(/\\b(lojas?|vitrine|produto|shopee|mercado livre|magalu|kiwify|meliuz|vendas?|oferta|cupom)\\b/.test(n))return 'loja';
 if(/\\b(capacete)\\b/.test(n))return 'capacete';
 if(/\\b(robo|armadura|jarves|status|memoria|voz|generico)\\b/.test(n))return 'robo';
 return 'generico';
}
// Construtor de geometria compartilhado (mesmas primitivas da moto v108).
function criarConstrutor3D(nPartes){
 const partes=[];for(let i=0;i<nPartes;i++)partes.push({pos:[],nor:[],cor:[],idx:[],linhas:[]});
 function sub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]}
 function soma(a,b){return [a[0]+b[0],a[1]+b[1],a[2]+b[2]]}
 function esc(a,s){return [a[0]*s,a[1]*s,a[2]*s]}
 function cruz(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
 function norm(a){const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}
 function base(dir){const d=norm(dir);const ref=Math.abs(d[1])>0.9?[1,0,0]:[0,1,0];const u=norm(cruz(ref,d));const v=cruz(d,u);return [u,v,d]}
 function vert(P,p,n,c){P.pos.push(p[0],p[1],p[2]);P.nor.push(n[0],n[1],n[2]);P.cor.push(c);return P.pos.length/3-1}
 function quad(P,a,b,c,d,na,nb,nc,nd,cor){const i0=vert(P,a,na,cor),i1=vert(P,b,nb,cor),i2=vert(P,c,nc,cor),i3=vert(P,d,nd,cor);P.idx.push(i0,i1,i2,i0,i2,i3)}
 function linha(P,a,b){P.linhas.push(a[0],a[1],a[2],b[0],b[1],b[2])}
 function tubo(pi,a,b,r,cor,seg){
  const P=partes[pi];seg=seg||10;const bs=base(sub(b,a)),u=bs[0],v=bs[1];
  let ant=null,antN=null;
  for(let i=0;i<=seg;i++){const t=i/seg*Math.PI*2;const n=soma(esc(u,Math.cos(t)),esc(v,Math.sin(t)));
   const pa=soma(a,esc(n,r)),pb=soma(b,esc(n,r));
   if(ant){quad(P,ant[0],pa,pb,ant[1],antN,n,n,antN,cor);if(i%2===0)linha(P,pa,pb);}
   ant=[pa,pb];antN=n;}
  linha(P,a,b);
 }
 function tuboCurvo(pi,pts,r,cor,seg,fechar){
  const P=partes[pi];seg=seg||8;
  function catmull(p0,p1,p2,p3,t){const t2=t*t,t3=t2*t;return [0,1,2].map(function(k){return 0.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3)})}
  const caminho=[];const n=pts.length;const total=fechar?n:n-1;
  for(let s=0;s<total;s++){
   const p1=pts[s%n],p2=pts[(s+1)%n];
   const p0=fechar?pts[(s-1+n)%n]:pts[Math.max(0,s-1)];
   const p3=fechar?pts[(s+2)%n]:pts[Math.min(n-1,s+2)];
   for(let i=0;i<7;i++)caminho.push(catmull(p0,p1,p2,p3,i/7));
  }
  if(!fechar)caminho.push(pts[n-1]);
  const m=caminho.length;let ant=null,antN=null;
  for(let i=0;i<(fechar?m+1:m);i++){
   const c=caminho[i%m];
   const prox=caminho[(i+1)%m],antes=caminho[(i-1+m)%m];
   const dir=fechar||i<m-1?sub(prox,c):sub(c,antes);
   const bs=base(dir),u=bs[0],v=bs[1];
   const anel=[],normais=[];
   for(let j=0;j<=seg;j++){const t=j/seg*Math.PI*2;const nn=soma(esc(u,Math.cos(t)),esc(v,Math.sin(t)));anel.push(soma(c,esc(nn,r)));normais.push(nn)}
   if(ant){for(let j=0;j<seg;j++)quad(P,ant[j],anel[j],anel[j+1],ant[j+1],antN[j],normais[j],normais[j+1],antN[j+1],cor);
    if(i%3===0)for(let j=0;j<seg;j+=2)linha(P,anel[j],anel[j+1]);}
   ant=anel;antN=normais;
  }
 }
 // toro com eixo livre: eixo 'z' = anel de frente (relogio), 'x'/'y' giram o anel
 function toro(pi,c,R,r,cor,eixo,segA,segB){
  const P=partes[pi];segA=segA||36;segB=segB||12;let ant=null,antN=null;
  function gira(p){if(eixo==='x')return [p[2],p[1],p[0]];if(eixo==='y')return [p[0],p[2],p[1]];return p}
  for(let i=0;i<=segA;i++){const a=i/segA*Math.PI*2;const centro=[Math.cos(a)*R,Math.sin(a)*R,0];
   const anel=[],normais=[];
   for(let j=0;j<=segB;j++){const b=j/segB*Math.PI*2;
    const n=[Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b)];
    anel.push(soma(c,gira(soma(centro,esc(n,r)))));normais.push(gira(n));}
   if(ant){for(let j=0;j<segB;j++)quad(P,ant[j],anel[j],anel[j+1],ant[j+1],antN[j],normais[j],normais[j+1],antN[j+1],cor);
    if(i%3===0)for(let j=0;j<segB;j+=2)linha(P,anel[j],anel[j+1]);}
   ant=anel;antN=normais;}
 }
 function esfera(pi,c,rx,ry,rz,cor,segA,segB){
  const P=partes[pi];segA=segA||20;segB=segB||14;let ant=null,antN=null;
  for(let i=0;i<=segA;i++){const a=i/segA*Math.PI;const anel=[],normais=[];
   for(let j=0;j<=segB;j++){const b=j/segB*Math.PI*2;
    const p=[c[0]+Math.sin(a)*Math.cos(b)*rx,c[1]+Math.cos(a)*ry,c[2]+Math.sin(a)*Math.sin(b)*rz];
    const n=norm([Math.sin(a)*Math.cos(b)/rx,Math.cos(a)/ry,Math.sin(a)*Math.sin(b)/rz]);
    anel.push(p);normais.push(n);}
   if(ant){for(let j=0;j<segB;j++)quad(P,ant[j],anel[j],anel[j+1],ant[j+1],antN[j],normais[j],normais[j+1],antN[j+1],cor);
    if(i%2===0)for(let j=0;j<segB;j+=3)linha(P,anel[j],anel[j+1]);}
   ant=anel;antN=normais;}
 }
 function caixa(pi,c,ex,ey,ez,cor){
  const P=partes[pi];const cantos=[];
  for(let i=0;i<8;i++){const sx=i&1?1:-1,sy=i&2?1:-1,sz=i&4?1:-1;
   cantos.push(soma(c,soma(esc(ex,sx),soma(esc(ey,sy),esc(ez,sz)))));}
  const faces=[[0,1,3,2,[0,0,-1]],[5,4,6,7,[0,0,1]],[4,0,2,6,[-1,0,0]],[1,5,7,3,[1,0,0]],[2,3,7,6,[0,1,0]],[4,5,1,0,[0,-1,0]]];
  const eixos=[ex,ey,ez];
  faces.forEach(function(f){
   let n=[0,0,0];for(let k=0;k<3;k++)n=soma(n,esc(norm(eixos[k]),f[4][k]));n=norm(n);
   quad(P,cantos[f[0]],cantos[f[1]],cantos[f[2]],cantos[f[3]],n,n,n,n,cor);
   linha(P,cantos[f[0]],cantos[f[1]]);linha(P,cantos[f[1]],cantos[f[2]]);linha(P,cantos[f[2]],cantos[f[3]]);linha(P,cantos[f[3]],cantos[f[0]]);
  });
 }
 function caixaSimples(pi,c,sx,sy,sz,cor,giroZ){
  const g=giroZ||0,co=Math.cos(g),si=Math.sin(g);
  caixa(pi,c,[co*sx/2,si*sx/2,0],[-si*sy/2,co*sy/2,0],[0,0,sz/2],cor);
 }
 // caixa girada em qualquer eixo (asa, telhado, encosto...)
 function caixaGirada(pi,c,sx,sy,sz,cor,rx,ry,rz){
  function rot(v){
   let x=v[0],y=v[1],z=v[2];
   let co=Math.cos(rx||0),si=Math.sin(rx||0);let y2=y*co-z*si,z2=y*si+z*co;y=y2;z=z2;
   co=Math.cos(ry||0);si=Math.sin(ry||0);let x2=x*co+z*si;z2=-x*si+z*co;x=x2;z=z2;
   co=Math.cos(rz||0);si=Math.sin(rz||0);x2=x*co-y*si;y2=x*si+y*co;x=x2;y=y2;
   return [x,y,z];
  }
  caixa(pi,c,rot([sx/2,0,0]),rot([0,sy/2,0]),rot([0,0,sz/2]),cor);
 }
 function cilindro(pi,a,b,r1,r2,cor,seg){
  const P=partes[pi];seg=seg||18;const bs=base(sub(b,a)),u=bs[0],v=bs[1],d=bs[2];
  let ant=null,antN=null;
  for(let i=0;i<=seg;i++){const t=i/seg*Math.PI*2;const n=soma(esc(u,Math.cos(t)),esc(v,Math.sin(t)));
   const pa=soma(a,esc(n,r1)),pb=soma(b,esc(n,r2));
   if(ant){quad(P,ant[0],pa,pb,ant[1],antN,n,n,antN,cor);if(i%2===0)linha(P,pa,pb);}
   ant=[pa,pb];antN=n;}
  [[a,r1,esc(d,-1)],[b,r2,d]].forEach(function(tampa){
   const centro=tampa[0],r=tampa[1],n=tampa[2];let antP=null;
   for(let i=0;i<=seg;i++){const t=i/seg*Math.PI*2;const nn=soma(esc(u,Math.cos(t)),esc(v,Math.sin(t)));
    const p=soma(centro,esc(nn,r));
    if(antP){const i0=vert(P,centro,n,cor),i1=vert(P,antP,n,cor),i2=vert(P,p,n,cor);P.idx.push(i0,i1,i2);linha(P,centro,p);}
    antP=p;}
  });
 }
 // arco de sinal (wifi) no plano XY
 function arco(pi,c,R,a1,a2,r,cor){
  const pts=[];for(let i=0;i<=10;i++){const a=a1+(a2-a1)*i/10;pts.push([c[0]+Math.cos(a)*R,c[1]+Math.sin(a)*R,c[2]])}
  tuboCurvo(pi,pts,r,cor,6,false);
 }
 return {partes:partes,tubo:tubo,tuboCurvo:tuboCurvo,toro:toro,esfera:esfera,caixa:caixa,caixaSimples:caixaSimples,caixaGirada:caixaGirada,cilindro:cilindro,arco:arco,linha:linha,soma:soma,esc:esc,sub:sub};
}
const CY3=0,BR3=1,AM3=2,ES3=3; // ciano, brilhante, ambar, escuro
function gerarModelo3D(chave){
 if(chave==='moto')return {partes:gerarMoto3D(),escala:0.295,centroY:1.19,giroBase:-0.34};
 const G=criarConstrutor3D(10);
 const T=G.tubo,TC=G.tuboCurvo,TO=G.toro,E=G.esfera,B=G.caixaSimples,BG=G.caixaGirada,C=G.cilindro,AR=G.arco;
 let n=6,escala=0.95,centroY=1.0,giroBase=-0.32;
 if(chave==='relogio'||chave==='alarme'){
  n=6;escala=0.92;
  const agora=new Date(),hh=agora.getHours()%12,mm=agora.getMinutes(),ss=agora.getSeconds();
  // 0 caixa + pulseira (volume de verdade: aro, fundo, coroa, pulseira curva)
  C(0,[0,1.05,-0.17],[0,1.05,0.17],0.92,0.92,CY3,44);
  TO(0,[0,1.05,0.17],0.92,0.075,BR3,'z',44,12);
  TO(0,[0,1.05,-0.17],0.88,0.06,CY3,'z',40,10);
  C(0,[0.92,1.05,0],[1.10,1.05,0],0.13,0.13,BR3,16); // coroa
  for(let k=0;k<8;k++){const a=k/8*Math.PI*2;T(0,[1.10,1.05+Math.cos(a)*0.13,Math.sin(a)*0.13],[1.16,1.05+Math.cos(a)*0.13,Math.sin(a)*0.13],0.018,BR3,5)}
  C(0,[0.86,1.52,0],[1.02,1.62,0],0.07,0.07,CY3,12);
  C(0,[0.86,0.58,0],[1.02,0.48,0],0.07,0.07,CY3,12);
  [-1,1].forEach(function(s){ // pulseira curvando pra tras (frente/lado/tras)
   for(let k=0;k<4;k++){const t=k/3;const y=1.05+s*(0.88+t*0.64);const z=-0.04-Math.sin(t*Math.PI*0.62)*0.38;
    BG(0,[0,y,z],0.98-t*0.12,0.30,0.09,k%2?CY3:BR3,s*t*0.70,0,0);}
   T(0,[-0.42,1.05+s*0.86,0],[0.42,1.05+s*0.86,0],0.045,BR3,8);
  });
  if(chave==='alarme'){
   E(0,[-0.72,1.98,0],0.30,0.24,0.30,AM3,18,12);E(0,[0.72,1.98,0],0.30,0.24,0.30,AM3,18,12);
   T(0,[-0.55,1.72,0],[-0.72,1.92,0],0.04,CY3,8);T(0,[0.55,1.72,0],[0.72,1.92,0],0.04,CY3,8);
   T(0,[0,1.95,0],[0.16,2.14,0],0.03,BR3,6);E(0,[0.18,2.16,0],0.07,0.07,0.07,BR3,10,8);
   T(0,[-0.55,0.28,0],[-0.78,-0.12,0.18],0.05,CY3,8);T(0,[0.55,0.28,0],[0.78,-0.12,0.18],0.05,CY3,8);
  }
  // 1 mostrador
  E(1,[0,1.05,0.02],0.80,0.80,0.18,ES3,32,20);
  TO(1,[0,1.05,0.20],0.66,0.022,BR3,'z',40,8);
  TO(1,[0,1.05,0.20],0.34,0.016,CY3,'z',32,8);
  // 2 numeros/tracos das horas
  for(let k=0;k<12;k++){const a=k/12*Math.PI*2;const grande=k%3===0;
   BG(2,[Math.sin(a)*0.70,1.05+Math.cos(a)*0.70,0.22],grande?0.10:0.05,grande?0.17:0.10,0.035,grande?AM3:BR3,0,0,-a);}
  for(let k=0;k<60;k+=5){const a=k/60*Math.PI*2;T(2,[Math.sin(a)*0.76,1.05+Math.cos(a)*0.76,0.21],[Math.sin(a)*0.80,1.05+Math.cos(a)*0.80,0.21],0.012,CY3,4)}
  // 3 ponteiros na hora de verdade
  function ponteiro(ang,comp,larg,cor,z){
   BG(3,[Math.sin(ang)*comp/2,1.05+Math.cos(ang)*comp/2,z],larg,comp,0.035,cor,0,0,-ang);
   BG(3,[-Math.sin(ang)*0.14,1.05-Math.cos(ang)*0.14,z],larg*0.8,0.28,0.03,cor,0,0,-ang);
  }
  ponteiro((hh+mm/60)/12*Math.PI*2,0.46,0.11,BR3,0.24);
  ponteiro((mm+ss/60)/60*Math.PI*2,0.68,0.075,BR3,0.26);
  ponteiro(ss/60*Math.PI*2,0.74,0.03,AM3,0.28);
  C(3,[0,1.05,0.22],[0,1.05,0.32],0.075,0.075,AM3,16);
  // 4 vidro fino na frente (nao tampa os ponteiros)
  TO(4,[0,1.05,0.35],0.78,0.028,BR3,'z',44,8);
  TC(4,[[-0.52,1.58,0.37],[-0.20,1.78,0.40],[0.28,1.72,0.38]],0.022,BR3,6,false);
  // 5 acabamento: fundo gravado, parafusos, fecho
  TO(5,[0,1.05,-0.24],0.55,0.03,BR3,'z',36,8);
  TO(5,[0,1.05,-0.24],0.30,0.025,CY3,'z',28,8);
  for(let k=0;k<6;k++){const a=k/6*Math.PI*2;C(5,[Math.sin(a)*0.74,1.05+Math.cos(a)*0.74,-0.20],[Math.sin(a)*0.74,1.05+Math.cos(a)*0.74,-0.27],0.045,0.045,BR3,10)}
  B(5,[0,-0.52,-0.52],0.62,0.16,0.10,BR3,0);
 }else if(chave==='bicicleta'){
  n=7;escala=0.82;centroY=0.95;
  function rodaB(c){TO(0,c,0.62,0.055,CY3,'z',40,10);TO(0,c,0.55,0.025,BR3,'z',36,8);
   C(0,[c[0],c[1],-0.09],[c[0],c[1],0.09],0.06,0.06,BR3,12);
   for(let k=0;k<14;k++){const a=k/14*Math.PI*2;T(0,[c[0],c[1],k%2?0.05:-0.05],[c[0]+Math.cos(a)*0.55,c[1]+Math.sin(a)*0.55,0],0.011,BR3,5)}}
  rodaB([-1.05,0.68,0]);rodaB([1.05,0.68,0]);
  T(1,[-1.05,0.68,0],[-0.28,1.62,0],0.045,CY3,10);T(1,[-0.28,1.62,0],[0.72,1.52,0],0.045,CY3,10);
  T(1,[0.72,1.52,0],[-0.05,0.66,0],0.05,CY3,10);T(1,[-0.28,1.62,0],[-0.05,0.66,0],0.045,CY3,10);
  T(1,[-1.05,0.68,0],[-0.05,0.66,0],0.04,CY3,10);
  [0.09,-0.09].forEach(function(z){T(2,[0.72,1.52,z],[1.05,0.68,z],0.035,CY3,8)});
  T(2,[0.72,1.52,0],[0.62,1.86,0],0.04,BR3,8);
  TC(2,[[0.48,1.88,-0.52],[0.60,1.94,-0.26],[0.62,1.90,0],[0.60,1.94,0.26],[0.48,1.88,0.52]],0.035,BR3,8,false);
  T(2,[0.48,1.88,-0.52],[0.40,1.86,-0.68],0.05,ES3,8);T(2,[0.48,1.88,0.52],[0.40,1.86,0.68],0.05,ES3,8);
  T(3,[-0.28,1.62,0],[-0.34,1.84,0],0.04,BR3,8);
  E(3,[-0.38,1.90,0],0.34,0.09,0.20,CY3,18,12);
  C(4,[-0.05,0.66,-0.16],[-0.05,0.66,0.16],0.17,0.17,BR3,24);
  T(4,[-0.05,0.66,0.18],[0.22,0.42,0.30],0.035,BR3,8);B(4,[0.28,0.40,0.38],0.30,0.05,0.16,CY3,0);
  T(4,[-0.05,0.66,-0.18],[-0.32,0.90,-0.30],0.035,BR3,8);B(4,[-0.38,0.92,-0.38],0.30,0.05,0.16,CY3,0);
  TC(5,[[-0.05,0.83,0.10],[-0.55,0.88,0.10],[-1.05,0.80,0.10],[-1.17,0.68,0.10],[-1.05,0.56,0.10],[-0.55,0.50,0.10],[-0.05,0.49,0.10],[0.08,0.66,0.10]],0.025,BR3,6,true);
  C(5,[-1.05,0.68,0.08],[-1.05,0.68,0.13],0.13,0.13,BR3,20);
  B(6,[0.92,1.30,0],0.42,0.34,0.52,CY3,0); // cesto
  for(let k=0;k<4;k++)T(6,[0.74+k*0.12,1.13,0.27],[0.74+k*0.12,1.47,0.27],0.014,BR3,5);
  E(6,[0.86,1.62,0],0.09,0.09,0.09,AM3,12,10);
  T(6,[-0.30,0.66,0.12],[-0.62,0.06,0.34],0.03,CY3,8);
 }else if(chave==='carro'){
  n=8;escala=0.80;centroY=0.85;
  [[-1.05,0.62],[1.05,0.62]].forEach(function(xz){[0.58,-0.58].forEach(function(z){
   TO(0,[xz[0],0.48,z],0.36,0.13,CY3,'z',32,12);C(0,[xz[0],0.48,z-0.08],[xz[0],0.48,z+0.08],0.20,0.20,BR3,20);
   for(let k=0;k<5;k++){const a=k/5*Math.PI*2;T(0,[xz[0],0.48,z+(z>0?0.09:-0.09)],[xz[0]+Math.cos(a)*0.18,0.48+Math.sin(a)*0.18,z+(z>0?0.09:-0.09)],0.028,BR3,6)}})});
  B(1,[0,0.62,0],2.90,0.22,1.18,CY3,0);
  B(2,[1.18,0.92,0],0.62,0.42,0.86,CY3,0);B(2,[1.52,0.88,0],0.08,0.36,0.80,ES3,0);
  for(let k=0;k<5;k++)T(2,[1.57,0.72+k*0.08,-0.34],[1.57,0.72+k*0.08,0.34],0.016,BR3,5);
  B(3,[0,0.98,0],3.05,0.52,1.28,CY3,0);
  BG(3,[1.28,1.16,0],0.72,0.30,1.22,CY3,0,0,-0.16);
  BG(3,[-1.30,1.14,0],0.66,0.34,1.22,CY3,0,0,0.14);
  [0.65,-0.65].forEach(function(z){
   B(4,[-0.15,1.02,z],1.05,0.62,0.05,BR3,0);B(4,[0.72,1.02,z],0.62,0.62,0.05,BR3,0);
   T(4,[0.18,1.16,z+(z>0?0.05:-0.05)],[0.44,1.16,z+(z>0?0.05:-0.05)],0.025,AM3,6);
   T(4,[-0.48,1.16,z+(z>0?0.05:-0.05)],[-0.22,1.16,z+(z>0?0.05:-0.05)],0.025,AM3,6);
  });
  [0.42,-0.42].forEach(function(z){
   C(5,[1.50,1.02,z],[1.62,1.02,z],0.13,0.15,AM3,18);
   C(5,[-1.50,1.04,z],[-1.62,1.04,z],0.11,0.13,AM3,16);
  });
  B(6,[-0.12,1.52,0],1.55,0.52,1.10,BR3,0);
  BG(6,[0.72,1.48,0],0.62,0.50,1.06,BR3,0,0,-0.52);
  BG(6,[-0.92,1.50,0],0.55,0.48,1.06,BR3,0,0,0.48);
  B(6,[-0.12,1.82,0],1.30,0.10,1.16,CY3,0);
  [0.56,-0.56].forEach(function(z){T(6,[-0.12,1.28,z],[-0.12,1.80,z],0.035,CY3,8);T(6,[0.42,1.28,z],[0.30,1.80,z],0.03,CY3,8)});
  [0.72,-0.72].forEach(function(z){E(7,[0.62,1.42,z],0.10,0.09,0.06,BR3,12,10);T(7,[0.58,1.36,z*0.88],[0.62,1.42,z],0.025,CY3,6)});
  B(7,[1.58,0.66,0],0.16,0.20,1.30,BR3,0);B(7,[-1.58,0.68,0],0.16,0.20,1.30,BR3,0);
  C(7,[-1.45,0.52,0.38],[-1.72,0.52,0.38],0.055,0.055,BR3,12);
 }else if(chave==='casa'){
  n=7;escala=0.86;centroY=1.0;
  B(0,[0,0.12,0],2.50,0.24,2.10,CY3,0);
  B(1,[0,0.95,0],2.05,1.45,1.65,CY3,0);
  BG(2,[-0.58,1.92,0],1.55,0.12,2.05,BR3,0,0,0.62);
  BG(2,[0.58,1.92,0],1.55,0.12,2.05,BR3,0,0,-0.62);
  T(2,[0,2.28,-1.02],[0,2.28,1.02],0.07,AM3,10);
  B(3,[0.42,0.78,0.86],0.52,1.10,0.08,BR3,0);
  E(3,[0.60,0.80,0.94],0.05,0.05,0.05,AM3,10,8);
  B(3,[0.42,0.30,1.02],0.78,0.12,0.42,CY3,0);
  [[-0.58,1.18,0.84],[0.78,1.30,0.84],[-1.04,1.10,0],[1.04,1.10,0]].forEach(function(p,i){
   const lado=i>1;
   B(4,p,lado?0.06:0.52,0.56,lado?0.56:0.06,BR3,0);
   T(4,lado?[p[0],p[1]-0.28,p[2]]:[p[0],p[1]-0.28,p[2]+0.04],lado?[p[0],p[1]+0.28,p[2]]:[p[0],p[1]+0.28,p[2]+0.04],0.022,CY3,6);
   T(4,lado?[p[0],p[1],p[2]-0.28]:[p[0]-0.26,p[1],p[2]+0.04],lado?[p[0],p[1],p[2]+0.28]:[p[0]+0.26,p[1],p[2]+0.04],0.022,CY3,6);
  });
  C(5,[1.42,1.72,-0.55],[1.42,2.10,-0.55],0.30,0.30,CY3,20);
  T(5,[1.30,1.72,-0.55],[1.30,0.15,-0.55],0.035,CY3,8);T(5,[1.54,1.72,-0.55],[1.54,0.15,-0.55],0.035,CY3,8);
  TC(5,[[-1.55,2.05,0.65],[-0.9,1.82,0.75],[-0.2,1.95,0.85],[0.5,1.80,0.85]],0.022,AM3,6,false);
  T(5,[-1.55,0.15,0.65],[-1.55,2.10,0.65],0.05,CY3,8);
  B(6,[-0.78,2.02,-0.45],0.30,0.62,0.30,CY3,0);
  T(6,[-1.45,0.15,0.95],[-1.45,0.95,0.95],0.07,CY3,10);E(6,[-1.45,1.28,0.95],0.42,0.46,0.42,BR3,16,12);
  for(let k=0;k<6;k++)B(6,[-1.15+k*0.42,0.42,1.08],0.09,0.55,0.06,BR3,0);
 }else if(chave==='robo'){
  // v191: robo em pecas REAIS separadas (ordem dele 29/12): base/pes,
  // perna esquerda, perna direita, tronco/colete, braco esquerdo, braco
  // direito, cabeca, engrenagens internas e nucleo. Desmontar afasta cada
  // peca do corpo (nada de fatiar a tela/foto em quebra-cabeca).
  n=9;escala=0.90;centroY=1.05;giroBase=-1.22;
  C(0,[0,0.10,0],[0,0.24,0],0.66,0.54,CY3,28);TO(0,[0,0.26,0],0.55,0.035,AM3,'y',32,8);
  TO(0,[0,0.12,0],0.66,0.025,BR3,'y',36,8);
  function pernaRobo(pi,z){
   E(pi,[0,0.98,z],0.17,0.17,0.17,BR3,14,10); // quadril
   T(pi,[0,0.98,z],[0.05,0.62,z],0.125,CY3,12); // coxa
   BG(pi,[0.02,0.82,z],0.34,0.42,0.30,CY3,0,0,0.06); // bermuda
   for(let k=0;k<3;k++)T(pi,[0.20,0.94-k*0.13,z-0.10],[0.20,0.82-k*0.13,z+0.10],0.016,ES3,5); // desenho tatuagem
   E(pi,[0.06,0.58,z],0.145,0.145,0.145,BR3,14,10); // joelho
   T(pi,[0.06,0.58,z],[0.02,0.30,z],0.10,CY3,12); // canela
   B(pi,[0.14,0.27,z],0.56,0.11,0.25,BR3,0); // pe
   for(let k=0;k<4;k++)T(pi,[0.34,0.24,z-0.09+k*0.06],[0.44,0.24,z-0.09+k*0.06],0.022,CY3,6); // dedos
  }
  pernaRobo(1,0.27);pernaRobo(2,-0.27);
  // tronco + colete de assalto (frente e costas, pra girar 360)
  E(3,[0,1.34,0],0.42,0.50,0.52,CY3,24,18);
  B(3,[0,1.02,0],0.56,0.26,0.72,CY3,0); // quadril/cinto
  BG(3,[0.32,1.42,0],0.20,0.62,0.74,ES3,0,0,0.05); // placa frontal do colete
  BG(3,[-0.32,1.42,0],0.20,0.62,0.74,ES3,0,0,-0.05); // placa das costas
  [0.30,-0.30].forEach(function(z){
   T(3,[0.42,1.68,z],[-0.42,1.68,z],0.055,ES3,8); // alca do colete no ombro
   B(3,[0.46,1.24,z],0.10,0.28,0.30,CY3,0); // bolso frontal
   B(3,[-0.46,1.24,z],0.10,0.28,0.30,CY3,0); // bolso das costas
  });
  for(let k=0;k<3;k++)T(3,[0.45,1.62-k*0.16,-0.34],[0.45,1.62-k*0.16,0.34],0.022,BR3,6);
  function bracoRobo(pi,z){
   E(pi,[0,1.62,z],0.19,0.19,0.19,BR3,16,12); // ombro
   T(pi,[0,1.62,z],[0.08,1.18,z*1.16],0.105,CY3,12); // braco
   for(let k=0;k<3;k++)T(pi,[0.13,1.52-k*0.14,z*1.05-0.07],[0.15,1.42-k*0.14,z*1.05+0.07],0.015,ES3,5); // tatuagem
   E(pi,[0.09,1.14,z*1.17],0.135,0.135,0.135,BR3,14,10); // cotovelo
   T(pi,[0.09,1.14,z*1.17],[0.24,0.82,z*1.10],0.09,CY3,12); // antebraco
   E(pi,[0.28,0.76,z*1.09],0.13,0.15,0.13,BR3,14,10); // mao
   for(let k=-1;k<=1;k++)T(pi,[0.32,0.68,z*1.09+k*0.07],[0.44,0.56,z*1.09+k*0.09],0.026,BR3,6); // dedos
  }
  bracoRobo(4,0.64);bracoRobo(5,-0.64);
  // cabeca (rosto na frente +x, nuca atras: costas de verdade ao girar)
  T(6,[0,1.78,0],[0,1.92,0],0.13,CY3,12); // pescoco
  E(6,[0,2.16,0],0.40,0.44,0.38,CY3,26,20);
  B(6,[0.30,2.14,0],0.24,0.38,0.54,ES3,0); // viseira/rosto
  [0.15,-0.15].forEach(function(z){E(6,[0.44,2.24,z],0.05,0.07,0.07,AM3,12,10);
   C(6,[0,2.16,z>0?0.36:-0.46],[0,2.16,z>0?0.46:-0.36],0.12,0.12,BR3,16)}); // olhos + ouvidos
  T(6,[0.42,2.02,-0.14],[0.42,2.02,0.14],0.02,BR3,6); // boca
  BG(6,[-0.34,2.20,0],0.16,0.46,0.50,CY3,0,0,0.10); // nuca
  T(6,[0,2.58,0],[0,2.84,0],0.028,BR3,8);E(6,[0,2.90,0],0.07,0.07,0.07,AM3,12,10);
  // engrenagens internas: 3 rodas dentadas encaixadas no tronco
  function engrenagemRobo(c,R,dentes,cor){
   TO(7,c,R,0.055,cor,'x',36,10);
   C(7,[c[0]-0.07,c[1],c[2]],[c[0]+0.07,c[1],c[2]],R*0.24,R*0.24,BR3,16);
   for(let k=0;k<dentes;k++){const a=k/dentes*Math.PI*2;
    BG(7,[c[0],c[1]+Math.cos(a)*(R+0.045),c[2]+Math.sin(a)*(R+0.045)],0.11,R*0.30,R*0.30,cor,a,0,0);
    if(k%3===0)T(7,[c[0],c[1],c[2]],[c[0],c[1]+Math.cos(a)*R,c[2]+Math.sin(a)*R],0.024,BR3,6);}
  }
  engrenagemRobo([0.10,1.44,0.20],0.27,12,AM3);
  engrenagemRobo([0.10,1.12,-0.24],0.20,10,CY3);
  engrenagemRobo([-0.16,1.58,-0.28],0.17,9,BR3);
  // nucleo de energia no peito
  E(8,[0.44,1.50,0],0.13,0.17,0.17,AM3,18,14);
  TO(8,[0.46,1.50,0],0.24,0.028,BR3,'x',30,8);
  T(8,[0.40,1.50,0],[0.16,1.44,0.18],0.022,AM3,6);
 }else if(chave==='capacete'){
  n=6;escala=0.95;centroY=1.05;
  E(0,[0,1.18,0],0.92,0.88,0.92,CY3,28,20);
  B(0,[0,0.52,0],1.55,0.42,1.55,ES3,0);
  E(1,[0.52,1.28,0],0.62,0.42,0.78,BR3,22,16);
  TO(2,[0,0.72,0],0.80,0.10,CY3,'y',36,10);
  B(3,[0.72,0.88,0],0.55,0.42,1.05,CY3,0);
  for(let k=0;k<4;k++)T(3,[0.98,0.76+k*0.09,-0.32],[0.98,0.76+k*0.09,0.32],0.02,ES3,6);
  TC(4,[[0.35,0.70,0.72],[0.15,0.28,0.55],[-0.25,0.22,0.30]],0.04,BR3,6,false);
  TC(4,[[0.35,0.70,-0.72],[0.15,0.28,-0.55],[-0.25,0.22,-0.30]],0.04,BR3,6,false);
  B(4,[-0.28,0.22,0],0.20,0.12,0.34,AM3,0);
  TO(5,[0,1.30,0],0.90,0.045,AM3,'y',40,8);
  BG(5,[0,1.95,0],1.15,0.14,0.30,BR3,0,0,0);
 }else if(chave==='celular'||chave==='computador'){
  n=chave==='celular'?7:6;escala=0.92;centroY=1.05;giroBase=-0.38;
  if(chave==='celular'){
   B(0,[0,1.05,0],1.05,2.05,0.16,CY3,0);
   B(1,[0,1.08,0.10],0.92,1.82,0.04,BR3,0);
   B(1,[0,1.55,0.13],0.70,0.55,0.02,CY3,0);E(1,[0.18,1.62,0.15],0.16,0.16,0.03,AM3,16,12);
   for(let k=0;k<3;k++)for(let j=0;j<3;j++)B(1,[-0.28+j*0.28,0.78-k*0.30,0.13],0.18,0.18,0.02,k===1&&j===1?AM3:CY3,0);
   C(2,[-0.30,1.78,-0.10],[-0.30,1.78,-0.20],0.14,0.14,BR3,20);
   C(2,[0.02,1.78,-0.10],[0.02,1.78,-0.20],0.11,0.11,CY3,18);
   E(2,[-0.30,1.78,-0.21],0.06,0.06,0.03,AM3,12,10);
   B(3,[0.56,1.45,0],0.06,0.42,0.10,BR3,0);B(3,[0.56,0.95,0],0.06,0.24,0.10,BR3,0);
   for(let k=0;k<5;k++)T(4,[-0.28+k*0.14,0.06,0.09],[-0.28+k*0.14,0.06,-0.09],0.018,ES3,6);
   B(5,[0,0.95,-0.13],0.78,1.35,0.05,AM3,0);
   B(6,[0,0.10,0],0.34,0.07,0.10,ES3,0);T(6,[-0.40,2.10,0],[0.40,2.10,0],0.025,BR3,6);
  }else{
   B(0,[0,0.42,0.25],2.05,0.14,1.35,CY3,0);
   for(let k=0;k<4;k++)for(let j=0;j<9;j++)B(0,[-0.82+j*0.20,0.51,0.05+k*0.24],0.15,0.035,0.17,k===3&&j===4?AM3:BR3,0);
   BG(1,[0,1.28,-0.42],2.05,1.45,0.12,CY3,-0.16,0,0);
   BG(2,[0,1.30,-0.34],1.85,1.25,0.04,BR3,-0.16,0,0);
   E(2,[-0.45,1.48,-0.26],0.28,0.28,0.04,AM3,18,12);
   for(let k=0;k<4;k++)B(2,[0.35,1.68-k*0.26,-0.27],0.85,0.13,0.03,CY3,0);
   E(3,[1.32,0.48,0.45],0.20,0.11,0.30,CY3,16,12);
   T(3,[1.32,0.58,0.25],[1.32,0.58,0.55],0.018,AM3,6);
   C(4,[0,1.98,-0.50],[0,1.98,-0.40],0.045,0.045,AM3,12);
   B(5,[0,0.52,-0.35],2.05,0.10,0.22,BR3,0);
  }
 }else if(chave==='geladeira'||chave==='fogao'||chave==='maquinalavar'){
  n=7;escala=0.88;centroY=1.05;
  if(chave==='geladeira'){
   B(0,[0,1.08,0],1.25,2.15,1.05,CY3,0);
   B(1,[0,1.72,0.56],1.12,0.78,0.08,BR3,0);
   B(2,[0,0.78,0.56],1.12,1.02,0.08,BR3,0);
   T(3,[0.48,1.98,0.66],[0.48,1.48,0.66],0.035,AM3,8);
   T(3,[0.48,1.18,0.66],[0.48,0.55,0.66],0.035,AM3,8);
   for(let k=0;k<3;k++){B(4,[0,0.55+k*0.42,0.30],0.95,0.05,0.55,CY3,0);
    E(4,[-0.28+k*0.26,0.72+k*0.42,0.34],0.11,0.14,0.11,k===1?AM3:BR3,12,10)}
   B(5,[0,0.28,-0.58],0.85,0.42,0.18,CY3,0);
   for(let k=0;k<5;k++)T(5,[-0.36+k*0.18,0.12,-0.68],[-0.36+k*0.18,0.44,-0.68],0.016,BR3,5);
   B(6,[-0.28,1.86,0.62],0.34,0.20,0.03,AM3,0);
   [0.48,-0.48].forEach(function(x){C(6,[x,0.02,0.38],[x,-0.10,0.38],0.07,0.07,ES3,12)});
  }else if(chave==='fogao'){
   B(0,[0,0.82,0],1.45,1.45,1.10,CY3,0);
   [[-0.38,0.28],[0.38,0.28],[-0.38,-0.28],[0.38,-0.28]].forEach(function(p,i){
    C(1,[p[0],1.56,p[1]],[p[0],1.66,p[1]],i%2?0.20:0.25,i%2?0.20:0.25,ES3,24);
    T(2,[p[0]-0.30,1.72,p[1]],[p[0]+0.30,1.72,p[1]],0.028,CY3,8);
    T(2,[p[0],1.72,p[1]-0.30],[p[0],1.72,p[1]+0.30],0.028,CY3,8);
    C(5,[p[0],1.66,p[1]],[p[0],1.92,p[1]],0.13,0.015,AM3,16);
   });
   B(3,[0,0.78,0.58],1.22,0.92,0.08,BR3,0);B(3,[0,0.82,0.64],0.92,0.58,0.04,ES3,0);
   T(3,[-0.55,1.34,0.68],[0.55,1.34,0.68],0.04,AM3,10);
   for(let k=0;k<5;k++)C(4,[-0.52+k*0.26,1.42,0.56],[-0.52+k*0.26,1.42,0.68],0.065,0.065,k===2?AM3:BR3,14);
   B(6,[0,1.78,-0.52],1.45,0.48,0.08,CY3,0);
   [0.58,-0.58].forEach(function(x){[0.42,-0.42].forEach(function(z){C(6,[x,0.12,z],[x,-0.06,z],0.06,0.06,ES3,10)})});
  }else{
   B(0,[0,0.95,0],1.35,1.85,1.10,CY3,0);
   B(1,[0,1.94,0],1.25,0.12,1.00,BR3,0);
   C(2,[0,0.92,0.48],[0,0.92,0.62],0.52,0.52,BR3,36);
   C(2,[0,0.92,0.40],[0,0.92,0.56],0.42,0.42,ES3,32);
   TO(2,[0,0.92,0.63],0.52,0.045,CY3,'z',36,10);
   for(let k=0;k<12;k++){const a=k/12*Math.PI*2;E(2,[Math.cos(a)*0.34,0.92+Math.sin(a)*0.34,0.58],0.035,0.035,0.03,BR3,8,6)}
   B(3,[0,1.70,0.57],1.20,0.34,0.07,BR3,0);
   C(4,[-0.42,1.70,0.60],[-0.42,1.70,0.72],0.11,0.11,AM3,18);
   B(4,[0.28,1.72,0.62],0.52,0.18,0.03,CY3,0);
   E(5,[0,0.72,0.60],0.38,0.28,0.10,CY3,20,14);
   E(5,[-0.18,0.86,0.62],0.16,0.13,0.08,AM3,14,10);E(5,[0.20,0.80,0.62],0.14,0.16,0.08,BR3,14,10);
   TC(6,[[0.62,1.55,-0.45],[0.95,1.15,-0.65],[0.90,0.45,-0.55]],0.045,CY3,8,false);
   [0.52,-0.52].forEach(function(x){C(6,[x,0.06,0.40],[x,-0.08,0.40],0.07,0.07,ES3,12)});
  }
 }else if(chave==='tv'){
  n=7;escala=0.86;centroY=1.10;
  B(0,[0,1.30,0],2.45,1.42,0.14,CY3,0);
  B(1,[0,2.04,0],2.55,0.10,0.20,BR3,0);B(1,[0,0.56,0],2.55,0.10,0.20,BR3,0);
  B(1,[-1.26,1.30,0],0.10,1.55,0.20,BR3,0);B(1,[1.26,1.30,0],0.10,1.55,0.20,BR3,0);
  B(2,[0,1.30,0.09],2.28,1.26,0.04,BR3,0);
  E(2,[0.62,1.62,0.13],0.24,0.24,0.03,AM3,18,12);
  TC(2,[[-1.05,0.78,0.13],[-0.55,1.22,0.13],[-0.05,0.86,0.13],[0.45,1.30,0.13],[1.05,0.92,0.13]],0.035,CY3,6,false);
  T(3,[0,0.52,0],[0,0.22,0],0.09,CY3,12);B(3,[0,0.16,0],1.25,0.10,0.62,BR3,0);
  for(let k=0;k<4;k++)C(4,[1.30,1.62-k*0.22,0],[1.40,1.62-k*0.22,0],0.045,0.045,k===0?AM3:CY3,10);
  C(5,[-0.85,0.38,0.28],[0.85,0.38,0.28],0.11,0.11,CY3,18);
  for(let k=0;k<7;k++)E(5,[-0.66+k*0.22,0.38,0.39],0.045,0.045,0.03,BR3,10,8);
  TC(6,[[0.9,0.65,-0.10],[1.15,0.35,-0.30],[0.95,0.05,-0.45]],0.028,ES3,6,false);
  E(6,[0,0.60,0.12],0.035,0.035,0.03,AM3,10,8);
 }else if(chave==='aviao'||chave==='foguete'){
  n=7;escala=0.84;centroY=1.05;
  if(chave==='aviao'){
   C(0,[-1.35,1.05,0],[1.05,1.05,0],0.34,0.38,CY3,26);
   C(0,[1.05,1.05,0],[1.62,1.05,0],0.38,0.05,CY3,26);
   C(0,[-1.35,1.05,0],[-1.72,1.18,0],0.34,0.12,CY3,22);
   BG(1,[-0.05,0.92,0],0.85,0.09,2.85,BR3,0,0.10,0);
   [0.95,-0.95].forEach(function(z){C(2,[0.18,0.72,z],[-0.42,0.72,z],0.20,0.23,CY3,20);
    C(2,[0.20,0.72,z],[0.30,0.72,z],0.16,0.16,ES3,18);T(2,[-0.05,0.88,z],[-0.05,1.02,z*0.55],0.045,CY3,8)});
   BG(3,[-1.52,1.52,0],0.55,0.78,0.09,BR3,0,0,-0.35);
   BG(3,[-1.55,1.18,0],0.50,0.08,1.25,BR3,0,0,0);
   for(let k=0;k<7;k++){const x=0.85-k*0.28;[0.37,-0.37].forEach(function(z){E(4,[x,1.20,z],0.065,0.065,0.03,AM3,10,8)})}
   [[0.75,0],[-0.25,0.42],[-0.25,-0.42]].forEach(function(p){
    T(5,[p[0],0.78,p[1]],[p[0],0.34,p[1]],0.04,CY3,8);
    TO(5,[p[0],0.28,p[1]],0.15,0.06,ES3,'z',20,10);});
   T(6,[-1.30,1.38,0],[1.25,1.38,0],0.025,AM3,6);
   [1.42,-1.42].forEach(function(z){E(6,[-0.18,0.98,z],0.07,0.07,0.07,z>0?AM3:BR3,10,8)});
  }else{
   C(0,[0,0.55,0],[0,1.75,0],0.42,0.42,CY3,28);
   C(1,[0,1.75,0],[0,2.42,0],0.42,0.03,BR3,28);
   TO(2,[0,1.42,0.40],0.17,0.045,AM3,'z',24,10);
   C(2,[0,1.42,0.36],[0,1.42,0.44],0.14,0.14,ES3,22);
   for(let k=0;k<3;k++){const a=k/3*Math.PI*2+0.5;
    BG(3,[Math.cos(a)*0.52,0.52,Math.sin(a)*0.52],0.10,0.78,0.52,BR3,0,-a,0);}
   C(4,[0,0.28,0],[0,0.58,0],0.24,0.38,CY3,22);
   C(5,[0,0.30,0],[0,-0.42,0],0.20,0.02,AM3,20);
   C(5,[0,0.18,0],[0,-0.62,0],0.11,0.01,BR3,16);
   TO(6,[0,1.05,0],0.44,0.035,AM3,'y',32,8);
   TO(6,[0,0.68,0],0.44,0.03,BR3,'y',32,8);
  }
 }else if(chave==='barco'){
  n=7;escala=0.84;centroY=0.95;
  BG(0,[0,0.55,0],2.70,0.55,1.05,CY3,0,0,0);
  BG(0,[1.42,0.68,0],0.75,0.48,0.82,CY3,0,0,0.42);
  BG(0,[-1.42,0.66,0],0.55,0.50,0.95,CY3,0,0,-0.30);
  B(1,[0,0.88,0],2.55,0.14,1.12,BR3,0);
  [0.58,-0.58].forEach(function(z){T(1,[-1.25,1.22,z],[1.35,1.22,z],0.028,BR3,8);
   for(let k=0;k<6;k++)T(1,[-1.15+k*0.48,0.92,z],[-1.15+k*0.48,1.22,z],0.022,CY3,6)});
  B(2,[-1.48,0.72,0],0.34,0.62,0.42,CY3,0);
  for(let k=0;k<3;k++){const a=k/3*Math.PI*2;BG(2,[-1.72,0.34+Math.sin(a)*0.20,Math.cos(a)*0.20],0.05,0.34,0.16,AM3,a,0,0)}
  B(3,[-0.25,1.28,0],1.05,0.68,0.85,CY3,0);
  B(3,[-0.25,1.38,0.45],0.88,0.36,0.05,BR3,0);B(3,[-0.25,1.68,0],1.20,0.10,0.98,BR3,0);
  T(4,[0.72,0.92,0],[0.72,2.45,0],0.045,CY3,10);
  BG(4,[0.38,1.78,0],0.72,1.15,0.04,BR3,0,0,0.30);
  BG(4,[1.02,1.62,0],0.55,0.88,0.04,CY3,0,0,-0.28);
  T(4,[0.72,2.45,0],[1.55,0.95,0],0.018,BR3,6);T(4,[0.72,2.45,0],[-1.25,1.05,0],0.018,BR3,6);
  B(5,[-1.62,0.42,0],0.10,0.62,0.34,BR3,0);
  TO(6,[-0.95,1.28,0.52],0.20,0.065,AM3,'z',24,10);
  E(6,[1.55,1.02,0],0.07,0.07,0.07,AM3,10,8);
 }else if(chave==='camera'||chave==='roteador'||chave==='tomada'){
  n=chave==='camera'?7:6;escala=0.95;centroY=1.05;
  if(chave==='camera'){
   C(0,[0,1.25,-0.55],[0,1.25,0.45],0.42,0.46,CY3,28);
   B(0,[0,1.72,-0.05],0.72,0.18,1.15,CY3,0);
   C(1,[0,1.25,0.45],[0,1.25,0.72],0.34,0.28,BR3,28);
   C(1,[0,1.25,0.70],[0,1.25,0.80],0.22,0.22,ES3,24);
   E(1,[0,1.25,0.82],0.13,0.13,0.05,AM3,16,12);
   B(2,[0,0.92,0.30],0.42,0.24,0.42,CY3,0);
   for(let k=0;k<8;k++){const a=k/8*Math.PI*2;E(3,[Math.cos(a)*0.40,1.25+Math.sin(a)*0.40,0.58],0.045,0.045,0.045,AM3,10,8)}
   T(4,[0,0.88,-0.25],[0,0.42,-0.55],0.07,CY3,10);
   C(4,[0,0.36,-0.62],[0,0.20,-0.62],0.34,0.38,BR3,24);
   AR(5,[0,1.95,0],0.34,Math.PI*0.18,Math.PI*0.82,0.028,BR3);
   AR(5,[0,1.95,0],0.55,Math.PI*0.22,Math.PI*0.78,0.028,CY3);
   E(5,[0,1.95,0],0.055,0.055,0.055,AM3,10,8);
   T(6,[0.42,1.55,-0.45],[0.72,2.05,-0.55],0.032,CY3,8);E(6,[0.74,2.10,-0.56],0.055,0.055,0.055,BR3,10,8);
  }else if(chave==='roteador'){
   B(0,[0,0.72,0],1.85,0.34,1.15,CY3,0);
   B(0,[0,0.92,0],1.65,0.10,0.95,BR3,0);
   [-0.72,0,0.72].forEach(function(x,i){
    T(1,[x,0.88,-0.42],[x+(i-1)*0.28,2.05,-0.58],0.055,CY3,10);
    C(1,[x+(i-1)*0.28,1.92,-0.58],[x+(i-1)*0.28,2.12,-0.58],0.075,0.06,BR3,12);});
   for(let k=0;k<4;k++)B(2,[-0.60+k*0.40,0.72,-0.60],0.28,0.20,0.08,ES3,0);
   for(let k=0;k<6;k++)E(3,[-0.68+k*0.27,0.78,0.60],0.04,0.04,0.03,k===2?AM3:BR3,10,8);
   AR(4,[0,1.05,0.20],0.42,Math.PI*0.15,Math.PI*0.85,0.03,BR3);
   AR(4,[0,1.05,0.20],0.68,Math.PI*0.20,Math.PI*0.80,0.03,CY3);
   AR(4,[0,1.05,0.20],0.94,Math.PI*0.25,Math.PI*0.75,0.03,CY3);
   E(4,[0,1.05,0.20],0.06,0.06,0.06,AM3,10,8);
   [0.72,-0.72].forEach(function(x){[0.42,-0.42].forEach(function(z){C(5,[x,0.55,z],[x,0.42,z],0.07,0.07,ES3,10)})});
  }else{
   B(0,[0,1.05,0],1.05,1.35,0.42,CY3,0);
   B(0,[0,1.05,0.24],0.88,1.18,0.08,BR3,0);
   [0.22,-0.22].forEach(function(x){C(1,[x,1.28,-0.20],[x,1.28,-0.62],0.055,0.055,AM3,12)});
   C(2,[0,0.82,0.28],[0,0.82,0.42],0.20,0.20,AM3,22);
   B(3,[0,1.42,0.30],0.62,0.28,0.04,ES3,0);
   for(let k=0;k<4;k++)B(3,[-0.21+k*0.14,1.42,0.33],0.09,0.16,0.02,BR3,0);
   AR(4,[0,1.88,0.15],0.30,Math.PI*0.15,Math.PI*0.85,0.026,BR3);
   AR(4,[0,1.88,0.15],0.52,Math.PI*0.20,Math.PI*0.80,0.026,CY3);
   [[-0.42,1.58],[0.42,1.58],[-0.42,0.52],[0.42,0.52]].forEach(function(p){
    C(5,[p[0],p[1],0.28],[p[0],p[1],0.36],0.045,0.045,CY3,10)});
  }
 }else if(chave==='loja'){
  n=6;escala=0.84;centroY=1.0;
  B(0,[0,1.02,-0.25],2.45,1.95,0.95,CY3,0);
  B(0,[0,1.08,0.30],2.05,1.45,0.08,BR3,0);
  for(let k=0;k<3;k++){B(1,[0,0.62+k*0.48,0.42],1.90,0.07,0.42,BR3,0);
   for(let j=0;j<5;j++){const x=-0.76+j*0.38;
    if((k+j)%2)B(2,[x,0.82+k*0.48,0.46],0.24,0.34,0.24,(k+j)%3===0?AM3:CY3,0);
    else C(2,[x,0.66+k*0.48,0.46],[x,1.00+k*0.48,0.46],0.11,0.11,(k+j)%3===0?AM3:BR3,14);
    B(3,[x,0.60+k*0.48,0.66],0.20,0.11,0.03,AM3,0);}}
  B(4,[0.78,0.48,0.78],0.62,0.55,0.55,CY3,0);
  BG(4,[0.78,0.92,0.70],0.52,0.38,0.06,BR3,-0.25,0,0);
  for(let k=0;k<6;k++)BG(5,[-1.05+k*0.42,2.12,0.48],0.40,0.08,0.85,k%2?BR3:AM3,0.42,0,0);
  B(5,[0,2.32,-0.10],1.55,0.34,0.14,BR3,0);
 }else if(chave==='cidade'||chave==='mapa'){
  n=chave==='cidade'?7:6;escala=0.82;centroY=0.85;giroBase=-0.55;
  B(0,[0,0.16,0],2.90,0.32,2.30,CY3,0);
  for(let k=0;k<4;k++){B(1,[0,0.34,-0.84+k*0.56],2.90,0.04,0.20,ES3,0);
   B(1,[-1.08+k*0.72,0.34,0],0.20,0.04,2.30,ES3,0);}
  const alturas=[0.9,1.5,0.7,1.9,1.1,0.8,1.65,0.65,1.25,0.95,1.75,0.75];
  alturas.forEach(function(h,i){
   const x=-1.08+(i%4)*0.72,z=-0.84+Math.floor(i/4)*0.84;
   B(2,[x,0.36,z],0.52,0.10,0.58,BR3,0);
   B(3,[x,0.40+h/2,z],0.42,h,0.46,i%4===0?BR3:CY3,0);
   for(let f=0;f<Math.floor(h/0.28);f++)T(3,[x-0.22,0.62+f*0.28,z+0.24],[x+0.22,0.62+f*0.28,z+0.24],0.014,AM3,5);
  });
  TC(4,[[-1.45,0.42,1.02],[-0.6,0.95,1.05],[0.4,0.95,1.05],[1.45,0.42,1.02]],0.055,BR3,8,false);
  B(4,[0,0.34,1.08],2.90,0.05,0.30,CY3,0);
  if(chave==='cidade'){
   B(5,[0.95,2.05,-0.55],0.72,0.45,0.06,BR3,0);
   T(5,[0.95,1.80,-0.55],[0.95,1.45,-0.55],0.03,CY3,8);
   for(let k=0;k<6;k++){const x=-1.25+k*0.5;T(6,[x,0.36,0.92],[x,0.72,0.92],0.035,CY3,8);E(6,[x,0.92,0.92],0.17,0.20,0.17,BR3,12,10)}
  }else{
   TC(5,[[-1.25,0.48,0.85],[-0.55,0.52,0.10],[0.25,0.52,-0.35],[1.05,0.55,-0.80]],0.045,AM3,8,false);
   E(5,[1.08,0.82,-0.82],0.13,0.20,0.13,AM3,14,10);
   C(5,[1.08,0.52,-0.82],[1.08,0.68,-0.82],0.035,0.01,AM3,10);
  }
 }else if(chave==='sofa'||chave==='cama'||chave==='cadeira'||chave==='mesa'||chave==='ventilador'||chave==='arcondicionado'){
  escala=0.88;centroY=0.95;
  if(chave==='sofa'){
   n=7;B(0,[0,0.62,0],2.35,0.55,1.05,CY3,0);
   [-0.58,0.58].forEach(function(x){B(1,[x,0.98,0.08],1.02,0.34,0.92,BR3,0)});
   BG(2,[0,1.28,-0.42],2.35,0.95,0.34,CY3,-0.14,0,0);
   [-1.22,1.22].forEach(function(x){B(3,[x,1.02,0],0.34,0.85,1.08,CY3,0)});
   [-0.58,0.58].forEach(function(x){BG(4,[x,1.30,-0.22],0.92,0.62,0.24,BR3,-0.20,0,0)});
   B(4,[-0.95,1.18,0.28],0.42,0.42,0.18,AM3,0.3);
   [-1.0,1.0].forEach(function(x){[0.42,-0.42].forEach(function(z){C(5,[x,0.34,z],[x,0.08,z],0.06,0.06,ES3,10)})});
   T(6,[-1.05,0.90,0.56],[1.05,0.90,0.56],0.025,AM3,8);
  }else if(chave==='cama'){
   n=7;B(0,[0,0.48,0],1.85,0.38,2.55,CY3,0);
   B(1,[0,1.05,-1.28],1.85,1.25,0.16,CY3,0);
   B(2,[0,0.82,0],1.72,0.34,2.42,BR3,0);
   [-0.45,0.45].forEach(function(x){E(3,[x,1.08,-0.88],0.40,0.16,0.34,BR3,16,12)});
   B(4,[0,0.92,0.48],1.76,0.20,1.55,CY3,0);
   BG(4,[0,1.02,-0.22],1.76,0.16,0.42,AM3,0.35,0,0);
   [-0.80,0.80].forEach(function(x){[-1.12,1.12].forEach(function(z){C(5,[x,0.30,z],[x,0.02,z],0.07,0.07,ES3,10)})});
   B(6,[0,0.72,1.30],1.85,0.55,0.14,CY3,0);
  }else if(chave==='cadeira'){
   n=6;
   [[-0.48,0.42],[0.48,0.42],[-0.48,-0.42],[0.48,-0.42]].forEach(function(p){
    T(0,[p[0],0.92,p[1]],[p[0]*1.12,0.06,p[1]*1.12],0.055,CY3,10)});
   B(1,[0,0.98,0],1.25,0.16,1.05,CY3,0);
   BG(2,[0,1.62,-0.52],1.25,1.15,0.16,CY3,-0.12,0,0);
   [-0.68,0.68].forEach(function(x){B(3,[x,1.34,0.02],0.16,0.12,0.95,BR3,0);
    T(3,[x,1.30,0.42],[x,0.98,0.42],0.04,CY3,8)});
   E(4,[0,1.12,0.05],0.52,0.13,0.44,BR3,18,12);
   T(5,[-0.55,0.42,0.48],[0.55,0.42,0.48],0.03,AM3,8);
  }else if(chave==='mesa'){
   n=6;
   [[-0.95,0.55],[0.95,0.55],[-0.95,-0.55],[0.95,-0.55]].forEach(function(p){
    B(0,[p[0],0.55,p[1]],0.14,1.10,0.14,CY3,0)});
   B(1,[0,1.16,0],2.30,0.14,1.40,BR3,0);
   B(2,[0.55,0.88,0.52],1.05,0.42,0.30,CY3,0);
   T(3,[0.35,0.88,0.70],[0.75,0.88,0.70],0.035,AM3,8);
   B(4,[-0.62,1.34,-0.25],0.72,0.10,0.52,CY3,0.2);
   C(4,[0.62,1.24,0.28],[0.62,1.52,0.28],0.13,0.11,AM3,16);
   E(4,[-0.15,1.38,0.38],0.16,0.16,0.16,BR3,14,10);
   T(5,[-0.95,0.30,0.55],[0.95,0.30,0.55],0.03,CY3,8);
  }else if(chave==='ventilador'){
   n=7;C(0,[0,0.14,0],[0,0.30,0],0.58,0.46,CY3,26);
   T(1,[0,0.28,0],[0,1.05,0],0.075,CY3,12);
   C(2,[0,1.42,-0.42],[0,1.42,0.05],0.24,0.28,CY3,20);
   for(let k=0;k<3;k++){const a=k/3*Math.PI*2+0.5;
    BG(3,[Math.cos(a)*0.42,1.42+Math.sin(a)*0.42,0.14],0.52,0.30,0.05,BR3,0,0,a+0.55);}
   C(3,[0,1.42,0.08],[0,1.42,0.24],0.14,0.14,AM3,18);
   TO(4,[0,1.42,0.20],0.78,0.035,CY3,'z',40,8);
   TO(4,[0,1.42,0.20],0.52,0.022,BR3,'z',32,6);
   TO(4,[0,1.42,0.20],0.27,0.018,BR3,'z',24,6);
   for(let k=0;k<12;k++){const a=k/12*Math.PI*2;T(4,[Math.cos(a)*0.14,1.42+Math.sin(a)*0.14,0.20],[Math.cos(a)*0.78,1.42+Math.sin(a)*0.78,0.20],0.012,CY3,5)}
   for(let k=0;k<3;k++)C(5,[-0.22+k*0.22,0.42,0.30],[-0.22+k*0.22,0.42,0.42],0.055,0.055,k===1?AM3:BR3,12);
   TC(6,[[-0.75,1.90,0.55],[-1.15,1.65,0.75],[-1.35,1.35,0.85]],0.028,BR3,6,false);
   TC(6,[[0.75,1.90,0.55],[1.15,1.65,0.75],[1.35,1.35,0.85]],0.028,BR3,6,false);
  }else{
   n=7;B(0,[0,1.55,0],2.25,0.78,0.55,CY3,0);
   B(1,[0,1.30,0.30],2.02,0.30,0.08,BR3,0);
   for(let k=0;k<5;k++)BG(2,[0,1.42-k*0.11,0.38],1.95,0.055,0.16,CY3,0.55,0,0);
   B(3,[0.82,1.72,0.30],0.42,0.24,0.04,AM3,0);
   B(4,[0.95,0.62,0.55],0.34,0.78,0.10,CY3,0);
   B(4,[0.95,0.82,0.62],0.24,0.30,0.03,BR3,0);
   for(let k=0;k<3;k++)TC(5,[[-0.70+k*0.70,1.12,0.45],[-0.82+k*0.70,0.72,0.70],[-0.62+k*0.70,0.34,0.85]],0.030,BR3,6,false);
   T(6,[-1.05,1.92,0],[1.05,1.92,0],0.03,AM3,8);
  }
 }else{ // generico: nucleo com aneis em 3 eixos (volume em todo angulo)
  n=6;escala=0.95;centroY=1.05;
  C(0,[0,0.12,0],[0,0.30,0],0.70,0.55,CY3,28);
  TO(1,[0,1.15,0],0.85,0.045,CY3,'z',44,10);
  TO(1,[0,1.15,0],0.85,0.045,BR3,'x',44,10);
  TO(1,[0,1.15,0],0.85,0.045,CY3,'y',44,10);
  for(let k=0;k<6;k++){const a=k/6*Math.PI*2;
   E(2,[Math.cos(a)*0.85,1.15+Math.sin(a)*0.85,0],0.09,0.09,0.09,k%2?AM3:BR3,12,10);
   E(2,[0,1.15+Math.sin(a)*0.85,Math.cos(a)*0.85],0.07,0.07,0.07,BR3,10,8);}
  E(3,[0,1.15,0],0.38,0.38,0.38,AM3,22,16);
  E(3,[0,1.15,0],0.24,0.24,0.24,BR3,18,14);
  for(let k=0;k<8;k++){const a=k/8*Math.PI*2;
   T(4,[Math.cos(a)*0.40,1.15+Math.sin(a)*0.40,0],[Math.cos(a)*0.82,1.15+Math.sin(a)*0.82,0],0.02,CY3,6)}
  TO(5,[0,0.34,0],0.62,0.03,AM3,'y',36,8);
 }
 const partes=G.partes.slice(0,n);
 // escala pra caber inteira no palco do celular em pe (sem cortar ponta)
 const AJUSTE_ESCALA={relogio:0.66,alarme:0.66,bicicleta:0.48,carro:0.49,casa:0.50,robo:0.80,capacete:0.79,computador:0.65,tv:0.61,aviao:0.47,barco:0.46,roteador:0.77,loja:0.66,cidade:0.56,mapa:0.56,sofa:0.59,cama:0.60,cadeira:0.90,mesa:0.72,ventilador:0.60,arcondicionado:0.73,foguete:0.72,camera:0.90,generico:0.88};
 if(AJUSTE_ESCALA[chave])escala=AJUSTE_ESCALA[chave];
 // centro vertical real do modelo (caixa envolvente), pra nao deslocar no palco
 let minY=1e9,maxY=-1e9;
 partes.forEach(function(P){for(let i=1;i<P.pos.length;i+=3){if(P.pos[i]<minY)minY=P.pos[i];if(P.pos[i]>maxY)maxY=P.pos[i]}});
 if(isFinite(minY)&&isFinite(maxY))centroY=(minY+maxY)/2;
 return {partes:partes,escala:escala,centroY:centroY,giroBase:giroBase};
}
function garantirModelo3D(chave){
 if(!prepararHolo3D())return null;
 if(!holo3d.modelos)holo3d.modelos={};
 if(holo3d.modelos[chave])return holo3d.modelos[chave];
 const gl=holo3d.gl;
 const modelo=gerarModelo3D(chave);
 const buffers=modelo.partes.map(function(P,indicePeca){
  function buf(dados,tipo){const b=gl.createBuffer();gl.bindBuffer(tipo,b);gl.bufferData(tipo,dados,gl.STATIC_DRAW);return b}
  // centroide da peca: direcao de desmonte + ponto tocavel projetado
  let cx=0,cy=0,cz=0;const total=P.pos.length/3||1;
  for(let i=0;i<P.pos.length;i+=3){cx+=P.pos[i];cy+=P.pos[i+1];cz+=P.pos[i+2]}
  cx/=total;cy/=total;cz/=total;
  let dx=cx,dy=cy-modelo.centroY,dz=cz;const l=Math.hypot(dx,dy,dz)||1;
  if(l<0.38){const angP=indicePeca/modelo.partes.length*Math.PI*2-Math.PI/2;
   dx=Math.cos(angP)*0.85;dy=Math.sin(angP)*0.85;dz=indicePeca%2?0.5:-0.5;
   const l2=Math.hypot(dx,dy,dz);dx/=l2;dy/=l2;dz/=l2}
  else{dx/=l;dy/=l;dz/=l}
  const usa32=!!gl.getExtension('OES_element_index_uint');
  return {pos:buf(new Float32Array(P.pos),gl.ARRAY_BUFFER),nor:buf(new Float32Array(P.nor),gl.ARRAY_BUFFER),
   cor:buf(new Float32Array(P.cor),gl.ARRAY_BUFFER),
   idx:buf(usa32?new Uint32Array(P.idx):new Uint16Array(P.idx),gl.ELEMENT_ARRAY_BUFFER),
   tipoIdx:usa32?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,
   nIdx:P.idx.length,linhas:buf(new Float32Array(P.linhas),gl.ARRAY_BUFFER),nLinhas:P.linhas.length/3,
   centro:[cx,cy,cz],dir:[dx,dy,dz]};
 });
 const pronto={buffers:buffers,escala:modelo.escala,centroY:modelo.centroY,giroBase:modelo.giroBase,total:buffers.length};
 holo3d.modelos[chave]=pronto;
 return pronto;
}
// Desenha o objeto 3D real com o toque atual. Retorna false sem WebGL.
function desenharObjeto3D(ctx,chave,p,t){
 const modelo=garantirModelo3D(chave);
 if(!modelo)return false;
 const cv=holo3d.cv,gl=holo3d.gl,loc=holo3d.loc;
 const dpr=Math.min(1.35,window.devicePixelRatio||1); // leve A07
 const W=window.innerWidth,H=window.innerHeight;
 if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
 cv.style.display='block';
 gl.viewport(0,0,cv.width,cv.height);
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 gl.useProgram(holo3d.prog);
 const total=modelo.total;
 const giro=modelo.giroBase+holoGiroExtra+holoToque.giro*Math.PI/180;
 const inclinacao=0.14+holoToque.inclin*Math.PI/180;
 const cg=Math.cos(giro),sg=Math.sin(giro),ci=Math.cos(inclinacao),si=Math.sin(inclinacao);
 const escala=(W<560?modelo.escala:modelo.escala*1.08)*holoToque.zoom*(1-0.16*Math.min(1,holoToque.explodido));
 const vista=[escala,0,0,0, 0,escala,0,0, 0,0,1,0, holoToque.panX*0.005,modelo.centroY*escala-0.80-holoToque.panY*0.005,-5.6,1]; // v191: centro do objeto fica no palco em qualquer angulo
 const rotY=[cg,0,-sg,0, 0,1,0,0, sg,0,cg,0, 0,0,0,1];
 const rotX=[1,0,0,0, 0,ci,si,0, 0,-si,ci,0, 0,0,0,1];
 const base=multiplicaMatriz(vista,multiplicaMatriz(rotX,rotY));
 const proj=matrizPerspectiva(0.72,W/H,0.1,30);
 gl.uniform1f(loc.tempo,t);
 if(!holoToque.explodidoPeca)holoToque.explodidoPeca={};
 const ancorasPx=[];
 for(let i=0;i<total;i++){
  const B=modelo.buffers[i];
  const q=Math.max(0,Math.min(1,p*total-i));
  const suave=q*q*(3-2*q),entra=1-suave;
  const alvoExplodido=Math.max(holoToque.explodido,holoToque.soltas[i]?1:0)*(p>=1?1:p*p);
  const ant=holoToque.explodidoPeca[i]==null?alvoExplodido:holoToque.explodidoPeca[i];
  const ex=ant+(alvoExplodido-ant)*0.16;holoToque.explodidoPeca[i]=ex;
  const flutua=ex>0.02?Math.sin(t*1.6+i*1.7)*0.045*ex:0;
  const dx=B.dir[0]*(ex*0.95+entra*0.80);
  const dy=B.dir[1]*(ex*0.95+entra*0.80)+entra*0.40+flutua;
  const dz=B.dir[2]*(ex*0.95+entra*0.80)-entra*0.35;
  const s=0.55+0.45*suave;
  // escala em volta do centro do objeto (nao da origem do mundo)
  const modeloMat=[s,0,0,0, 0,s,0,0, 0,0,s,0,
   dx,dy-s*modelo.centroY,dz,1]; // v191: gira em volta do centro (frente/costas/cima/baixo)
  const mundo=multiplicaMatriz(base,modeloMat);
  gl.uniformMatrix4fv(loc.modelo,false,new Float32Array(mundo));
  gl.uniformMatrix4fv(loc.mvp,false,new Float32Array(multiplicaMatriz(proj,mundo)));
  const entrando=q<1&&q>0;
  gl.uniform3f(loc.corBase,entrando?0.25:0.10,entrando?0.95:0.72,entrando?0.62:1.0);
  if(q>0){
   gl.bindBuffer(gl.ARRAY_BUFFER,B.pos);gl.enableVertexAttribArray(loc.p);gl.vertexAttribPointer(loc.p,3,gl.FLOAT,false,0,0);
   gl.bindBuffer(gl.ARRAY_BUFFER,B.nor);gl.enableVertexAttribArray(loc.n);gl.vertexAttribPointer(loc.n,3,gl.FLOAT,false,0,0);
   gl.bindBuffer(gl.ARRAY_BUFFER,B.cor);gl.enableVertexAttribArray(loc.c);gl.vertexAttribPointer(loc.c,1,gl.FLOAT,false,0,0);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,B.idx);
   gl.depthMask(false); // v192 vidro holografico: interior visivel
   gl.uniform1f(loc.alfa,0.58*suave);
   gl.drawElements(gl.TRIANGLES,B.nIdx,B.tipoIdx||gl.UNSIGNED_INT,0);
   gl.depthMask(true);
   gl.uniform1f(loc.alfa,0.92*suave);
   gl.bindBuffer(gl.ARRAY_BUFFER,B.linhas);gl.vertexAttribPointer(loc.p,3,gl.FLOAT,false,0,0);
   gl.disableVertexAttribArray(loc.n);gl.vertexAttrib3f(loc.n,0,0,1);
   gl.disableVertexAttribArray(loc.c);gl.vertexAttrib1f(loc.c,1);
   gl.drawArrays(gl.LINES,0,B.nLinhas);
  }
  // ponto tocavel da peca projetado na tela
  const mvp=multiplicaMatriz(proj,mundo);
  const v=[B.centro[0],B.centro[1],B.centro[2],1];const r=[0,0,0,0];
  for(let l=0;l<4;l++){let soma2=0;for(let k=0;k<4;k++)soma2+=mvp[k*4+l]*v[k];r[l]=soma2}
  ancorasPx.push([(r[0]/r[3]*0.5+0.5)*W,(-r[1]/r[3]*0.5+0.5)*H]);
 }
 holoToqueInfo={chave:chave,total:total,ancoras:null,ancorasPx:ancorasPx};
 // nos tocaveis pequenos sobre as pecas (sem texto, silencio do palco)
 if(ctx&&p>=0.55){
  ctx.save();
  for(let i=0;i<total;i++){
   const q=Math.max(0,Math.min(1,p*total-i));if(q<0.55)continue;
   const a=ancorasPx[i];const solta=!!holoToque.soltas[i]||holoToque.explodido>0.5;
   ctx.beginPath();ctx.arc(a[0],a[1],solta?11:7,0,Math.PI*2);
   ctx.fillStyle=solta?'rgba(52,211,153,0.30)':'rgba(14,165,233,0.20)';ctx.fill();
   ctx.strokeStyle=solta?'rgba(52,211,153,0.95)':'rgba(125,211,252,0.75)';ctx.lineWidth=1.4;ctx.stroke();
   ctx.beginPath();ctx.arc(a[0],a[1],2.2,0,Math.PI*2);ctx.fillStyle='rgba(224,242,254,0.95)';ctx.fill();
   // rotulo pequeno da peca afastada, empurrado pra fora do centro
   const mostrarRotulo=holoToque.explodido>0.14||!!holoToque.soltas[i];
   const nomes=(holoMontagem&&holoMontagem.pecas)||[];
   if(mostrarRotulo&&nomes[i]){
    let ox=a[0]-W/2,oy=a[1]-H*0.50;const mod=Math.sqrt(ox*ox+oy*oy)||1;ox/=mod;oy/=mod;
    const nome=String(nomes[i]).toUpperCase();
    ctx.font='700 9px system-ui';const tw=ctx.measureText(nome).width+12;
    let lx=Math.max(6,Math.min(W-tw-6,a[0]+ox*62-tw/2));
    let ly=Math.max(H*0.285,Math.min(H*0.645,a[1]+oy*44-9+(i%3-1)*20)); // v192 rotulos escalonados sem empilhar
    ctx.strokeStyle='rgba(125,211,252,0.55)';ctx.lineWidth=1;ctx.setLineDash([3,3]);
    ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(lx+tw/2,ly+9);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle='rgba(2,18,36,0.86)';ctx.strokeStyle='rgba(56,189,248,0.75)';
    ctx.beginPath();ctx.roundRect(lx,ly,tw,18,6);ctx.fill();ctx.stroke();
    ctx.fillStyle='rgba(224,242,254,0.97)';ctx.textAlign='center';ctx.fillText(nome,lx+tw/2,ly+12.5);
   }
  }
  ctx.restore();
 }
 return true;
}

// v112: HUD fino em camadas (padrao generico de laboratorio holografico):
// regua superior com ticks e leitura real (hora/versao/estado), engrenagens
// laterais girando devagar, aneis segmentados, cantos chanfrados e painel de
// dados da peca atual. Brilho so nas linhas; texto legivel; dado sempre real.
function desenharHudLab(ctx,W,H,cx,cy,esc,t){
 const fino='rgba(125,211,252,0.55)',forte='rgba(186,230,253,0.95)',verde='rgba(52,211,153,0.95)';
 ctx.save();
 // regua superior com ticks
 const y0=54,x0=W*0.06,x1=W*0.94;
 ctx.strokeStyle=fino;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y0);ctx.stroke();
 for(let i=0;i<=40;i++){const x=x0+(x1-x0)*i/40,h=i%10===0?12:(i%5===0?8:4);ctx.beginPath();ctx.moveTo(x,y0);ctx.lineTo(x,y0+h);ctx.stroke()}
 const agoraD=new Date();
 const leitura=agoraD.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'})+'  ·  JARVES '+VERSAO_JARVES.toUpperCase();
 ctx.font='700 11px ui-monospace,monospace';ctx.textAlign='center';ctx.fillStyle=forte;ctx.fillText(leitura,cx,y0-8);
 // cantos chanfrados do palco
 const m=14,c=26;ctx.strokeStyle='rgba(56,189,248,0.7)';ctx.lineWidth=1.6;
 [[m,m+70,1,1],[W-m,m+70,-1,1],[m,H-150,1,-1],[W-m,H-150,-1,-1]].forEach(function(q){
  ctx.beginPath();ctx.moveTo(q[0]+q[2]*c,q[1]);ctx.lineTo(q[0]+q[2]*8,q[1]);ctx.lineTo(q[0],q[1]+q[3]*8);ctx.lineTo(q[0],q[1]+q[3]*c);ctx.stroke();});
 // engrenagens laterais (dentes + furo central), giro lento e oposto
 function engrenagem(gx,gy,r,dentes,giro){
  ctx.strokeStyle='rgba(56,189,248,0.5)';ctx.lineWidth=1.4;ctx.beginPath();
  for(let i=0;i<dentes;i++){const a=giro+i/dentes*Math.PI*2,a2=a+Math.PI/dentes;
   ctx.lineTo(gx+Math.cos(a)*r,gy+Math.sin(a)*r);ctx.lineTo(gx+Math.cos(a2)*r*1.18,gy+Math.sin(a2)*r*1.18);}
  ctx.closePath();ctx.stroke();
  ctx.beginPath();ctx.arc(gx,gy,r*0.62,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.arc(gx,gy,r*0.22,0,Math.PI*2);ctx.stroke();
 }
 engrenagem(W*0.09,H*0.30,26,12,t*0.25);
 engrenagem(W*0.09+40,H*0.30+34,16,9,-t*0.38);
 engrenagem(W*0.91,H*0.30,26,12,-t*0.25);
 engrenagem(W*0.91-40,H*0.30+34,16,9,t*0.38);
 // aneis segmentados em volta do objeto (instrumento, nao enfeite solto)
 for(let r=0;r<2;r++){
  const raio=esc*(1.62+r*0.22),seg=36;
  for(let i=0;i<seg;i++){
   if(i%3===2)continue;
   const a0=t*(r?-0.12:0.18)+i/seg*Math.PI*2,a1=a0+Math.PI*2/seg*0.72;
   ctx.beginPath();ctx.ellipse(cx,cy+esc*0.18,raio,raio*0.42,0,a0,a1);
   ctx.strokeStyle=i%9===0?verde:'rgba(56,189,248,'+(0.5-r*0.18)+')';ctx.lineWidth=r?1:1.6;ctx.stroke();
  }
 }
 ctx.restore();
}
function iniciarHolo(){
 try{holoLigado=localStorage.getItem('jarves-holo')!=='off'}catch(e){}
 const cv=document.getElementById('holo');if(!cv||!cv.getContext)return;
 const ctx=cv.getContext('2d');let W=0,H=0,ultimoFrame=0;
 function tamanho(){W=window.innerWidth;H=window.innerHeight;var escQ=Math.min(jarvesQualidade.resolucao,window.devicePixelRatio||1);cv.width=Math.max(1,Math.round(W*escQ));cv.height=Math.max(1,Math.round(H*escQ));ctx.setTransform(escQ,0,0,escQ,0,0)}window.__jarvesHoloResize=tamanho;
 tamanho();window.addEventListener('resize',tamanho);
 const verts=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
 const arestas=[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
 const pecas=verts.map(function(v,i){return {alvo:v,solta:[Math.sin(i*2.4)*3.2,Math.cos(i*1.7)*2.6,-1.5+i*0.45]}});
 function desenhar(agoraRaf){
  requestAnimationFrame(desenhar);
  if(document.hidden)return; // pausa fora de uso: nao desenha com app atras
  const interagindo=holoToque.tocando||Math.abs(holoToque.velGiro)>0.02||Math.abs(holoToque.explodido-holoToque.explodidoAlvo)>0.01;
  const intervalo=interagindo?jarvesQualidade.msToque:jarvesQualidade.msParado; // v226: FPS pelo modo (economica 10/30, equilibrada 20/60, alta 30/60)
  if(agoraRaf-ultimoFrame<intervalo)return;ultimoFrame=agoraRaf;
  if(!holoToque.tocando&&Math.abs(holoToque.velGiro)>0.01){holoToque.giro=(holoToque.giro+holoToque.velGiro)%360;holoToque.velGiro*=0.94}if(!holoToque.tocando&&Math.abs(holoToque.velInclin||0)>0.01){holoToque.inclin=(holoToque.inclin+holoToque.velInclin)%360;holoToque.velInclin*=0.94}
  holoToque.explodido+=(holoToque.explodidoAlvo-holoToque.explodido)*0.12;
  ctx.clearRect(0,0,W,H);
  if(!holoLigado)return;
  // v99: o relogio do requestAnimationFrame nao e o mesmo do Date.now();
  // misturar os dois fazia a montagem nascer negativa e o desenho sumir.
  const agora=Date.now();
  const t=(agora-holoInicio)/1000;let montado;if(holoMontagem){montado=Math.max(0,Math.min(1,(agora-holoMontagem.inicio)/(holoMontagem.pecas.length*380)))}else{montado=Math.min(1,(t%14)/5)}const suave=montado*montado*(3-2*montado);
  const cx=W/2+holoToque.panX,cy=H*0.55+holoToque.panY,esc=(holoMontagem?Math.min(W*0.42,H*0.30):Math.min(W,H)*0.34)*holoToque.zoom,ang=t*0.45+holoGiroExtra+holoToque.giro*Math.PI/180,ca=Math.cos(ang),sa=Math.sin(ang),cb=Math.cos(0.6),sb=Math.sin(0.6);
  function projetar(p){
   let x=p[0]*ca-p[2]*sa,z=p[0]*sa+p[2]*ca,y=p[1]*cb-z*sb;z=p[1]*sb+z*cb;
   const f=3.2/(3.2+z);return [cx+x*esc*f,cy+y*esc*f,f];
  }
  const chavePalcoFoto=holoMontagem?chaveFotoHolo(holoMontagem.nome):holoFotoCena;
  if(chavePalcoFoto&&HOLO_FOTOS[chavePalcoFoto]&&!holoFotoErro[chavePalcoFoto]&&!holoMontagem&&(holoCena&&holoCena.tipo!=='criar')){
   const pFoto=holoMontagem?montado:Math.max(0,Math.min(1,(agora-holoCena.inicio)/4500));
   desenharFotoHolo(ctx,cx,cy,esc,t,pFoto);return;
  }
  ctx.strokeStyle='rgba(14,165,233,0.28)';ctx.lineWidth=1;const horizonte=H*0.62;for(let i=0;i<=10;i++){const y=horizonte+Math.pow(i/10,1.7)*(H-horizonte);ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}for(let i=-8;i<=8;i++){ctx.beginPath();ctx.moveTo(cx+i*W*0.045,horizonte);ctx.lineTo(cx+i*W*0.22,H);ctx.stroke();}ctx.strokeStyle='rgba(56,189,248,0.65)';ctx.beginPath();ctx.ellipse(cx,horizonte+esc*0.55,esc*1.9,esc*0.42,0,0,Math.PI*2);ctx.stroke();
  for(let i=0;i<jarvesQualidade.particulas;i++){const px=(i*137.5)%W,py=H-((t*26+i*53)%(H*0.8));ctx.beginPath();ctx.arc(px,py,1.4+(i%3),0,Math.PI*2);ctx.fillStyle='rgba(125,211,252,'+(0.12+0.2*Math.abs(Math.sin(t*2+i)))+')';ctx.fill()}
  const varre=(t*90)%(H+160)-80;ctx.fillStyle='rgba(56,189,248,0.05)';ctx.fillRect(0,varre,W,46);ctx.fillStyle='rgba(125,211,252,0.16)';ctx.fillRect(0,varre+44,W,2);ctx.strokeStyle='rgba(56,189,248,0.5)';ctx.lineWidth=1.4;
  for(let r=0;r<3;r++){
   ctx.beginPath();
   for(let i=0;i<=72;i++){const a=i/72*Math.PI*2,raio=1.55+r*0.34;
    const q=projetar([Math.cos(a)*raio,Math.sin(a)*raio*0.32,(r-1)*0.25]);
    if(i===0)ctx.moveTo(q[0],q[1]);else ctx.lineTo(q[0],q[1]);}
   ctx.stroke();
  }
  // v167: fundo limpo, sem HUD/engrenagens por cima do objeto
  if(holoCena&&holoCena.tipo!=='criar'){
   const pcena=Math.max(0,Math.min(1,(agora-holoCena.inicio)/4500));
   if(!desenharFotoHolo(ctx,cx,cy,esc,t,pcena)){esconderFotoHolo();desenharCena(ctx,holoCena.tipo,cx,cy,esc,t,pcena,holoCena.detalhe);}
   return;
  }
  if(holoMontagem){desenharCriacao(ctx,cx,cy,esc,t,montado);return;}esconderFotoHolo();
  const pontos=pecas.map(function(pc){
   const p=[0,1,2].map(function(k){return pc.solta[k]+(pc.alvo[k]-pc.solta[k])*suave});
   return projetar(p);
  });
  ctx.strokeStyle='rgba(125,211,252,'+(0.25+0.65*suave)+')';ctx.lineWidth=2;
  arestas.forEach(function(e){ctx.beginPath();ctx.moveTo(pontos[e[0]][0],pontos[e[0]][1]);ctx.lineTo(pontos[e[1]][0],pontos[e[1]][1]);ctx.stroke()});
  pontos.forEach(function(q){ctx.beginPath();ctx.arc(q[0],q[1],4*q[2],0,Math.PI*2);ctx.fillStyle='rgba(186,230,253,0.95)';ctx.fill()});
  ctx.beginPath();ctx.arc(cx,cy,10+3*Math.sin(t*3),0,Math.PI*2);
  ctx.fillStyle='rgba(56,189,248,'+(0.35+0.45*suave)+')';ctx.fill();
 }
 // v153: inicia o loop de verdade (antes desenhar nunca era chamado e o
 // palco ficava vazio) e garante holograma grande atras desde a abertura.
 if(!window.__jarvesHoloRodando){window.__jarvesHoloRodando=true;
  requestAnimationFrame(function(){
   try{if(holoLigado&&!holoMontagem&&!holoCena)montarNoPalco('Jarves')}catch(e){}
   requestAnimationFrame(desenhar);
  });
 }
}

function comandoAntecipacao(v,t){
 const tn=normCena(t);
 if(/^(girar|gira|rodar|roda|outro angulo|ver de outro angulo)( o)?( holograma| palco)?$/.test(tn)){
  holoGiroExtra+=Math.PI/2;holoLigado=true;
  return 'Às suas ordens, Senhor Chefe.';
 }
 if(/^(desmonta|desmontar|desmonta ele|desmonta o objeto|abre ele|separa as pecas)$/.test(tn)){holoToque.explodidoAlvo=1;holoLigado=true;return 'Às suas ordens, Senhor Chefe.'}
 if(/^(monta|montar|monta ele|remonta|remontar|junta as pecas|fecha ele)$/.test(tn)){holoToque.explodidoAlvo=0;holoToque.soltas={};holoLigado=true;return 'Às suas ordens, Senhor Chefe.'}
 if(/^(ver as costas|mostra as costas|vira de costas|costas)$/.test(tn)){holoToque.giro=(holoToque.giro+180)%360;holoLigado=true;return 'Às suas ordens, Senhor Chefe.'}
 if(/^(ver de cima|mostra de cima|de cima)$/.test(tn)){holoToque.inclin=90;holoLigado=true;return 'Às suas ordens, Senhor Chefe.'}
 if(/^(ver de baixo|mostra de baixo|de baixo)$/.test(tn)){holoToque.inclin=270;holoLigado=true;return 'Às suas ordens, Senhor Chefe.'}
 if(/^(ver a frente|mostra a frente|de frente|frente)$/.test(tn)){holoToque.giro=0;holoToque.inclin=0;holoGiroExtra=0;holoLigado=true;return 'Às suas ordens, Senhor Chefe.'}
 if(sugestaoPendente&&/^(sim|faz|faca|fassa|pode|pode fazer|quero|manda|vai)$/.test(tn)){
  const sug=sugestaoPendente;sugestaoPendente=null;
  setTimeout(function(){try{text.value=sug.comando;form.requestSubmit()}catch(e){}},80);
  return '🎩 Às suas ordens, Senhor Chefe — fazendo agora: '+sug.texto+'. Olha o palco.';
 }
 if(sugestaoPendente&&/^(nao|deixa|depois|agora nao)$/.test(tn)){
  sugestaoPendente=null;
  return '🎩 Como quiser, Senhor Chefe. Fico pronta pra próxima ordem.';
 }
 return null;
}
function comandoPalco(v,t){
 const tn=normCena(t);
 if(/^(minha|meu|administrar|conectar|vincular|abrir|ligar|desligar|permitir|bloquear)\\b/.test(tn)&&!/(criar|montar|cria|monta|desenhar|fazer|fassa)/.test(tn))return null;
 const veicQ=veiculoDoPedido(tn);
 if(veicQ&&/(marca|modelo|velocidade|quilometragem|consumo|preco|potencia|ficha|mostra|mostre|cria|criar|fassa|faca|faz|quero|como e|qual)/.test(tn)){const pecasQ=montarNoPalco(veicQ.nome);return '🏍️ '+veicQ.nome+', Senhor Chefe: '+veicQ.dados.map(function(d){return d[0]+' '+d[1]}).join(' · ')+'. Fonte: '+veicQ.fonte+'.';}
 if(/^(criar|montar|cria|monta|crie|monte|construir|construa|desenhar|desenha|desenhe|projetar|projete|fazer|faca|fassa|fasa|faz)\\s+(um|uma|o|a)?\\s*(roteiro|anuncio|oferta|cupom|sorteio|codigo|senha|pin|link|status|plano|legenda|bio|titulo|descricao|gancho|stories|orcamento|cobranca|proposta|entrega|recibo|conta|aparelho|alarme|compromisso|documento|email|pix|agenda|rotina|tarefa|nota|tarefa|ideia|cliente|pedido|estoque|cofrinho|aniversario)\\b/.test(tn))return null;
 const tnLimpo=tn.replace(/^(jarves|ei jarves|oi jarves|por favor|pfv|oi|ola)[,\\s]+/,'');
 const m=/^(?:criar|montar|cria|monta|crie|monte|construir|construa|desenhar|desenha|desenhe|projetar|projete|fazer|faca|fassa|fasa|faz|quero ver|me mostra|mostra|mostre|quero)\\s+(?:um\\s+|uma\\s+|o\\s+|a\\s+)?(.{2,60})$/.exec(tnLimpo)
  ||/\\b(?:criar|montar|cria|monta|crie|monte|desenhar|desenha|fazer|faca|fassa|faz|me mostra|mostra|mostre)\\s+(?:um\\s+|uma\\s+|o\\s+|a\\s+)?(.{2,60})$/.exec(tnLimpo)
  ||/^(?:um\\s+|uma\\s+|o\\s+|a\\s+)?([a-z][a-z -]{1,40}?)(?:\\s+(?:3d|em 3d|no holograma|no palco))?$/.exec(tnLimpo);
 if(!m)return null;
 let nome=m[1].trim().replace(/^(montagem|holograma|desenho|modelo|projeto)\\s+(de\\s+|da\\s+|do\\s+)?(um\\s+|uma\\s+|o\\s+|a\\s+)?/,'').replace(/\\s+(3d|em 3d|no palco|pra mim|para mim|ai|aí|agora|rapido|rápido)$/,'').trim();
 if(/^(nome|texto|ideia|plano|estrategia|cronograma|dieta|treino|resumo|analise|lista|video|imagem|jogo|site|planilha|pergunta|historia|poema|musica|receita|frase|mensagem|carta|curriculo|contrato|relatorio|apresentacao|trabalho|projeto|negocio|empresa|marca|logo|conteudo|post|publicacao|propaganda|marketing|viagem|itinerario|reserva|hotel|passagem|ingresso|convite|cartao|lembrete|aviso|calendario)\\b/.test(nome)&&!/\\b(3d|holograma|palco)\\b/.test(tnLimpo))return null;
 const veic=veiculoDoPedido(nome);if(veic)nome=veic.nome;
 const conhecido=veic?null:/\\b(maquina de lavar|ar-condicionado|ar condicionado|moto|motocicleta|motinha|motoca|carro|automovel|casa|predio|apartamento|celular|telefone|smartphone|robo|armadura|jarves|foguete|nave|bicicleta|bike|magrela|aviao|drone|barco|navio|lancha|geladeira|freezer|tv|televisao|televisor|ventilador|capacete|cadeira|poltrona|mesa|escrivaninha|sofa|cama|computador|notebook|relogio|smartwatch|despertador|alarme|fogao|lavadora|camera|roteador|tomada|loja|cidade|mapa|violao|guitarra|skate|patinete|helicoptero|trem|onibus|caminhao|ponte|castelo|espada|escudo|pistola|oculos|tenis|chinelo|mochila|garrafa|copo|prato|panela|bola|boneco|personagem|cachorro|gato|cavalo|peixe|passaro|arvore|flor|planeta|terra|lua|estrela|coracao|dragao|dinossauro|elefante|leao|tigre|urso|macaco|borboleta|abelha|formiga|aranha|cobra|tubarao|baleia|golfinho|pinguim|coruja|aguia|galinha|vaca|porco|ovelha|coelho|tartaruga|sapo|rato|esquilo|girafa|zebra|hipopotamo|rinoceronte|canguru|panda|koala|lobo|raposa|veado|alce|bufalo|camelo|lhama|alpaca|javali|castor|lontra|foca|morsa|polvo|lula|caranguejo|lagosta|camarao|ostra|caracol|lesma|minhoca|joaninha|grilo|cigarra|mosca|mosquito|pulga|carrapato|escorpiao|centopeia|louva-a-deus|gafanhoto|libelula|mariposa|besouro|barata|traca|cupim|termita|vespa|marimbondo|zangao|rainha|operaria|soldado|princesa|principe|rei|rainha|bruxa|mago|fada|duende|gnomo|elfo|anao|gigante|ogro|troll|vampiro|lobisomem|zumbi|fantasma|esqueleto|mumia|pirata|ninja|samurai|cavaleiro|gladiador|viking|espartano|romano|egipcio|grego|maia|asteca|inca|indio|cowboy|vaqueiro|fazendeiro|pescador|cacador|lenhador|mineiro|ferreiro|carpinteiro|pedreiro|pintor|musico|cantor|dancarino|ator|palhaco|magico|astronauta|piloto|motorista|motoboy|entregador|policial|bombeiro|medico|enfermeiro|professor|aluno|crianca|bebe|idoso|homem|mulher|menino|menina)\\b/.exec(nome);
 if(conhecido)nome=conhecido[1];
 else if(!/\\b(3d|holograma|palco)\\b/.test(tnLimpo))return null; // v227: objeto desconhecido sem pedido 3d explicito e pergunta pro Gemini, nao holograma
 if(nome.length<2)return null;
 const pecas=montarNoPalco(nome);
 return 'Às suas ordens, Senhor Chefe.';
}
function comandoHolo(v,t){
 if(t==='montagem 3d'||t==='holograma'||t==='liga holograma'||t==='ligar holograma'||t==='monta a jarves'||t==='montagem'){
  holoLigado=true;holoInicio=Date.now();
  try{localStorage.setItem('jarves-holo','on')}catch(e){}
  montarNoPalco('Jarves');return 'Às suas ordens, Senhor Chefe.';
 }
 if(t==='desliga holograma'||t==='desligar holograma'||t==='apaga holograma'||t==='sem holograma'){
  holoLigado=false;esconderMoto3D();esconderFotoHolo();
  try{localStorage.setItem('jarves-holo','off')}catch(e){}
  return 'Apagado, Senhor Chefe.';
 }
 return null;
}
function comandoManos(v,t){
 const NL=String.fromCharCode(10);
 const feito=[
  'Qualidade grafica Economica/Equilibrada/Alta (v226, Prompt Master etapa 3): comando no chat muda de verdade particulas, FPS do holograma, resolucao do canvas, sombras e blur, guardado no aparelho e aplicado na hora; padrao Equilibrada igual ao de antes, layout robo cima/objeto baixo e fundo parado intactos. Auditoria JARVES 3.0 atualizada com tabela por area (etapa 1).',
  'Tarefa refeita nao some na sincronizacao (v216): tarefa cancelada num aparelho e refeita depois sumia quando o outro aparelho sincronizava a lapide antiga do cancelamento — o servidor removia a refeita pelo id sem olhar a hora do refaz, a copia refeita restaurada era barrada e o merge do banco filtrava pela criacao antiga, e a pagina guardava a lapide vencida pra sempre. Agora o carimbo de vida mais novo da tarefa (criacao ou refaz) vence a lapide antiga na pagina, no servidor e no merge do banco permanente; lapide vencida sai dos dois lados, cancelar de novo com carimbo mais novo continua cancelando e copia velha de antes do cancelamento continua barrada. Nada removido.',
  'Rotina recriada nao some na sincronizacao (v214): rotina apagada num aparelho e marcada de novo depois sumia quando o outro aparelho sincronizava a lapide antiga do apagamento — o servidor registrava a lapide velha e apagava a rotina recriada, e a pagina derrubava a copia dela e guardava a lapide vencida pra sempre, entao ela nunca mais disparava. Agora o carimbo de vida mais novo da rotina (criacao/recriacao, retomada ou pausa) vence a lapide antiga na pagina, no servidor e no merge do banco permanente; lapide vencida sai dos dois lados, e apagar de novo com carimbo mais novo continua apagando.',
  'Desligar conta nao volta sozinho (v213): desligar a conta Google so apagava a copia do servidor e o banco permanente religava a copia antiga no reinicio seguinte — ela dizia desligada e voltava ligada sozinha, com acesso a agenda/email/Drive de novo sem ele pedir. Agora desligar registra carimbo e a decisao mais nova vence dos dois lados: copia antiga nao religa, desligamento vindo do banco desliga a copia local, e reconectar depois do desligamento continua valendo normalmente',
  'Pedido igual executa de novo (v212): guardar, sincronizar ou pedir a mesma coisa de novo dentro de 10 minutos voltava com a resposta velha sem executar, porque o servidor guardava a resposta pelo conteudo do pedido. Agora a resposta guardada so volta no retry com o mesmo codigo unico (queda de rede nao duplica tarefa, memoria nem email); pedido novo, mesmo igual, executa de verdade, e a pagina poe codigo unico em todo pedido proprio. Nada removido.',
  'Reaprender nao some na sincronizacao (v211): fato esquecido e guardado de novo sumia na sincronizacao seguinte — a lapide antiga do esquecimento (copia de outro aparelho, ou a do aparelho que o guarda/anota/aprende sem que nao limpava) apagava o fato reaprendido do servidor e do aparelho. Agora guardar de novo registra reaprendido com carimbo e vence lapide antiga ou sem carimbo; esquecer de novo, com carimbo mais novo, apaga de verdade; lapide vencida sai do aparelho na sincronizacao. Nada removido.',
  'Rotina no horario certo (v210): rotina marcada depois do horario dela disparava na hora no mesmo dia — marcar "todo dia as 7h" as 20h fazia ela trabalhar as 20h de hoje queimando cota, e retomar rotina pausada depois do horario tambem disparava na hora, contra o "proximo horario" prometido. A causa: o carimbo de criacao da rotina se perdia na sincronizacao aparelho-servidor. Agora o carimbo atravessa a sincronizacao e o primeiro disparo e sempre a proxima ocorrencia; rotina antiga com o servidor dormindo continua disparando atrasada no mesmo dia, e rotina recriada sem internet depois de apagada nao some mais na sincronizacao. Nada foi removido',
  'Holograma no padrao da referencia (v206): ele reclamou que o robo de fundo e a moto estavam fracos. Oficina nova vazia (mesa com disco projetor, pegboard, paineis blueprint) fixa atras, moto translucida detalhada com pecas explodidas em fundo preto puro (sem bloco branco do recorte antigo, sem moto duplicada do fundo), street 160 no mesmo padrao, e robo do painel adulto de colete tatico, bermuda e tatuagem no computador. So o objeto move/gira; fundo parado',
  'Etapa concluida nao roda de novo (v205): a mesma etapa do mesmo trabalho concluia e voltava aberta na sincronizacao seguinte, porque a copia antiga do aparelho ressuscitava a etapa ja pronta — rodava de novo queimando cota e duplicando resultado (visto ao vivo: 4 conclusoes da mesma etapa). Agora resultado do mesmo grupo+etapa barra a copia antiga, copia ja ressuscitada sai da fila, grupo novo e refaz legitimo continuam entrando',
  'Refaz nao e desfeito pelo aviso antigo (v204): tarefa que falhou 3 vezes e ele mandou refazer era fechada de novo na sincronizacao seguinte, porque a pagina manda os resultados guardados no aparelho a cada 45s e o aviso de erro antigo fechava a tarefa refeita como concluida, descartando o resultado novo. Agora o refaz ganha carimbo de hora e so resultado depois dele fecha a tarefa; o aviso antigo fica no historico. Mesmo cuidado no merge do banco permanente. Nada foi removido',
  'Cancelada nao ressuscita (v203): tarefa unica pedida na pagina ficava guardada no aparelho sem id e o servidor criava com id — cancelar pelo id nao tirava a copia do aparelho e ela voltava na sincronizacao seguinte, rodando o que ele mandou parar. Agora a lapide do cancelamento tambem barra a copia antiga sem id do mesmo texto criada antes do cancelamento; copia igual com id diferente continua viva e pedir de novo depois entra. Nada foi removido',
  'Etapas sem duplicar (v202): pedir trabalho em etapas na pagina gravava copia no aparelho com grupo inventado e o servidor criava o mesmo trabalho com outro grupo — na sincronizacao seguinte entrava como segundo trabalho igual e as etapas rodavam duas vezes (o mesmo no agendamento em etapas). Agora, quando o servidor confirma, a copia local e trocada pelas tarefas reais dele, com id e grupo certos; a copia local so fica se o envio falhar, como reserva sem internet. Nada foi removido',
  'Manus desativado (v201): ordem do Senhor Chefe em 29/12 — o Manus saiu de vez das IAs da Jarves (health, diagnostico, /ias e comando minhas ias dizem desativado); Gemini segue cerebro principal e Groq reserva gratuita, nenhuma funcao foi apagada',
  'Pedir de novo nao some (v200): pedir o mesmo trabalho outra vez sumia na sincronizacao — a restauracao do aparelho descartava a tarefa nova so porque ja existia resultado guardado com o mesmo texto, entao se o Render reiniciasse ela nunca rodava nem avisava. Agora resultado velho so barra a copia velha da tarefa ja concluida (mesmo id) ou pendente antiga sem id; copia nova e pedido novo feito no aparelho entram na fila e entregam o segundo resultado',
  'Voz testada ao vivo e corrigida (v199): no teste real a voz masculina Antonio +35% saiu a 176-205 palavras/min, mas a espera antes de falar chegou a 4-10s e as vezes falhava (502) caindo na voz do aparelho. Agora as frases sao buscadas em pipeline (proxima enquanto toca a atual), timeout curto e terceira tentativa com outra voz masculina (Donato) antes de qualquer reserva',
  'Voz rapida e continua testada (v198): ordem dele em 29/12 — configurar, testar ao vivo e so depois dizer pronto. Voz masculina Antonio +35% confirmada em audio real do servidor; as frases da resposta agora sao pre-buscadas todas em paralelo e tocadas em sequencia, sem pausa entre uma frase e outra; espera do servidor cortada (timeout 10s, retry curto) pra nao cair na voz lenta do aparelho',
  'Copia igual nao funde na sincronizacao (v197): o mesmo trabalho aberto duas vezes (rotina de hoje com a de ontem ainda na fila) perdia a segunda copia quando o Render reiniciava e o aparelho restaurava — a sincronizacao e o merge do banco achavam a tarefa pelo texto e fundiam as duas; o resultado de uma copia ainda fechava a outra aberta e o resultado igual da segunda era descartado como duplicado. Agora com id dos dois lados so casa quem tem o mesmo id (servidor, aparelho, banco e aviso de resultado), copia antiga sem id continua casando pelo texto e nada some nem fecha no lugar da outra',
  'Cancelar uma copia nao mata a outra (v195): a lapide do cancelamento ainda era so texto+grupo — cancelar uma copia do mesmo trabalho fazia a sincronizacao e o merge do banco apagarem tambem a copia igual que ele nao cancelou, e na pagina cancelar uma etapa apagava o grupo inteiro da copia do aparelho, inclusive etapa anterior aberta. Agora a lapide guarda o id da copia cancelada (servidor, aparelho e banco), sai so quem ele cancelou e lapide antiga sem id continua valendo.',
  'Cada tarefa e uma so (v194): a fila identificava o trabalho so pelo texto — o mesmo trabalho pedido duas vezes fazia concluir, falhar, cancelar ou refazer mexer na copia errada, e tarefa cancelada enquanto rodava ainda entregava resultado no fim. Agora cada tarefa nasce com id proprio (servidor, copia do aparelho e banco permanente preservam o id), a fila conclui/falha a copia certa e o que ele cancelou nao entrega mais nada.',
  'Holograma estilo oficina 4D (v192): referencia da moto azul transparente — oficina fixa atras (parede/janela/prateleiras/ferramentas/luminarias/paineis tecnicos), mesa base circular com ticks, vidro holografico translucido interior visivel borda brilhante, espelhos moto, pecas explodidas nomeadas linhas, giro 360 horizontal+vertical fundo parado, leve A07, ainda nao fotorealista',
  'Etapas nao travam apos reinicio (v193): se o Render reiniciar entre uma etapa e outra do trabalho em etapas, a copia do aparelho restaura a cadeia inteira — a etapa anterior concluida volta com o resultado dela e a seguinte roda; se a anterior falhou, ela volta como erro e as seguintes paradas, e refaz religa da que falhou. Etapa parada/esperando tambem nao volta mais como pendente comum e as tentativas nao zeram na restauracao',
  'Desmontar o OBJETO e girar 360 de verdade (v191): reclamacao dele em 29/12 — desmontar fatiava a tela/foto em quebra-cabeca e o giro nao mostrava costas/cima/baixo. Agora o objeto pedido e o modelo 3D real primeiro (foto 2D so fallback sem WebGL, sem fatia nunca): desmontar afasta as pecas reais nomeadas — no robo base/pes, perna esquerda/direita, tronco/colete, braco esquerdo/direito, cabeca, engrenagens internas e nucleo — e remontar encaixa de volta; arrastar gira 360 na horizontal E na vertical (frente, cima, costas, baixo) em volta do centro do objeto, fundo parado. Comandos: desmonta, monta, ver as costas, ver de cima, ver de baixo, de frente. Honesto: modelo 3D procedural holografico, ainda nao fotorealista igual a referencia',
  'Pausada nao dispara (v191): rotina que ele pausou voltava a disparar sozinha — copia antiga de outro aparelho, ainda ativa, despausava a rotina na sincronizacao, a pagina ignorava a pausa vinda do servidor e o merge do banco permanente tambem. Agora pausar/retomar guarda carimbo de hora no aparelho e no servidor e a decisao mais nova vence dos dois lados; copia velha nao despausa, retomar de verdade propaga, e marcar a mesma rotina de novo retoma',
  'Apagar de verdade (v189): rotina apagada ou tarefa cancelada voltava de copia antiga de outro aparelho na sincronizacao e do merge do banco permanente — ela dizia apagada e depois disparava/rodava de novo. Agora apagar registra lapide no aparelho e no servidor, nenhuma copia antiga reenvia, e marcar/pedir de novo limpa a lapide e vale',
  'Esquecer de verdade (v188): antes, falar esquece com o servidor fora do ar apagava so do aparelho e o fato voltava do servidor na proxima sincronizacao — copia antiga de outro aparelho e o merge do banco permanente tambem ressuscitavam o fato esquecido. Agora o esquecimento fica registrado no aparelho e no servidor (lapide) e nenhuma copia antiga reenvia; guardar de novo com guarda que limpa a lapide e ela reaprende',
  'Rotina de hoje nao repete apos reinicio (v187): a data da ultima execucao da rotina so vivia no servidor — a copia do aparelho apagava o campo, a restauracao zerava e o merge do banco ignorava a data mais nova, entao o Render reiniciava, ele abria a Jarves e a rotina das 7h rodava outra vez no mesmo dia com trabalho e resultado duplicados. Agora aparelho, restauracao e banco guardam a data (a maior vence) e rotina ja feita hoje so volta amanha',
  'Mesmo trabalho duas vezes entra completo (v186): pedir o mesmo trabalho em etapas de novo — ou duas rotinas iguais na mesma hora — fazia a segunda copia nascer incompleta, porque etapa com texto igual ao de outro trabalho aberto era barrada pelo nome e o grupo novo ficava sem aquela etapa pra sempre. Agora cada pedido entra com todas as etapas (grupo unico), a fila roda uma copia por vez com o contexto do grupo certo, cancelar uma copia nao apaga a outra e resultado/resumo da copia nova nao somem como duplicado da antiga — no servidor, na copia do aparelho e na restauracao',
  'Dois trabalhos nao se misturam (v185): duas rotinas em etapas disparando na mesma hora (ex.: duas as 7h) geravam o mesmo id de grupo — etapa de um trabalho podia rodar com a base do outro e cancelar/falhar um mexia nos dois. Agora cada trabalho em etapas ganha id unico (contador + aleatorio) no servidor e na copia do aparelho; rotinas juntas ficam separadas de verdade',
  'Layout dois paineis (v182): o robo tatuado de colete de assalto e bermuda sewaya ficou numa tela menor no painel do topo (19dvh, antes 23dvh) e o painel grande de baixo ficou so pro holograma do objeto pedido — mesa/projetor, pecas explodidas e toque 4D com fundo parado ganharam a altura que saiu do topo; conversa tambem menor (34vw/8.5dvh) pra nao cobrir o objeto',
  'Cancelar etapa nao trava o resto (v180): “cancela tarefa N” numa etapa do trabalho encadeado agora cancela tambem as etapas seguintes abertas do mesmo grupo, no servidor e na copia do aparelho. Antes so a etapa cancelada saia e as seguintes ficavam abertas pra sempre sem rodar (a fila exige a anterior concluida com resultado) e nem “refaz tarefa N” nelas destravava. Etapas ja concluidas e resultados ficam guardados',
  'Etapa que falha para o grupo sem perder o trabalho (v178): se uma etapa do trabalho encadeado falhar 3 vezes, as etapas seguintes nao rodam mais sem a base da anterior (antes rodavam fingindo contexto) nem somem da lista — ficam paradas e visiveis em “minhas tarefas”, o resultado avisa onde parou, e “refaz tarefa N” numa etapa parada religa a etapa que falhou e as seguintes juntas',
  'Aviso uma vez so + pecas sem corte (v176): o aviso de trabalho em segundo plano repetia duplicado — chamadas ao mesmo tempo liam o mesmo ponto antes de gravar, o ponto era o ultimo item da lista e resultado duplicado anunciava de novo. Agora trava de reentrada, dedupe, ids anunciados guardados e marcados antes de mostrar, notificacao unica (tag) no aparelho e no Android (uma notificacao resumo, sem repetir item), aviso “to trabalhando” uma vez por conjunto de tarefas. Pecas da moto sem corte: ao desmontar o conjunto encolhe pra dar margem e cada fatia e travada dentro da tela; nos das pecas tambem',
  'Sem duplicado/fantasma + desmontar todos (v174): a moto ficou como estava (boa); relogio/casa e demais objetos pararam de duplicar — o fundo virou so a mesa/projetor de baixo (mascara corta o objeto da cena atras, que aparecia de novo) e o eco borrado deslocado saiu (era o fantasma). Relogio maior, nitido e com a hora real grande e legivel embaixo dele. Desmontar agora separa de verdade em todo objeto conhecido: o recorte e fatiado em regioes sem sobreposicao (telhado sobe, paredes/janelas abrem, fundacao desce; mostrador/pulseira/caixa do relogio; banco/tanque/garfo/rodas da moto) e cada fatia afasta ao desmontar ou ao tocar na peca; montar volta a foto unica',
  'Referencia fotorealista no palco (v172): o WebGL low-poly da v171 saiu dos objetos conhecidos — agora a cena fotorealista original completa fica fixa atras (oficina escura, mesa fisica com disco projetor/feixe, paineis tecnicos laterais, pecas explodidas com linhas guia, estilo da referencia dele sem copiar) e o objeto recortado detalhado move por cima no toque (parallax 4D/zoom/pan), fundo parado. Objeto pedido sempre aparece: conhecido mostra a foto dele, sofa/cama/cadeira/mesa/ventilador/ar/computador/foguete mostram o modelo 3D proprio (antes viravam foto de casa/celular/aviao) e a bola generica de aneis foi proibida (cai no robo). Nos das pecas sempre visiveis; desmontar afasta',
  'Rotina e agenda em etapas (v168): “todo dia as 7h trabalha em etapas: escreve a legenda; escreve as hashtags; escreve o roteiro” (vale semanal/mensal) e “agenda trabalho amanha as 7h em etapas: ...; ...” agora disparam trabalho encadeado de verdade na hora marcada — cada etapa espera a anterior, usa o resultado dela e no fim entrega tudo junto em “resultados”. Antes a rotina/agenda com etapas virava um pedido unico pro cerebro, sem ordem nem contexto entre as partes',
  'Holograma estavel fundo limpo (v167): fundo poluido, parallax fraco e cena sumindo/trocando ao arrastar corrigidos — mesa/projetor fixos e limpos atras, so o objeto recortado (moto detalhada extraida da cena fotorealista) move com parallax forte e eco de profundidade, resposta/status/voz nao trocam nem apagam o objeto montado, mesmo objeto nao reinicia a revelacao e objeto novo nasce enquadrado',
 'Palco fotorealista (v167): o holograma low-poly procedural saiu do palco principal — agora a cena fotorealista com mesa fisica, projetor, objeto detalhado e pecas precisas (moto explodida nova, estilo da referencia dele) e o palco de todo objeto conhecido, com fundo limpo sem grade/HUD por cima, varredura do projetor e toque em parallax limitado que nunca vira papel; o modelo low-poly so aparece para objeto sem foto',
  'Versao falada certa (v165): falar so “versao” (ou “qual a versao”, “versao da jarves”) agora responde local na hora com a versao real da pagina e do servidor — antes caia na conversa generica e ela inventou “Versao 22” com a pagina na v164',
  'Trabalho em etapas encadeadas (v164): “trabalha em etapas: escreve a legenda; escreve as hashtags; escreve o roteiro” (atalho na pagina) entra na fila do servidor como etapas numeradas do mesmo grupo — ela faz uma por vez, so comeca a seguinte depois que a anterior terminou e recebe o resultado das anteriores como contexto; no fim entrega tudo junto em “resultados” alem do resultado de cada etapa. Copia no aparelho com grupo/etapa/total restaura o servidor se o Render reiniciar, sem duplicar e sem pular etapa. Ate 5 etapas por trabalho',
 'Objeto pedido e o objeto certo (v160): o relogio/casa/moto pedidos ainda caiam na esfera generica com aneis — as regex que escolhem o modelo 3D estavam com escape simples dentro do template da pagina e chegavam quebradas no navegador (\\b virava caractere invisivel e nunca casava). Corrigidos todos os escapes simples do template (modelo 3D, moto no palco, alarme tocou, restaurar, camera ligada, abrir aparelho, agenda trabalho); agora criar um relogio monta o relogio com ponteiros na hora real, casa monta a casa, e a conferencia roda sobre a pagina servida de verdade, nao sobre o fonte',
  'Objeto pedido aparece de verdade (v159): o Senhor Chefe pediu relogio/casa e so via a bola girando — a confirmacao curta "As suas ordens" caia em cena generica e apagava a montagem na hora. Corrigido: cena generica nao apaga objeto montado, falar confirmacao nao troca a cena, comando do palco roda cedo no dispatch e reconhece "Jarves, cria um relogio", verbo no meio da frase e objeto sozinho ("relogio", "casa", "moto"). WebGL sem extensao de indice de 32 bits (celular fraco) agora usa indice de 16 bits em vez de nao desenhar nada, e o objeto ficou mais visivel no centro',
  'Objeto 3D real tocavel (v158): ordem do Senhor Chefe em 28/12/2026 noite — a foto empilhada ainda parecia papel ao girar, entao o holograma virou modelo 3D procedural de verdade (WebGL proprio, sem biblioteca): relogio com caixa/pulseira curva/ponteiros na hora real, moto, bicicleta, carro, casa, robo, capacete, celular, computador, geladeira, TV, fogao, maquina de lavar, aviao, foguete, barco, camera, roteador, tomada, loja, cidade/mapa, sofa, cama, cadeira, mesa, ventilador, ar-condicionado e nucleo generico — todos com volume frente/lado/tras em qualquer angulo 360, montando peca por peca, desmontando no botao/toque duplo/toque na peca (peca voa pra fora na direcao dela e encaixa de volta), fundo do laboratorio parado e leve. Foto antiga so como fallback se o aparelho nao tiver WebGL',
  'Holograma com volume 4D (v157): ordem do Senhor Chefe em 28/12/2026 — o objeto nao vira mais papel fino ao girar de lado; agora sao 13 camadas do objeto empilhadas em profundidade (translateZ de -54 a +54px) dentro de um volume preserve-3d, entao em qualquer angulo 360 ele mostra corpo/espessura, com as pecas explodidas ganhando parallax de profundidade conforme o giro. Fundo do laboratorio continua fixo, leve (mesma imagem reaproveitada, sem biblioteca)',
  'Testa celular sem APK fantasma (v157): a pagina sobe de versao sem recompilar o app, entao o “testa celular” parou de comparar o APK com a versao da pagina (mandava instalar um APK v155 que nao existe e travava o checklist de permissoes). Agora ele compara com o APK real baixavel em /jarves.apk (v227): APK v154 ou mais novo conta como atual e o proximo passo volta a ser a primeira permissao que falta (microfone, bolinha, ler tela, assistente padrao); so APK mais velho que v154 recebe a ordem de baixar o link direto e instalar por cima sem apagar dados',
  'APK baixavel direto da Jarves (v227): o app Android foi recompilado alinhado na v154 (por dentro ele ainda era v152, entao o “testa celular” mandava instalar um APK v153 que nao existia) e agora baixa da propria Jarves em https://jarves-ia.onrender.com/jarves.apk — antes esse endereco dava 404 e o arquivo so existia solto no chat. Falando “app android” ela comeca o download na hora. Textos velhos que mandavam APK antigo corrigidos pro link direto. Falta ele baixar, instalar por cima (sem apagar dados), abrir e falar “testa celular”',
  'APK alinhado e painel da bolinha completo (v153): o app Android saiu da v140 pra v153 (mesma versao da pagina, entao o “testa celular” para de mandar instalar um APK que nao existia); o painel que abre pela bolinha sobre outros apps ganhou as pontes que faltavam — casa/Wi-Fi (JarvesCasa), modo seguranca (JarvesSeguranca) e diagnostico (JarvesDiagnostico) — antes esses comandos so funcionavam no app inteiro; WebView do painel fechado igual ao principal (sem arquivo local, sem conteudo misto, microfone/camera so pra origem da Jarves). Falta ele instalar o jarves.apk v173 por cima (sem apagar dados) e falar “testa celular”',
  'Holograma interativo leve (v151): toque no 3D azul — 1 dedo arrastar gira (com inercia), pinca da zoom, 2 dedos arrastando move, toque numa peca solta/encaixa aquela peca, toque duplo ou botao 🧩 desmonta/monta tudo, ⟲ volta ao normal. Sem narrar nada: removidos tambem os textos de construcao que restavam no canvas (MONTANDO/DEMONSTRANDO/painel de peca/nomezinho). Celular fraco: sem biblioteca, ~20fps parado e 60fps so no toque, pausa com app atras (document.hidden). Silencio do palco (v150) preservado',
  'Silencio do palco (v150): ordem do Senhor Chefe em 28/12/2026 — a Jarves nao narra nem descreve tela/holograma/construcao na conversa nem na voz; atras o 3D azul constroi silencioso (sem titulo do palco, etapas, rotulos de peca, ficha de peca, texto na cena nem aviso de pronto/sugestao). Ela so responde a pergunta ou confirma a ordem curto ("As suas ordens, Senhor Chefe."). Regra permanente no cerebro: so fala da tela se ele perguntar direto dela. Resposta direta sem digitacao (v147) preservada',
  'Correcao do pausar rotina (v149): o comando “pausa rotina 1”/“retoma rotina 1” da v148 nao era reconhecido na pagina (regex sem escape) e caia na conversa generica; corrigido e testado digitando na pagina — pausa marca ⏸️ PAUSADA em “minhas rotinas” e retoma volta. APK segue v140',
  'Pausar e retomar rotina (v148): “pausa rotina 1” (atalhos na pagina) para a rotina diaria/semanal/mensal sem apagar — pausada ela nao dispara no servidor nem restaura ativa se o Render reiniciar (flag guardada no servidor e no aparelho); “retoma rotina 1” volta a disparar no proximo horario; “minhas rotinas” marca ⏸️ PAUSADA. Rota POST /routine/pausar. APK segue v140',
  'Resposta direta sem digitacao (v147): ordem do Senhor Chefe em 28/12/2026 — desativada a animacao/balao de digitacao (sem balao Pensando... parcial); a Jarves so mostra o bloco de resposta final completo de uma vez so, tanto comando local quanto /chat, foto e tela; enquanto processa so o selo de estado mostra Pensando, sem texto parcial na conversa. Voz e holograma seguem iguais',
  'Rotina mensal (v146): “todo dia 5 as 9h trabalha nisso: ...” (atalho na pagina; tambem “todo mes dia 5 ...” e “rotina mensal dia 5 ...”) guarda no servidor + copia no aparelho com o dia do mes e so dispara naquele dia no horario do Senhor Chefe — mes curto (dia 29-31) faz no ultimo dia do mes; “minhas rotinas” mostra “Todo dia 5 as 09:00” separado das diarias/semanais e “cancela rotina N” apaga a certa; se o Render reiniciar, a copia do aparelho restaura com o dia do mes. APK segue v140',
  'Rotina semanal (v145): “toda segunda as 7h trabalha nisso: ...” (atalho na pagina; vale qualquer dia, com ou sem -feira, e “rotina semanal na sexta ...”) guarda no servidor + copia no aparelho com o dia da semana e so dispara naquele dia no horario do Senhor Chefe — nos outros dias nao roda; “minhas rotinas” mostra “Toda segunda as 07:00” separado das diarias e “cancela rotina N” apaga a certa; se o Render reiniciar, a copia do aparelho restaura com o dia. APK segue v140',
  'Trabalho agendado pra hora marcada (v144): “agenda trabalho amanha as 7h: ...” ou “trabalha nisso hoje as 21h30: ...” (atalho na pagina) guarda a tarefa no servidor + copia no aparelho com o horario, a fila espera a hora e ela faz sozinha sem ele pedir; hora ja passada hoje vai pra amanha com aviso; “minhas tarefas” mostra “agendada pra DD/MM HH:MM” e /tasks+/diagnostico mostram quantas agendadas e a proxima; se o Render reiniciar, a copia do aparelho restaura o horario. Diferente da rotina (todo dia), esta e uma vez so. APK segue v140',
  'Criar documento no Drive com aprovacao (v143): terceira escrita numa conta dele, sempre em duas etapas — “cria documento: titulo | texto” (atalho na pagina) so mostra a previa e guarda pendente por 10 minutos; nada e criado ate ele dizer “confirma documento”; “cancela documento” descarta. Escopo drive.file no OAuth oficial: ela so cria/mexe nos arquivos que ela mesma criou, nao le nem apaga o resto do Drive; sem conta/permissao devolve o passo unico e nada e criado',
  'Aviso de resultado + cancelar/refazer tarefa (v142): “avisa quando terminar” (atalho na pagina) pede a permissao de notificacao do aparelho e, com a Jarves aberta ou atras de outro app, ela confere a fila a cada 45 segundos e avisa na barra + telinha quando um trabalho termina; “desliga aviso” desliga. “cancela tarefa 1” tira a tarefa da fila (servidor e aparelho) e “refaz tarefa 1” zera tentativas/espera e recomeca na hora (rotas POST /task/cancel e /task/retry). Honesto: com o app fechado de vez o aviso so chega ao abrir de novo — push com app fechado entra depois; APK segue v140',
  'Fila de trabalho que nao trava (v141): “trabalha nisso” comeca na hora que a tarefa entra (antes esperava ate 1 minuto), ela faz ate 5 tarefas seguidas sem parar entre uma e outra, cada tarefa tem limite de 90 segundos — se o cerebro travar, ela nao fica presa pra sempre: marca erro, espera e tenta de novo ate 3 vezes como ja era. “minhas tarefas” mostra o que ela esta fazendo agora e a fila; /diagnostico e /tasks mostram o estado da fila (trabalhando, tarefa atual, pendentes). Rotina que dispara tambem comeca na hora. APK segue v140 (esta rodada foi so servidor/pagina)',
  'Validacao do APK + memoria permanente reforçada (v140): comando “testa celular” (atalho na pagina) le sem pedir permissao nem disparar nada o estado nativo real — versao do APK, microfone, reconhecimento de voz, bolinha sobre outros apps, Acessibilidade/ler tela, notificacoes, alarme exato, bateria e assistente padrao — e mede a latencia do servidor, entregando checklist e proximo passo unico; fora do APK ela diz isso honestamente. Banco permanente ganhou fila da gravacao mais nova (envio em curso nao perde a ultima alteracao), retry automatico com espera crescente sem descartar, status pendente/tentativas e merge que preserva campos novos do banco e logs; provado com banco simulado, falha HTTP 500 e nova tentativa. Continua faltando validar no celular real dele e ligar o banco com os valores so no Render',
  'Enviar email pelo Gmail com aprovacao (v139): segunda escrita numa conta dele, sempre em duas etapas — “manda email pra fulano@exemplo.com assunto: X texto: Y” so mostra a previa e guarda pendente por 10 minutos; nada sai ate ele dizer “confirma email”; “cancela email” descarta. So no confirma o servidor envia via rota POST /google/gmail/enviar com escopo gmail.send no OAuth oficial; sem conta/permissao de envio, diz o passo unico (conectar google de novo e aprovar enviar email na tela oficial). Ela NAO apaga email, nao responde sozinha e nenhuma outra escrita sem aprovacao dele do mesmo jeito',
  'Casa toda aprovada e fluxo unico (v138): em 28/12/2026 o Senhor Chefe disse “Eu aprovo todos pode mandar ele si conectar” — aprovacao geral registrada. Comando “conectar casa tudo” (atalho na pagina) registra a aprovacao, aprova os aparelhos ja cadastrados, mostra Mibo Smart/Google Home instalados quando dentro do APK, inicia a descoberta no Wi-Fi pelo app Android e registra os achados ja aprovados; “aprovo todos os aparelhos”/“permitir todos” faz o mesmo registro, “revogar aprovacao geral” para de aprovar os proximos e “bloquear todos” trava tudo. Bloqueio manual de um aparelho (“bloquear nome”) vence a aprovacao geral. Seguranca mantida: descoberta so dentro do APK no Wi-Fi da casa; camera Mibo continua exigindo app oficial, QR/etiqueta, Wi-Fi 2.4 GHz e senha digitada so la; vinculo Mibo->Google Home nas telas oficiais; controle local so e dado como feito se o aparelho confirmar. Painel “administrar casa” mostra aprovacao geral, apps, cameras, aparelhos online/aprovados/bloqueados e o proximo passo',
  'Marcar na agenda Google com aprovacao (v137): primeira escrita de verdade numa conta dele, sempre em duas etapas — “marca na agenda amanha 9h gravar video” (ou hoje, ou 29/12) so mostra a previa e guarda pendente por 10 minutos; nada e marcado ate ele dizer “confirma marca”; “cancela marca” descarta. So no confirma o servidor cria o compromisso (1h, America/Sao_Paulo) via rota POST /google/agenda/criar com escopo calendar.events no OAuth oficial; sem conta/permissao de escrita, diz o passo unico (conectar google de novo e aprovar marcar na agenda na tela oficial). Ela NAO apaga nem muda compromisso, e nenhuma outra escrita (email, post, video) sem aprovacao dele do mesmo jeito',
  'Resumo do Google num comando so (v136): “meu google” / “resumo google” junta agenda, emails, Drive e canal do YouTube numa resposta so (proximos compromissos, nao lidos, arquivos recentes, inscritos/videos), reaproveitando as rotas somente leitura v132-v135 em paralelo; se uma parte falhar ou faltar permissao, mostra as que deram e nomeia a pendente sem repetir o passo 4 vezes; se nada estiver ligado, diz o passo unico uma vez so. So leitura: nao cria, apaga, responde, posta nem mexe em nada — escrita so com aprovacao dele depois',
  'YouTube somente leitura (v135): escopo youtube.readonly no OAuth oficial; rota /google/youtube renova o token cifrado no servidor e mostra o canal dele (nome, inscritos, total de videos, visualizacoes) e os 5 videos mais recentes (titulo e quando saiu); comando “meu canal” / “meus videos” e atalho mostram na pagina. So leitura: ela NAO posta, nao apaga, nao edita video nem mexe no canal — publicar so com aprovacao dele depois. Sem conta ligada ou sem permissao de YouTube, ela diz o passo unico (conectar google de novo e aprovar a leitura do YouTube na tela oficial)',
  'Drive somente leitura (v134): escopo drive.metadata.readonly no OAuth oficial; rota /google/drive renova o token cifrado no servidor e lista os 10 arquivos mais recentes do Drive dele (nome, tipo, quando mexeu, tamanho); comando “meus arquivos” e atalho mostram na pagina. So metadados: ela NAO abre o conteudo, nao apaga, nao move nem compartilha arquivo — leitura primeiro, escrita so com aprovacao dele depois. Sem conta ligada ou sem permissao de Drive, ela diz o passo unico (conectar google de novo e aprovar a leitura do Drive na tela oficial)',
  'Gmail somente leitura (v133): escopo gmail.readonly no OAuth oficial; rota /google/gmail renova o token cifrado no servidor e lista os 10 emails mais recentes da caixa de entrada (quem mandou, assunto, quando e comeco do texto, marcando nao lido); comando “meus emails” e atalho mostram na pagina. Sem conta ligada ou sem permissao de Gmail, ela diz o passo unico (conectar google de novo e aprovar a leitura do Gmail na tela oficial). Ela NAO apaga, nao marca como lido nem responde email — leitura primeiro, escrita so com aprovacao dele depois',
  'Agenda Google somente leitura (v132): escopo calendar.readonly no OAuth oficial; rota /google/agenda renova o token cifrado no servidor e lista os proximos 10 compromissos do calendario principal (titulo, quando, onde); comando “agenda google” e atalho mostram na pagina. Sem conta ligada ou sem permissao de agenda, ela diz o passo unico (conectar google de novo e aprovar a agenda na tela oficial). Ela NAO cria, apaga nem muda compromisso — leitura primeiro, escrita so com aprovacao dele depois',
  'Conta Google conectavel de verdade (v131): rotas OAuth oficiais /auth/google + callback + status + desconectar no servidor; comando “conectar google” abre a tela oficial do Google (ele confirma la, senha nunca passa pela Jarves/chat); token de renovacao guardado cifrado AES-256-GCM com chave do segredo que so mora no Render; “contas conectadas” mostra o email real quando ligado. Falta o passo unico dele: criar o cliente OAuth no Google Cloud e colar GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET so no Render (a pagina /auth/google explica); sem isso a rota mostra o passo e nada quebra. Escopo inicial so identidade (openid/email/perfil); calendario/YouTube entram depois, um por um, com aprovacao dele',
  'Memória permanente no servidor (v128): suporte a banco externo gratuito (Redis REST): toda gravação sobe pro banco e ao ligar o servidor baixa e junta memória/tarefas/resultados/rotinas, sobrevivendo ao reinício do Render sem abrir no celular; comando “memória permanente” mostra o estado real e o passo único — falta ele colar JARVES_DB_URL/JARVES_DB_TOKEN no Render',
  'Audio corrigido (v130): o botao Audio dentro do app Android usa o reconhecimento de voz nativo do Android (o WebView nao tem o do Chrome, por isso nao captava), pede permissao de microfone na hora e mostra o erro na tela se falhar (permissao, silencio, sem internet); a voz de resposta nunca fica muda: se o audio do servidor nao tocar, cai pra voz nativa do aparelho; no navegador/PWA o botao Audio usa o reconhecimento do Chrome. Se ele disser que o audio nao sai, manda instalar o APK v130, tocar no botao Audio e permitir o microfone',
  'Casa conectada Mibo Smart + Google Home (v129): comandos “conectar mibo”, “abrir mibo”, “cadastrar camera mibo”, “vincular google home”, “abrir google home” e “apps da casa”; no app Android ela abre o app oficial instalado (Mibo/Google Home) e na pagina abre a loja/manual oficial; cadastro de camera Mibo NAO e automatico: exige app oficial, conta dele, QR code/etiqueta ou numero de serie+chave, Wi-Fi 2.4 GHz e senha digitada so no app oficial (nunca pra Jarves/chat); depois de cadastrada no Mibo, vincular a conta Mibo no Google Home/Alexa pelas telas oficiais; ONVIF/RTSP local existe em modelos compativeis depois do cadastro no app, com chave/senha da camera que ela nao guarda; ela registra estado das 3 cameras e so mexe em aparelho permitido um por um, sem prometer imagem/controle sem confirmacao',
  'Hashtags prontas offline (v127): “hashtags fone bluetooth sem fio” monta bloco de 15 hashtags do produto (produto + achadinhos + Recife) e versao curta de 5, bloco principal copiado pra colar no Instagram/Kwai/YouTube, sem internet',
  'Corrigir texto (v126): “corrige: texto” / “melhora esse texto: ...” / “deixa bonito: ...” devolve o texto corrigido e bonito pelo cerebro gratuito, copiado pra colar, mantendo sentido, valores e precos sem inventar nada',
  'Tradutor (v125): “traduz pra ingles/espanhol/portugues: texto”, “como se fala X em ingles” e “traduz: texto” com deteccao de lingua pelo cerebro gratuito, traducao copiada pra colar; frases basicas (oi, obrigado, bom dia, quanto custa...) traduzem offline no aparelho',
  'Resumir texto colado (v124): “resume esse texto:” + texto grande devolve offline as frases principais (3 ou 5), numeros/datas/valores achados, tempo de leitura e % de corte, com o resumo copiado pra colar; nada sai do aparelho',
  'Exportar conversa (v126): “copia conversa”/“exporta conversa” copia as ultimas 100 mensagens formatadas (hora + Senhor Chefe/Jarves) e baixa jarves-conversa.txt, offline, pra mandar pros manos sem print; nada sai do aparelho sem ele colar/mandar',
  'Montagem em vista explodida (v122): pecas separadas flutuando ao redor do holograma fotorealista com nomezinho pequeno e linha guia fina, entrando e encaixando uma por uma (moto, bike, casa, cidade e resto da biblioteca); depois de montado, objeto girando leve so com os nomezinhos pequenos das pecas, ficha minima e tela limpa',
  'Holograma fotorealista no palco (v114): moto de trilha, capacete, carro e robo generico em imagens originais de alta qualidade (sem marca) sobre a mesa do laboratorio, revelados por varredura do projetor peca a peca com HUD de dados, zoom e flutuacao leve; assets otimizados em WebP servidos com cache longo e guardados offline; objeto sem imagem (ex.: casa) cai no desenho 3D/2D atual',
  'Laboratorio holografico organizado (v112): HUD fino em camadas no palco — regua superior com leitura real (hora, versao, estado), engrenagens laterais girando, aneis segmentados de instrumento, cantos chanfrados e painel de dados da peca atual (objeto, peca i de total, proxima, % e medidor); mordomo antecipa: ao concluir a montagem ela sugere UM proximo passo e executa se ele disser “sim” (sugere, nao age sozinha); comando “girar holograma” muda o angulo; capacete entrou nos objetos do palco',
  'Fila que nao perde trabalho (v111): “trabalha nisso” guarda copia da tarefa e dos resultados no aparelho e restaura o servidor sozinha se o Render reiniciar; mesma tarefa nao entra duas vezes; se der erro ela espera 5/10 min e tenta ate 3 vezes, depois avisa sem apagar; trava anti-sobreposicao pra nao fazer a mesma tarefa em paralelo',
  'Moto de trilha moderna no palco (v110): holograma 3D refeito com proporcoes de trilha — roda dianteira maior e fina cravuda, traseira larga cravuda, suspensao alta com garfo invertido longo, paralama dianteiro alto, tanque estreito com abas laterais, banco longo reto subindo, rabeta fina levantada, number plate, farol pequeno, guidao largo com protetor de mao, motor compacto alto com protetor, escape alto lateral, balanca longa e monoamortecedor com mola; pecas encaixando com rotulo em ~3s, fallback 2D se WebGL falhar',
  'Autoteste completo (v109): “testa tudo” / “autoteste” confere um por um servidor e versao, diagnostico/memoria do servidor, IAs (Gemini/Groq), internet, memoria/fila/rotinas/casa neste aparelho, voz, escuta, app instalado, digital e ponte Android; mostra ok/pendente de cada um, a nota final e o proximo passo unico do primeiro pendente',
  'Holograma 3D de verdade (v108): moto em WebGL proprio sem CDN — tanque esculpido por perfil com tampa e emblema, amortecedor com mola helicoidal volta a volta, pneu volumoso com sulcos, raios cruzados, disco com furos, motor em bloco com aletas, escape curvo com ponteira, farol com feixe; materiais translucidos ciano com brilho de borda, camera girando leve, pecas voando e encaixando com rotulo, fallback pro desenho 2D se WebGL falhar',
  'Minhas 3 acoes de hoje (v106): “minhas 3 acoes de hoje” / “o que eu faco hoje” junta pedido atrasado, conta vencendo, compromisso, fiado, meta de 3 feitos, ideia aberta e estoque baixo, e entrega so as 3 primeiras em ordem de urgencia, uma de cada vez (offline)',
  'Holograma detalhado estilo laboratorio (v108): moto com pneu/aro/raios/disco, quadro tubular, motor com aletas, tanque curvo, guidao com espelhos, farol com lente e feixe, escapamento com ponteira, corrente e pedaleiras; volume com profundidade, preenchimento translucido, rotulos com linha guia, particulas e varredura no palco; mesmo padrao de volume nos outros objetos',
  'Holograma ligeiro e sem cache velho (v103): “fassa uma moto” do jeito que ele escreve desenha local na hora, peca a cada 320ms (moto pronta em ~2,5s), selinhos pequenos em linha, telinha menor sem cobrir o desenho, e ao abrir ela limpa o cache e recarrega sozinha se o servidor tiver versao nova',
  'Modo seguranca da casa (v103): palavra-chave configuravel pelo dono (padrao “proteja o celeiro”), escuta local no servico Android com notificacao visivel e botao Desligar, so resultado final (parcial nao dispara), ao ouvir vibra, registra horario, liga so luz/sirene de aparelho permitido e autorizado, abre tela de emergencia com botao grande Ligar 190 sem ligacao automatica; historico de seguranca na pagina',
  'Palco desenha a casa inteira (v100): “criar uma cadeira/mesa/sofa/cama/computador/relogio/ar-condicionado/fogao/maquina de lavar” monta o desenho peca por peca no palco grande (antes virava cubo generico); rotulos das pecas agora tem fundo escuro e ficam dentro da tela, testado ao vivo',
  'Palco consertado de verdade (v99): o desenho da montagem nao aparecia (so os aneis girando) porque o relogio da animacao nao batia com o do inicio da montagem; agora “criar uma moto/aviao/geladeira” desenha o objeto grande peca por peca atras da telinha, testado ao vivo',
  'Segurança e estabilidade (v98): limite de pedidos por minuto, bloqueio de pedido de outra origem, foto com limite de tamanho/tipo, memória gravada de forma atômica com backup (não corrompe se cair no meio), tarefas com status, diagnóstico em /diagnostico e testes com npm test; estrutura de contas pronta pra OAuth oficial sem guardar senha',
  'Palco desenha mais objetos de verdade (v98): “criar um avião”, “criar um barco”, “criar uma geladeira”, “criar uma tv” e “criar um ventilador” montam o desenho peça por peça no palco grande (antes avião/barco viravam cubo genérico); conversa segue na telinha pequena',
  'Conversa com Gemini treinada: reconhece Arthur Correia Pereira, o Senhor Chefe, como criador e dono',
  'Voz masculina de mordomo do servidor (Gemini TTS, voz Charon): a página toca o áudio gerado no servidor, sem depender da voz feminina do aparelho; fallback automático pra voz do aparelho sem internet/falha; “voz masculina” liga a do servidor, “voz do aparelho” volta pra do celular, “testar voz” fala frase de teste',
  'Fila offline: sem internet (ou se a ligação falhar) a pergunta pro Gemini fica guardada no aparelho e ela manda sozinha quando a internet voltar ou ao reabrir; “minha fila” mostra e “limpa fila” apaga; avisa quando a internet cai e quando volta (offline)',
  'Voz: botão Áudio + Enviar, resposta falada liga/desliga guardada no aparelho',
  'Painel de administracao da casa (v105): “administrar casa”/“o que ta no wi-fi” mostra aparelhos descobertos/conectados com permitido/bloqueado/online, cadastro das 3 cameras com estado (ligada/desligada/precisa reset/vinculada) atualizado por comando, guia passo a passo de reset/vinculo no app oficial sem senha pra Jarves, aprovacao geral dele registrada em 28/12/2026 (bloqueio manual vence) e seguranca/190 so depois da casa vinculada',
  'Casa no Wi-Fi (v86, no ar na v87): cadastro de aparelhos “aparelho tv 192.168.0.10”, nasce bloqueado, permissão por aparelho (“permitir tv”/“bloquear tv”), “abrir aparelho tv” abre o painel no mesmo Wi-Fi só se permitido, sem guardar senha; entra no status, busca e backup (offline)',
  'App Android v85: assistente padrão do celular — serviço de assistente (VoiceInteractionService) + comando “assistente padrão” abre a tela do Android pra escolher a Jarves no lugar do Gemini; segurar o botão início/gesto chama a Jarves em qualquer tela',
  'App Android v84: alarme com o app FECHADO — a página agenda no AlarmManager do Android (despertador de verdade), na hora vibra, toca e abre em tela cheia; reagenda sozinho se o celular reiniciar; cancelar alarme cancela os dois lados',
  'App Android v83: bolinha toca e abre painel da Jarves por cima de qualquer tela sem sair do app (conversar + Ler tela de trás + fechar e voltar); comando falado na escuta “Jarves” também abre no painel',
  'Foto e ler tela pela página; bolinha flutuante na página',
  'Pesquisa com fontes de verdade (v88): busca do Google dentro do Gemini, resposta com links das fontes, na hora pelo comando e também na tarefa em segundo plano; sem fonte inventada',
  'Tarefas em segundo plano com resultados',
  'Memória sincronizada aparelho+servidor (guarda/o que tu lembra/esquece) e restauração automática: se o Render reiniciar e apagar o servidor, ao abrir no aparelho ela reenvia tudo sozinha — inclusive a memória contínua (episódios, preferências, correções e aprendizado do estudo ocioso), que fica guardada no aparelho e sincroniza ao abrir',
  'Aniversários guardados “aniversário da mãe 10/05” / “meus aniversários” / “próximo aniversário”: lista por quem faz primeiro, avisa hoje e nos próximos 7 dias no meu dia, diz a idade que a pessoa faz se guardar o ano; entra no status, busca e backup (offline)',
  'Ideias guardadas “ideia: vender bolo no pote” / “minhas ideias” / “ideia feita 1”: captura ideia de renda, vídeo ou negócio na hora, lista abertas e feitas; entra no meu dia, status, busca e backup (offline)',
  'Cofrinho com meta de economia “cofrinho meta 500” / “guardei 50 no cofrinho” / “meu cofrinho”: saldo, barra de progresso, quanto falta e retirada; entra no meu dia, status, busca e backup (offline)',
  'Estoque “estoque fone bluetooth 10 custo 30” / “chegou 5 fone” / “saiu 2 fone”: controla quantidade e custo, avisa estoque baixo (2 ou menos) e zerado, lista em “meu estoque” com valor parado; entra no meu dia, status, busca e backup (offline)',
  'Placar de feitos “fiz post no instagram” / “meu placar”: anota post, proposta, vídeo e venda com hora e tipo, mostra feitos de hoje (meta 3), da semana e sequência de dias seguidos; entra no meu dia, status, busca e backup (offline)',
  'Calculadora de taxa do anúncio “taxa vendo 100 taxa 14% frete 20 custo 40”: mostra quanto a plataforma tira, quanto sobra e o lucro; “preço pra sobrar 80 taxa 14% frete 20” diz por quanto anunciar pra sobrar o que tu quer (offline)',
  'Cofre de links “guarda link fone bluetooth https://...”: guarda teus links de afiliado/loja com nome, lista em “meus links”, copia no “copia link fone”, abre no “abre link fone”, entra na busca e no backup (offline)',
  'Clientes “cliente João 81999998888 gosta de fone bluetooth”: anota nome, telefone e interesse, lista em “meus clientes”, abre o WhatsApp no “chamar cliente João”, entra na busca e no backup (offline)',
  'Pedidos “pedido João fone 49,90 entrega 28/12”: anota cliente, item, valor e data de entrega, lista por data com total, avisa atrasado/hoje no “meu dia”, entra na busca e no backup, baixa no “entreguei nome” (offline)',
  'Contas a pagar “conta internet 99,90 vence dia 10”: anota com vencimento, lista por data com total, avisa vencida/hoje no “meu dia” e na “minha semana”, entra na busca e no backup (offline)',
  'Tudo junto: “meu dia”, “minha semana”, “status”, “procura ...” e o backup/restaurar agora enxergam vendas e fiados também (offline)',
  'Registro de vendas “vendi produto valor comissão valor”: anota cada venda de afiliado/serviço, lista com total vendido e de comissão (offline)',
  'Controle de fiado “fiado nome serviço valor”: anota quem deve, lista com total e baixa no “pagou nome” (offline)',
  'Recibo pronto “recibo ... valor forma”: recibo simples pro cliente com data, copiado pra colar (offline)',
  'Entrega pronta “entrega ...”: mensagem de entrega pro cliente com pedido de avaliação, copiada pra colar (offline)',
  'Proposta pronta “proposta ...”: texto pro 99Freelas com serviço, valor e prazo, copiado pra colar no projeto (offline)',
  'Cobrança pronta “cobrança ...”: mensagem educada (ou firme, se atrasada) copiada pra cobrar o cliente no WhatsApp (offline)',
  'Orçamento pronto “orçamento ...”: total, sinal de 50%, validade e texto copiado pra mandar pro cliente (offline)',
  'Painel de status “status”: versão, servidor, contagens, voz, holograma e digital num comando só',
  'Busca offline “procura ...”: acha na memória, notas, lista, compromissos e conversa guardada',
  'Offline no aparelho: meu dia, minha semana, lista, dinheiro, calculadora/troco, notas, compromissos, alarmes, foco, conversor, senha forte, backup/restaurar, histórico da conversa',
  'Vendas offline: anúncio, roteiro, legenda, hashtags, título, bio, descrição YouTube, gancho, stories, plano de posts, resposta pra comprador, lucro/margem/comissão, desconto/parcelamento, meta de vendas, comparador de preço',
  'Minhas lojas: todas as frentes do Senhor Chefe com link e abrir direto (Magalu, estampas T&M, Kiwify, Méliuz, 99Freelas, Instagram, YouTube)',
  'Comandos: abrir apps/sites, mapa, ligar, alarme, que horas/que dia, pesquisar',
  'Código do dono e digital (WebAuthn) no celular dele; modo visita',
  'Instalável pela página (manifest + service worker), ícone na tela inicial',
  'Retry seguro sem duplicar (v97): se a ligação cair no meio de um pedido (chat, tarefa, rotina, memória), a página tenta de novo com o mesmo código e o servidor devolve a resposta guardada sem executar duas vezes; app Android reconecta sozinho com espera crescente (1s a 30s, até 6 tentativas) quando o servidor está acordando',
  'Atualização automática (v96): ao abrir, a página compara a versão dela com a do servidor e avisa se tem versão nova; “atualizar jarves” limpa o cache velho e recarrega sem apagar memória/notas/lista',
  'Ligar/desligar aparelho permitido (v95): “ligar tv”/“desligar tv” só se permitido, dentro do app Android no mesmo Wi-Fi — PonteCasa.comandar tenta os comandos locais comuns sem senha (Shelly /relay/0?turn=, Tasmota /cm?cmnd=Power, ESPHome /switch/.../turn_on) e a página só diz que ligou se o aparelho confirmar; bloqueado/não achado/sem app ela avisa o passo único',
  'Descoberta de aparelhos no Wi-Fi (v94): dentro do app Android, “descobrir aparelhos” varre a rede de casa (portas de painel/TV/câmera), cadastra quem responder com palpite de nome (roteador/camera/tv) e, com a aprovacao geral dele, ja registra aprovado (bloqueio manual vence); pela pagina ela avisa o passo unico (baixar o jarves.apk v227 e falar “conectar casa tudo” no Wi-Fi de casa)',
  'Rotinas automáticas todo dia (v92): “todo dia às 7h trabalha nisso: …” ela dispara sozinha no servidor no horário (fuso do Senhor Chefe), faz em segundo plano e o resultado aparece ao abrir; “minhas rotinas” lista e “cancela rotina 1” apaga; cópia no aparelho restaura se o Render reiniciar; se o servidor grátis estiver dormindo na hora, ela faz assim que acordar no mesmo dia',
  'Trabalho em segundo plano com aviso ao voltar (v91+v220): “trabalha nisso: …” manda pra fila do servidor, ela faz sozinha com o app fechado e anuncia o resultado novo UMA vez só — na telinha ao abrir ou no fim da resposta do chat, mesmo em outro aparelho, sem repetir resultado velho; falha avisa como falha; “resultados” mostra tudo e marca visto',
 'Criar sem recusa (v90): “crie uma moto” (e criar/montar/desenhar/projetar/fazer qualquer coisa) monta holograma reconhecível peça por peça no palco — moto com rodas, quadro, motor, tanque, guidão, farol, escapamento e banco acendendo um a um; cérebro treinado pra nunca recusar criação por ser física nem tratar como compra',
  'Demonstração no palco pra cada ação (v89): tudo que ela fala e tudo que ele manda fazer aparece desenhado atrás no palco grande com etapas nomeadas uma a uma — casa/Wi-Fi com ondas e aparelho acendendo/bloqueado, criar peça por peça, alarme com relógio, lojas com vitrine/moedas, pesquisa com fontes, mapa/rota, ligação, foto/tela com moldura de leitura, memória em nós, tarefas em lista, voz em onda de som, status em medidores; conversa segue na telinha pequena',
  'Palco holográfico grande (v87): tela toda é o palco azul de montagem (grade/piso, anéis HUD, peça central) e a conversa fica em telinha pequena flutuante, minimizável/expansível; “criar/montar X” monta peça por peça com etapas nomeadas uma a uma'
  ,'Holograma fotorealista em tudo (v116): casa, celular, geladeira, TV, fogao, maquina de lavar, bicicleta, aviao, barco, camera, roteador, tomada, loja, alarme, mapa e relogio em imagens originais sobre a mesa do laboratorio, varredura do projetor, ficha de dados no cantinho e telinha pequena; cada assunto/acao (casa, loja, alarme, mapa, camera, status) mostra o holograma correspondente atras; assets WebP otimizados com cache e offline'
  ,'Contas conectadas (v115): comando “contas conectadas” + atalho mostram o estado real do servidor (nenhuma conectada ainda), o que dá pra ligar pela tela oficial (Google/YouTube/Instagram) e o passo único dele — sem senha, sem publicar sem aprovação'
 ];
 const falta=[
  'App Android: ele baixar o jarves.apk v227 em https://jarves-ia.onrender.com/jarves.apk, instalar por cima e testar no celular — primeiro “testa celular”, depois microfone, bolinha, alarme com app fechado, ler tela, assistente padrao, conectar casa tudo no Wi-Fi e Mibo/Home',
  'Casa no Wi-Fi: adaptar o comando por marca/modelo quando o aparelho dele não responder aos comandos locais comuns (v95) — TV/câmera/roteador normalmente não ligam por esses comandos; tomada/luz inteligente tipo Shelly/Tasmota/ESPHome sim',
  'Ligar a memória permanente: ele criar o banco grátis e colar JARVES_DB_URL/JARVES_DB_TOKEN no Render (código pronto e testado na v128; hoje ela se restaura da cópia do aparelho ao abrir)',
  'Conectar nas contas dele (Shopee, Instagram, YouTube, Gmail) pra agir sozinha em segundo plano como o Muse',
  'Outras pessoas entrarem pela conta Google, com aprendizado contínuo por pessoa',
  'Registrar a digital no celular do Senhor Chefe (ele fala “minha digital” na Jarves)'
 ];
 const prox='Próximo passo: ele baixar https://jarves-ia.onrender.com/jarves.apk (v227), instalar por cima sem apagar dados e falar “testa celular”; corrigida a primeira permissao que faltar, abrir no Wi-Fi de casa e falar “conectar casa tudo”. Depois ligar a memoria permanente com os valores so no Render.';
 if(t==='teu progresso'||t==='seu progresso'||t==='quantos por cento'||t==='porcentagem'||t==='quanto falta pra ficar pronta'){
  return '📊 Meu progresso honesto, Senhor Chefe: conversa e comandos da página estão fortes ('+feito.length+' frentes prontas), mas ainda não sou o app Android nem ajo sozinha nas tuas contas. Estimativa de antes: 4 a 8 semanas pra ficar bem completa. Fala “pacote pros manos” que eu listo feito e falta.';
 }
 if(t==='o que falta na jarves'||t==='o que falta em ti'||t==='o que falta em você'||t==='o que falta em vc'){
  return ['📦 O que falta em mim, Senhor Chefe:'].concat(falta.map(function(x,i){return (i+1)+'. '+x})).concat([prox]).join(NL);
 }
 if(t==='pacote pros manos'||t==='pacote para os manos'||t==='resumo pros manos'||t==='feito e falta'||t==='manda pros manos'){
  const texto=['JARVES — IA do Senhor Chefe (Arthur Correia Pereira)','No ar: https://jarves-ia.onrender.com · código: github.com/arthurcorreia3626-wq/jarves-ia','',
   'FEITO:'].concat(feito.map(function(x){return '- '+x})).concat(['','FALTA:']).concat(falta.map(function(x){return '- '+x})).concat(['',prox,
   'Regras: nada de senha/chave no chat, nada de movimentar dinheiro, documento/selfie só o Senhor Chefe faz na tela oficial. Pagar só por etapa entregue e testada no celular dele.']).join(NL);
  try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
  return '📦 Pacote pros manos pronto e copiado, Senhor Chefe — cola e manda pra eles:'+NL+NL+texto;
 }
 return null;
}


// ===== v92: rotinas automaticas todo dia =====
// Copia no aparelho (jarves-rotinas) + servidor: se o Render reiniciar e
// apagar, ao abrir ela reenvia as rotinas sozinha, igual a memoria.
function lerRotinasLocais(){try{return JSON.parse(localStorage.getItem('jarves-rotinas')||'[]')}catch(e){return[]}}
function gravarRotinasLocais(r){try{localStorage.setItem('jarves-rotinas',JSON.stringify(r))}catch(e){}}
function chaveRotina(r){return ((r.diaMes!==null&&r.diaMes!==undefined)?'mes-'+r.diaMes:((r.diaSemana===null||r.diaSemana===undefined)?'todo-dia':r.diaSemana))+'|'+r.hora+'|'+String(r.item||'').toLowerCase().trim()}
function rotuloRotina(x){const nomes=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];if(x.diaMes!==null&&x.diaMes!==undefined)return 'Todo dia '+x.diaMes+' às '+x.hora;if(x.diaSemana===null||x.diaSemana===undefined)return 'Todo dia às '+x.hora;return ((x.diaSemana===0||x.diaSemana===6)?'Todo ':'Toda ')+nomes[x.diaSemana]+' às '+x.hora}
function lerRotinasApagadas(){try{return JSON.parse(localStorage.getItem('jarves-rotinas-apagadas')||'[]')}catch(e){return[]}}
function gravarRotinasApagadas(a){try{localStorage.setItem('jarves-rotinas-apagadas',JSON.stringify(a.slice(-200)))}catch(e){}}
async function sincronizarRotinas(){
 try{
  const locais=lerRotinasLocais();
  // v189: lapide de rotina que ele marcou de novo neste aparelho sai (pedido novo vale)
  const apagadas=lerRotinasApagadas().filter(function(e){return !locais.some(function(x){return chaveRotina(x)===e.chave})});
  const r=await fetch('/routines/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({routines:locais,apagadas:apagadas})});
  if(!r.ok)return;
  const j=await r.json(); const doServidor=j.routines||[];
  const vivaPorChave={};locais.concat(doServidor).forEach(function(x){const k=chaveRotina(x);[x.at,x.retomadaEm,x.pausadaEm].forEach(function(c){if(c&&String(c)>String(vivaPorChave[k]||''))vivaPorChave[k]=String(c)})}); /* v214: carimbo de vida mais novo da rotina */
  const lapTodas={};apagadas.concat(j.apagadas||[]).forEach(function(e){if(e&&e.chave&&!(e.at&&vivaPorChave[e.chave]&&String(e.at)<vivaPorChave[e.chave]))lapTodas[e.chave]=e}); /* v214: lapide antiga nao derruba rotina recriada/retomada depois, e sai do aparelho */
  gravarRotinasApagadas(Object.keys(lapTodas).map(function(k){return lapTodas[k]}));
  const vistos={}; const tudo=[];
  const porChave={};
  locais.concat(doServidor).forEach(function(x){const k=chaveRotina(x);if(!x.hora||!x.item||lapTodas[k])return; /* v189: apagada nao volta */const ue=/^\d{4}-\d{2}-\d{2}$/.test(String(x.ultimaExecucao||''))?String(x.ultimaExecucao):'';if(!vistos[k]){vistos[k]=1;const nova={hora:x.hora,item:x.item};if(x.diaMes!==null&&x.diaMes!==undefined)nova.diaMes=x.diaMes;else if(x.diaSemana!==null&&x.diaSemana!==undefined)nova.diaSemana=x.diaSemana;if(x.pausada){nova.pausada=true;if(x.pausadaEm)nova.pausadaEm=x.pausadaEm}else if(x.retomadaEm)nova.retomadaEm=x.retomadaEm;if(ue)nova.ultimaExecucao=ue;if(x.at)nova.at=x.at;porChave[k]=nova;tudo.push(nova)}else{const _a=porChave[k];const _emA=_a.pausada?String(_a.pausadaEm||''):String(_a.retomadaEm||'');const _emX=x.pausada?String(x.pausadaEm||''):String(x.retomadaEm||'');if((_emX&&_emX>_emA)||(!_emX&&!_emA&&x.pausada&&!_a.pausada)){if(x.pausada){_a.pausada=true;if(_emX)_a.pausadaEm=_emX;delete _a.retomadaEm}else{delete _a.pausada;delete _a.pausadaEm;if(_emX)_a.retomadaEm=_emX}}if(ue&&ue>String(_a.ultimaExecucao||''))_a.ultimaExecucao=ue;if(x.at&&(!_a.at||x.at>_a.at))_a.at=x.at}}); /* v214: at mais novo e a recriacao */ /* v187+v191: ultima execucao maior vence; pausa/retoma, a decisao mais nova vence e copia antiga nao despausa */
  gravarRotinasLocais(tudo);
  if(j.added>0)add('🔁 Rotinas restauradas, Senhor Chefe: o servidor tinha reiniciado e eu reenviei '+j.added+' rotina(s) do teu aparelho. Elas seguem disparando todo dia.','ia',false);
 }catch(e){}
}
// ===== v142: aviso de resultado + cancelar/refazer tarefa =====

// ===== v161: trabalho em etapas encadeadas =====
// "trabalha em etapas: escreve a legenda; escreve as hashtags; escreve o roteiro"
// Ela faz a etapa 1, guarda, faz a 2 usando o resultado da 1, e assim por
// diante sozinha em segundo plano; no fim entrega tudo junto em "resultados".
async function comandoEtapas(v,t){
 const tn=t.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim();
 const prefixos=['trabalha em etapas','trabalho em etapas','faz em etapas','trabalha por etapas'];
 let resto=null;
 for(const p of prefixos){ if(tn.startsWith(p)){ resto=v.slice(p.length).replace(/^[:\\s]+/,'').trim(); break; } }
 if(resto===null)return null;
 const NL=String.fromCharCode(10);
 const ajuda='🪜 Pra eu trabalhar em etapas, Senhor Chefe, separa cada parte com ponto e vírgula:'+NL+'“trabalha em etapas: escreve a legenda do fone; escreve as hashtags; escreve o roteiro do vídeo”'+NL+'Eu faço uma por vez, usando o resultado da anterior, e entrego tudo junto em “resultados”.';
 if(!resto)return ajuda;
 const etapas=resto.split(';').map(function(x){return x.trim()}).filter(function(x){return x.length>=3}).slice(0,5);
 if(etapas.length<2)return ajuda;
 const total=etapas.length;
 const grupoLocal='etapas-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8); try{const f=lerFilaLocal();etapas.forEach(function(texto,i){const item='Etapa '+(i+1)+'/'+total+': '+texto;f.pending.push({item:item,at:new Date().toISOString(),grupo:grupoLocal,etapa:i+1,total:total})});gravarFilaLocal(f)}catch(e){}
 let noServidor=false;
 try{const r=await fetch('/tasks/etapas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({etapas:etapas})});noServidor=r.ok;if(r.ok){let doServidor=[];try{const d=await r.json();if(d&&Array.isArray(d.tasks)&&d.grupo)doServidor=d.tasks.filter(function(x){return x&&x.grupo===d.grupo})}catch(e){}try{const f=lerFilaLocal();f.pending=(f.pending||[]).filter(function(x){return !(x&&x.grupo===grupoLocal)});doServidor.forEach(function(x){f.pending.push(x)});gravarFilaLocal(f)}catch(e){}}}catch(e){} /* v202: copia local com grupo inventado duplicava o trabalho na sync; servidor confirmou, vale a tarefa real dele (id/grupo). Copia local so fica se o POST falhar (reserva offline). */
 const lista=etapas.map(function(x,i){return (i+1)+'. '+x}).join(NL);
 return '🪜 Peguei, Senhor Chefe: trabalho em '+total+' etapas, uma por vez, cada uma usando o resultado da anterior:'+NL+lista+NL+(noServidor?'Já comecei no meu computador — pode fechar o app.':'Guardado neste aparelho; mando pro servidor quando a internet voltar.')+' Quando terminar tudo, entrego junto: fala “resultados”. Acompanhar: “minhas tarefas”.';
}

async function comandoTarefasAviso(v,t){
 const NL=String.fromCharCode(10);
 const tn=t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 if(tn==='avisa quando terminar'||tn==='me avisa quando terminar'||tn==='avisar quando terminar'||tn==='ativar aviso de tarefa'||tn==='ligar aviso'){
  try{localStorage.setItem('jarves-aviso-tarefa','on')}catch(e){}
  if(!('Notification' in window))return '🔔 Aviso ligado aqui dentro, Senhor Chefe: enquanto a Jarves estiver aberta (mesmo atrás de outro app), eu confiro a cada 45 segundos e te mostro na telinha quando um trabalho terminar. Este navegador não tem notificação do sistema; no app Android/PWA instalado ela aparece na barra.';
  if(Notification.permission==='granted')return '🔔 Pronto, Senhor Chefe: aviso ligado ✅ Quando um trabalho em segundo plano terminar, mando notificação neste aparelho e mostro o resultado na telinha — mesmo com a Jarves atrás de outro app (só não fecho ela de vez). Desligar: “desliga aviso”.';
  if(Notification.permission==='denied')return '🔔 O aviso aqui dentro tá ligado, Senhor Chefe, mas a notificação do sistema tá bloqueada pra Jarves neste aparelho. Passo único: configurações do aparelho → Apps → Jarves (ou Chrome) → Notificações → permitir. Enquanto isso eu mostro na telinha quando tu voltar.';
  try{const p=await Notification.requestPermission();
   if(p==='granted')return '🔔 Pronto, Senhor Chefe: notificação permitida e aviso ligado ✅ Trabalho terminou, eu te aviso neste aparelho e mostro o resultado. Desligar: “desliga aviso”.';
  }catch(e){}
  return '🔔 Aviso ligado aqui dentro, Senhor Chefe. Se aparecer o pedido de notificação, toca em Permitir que eu aviso também na barra do aparelho.';
 }
 if(tn==='desliga aviso'||tn==='desligar aviso'||tn==='para de avisar'){
  try{localStorage.setItem('jarves-aviso-tarefa','off')}catch(e){}
  return '🔕 Aviso desligado, Senhor Chefe. Os resultados continuam guardados: fala “resultados” quando quiser ver. Religar: “avisa quando terminar”.';
 }
 const mc=tn.match(/^(?:cancela|cancelar|apaga|apagar) tarefa (\\d+)$/);
 const mr=tn.match(/^(?:refaz|refazer|tenta de novo|tentar de novo)(?: a)? tarefa (\\d+)$/);
 if(mc||mr){
  const n=parseInt((mc||mr)[1],10);
  let j=null; try{const r=await fetch('/tasks'); if(r.ok)j=await r.json()}catch(e){}
  if(!j)return 'Servidor não respondeu agora, Senhor Chefe — tenta de novo com internet.';
  const alvo=(j.tasks||[])[n-1];
  if(!alvo)return 'Não achei a tarefa '+n+', Senhor Chefe. Fala “minhas tarefas” que eu listo com número.';
  try{
   const r=await fetch(mc?'/task/cancel':'/task/retry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item:alvo.item,id:alvo.id||''})}); /* v194: a copia certa */
   if(!r.ok)throw new Error('falha');
   var respCancel=mc?await r.json().catch(function(){return null}):null;
  }catch(e){return 'Não consegui '+(mc?'cancelar':'refazer')+' agora, Senhor Chefe — tenta de novo com internet.'}
  const local=lerFilaLocal();
  const canceladas=(respCancel&&respCancel.canceladas&&respCancel.canceladas.length)?respCancel.canceladas:[alvo.item];
  // v195: sai da copia local SO quem foi cancelado (pelo id) — antes, cancelar
  // uma etapa apagava o grupo inteiro do aparelho (inclusive etapa anterior
  // aberta que o servidor manteve) e cancelar copia igual apagava as duas.
  const detalhe=(respCancel&&respCancel.canceladasDetalhe&&respCancel.canceladasDetalhe.length)?respCancel.canceladasDetalhe:canceladas.map(function(it){return {item:it,id:'',grupo:(respCancel&&respCancel.grupo)||''}});
  if(mc)gravarFilaLocal({pending:(local.pending||[]).filter(function(x){return !detalhe.some(function(c){return c.id?x.id===c.id:(x.item===c.item&&(x.grupo||'')===(c.grupo||''))})}),results:local.results});
  try{let canc=JSON.parse(localStorage.getItem('jarves-tarefas-canceladas')||'[]');
   if(mc){detalhe.forEach(function(c){if(!canc.some(function(e){return c.id?e.id===c.id:(e.item===c.item.toLowerCase()&&(e.grupo||'')===(c.grupo||''))}))canc.push({item:c.item,id:c.id||'',grupo:c.grupo||'',at:new Date().toISOString()})})} // v189: lapide local; v195: com id da copia
   else canc=canc.filter(function(e){return alvo.id?e.id!==alvo.id:e.item.toLowerCase()!==alvo.item.toLowerCase()}); // v195: refaz tira so a lapide daquela copia
   localStorage.setItem('jarves-tarefas-canceladas',JSON.stringify(canc.slice(-200)))}catch(e){}
  return mc?('🗑️ Tarefa cancelada, Senhor Chefe: “'+alvo.item+'” saiu da fila e não roda mais.'+(canceladas.length>1?' As '+(canceladas.length-1)+' etapa(s) seguinte(s) do mesmo trabalho também saíram, pra não ficarem travadas esperando uma etapa que não vai rodar. O que já tinha terminado ficou nos resultados.':''))
           :('🔁 Refazendo agora, Senhor Chefe: “'+alvo.item+'” voltou pra fila sem espera e eu já comecei. Fala “minhas tarefas” pra acompanhar e “resultados” quando terminar.');
 }
 return null;
}

// ===== v144: agendar trabalho pra hora marcada (uma vez) =====
// v233: calculo puro do "quando" do agendamento (testavel extraindo da
// pagina servida). So dispara com verbo de trabalho/agenda explicito;
// frase sem verbo devolve null e nao agenda nada ("daqui a 10 minutos eu
// volto" nao agenda). Relativo: 1 minuto a 7 dias, fora disso erro com o
// limite. Dia da semana: proxima ocorrencia; hoje com hora passada vai
// pra semana que vem com aviso. Fuso America/Sao_Paulo (-03:00).
function calcularQuandoAgendamento(v,agoraMs){
 const agora=agoraMs?new Date(agoraMs):new Date();
 const texto=String(v||'').trim();
 const VERBO='(?:agenda(?:r)?\\\\s+(?:um\\\\s+)?trabalho|trabalha nisso|faz em segundo plano)';
 const pad=function(n){return (n<10?'0':'')+n};
 function baseSP(){const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(agora);const g=function(x){return partes.find(function(p){return p.type===x}).value};return new Date(Date.UTC(parseInt(g('year'),10),parseInt(g('month'),10)-1,parseInt(g('day'),10)))}
 function quandoSP(desloc,hh,mm){const b=new Date(baseSP().getTime()+desloc*24*3600*1000);return b.getUTCFullYear()+'-'+pad(b.getUTCMonth()+1)+'-'+pad(b.getUTCDate())+'T'+pad(hh)+':'+pad(mm)+':00-03:00'}
 function quandoRelativo(ms){const d=new Date(agora.getTime()+ms);const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(d);const g=function(x){return partes.find(function(p){return p.type===x}).value};return g('year')+'-'+g('month')+'-'+g('day')+'T'+g('hour')+':'+g('minute')+':'+g('second')+'-03:00'}
 const NUMREL='(\\\\d{1,4}|um|uma|dois|duas|três|tres|cinco|dez|quinze|vinte|trinta)';
 const REL='daqui a\\\\s+(?:(meia)\\\\s+hora|'+NUMREL+'\\\\s*(segundos?|seg|minutos?|min|horas?|h|dias?))';
 let m=texto.match(new RegExp('^'+VERBO+'\\\\s+'+REL+'\\\\s*:?\\\\s*(.+)$','i'))||texto.match(new RegExp('^'+REL+'\\\\s+'+VERBO+'\\\\s*:?\\\\s*(.+)$','i'));
 if(m){
  const item=m[m.length-1].trim().replace(/^:\\s*/,'');
  let ms;
  if(m[1])ms=30*60*1000;
  else{
   const mapaNum={um:1,uma:1,dois:2,duas:2,'três':3,tres:3,cinco:5,dez:10,quinze:15,vinte:20,trinta:30};
   const n=/^\\d+$/.test(m[2])?parseInt(m[2],10):mapaNum[m[2].toLowerCase()];
   const un=m[3].toLowerCase();
   const fator=/^seg/.test(un)?1000:(/^min/.test(un)?60*1000:(/^h/.test(un)?3600*1000:24*3600*1000));
   ms=n*fator;
  }
  if(!item)return {erro:'Me diz o que fazer, Senhor Chefe. Ex.: “daqui a 10 minutos trabalha nisso: escreve um anúncio do fone”.'};
  if(ms<60*1000||ms>7*24*3600*1000)return {erro:'Esse prazo tá fora do que eu agendo, Senhor Chefe: de 1 minuto até 7 dias. Ex.: “daqui a 10 minutos trabalha nisso: escreve um anúncio” ou “agenda trabalho sexta às 18h: escreve um anúncio”. Não agendei nada.'};
  return {quando:quandoRelativo(ms),item:item,aviso:''};
 }
 const DIA='(hoje|amanhã|amanha|depois de amanhã|depois de amanha|segunda(?:-feira)?|terça(?:-feira)?|terca(?:-feira)?|quarta(?:-feira)?|quinta(?:-feira)?|sexta(?:-feira)?|sábado|sabado|domingo)';
 const HORA='(\\\\d{1,2})(?:[:h](\\\\d{2}))?h?';
 m=texto.match(new RegExp('^'+VERBO+'\\\\s+(?:(?:na|no)\\\\s+)?'+DIA+'\\\\s+(?:[aà]s\\\\s+)?'+HORA+'\\\\s*:?\\\\s*(.+)$','i'))
  ||texto.match(new RegExp('^(?:(?:na|no)\\\\s+)?'+DIA+'\\\\s+(?:[aà]s\\\\s+)?'+HORA+'\\\\s+'+VERBO+'\\\\s*:?\\\\s*(.+)$','i'));
 if(!m)return null;
 const diaTxt=m[1].toLowerCase(), hh=parseInt(m[2],10), mm=m[3]?parseInt(m[3],10):0, item=m[4].trim().replace(/^:\\s*/,'');
 if(hh>23||mm>59)return {erro:'Hora inválida, Senhor Chefe. Ex.: “agenda trabalho amanhã às 7h: escreve 3 ideias de post”.'};
 if(!item)return {erro:'Me diz o que fazer, Senhor Chefe. Ex.: “agenda trabalho amanhã às 7h: escreve 3 ideias de post pra loja”.'};
 let desloc, aviso='';
 if(diaTxt==='hoje')desloc=0;
 else if(diaTxt.indexOf('depois')===0)desloc=2;
 else if(diaTxt.indexOf('amanh')===0)desloc=1;
 else{
  const mapaDia={domingo:0,segunda:1,'terça':2,terca:2,quarta:3,quinta:4,sexta:5,'sábado':6,sabado:6};
  desloc=(mapaDia[diaTxt.replace('-feira','')]-baseSP().getUTCDay()+7)%7;
  if(desloc===0&&Date.parse(quandoSP(0,hh,mm))<=agora.getTime()){desloc=7;aviso=' (essa hora já passou hoje, então marquei pra semana que vem)'}
 }
 let quando=quandoSP(desloc,hh,mm);
 if(desloc<2&&Date.parse(quando)<=agora.getTime()){
  quando=quandoSP(desloc+1,hh,mm);
  aviso=' (essa hora já passou hoje, então marquei pra amanhã)';
 }
 return {quando:quando,item:item,aviso:aviso};
}
// "agenda trabalho amanha as 7h: ..." / "trabalha nisso hoje as 21h30: ..."
// Ela guarda no servidor + copia no aparelho, espera a hora e faz sozinha.
async function comandoAgendarTrabalho(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='🗓️ Pra eu trabalhar sozinha numa hora marcada, Senhor Chefe, fala assim:'+NL+'“agenda trabalho amanhã às 7h: escreve 3 ideias de post pra loja”'+NL+'ou “trabalha nisso hoje às 21h30: pesquisa fone bluetooth barato”'+NL+'ou “daqui a 10 minutos trabalha nisso: escreve um anúncio” (também “trabalha nisso daqui a 1 hora: ...”, “daqui a meia hora ...”, de 1 minuto até 7 dias)'+NL+'ou “agenda trabalho depois de amanhã às 7h: ...” ou “segunda-feira às 7h trabalha nisso: ...” / “agenda trabalho sexta às 18h: ...” (próxima vez desse dia). Eu guardo, espero a hora e faço sem tu pedir. Pra todo dia, usa “todo dia às 7h trabalha nisso: ...” (rotina).';
 const calc=calcularQuandoAgendamento(v);
 if(!calc){
  if(/^(?:agenda(?:r)?\\s+(?:um\\s+)?trabalho)\\b/i.test(v.trim()))return ajuda;
  if(/^(?:trabalha nisso|faz em segundo plano)\\s+(?:hoje|amanh|depois de amanh|daqui a|segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo)\\b/i.test(v.trim()))return ajuda;
  return null;
 }
 if(calc.erro)return calc.erro;
 const quando=calc.quando, aviso=calc.aviso||'', item=calc.item;
 const quandoTxt=new Date(quando).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
 const mEt=item.match(/^(?:trabalha|trabalho|faz)?\\s*(?:em|por)\\s+etapas?\\s*:?\\s*(.+)$/i);
 const etapasAg=mEt?mEt[1].split(';').map(function(x){return x.trim()}).filter(function(x){return x.length>=3}).slice(0,5):[];
 if(etapasAg.length>=2){
  const totalAg=etapasAg.length, grupoAg='etapas-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
  try{const f=lerFilaLocal();etapasAg.forEach(function(texto,i){const itAg='Etapa '+(i+1)+'/'+totalAg+': '+texto;f.pending.push({item:itAg,at:new Date().toISOString(),quando:quando,grupo:grupoAg,etapa:i+1,total:totalAg})});gravarFilaLocal(f)}catch(e){}
  let noServidorAg=false;
  try{const r=await fetch('/tasks/etapas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({etapas:etapasAg,quando:quando})});noServidorAg=r.ok;if(r.ok){let doServidorAg=[];try{const d=await r.json();if(d&&Array.isArray(d.tasks)&&d.grupo)doServidorAg=d.tasks.filter(function(x){return x&&x.grupo===d.grupo})}catch(e){}try{const f=lerFilaLocal();f.pending=(f.pending||[]).filter(function(x){return !(x&&x.grupo===grupoAg)});doServidorAg.forEach(function(x){f.pending.push(x)});gravarFilaLocal(f)}catch(e){}}}catch(e){} /* v202: idem no agendamento em etapas — sem grupo inventado sobrando pra duplicar na sync. */
  if(typeof mostrarCena==='function')mostrarCena('tarefa','agendado em etapas '+quandoTxt);
  return '🗓️🪜 Agendado em '+totalAg+' etapas, Senhor Chefe: '+quandoTxt+aviso+' eu começo sozinha e faço uma por vez, cada uma usando o resultado da anterior:'+NL+etapasAg.map(function(x,i){return (i+1)+'. '+x}).join(NL)+NL+(noServidorAg?'Já tá no meu servidor e guardado neste aparelho; pode fechar o app.':'Guardado neste aparelho; mando pro servidor quando a internet voltar.')+' No fim entrego tudo junto: fala “resultados”. Fala “minhas tarefas” pra ver a fila.';
 }
 try{const f=lerFilaLocal();if(!f.pending.some(function(x){return String(x.item||x).toLowerCase()===item.toLowerCase()&&(x.quando||'')===quando}))f.pending.push({item:item,at:new Date().toISOString(),quando:quando});gravarFilaLocal(f)}catch(e){}
 let noServidor=false;
 try{const r=await fetch('/task',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item:item,quando:quando})});noServidor=r.ok}catch(e){}
 if(typeof mostrarCena==='function')mostrarCena('tarefa','agendado '+quandoTxt);
 return '🗓️ Agendado, Senhor Chefe: '+quandoTxt+aviso+' eu faço sozinha — “'+item+'”.'+NL+(noServidor?'Já tá no meu servidor e guardado neste aparelho; pode fechar o app.':'Guardado neste aparelho; mando pro servidor quando a internet voltar.')+' Quando terminar, o resultado aparece aqui (fala “resultados”). Fala “minhas tarefas” pra ver a fila.';
}
function notaEtapasRotina(item){const m=String(item||'').match(/^(?:trabalha|trabalho|faz)?\\s*(?:em|por)\\s+etapas?\\s*:?\\s*(.+)$/i);if(!m)return '';const n=m[1].split(';').filter(function(x){return x.trim().length>=3}).length;return n>=2?(' 🪜 Na hora eu faço em '+Math.min(n,5)+' etapas encadeadas, uma usando o resultado da anterior, e entrego tudo junto em “resultados”.'):''}
async function comandoRotinas(v,t){
 const NL=String.fromCharCode(10);

 // v146: rotina mensal — "todo dia 5 as 9h trabalha nisso: ..."\n const mmes=v.match(/^(?:todo\\s+m[eê]s\\s+(?:no\\s+)?dia|todo\\s+dia|rotina\\s+mensal\\s+(?:no\\s+)?dia)\\s+(\\d{1,2})\\s+(?:[aà]s\\s+)?(\\d{1,2})(?:[:h](\\d{2}))?h?\\s*(?:trabalha nisso:?|faz:?|trabalha:?)?\\s*(.+)$/i);\n if(mmes){\n  const diaMes=parseInt(mmes[1],10), hh=parseInt(mmes[2],10), mm=mmes[3]?parseInt(mmes[3],10):0, item=mmes[4].trim();\n  if(diaMes<1||diaMes>31)return 'Dia do mês inválido, Senhor Chefe (1 a 31). Ex.: “todo dia 5 às 9h trabalha nisso: confere as contas do mês”.';\n  if(hh>23||mm>59)return 'Hora inválida, Senhor Chefe. Ex.: “todo dia 5 às 9h trabalha nisso: confere as contas do mês”.';\n  if(!item)return 'Me diz o que fazer todo mês, Senhor Chefe. Ex.: “todo dia 5 às 9h trabalha nisso: confere as contas do mês”.';\n  const hora=(hh<10?'0':'')+hh+':'+(mm<10?'0':'')+mm;\n  const locais=lerRotinasLocais();\n  if(!locais.some(function(x){return chaveRotina(x)===chaveRotina({hora:hora,item:item,diaMes:diaMes})})){locais.push({hora:hora,item:item,diaMes:diaMes,at:new Date().toISOString()});gravarRotinasLocais(locais)}\n  let noServidor=false;\n  try{const r=await fetch('/routine',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hora:hora,item:item,diaMes:diaMes})});noServidor=r.ok}catch(e){}\n  if(typeof mostrarCena==='function')mostrarCena('tarefa','rotina mensal dia '+diaMes+' '+hora);\n  return '🔁 Rotina mensal marcada, Senhor Chefe: '+rotuloRotina({hora:hora,diaMes:diaMes}).toLowerCase()+' eu faço sozinha — “'+item+'”.'+notaEtapasRotina(item)+NL+(noServidor?'Já tá no meu servidor e guardada neste aparelho.':'Guardada neste aparelho; mando pro servidor quando a internet voltar.')+' Nos outros dias ela não dispara'+(diaMes>28?' (mês curto: faço no último dia do mês)':'')+'. Fala “minhas rotinas” pra ver e “cancela rotina 1” pra apagar.';\n }\n // v145: rotina semanal — "toda segunda as 7h trabalha nisso: ..."
 const msem=v.match(/^(?:(?:toda|todo)\\s+|rotina\\s+semanal\\s+(?:na\\s+|no\\s+)?)(segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado|domingo)(?:-feira)?\\s+(?:[aà]s\\s+)?(\\d{1,2})(?:[:h](\\d{2}))?h?\\s*(?:trabalha nisso:?|faz:?|trabalha:?)?\\s*(.+)$/i);
 if(msem){
  const mapa={domingo:0,segunda:1,terca:2,quarta:3,quinta:4,sexta:5,sabado:6};
  const nomeDia=msem[1].toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');
  const diaSemana=mapa[nomeDia];
  const hh=parseInt(msem[2],10), mm=msem[3]?parseInt(msem[3],10):0, item=msem[4].trim();
  if(hh>23||mm>59)return 'Hora inválida, Senhor Chefe. Ex.: “toda segunda às 7h trabalha nisso: escreve 3 ideias de post”.';
  if(!item)return 'Me diz o que fazer toda semana, Senhor Chefe. Ex.: “toda segunda às 7h trabalha nisso: escreve 3 ideias de post pra loja”.';
  const hora=(hh<10?'0':'')+hh+':'+(mm<10?'0':'')+mm;
  const locais=lerRotinasLocais();
  if(!locais.some(function(x){return chaveRotina(x)===chaveRotina({hora:hora,item:item,diaSemana:diaSemana})})){locais.push({hora:hora,item:item,diaSemana:diaSemana,at:new Date().toISOString()});gravarRotinasLocais(locais)}
  let noServidor=false;
  try{const r=await fetch('/routine',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hora:hora,item:item,diaSemana:diaSemana})});noServidor=r.ok}catch(e){}
  if(typeof mostrarCena==='function')mostrarCena('tarefa','rotina semanal '+hora);
  return '🔁 Rotina semanal marcada, Senhor Chefe: '+rotuloRotina({hora:hora,diaSemana:diaSemana}).toLowerCase()+' eu faço sozinha — “'+item+'”.'+notaEtapasRotina(item)+NL+(noServidor?'Já tá no meu servidor e guardada neste aparelho.':'Guardada neste aparelho; mando pro servidor quando a internet voltar.')+' Nos outros dias ela não dispara. Fala “minhas rotinas” pra ver e “cancela rotina 1” pra apagar.';
 }
 const m=v.match(/^(?:todo dia|todos os dias|rotina(?:\\s+di[aá]ria)?)\\s+(?:[aà]s\\s+)?(\\d{1,2})(?:[:h](\\d{2}))?h?\\s*(?:trabalha nisso:?|faz:?|trabalha:?)?\\s*(.+)$/i);
 if(m){
  const hh=parseInt(m[1],10), mm=m[2]?parseInt(m[2],10):0, item=m[3].trim();
  if(hh>23||mm>59)return 'Hora inválida, Senhor Chefe. Ex.: “todo dia às 7h trabalha nisso: escreve 3 ideias de post”.';
  if(!item)return 'Me diz o que fazer todo dia, Senhor Chefe. Ex.: “todo dia às 7h trabalha nisso: escreve 3 ideias de post pra loja”.';
  const hora=(hh<10?'0':'')+hh+':'+(mm<10?'0':'')+mm;
  const locais=lerRotinasLocais();
  if(!locais.some(function(x){return chaveRotina(x)===chaveRotina({hora:hora,item:item})})){locais.push({hora:hora,item:item,at:new Date().toISOString()});gravarRotinasLocais(locais)}
  let noServidor=false;
  try{const r=await fetch('/routine',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hora:hora,item:item})});noServidor=r.ok}catch(e){}
  if(typeof mostrarCena==='function')mostrarCena('tarefa','rotina das '+hora);
  return '🔁 Rotina marcada, Senhor Chefe: todo dia às '+hora+' eu faço sozinha — “'+item+'”.'+notaEtapasRotina(item)+NL+(noServidor?'Já tá no meu servidor e guardada neste aparelho.':'Guardada neste aparelho; mando pro servidor quando a internet voltar.')+' O resultado aparece aqui quando tu abrir a Jarves. Fala “minhas rotinas” pra ver e “cancela rotina 1” pra apagar.';
 }
 if(t==='minhas rotinas'||t==='rotinas'||t==='minha rotina'){
  await sincronizarRotinas();
  const locais=lerRotinasLocais().slice().sort(function(a,b){return a.hora<b.hora?-1:1});
  if(!locais.length)return 'Nenhuma rotina ainda, Senhor Chefe. Marca uma: “todo dia às 7h trabalha nisso: escreve 3 ideias de post pra loja” semanal: “toda segunda às 7h trabalha nisso: ...” ou mensal: “todo dia 5 às 9h trabalha nisso: ...”. Aí eu trabalho sozinha, sem tu pedir.';
  return ['🔁 Tuas rotinas automáticas, Senhor Chefe:'].concat(locais.map(function(x,i){return (i+1)+'. '+rotuloRotina(x)+' — '+x.item+(x.pausada?' ⏸️ PAUSADA':'')})).concat(['Fala “pausa rotina 1” pra pausar sem apagar, “retoma rotina 1” pra voltar e “cancela rotina 1” pra apagar.']).join(NL);
 }
 const mp=t.match(/^(pausa|pausar|retoma|retomar|volta|voltar|ativa|ativar|despausa|despausar)(?: a)? rotina (\\d+)$/);
 if(mp){
  const pausar=/^(pausa|pausar)$/.test(mp[1]);
  const locais=lerRotinasLocais().slice().sort(function(a,b){return a.hora<b.hora?-1:1});
  const alvo=locais[parseInt(mp[2],10)-1];
  if(!alvo)return 'Não achei a rotina '+mp[2]+', Senhor Chefe. Fala “minhas rotinas” que eu listo com número.';
  if(pausar&&alvo.pausada)return '⏸️ Essa rotina já tá pausada, Senhor Chefe: '+rotuloRotina(alvo).toLowerCase()+' — “'+alvo.item+'”. Fala “retoma rotina '+mp[2]+'” pra ela voltar.';
  if(!pausar&&!alvo.pausada)return '▶️ Essa rotina já tá ativa, Senhor Chefe: '+rotuloRotina(alvo).toLowerCase()+' — “'+alvo.item+'”.';
  gravarRotinasLocais(lerRotinasLocais().map(function(x){if(chaveRotina(x)===chaveRotina(alvo)){const n=Object.assign({},x);if(pausar){n.pausada=true;n.pausadaEm=new Date().toISOString();delete n.retomadaEm}else{delete n.pausada;delete n.pausadaEm;n.retomadaEm=new Date().toISOString()}return n}return x})); /* v191: carimbo da decisao */
  let noServidor=false;
  try{const r=await fetch('/routine/pausar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hora:alvo.hora,item:alvo.item,diaSemana:alvo.diaSemana,diaMes:alvo.diaMes,pausada:pausar})});noServidor=r.ok}catch(e){}
  if(typeof mostrarCena==='function')mostrarCena('tarefa',(pausar?'rotina pausada ':'rotina retomada ')+alvo.hora);
  return pausar?('⏸️ Rotina pausada, Senhor Chefe: '+rotuloRotina(alvo).toLowerCase()+' — “'+alvo.item+'” NÃO dispara enquanto tiver pausada'+(noServidor?' (servidor e aparelho)':' (guardada neste aparelho; aviso o servidor quando a internet voltar)')+'. Nada foi apagado: fala “retoma rotina '+mp[2]+'” pra voltar.')
               :('▶️ Rotina retomada, Senhor Chefe: '+rotuloRotina(alvo).toLowerCase()+' — “'+alvo.item+'” volta a disparar sozinha no próximo horário'+(noServidor?' (servidor e aparelho)':' (guardada neste aparelho; aviso o servidor quando a internet voltar)')+'.');
 }
 const mc=t.match(/^(?:cancela|cancelar|apaga|apagar|remove|remover) rotina (\\d+)$/);
 if(mc){
  const locais=lerRotinasLocais().slice().sort(function(a,b){return a.hora<b.hora?-1:1});
  const alvo=locais[parseInt(mc[1],10)-1];
  if(!alvo)return 'Não achei a rotina '+mc[1]+', Senhor Chefe. Fala “minhas rotinas” que eu listo com número.';
  gravarRotinasLocais(lerRotinasLocais().filter(function(x){return chaveRotina(x)!==chaveRotina(alvo)}));
  try{const ap=lerRotinasApagadas();if(!ap.some(function(e){return e.chave===chaveRotina(alvo)}))ap.push({chave:chaveRotina(alvo),at:new Date().toISOString()});gravarRotinasApagadas(ap)}catch(e){} // v189: lapide local
  try{await fetch('/routine/remove',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hora:alvo.hora,item:alvo.item,diaSemana:alvo.diaSemana,diaMes:alvo.diaMes})})}catch(e){}
  return '🗑️ Rotina apagada, Senhor Chefe: '+rotuloRotina(alvo).toLowerCase()+' — “'+alvo.item+'” não dispara mais.';
 }
 return null;
}

// ===== v91: trabalho em segundo plano com aviso ao voltar =====
// Ao abrir, ela confere o que terminou no servidor desde a ultima vez que
// ele viu e anuncia sozinha, com a cena de tarefas no palco.
function lerFilaLocal(){try{return JSON.parse(localStorage.getItem('jarves-fila')||'{"pending":[],"results":[]}')}catch(e){return{pending:[],results:[]}}}
function gravarFilaLocal(f){try{localStorage.setItem('jarves-fila',JSON.stringify({pending:(f.pending||[]).slice(-30),results:(f.results||[]).slice(-30)}))}catch(e){}}
async function anunciarResultados(){
 // v176: aviso UMA vez so. Antes repetia: chamadas simultaneas (abertura +
 // intervalo 45s) liam o mesmo "visto" antes de gravar, o "visto" era o at
 // do ULTIMO item da lista (nem sempre o mais novo) e resultado duplicado
 // na lista anunciava de novo. Agora: trava de reentrada, dedupe por
 // at|item|resultado, ids anunciados guardados no aparelho e marcados
 // ANTES de mostrar/notificar, "visto" = maior at, notificacao com tag
 // unica e aviso "to trabalhando" uma vez por conjunto de tarefas.
 avisarEstudoNovo(); // v218: junto da checagem de resultados (abertura + 45s)
 if(window.__jarvesAnunciando)return;
 window.__jarvesAnunciando=true;
 try{
  const visto=localStorage.getItem('jarves-resultados-vistos')||'';
  let anunciados=[];
  try{anunciados=JSON.parse(localStorage.getItem('jarves-resultados-anunciados')||'[]')}catch(e){}
  const jaAnunciado={};anunciados.forEach(function(k){jaAnunciado[k]=1});
  const chaveRes=function(x){return String(x.id||'')+'|'+String(x.at||'')+'|'+String(x.item||'')+'|'+String(x.result||'').slice(0,120)}; /* v197: resultado igual de outra copia anuncia tambem */
  const local=lerFilaLocal(); let todos=local.results||[]; let pendentesSync=null; let itensPendentes=null; let vistoServidor=''; // v220
  let cancLocal=[];try{cancLocal=JSON.parse(localStorage.getItem('jarves-tarefas-canceladas')||'[]')}catch(e){}
  cancLocal=cancLocal.filter(function(e){return !(local.pending||[]).some(function(x){return e.id?x.id===e.id:(String(x.item||x).toLowerCase()===String(e.item||'').toLowerCase()&&(x.grupo||'')===(e.grupo||''))})}); // v189: pediu de novo aqui, lapide sai; v195: lapide com id so sai se aquela copia voltou
  try{const rs=await fetch('/tasks/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({},local,{canceladas:cancLocal}))});
   if(rs.ok){const js=await rs.json(); todos=js.results||todos; pendentesSync=(js.tasks||[]).length; vistoServidor=String(js.resultadosVistosEm||''); // v220
    try{const vivaT={};(js.tasks||[]).forEach(function(x){if(!x)return;const viva=[x.at,x.refeitaEm].filter(Boolean).sort().pop()||'';if(x.id)vivaT['id|'+x.id]=viva;vivaT[String(x.item||'').toLowerCase()+'|'+(x.grupo||'')]=viva});const lapT={};cancLocal.concat(js.canceladas||[]).forEach(function(e){if(!e||!e.item)return;const viva=e.id?vivaT['id|'+e.id]:vivaT[String(e.item).toLowerCase()+'|'+(e.grupo||'')];if(e.at&&viva&&viva>e.at)return; /* v215: lapide vencida pelo refaz sai do aparelho, nao derruba a refeita nem volta no proximo sync */ lapT[String(e.item).toLowerCase()+'|'+(e.grupo||'')+'|'+(e.id||'')]=e /* v195 */});localStorage.setItem('jarves-tarefas-canceladas',JSON.stringify(Object.keys(lapT).map(function(k){return lapT[k]}).slice(-200)))}catch(e){}
    itensPendentes=(js.tasks||[]).map(function(x){return x.item});
    gravarFilaLocal({pending:js.tasks||[],results:todos});}}catch(e){}
  if(pendentesSync===null){ const r=await fetch('/results'); if(!r.ok)return;
   const j=await r.json(); todos=j.results||[]; vistoServidor=String(j.resultadosVistosEm||''); gravarFilaLocal({pending:local.pending,results:todos}); } // v220
  const vistosRes={};const unicos=[];
  (todos||[]).forEach(function(x){if(!x)return;const k=chaveRes(x);if(!vistosRes[k]){vistosRes[k]=1;unicos.push(x)}});
  todos=unicos;
  const vistoEfetivo=vistoServidor>visto?vistoServidor:visto; // v220: ja visto no servidor nao reanuncia aqui
  if(vistoEfetivo!==visto){try{localStorage.setItem('jarves-resultados-vistos',vistoEfetivo)}catch(e){}}
  const novos=todos.filter(function(x){return !jaAnunciado[chaveRes(x)]&&String(x.at||'')>vistoEfetivo});
  let pendentes=pendentesSync||0;
  if(pendentesSync===null){try{const rt=await fetch('/tasks'); if(rt.ok){const jt=await rt.json(); pendentes=(jt.tasks||[]).length; itensPendentes=(jt.tasks||[]).map(function(x){return x.item})}}catch(e){}}
  if(novos.length){
   // marca ANTES de mostrar: se outra chamada/reabertura vier, nao repete
   novos.forEach(function(x){anunciados.push(chaveRes(x))});
   let maior=vistoEfetivo;
   todos.forEach(function(x){const at=String(x.at||'');if(at>maior)maior=at});
   try{localStorage.setItem('jarves-resultados-anunciados',JSON.stringify(anunciados.slice(-200)));
       localStorage.setItem('jarves-resultados-vistos',maior)}catch(e){}
   try{await fetch('/results/visto',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ateEm:maior})})}catch(e){} // v220: visto no servidor, nao repete em outro aparelho
   if(typeof mostrarCena==='function')mostrarCena('tarefa','resultados novos');
   add('🛠️ Senhor Chefe, enquanto tu tava fora eu terminei '+novos.length+' trabalho(s) em segundo plano:','ia');
   novos.slice(-3).forEach(function(x){add((x.erro?'⚠️ ':'✅ ')+x.item+NL+String(x.result||'').slice(0,900),'ia')}); // v220: falha nao finge sucesso
   try{const avisoOn=localStorage.getItem('jarves-aviso-tarefa')!=='off';
    if(avisoOn&&'Notification' in window&&Notification.permission==='granted'&&document.hidden)
     new Notification('Jarves — trabalho pronto ✅',{body:novos[novos.length-1].item+' — abre a Jarves pra ver o resultado, Senhor Chefe.',icon:'/icon-192.png',tag:'jarves-trabalho-pronto',renotify:false});}catch(e){}
   if(novos.length>3)add('E mais '+(novos.length-3)+' — fala “resultados” que eu mostro tudo.','ia');
  }else if(pendentes){
   const assinatura=(itensPendentes||[]).join('|')||String(pendentes);
   let ultima='';
   try{ultima=localStorage.getItem('jarves-aviso-trabalhando')||''}catch(e){}
   if(assinatura!==ultima){
    try{localStorage.setItem('jarves-aviso-trabalhando',assinatura)}catch(e){}
    add('🛠️ Tô trabalhando em '+pendentes+' tarefa(s) em segundo plano, Senhor Chefe. Fala “resultados” daqui a pouco ou volta que eu te mostro.','ia',false);
   }
  }else{
   try{localStorage.removeItem('jarves-aviso-trabalhando')}catch(e){}
  }
 }catch(e){}finally{window.__jarvesAnunciando=false}
}

// ===== v218: aviso unico de estudo novo =====
// Estudo ocioso terminado e nao visto: avisa UMA vez sozinha quando ele
// volta (abertura/45s via anunciarResultados, visibilitychange e foco),
// mostra tema/resumo/fontes no chat e marca visto no servidor. Nao repete
// na sessao (carimbo guardado) nem apos recarregar (visto no servidor).
// Digitando ou pagina escondida: espera a proxima checagem, sem roubar foco.
function avisarEstudoNovo(){
 if(window.__jarvesAvisandoEstudo)return;
 window.__jarvesAvisandoEstudo=true;
 (async function(){
  try{
   if(document.hidden)return;
   const campo=document.getElementById('text');
   if(campo&&campo.value&&campo.value.trim())return;
   const r=await fetch('/estudo',{cache:'no-store'}); if(!r.ok)return;
   const j=await r.json(); const av=j&&j.estudo&&j.estudo.avisoPendente; if(!av)return;
   window.__jarvesEstudoAvisado=window.__jarvesEstudoAvisado||{};
   if(window.__jarvesEstudoAvisado[av.quando])return;
   window.__jarvesEstudoAvisado[av.quando]=1;
   const NL=String.fromCharCode(10);
   add('📚 Enquanto tu tava fora, estudei sozinha: '+av.tema+'.'+NL+av.resumo+((av.fontes&&av.fontes.length)?NL+'Fontes: '+av.fontes.map(function(f){return f.url}).join(' · '):''),'ia');
   try{await fetch('/estudo/visto',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ateEm:av.quando})})}catch(e){}
  }catch(e){}finally{window.__jarvesAvisandoEstudo=false}
 })();
}
document.addEventListener('visibilitychange',function(){if(!document.hidden)avisarEstudoNovo()});
window.addEventListener('focus',function(){avisarEstudoNovo()});
// ===== v219: memoria continua guardada no aparelho =====
// Snapshot (episodios/semantica/preferencias/correcoes) em
// jarvesMemoriaContinua: ao abrir, a pagina sincroniza com o servidor e
// restaura o aprendizado se o Render reiniciou sem banco permanente.
// Teto de tamanho pra nao estourar a quota do aparelho: se apertar,
// guarda preferencias/semantica completas + episodios mais
// recentes/importantes. Falha aqui nunca quebra a sync de fatos.
function gravarContinuaLocal(mc){
 try{
  var texto=JSON.stringify(mc);
  if(texto.length<=1500000){localStorage.setItem('jarvesMemoriaContinua',texto);return true}
 }catch(e){}
 try{
  var eps=(mc.episodios||[]).slice().sort(function(a,b){return ((b.importancia||0)-(a.importancia||0))||String(b.at||'').localeCompare(String(a.at||''))});
  var reduzida={episodios:[],semantica:mc.semantica||[],preferencias:mc.preferencias||[],correcoes:(mc.correcoes||[]).slice(-50)};
  var base=JSON.stringify(reduzida).length;
  for(var i=0;i<eps.length;i++){var tam=JSON.stringify(eps[i]).length+1;if(base+tam>1400000)continue;base+=tam;reduzida.episodios.push(eps[i])}
  reduzida.episodios.sort(function(a,b){return String(a.at||'').localeCompare(String(b.at||''))});
  try{localStorage.setItem('jarvesMemoriaContinua',JSON.stringify(reduzida));return true}catch(e){}
  reduzida.episodios=reduzida.episodios.slice(-50);
  try{localStorage.setItem('jarvesMemoriaContinua',JSON.stringify(reduzida));return true}catch(e){}
  reduzida.episodios=[];reduzida.correcoes=[];
  localStorage.setItem('jarvesMemoriaContinua',JSON.stringify(reduzida));return true;
 }catch(e){return false}
}
async function sincronizarMemoriaContinua(lapides){
 try{
  var snapshot={};try{snapshot=JSON.parse(localStorage.getItem('jarvesMemoriaContinua')||'{}')||{}}catch(e){snapshot={}}
  if(typeof snapshot!=='object'||Array.isArray(snapshot))snapshot={};
  var r=await fetch('/memory/continua/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({memoriaContinua:snapshot,esquecidos:lapides||[]})});
  if(!r.ok)return null;
  var j=await r.json();
  if(!j||!j.memoriaContinua)return null;
  gravarContinuaLocal(j.memoriaContinua);
  if(Array.isArray(j.esquecidos)){try{localStorage.setItem('jarvesEsquecidos',JSON.stringify(j.esquecidos.slice(-200)))}catch(e){}}
  return {restaurados:j.restaurados||0,counts:j.counts||{}};
 }catch(e){return null}
}
async function sincronizarMemoria(auto){
 function lerLocal(){try{return JSON.parse(localStorage.getItem('jarvesMemoria')||'[]')}catch(e){return[]}}
 const chave=function(x){return String(x).toLowerCase().trim().replace(/\\s+/g,' ')};
 const local=lerLocal();
 let j=null;
 let lapides=[];try{lapides=JSON.parse(localStorage.getItem('jarvesEsquecidos')||'[]')}catch(e){}
 try{const r=await fetch('/memory/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({facts:local,esquecidos:lapides})});if(r.ok)j=await r.json()}catch(e){}
 let tudo=[],restauradas=0,baixadas=0,lapParaContinua=lapides;
 if(j){
  const doServidor=(j.facts||[]).map(function(f){return f.fact});
  const lapTodas={};(j.esquecidos||[]).forEach(function(x){const k=chave((x&&x.chave)||x);if(k)lapTodas[k]=1}); // v211: so lapide confirmada pelo servidor fica; a vencida pelo reaprendizado sai do aparelho
  const lapGuardar=Object.keys(lapTodas).map(function(k){const loc=lapides.find(function(e){return chave((e&&e.chave)||e)===k});return (loc&&loc.at)?{chave:k,at:loc.at}:k});
  try{localStorage.setItem('jarvesEsquecidos',JSON.stringify(lapGuardar.slice(-200)))}catch(e){}
  lapParaContinua=lapGuardar;
  const esquecido=function(x){const k=chave(x);return Object.keys(lapTodas).some(function(e){return k===e||k.indexOf(e)>=0})}; // v188: esquecido nao volta
  const vistos={};
  local.concat(doServidor).forEach(function(x){const k=chave(x);if(k&&!vistos[k]&&!esquecido(x)){vistos[k]=1;tudo.push(x)}});
  try{localStorage.setItem('jarvesMemoria',JSON.stringify(tudo))}catch(e){}
  restauradas=j.added||0;
  baixadas=tudo.length-local.length;
 }
 let continua=null;try{continua=await sincronizarMemoriaContinua(lapParaContinua)}catch(e){continua=null} // v219: isolado, nao quebra os fatos
 const avisarContinua=function(){
  if(continua&&continua.restaurados>0&&!window.__jarvesContinuaAvisada){
   window.__jarvesContinuaAvisada=1;
   add('🧠 Memória contínua restaurada, Senhor Chefe: o servidor tinha reiniciado e eu reenviei '+continua.restaurados+' lembrança(s) do teu aparelho (episódios, preferências e o que aprendi estudando). Nada se perdeu.','ia',false);
  }
 };
 if(!j){
  if(auto){avisarContinua();return null}
  let aviso='🧠 Servidor não respondeu agora, Senhor Chefe. Tua memória está guardada neste aparelho ('+local.length+' coisa(s)) e eu tento restaurar de novo quando abrir.';
  if(continua)aviso+='\\n🧠 Memória contínua sincronizada: '+((continua.counts&&continua.counts.total)||0)+' lembrança(s)'+(continua.restaurados>0?', '+continua.restaurados+' restaurada(s) no servidor':'')+'.';
  return aviso;
 }
 if(auto){
  if(restauradas>0)add('🧠 Memória restaurada, Senhor Chefe: o servidor tinha reiniciado e apagado, e eu reenviei '+restauradas+' coisa(s) do teu aparelho. Nada se perdeu.','ia',false);
  avisarContinua();
  return null;
 }
 let txt='🔄 Memória sincronizada, Senhor Chefe: '+tudo.length+' coisa(s) no total, aparelho e servidor iguais, sem repetir.';
 if(restauradas>0)txt+='\\n♻️ Restaurei '+restauradas+' coisa(s) no servidor que o Render tinha apagado.';
 if(baixadas>0)txt+='\\n⬇️ Baixei '+baixadas+' coisa(s) do servidor pra este aparelho.';
 if(!restauradas&&!baixadas)txt+='\\n✅ Já estava tudo igual dos dois lados.';
 if(continua)txt+='\\n🧠 Memória contínua: '+((continua.counts&&continua.counts.total)||0)+' lembrança(s) guardada(s) no aparelho e no servidor'+(continua.restaurados>0?' — restaurei '+continua.restaurados+' no servidor':'')+'.';
 else txt+='\\n⚠️ Memória contínua não sincronizou agora; tento de novo quando abrir.';
 return txt;
}

// ===== v96: atualizacao automatica (sem ficar presa em cache velho) =====
// Ao abrir, compara a versao desta pagina com a do servidor (/health).
// Se o servidor tiver versao maior, avisa na telinha. "atualizar jarves"
// limpa o cache do service worker e recarrega buscando a pagina nova,
// sem apagar memoria, notas, lista nem nada guardado no aparelho.
const VERSAO_JARVES='${VERSAO_JARVES}'; // v209: injetada pelo servidor, nunca fixa - pagina e servidor sempre iguais
const VERSAO_APK_ATUAL='v227'; // APK real baixavel em /jarves.apk; pagina sobe sem recompilar o app, entao nao comparar APK com a versao da pagina
function numeroVersao(x){const n=parseInt(String(x||'').replace(/[^0-9]/g,''),10);return isNaN(n)?0:n}
async function versaoDoServidor(){
 try{const r=await fetch('/health?ts='+Date.now(),{cache:'no-store'});if(!r.ok)return null;const j=await r.json();return j.versao||null}catch(e){return null}
}
async function verificarVersaoNova(){
 const srv=await versaoDoServidor();
 if(srv&&numeroVersao(srv)>numeroVersao(VERSAO_JARVES)){
  let jaTentou=false;try{jaTentou=sessionStorage.getItem('jarves-auto-'+srv)==='1'}catch(e){}
  if(!jaTentou){ // v209: 1 tentativa por sessao/versao, nunca loop de recarregamento
   try{sessionStorage.setItem('jarves-auto-'+srv,'1')}catch(e){}
   add('🔄 Saindo da versão velha ('+VERSAO_JARVES+') pra nova ('+srv+'), Senhor Chefe — limpando o cache e recarregando sozinha. Tua memória e conversa ficam guardadas.','ia',false);
   try{if(window.caches&&caches.keys){const ks=await caches.keys();await Promise.all(ks.map(function(k){return caches.delete(k)}))}}catch(e){}
   try{if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations){const regs=await navigator.serviceWorker.getRegistrations();await Promise.all(regs.map(function(r){return r.unregister()}))}}catch(e){}
   setTimeout(function(){try{location.href='/?atualizada='+Date.now()}catch(e){}},700);
   return srv;
  }
  add('🔄 Tem versão nova no servidor: '+srv+' (esta página é a '+VERSAO_JARVES+'). Fala “atualizar jarves” que eu limpo o cache e recarrego.','ia',false);
  return srv;
 }
 return null;
}
async function comandoAtualizar(v,t){
 const tn=t.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');
 const tnLimpo=tn.replace(/[?!.,]+$/,'').trim();
 if(!['atualizar jarves','atualiza jarves','atualizar','versao nova','tem versao nova','minha versao','qual tua versao','qual sua versao','versao','qual a versao','qual versao','versao da jarves','tua versao','sua versao','versao atual'].includes(tnLimpo))return null;
 const NL=String.fromCharCode(10);
 const srv=await versaoDoServidor();
 if(tnLimpo!=='atualizar jarves'&&tnLimpo!=='atualiza jarves'&&tnLimpo!=='atualizar'){
  if(!srv)return '⚙️ Esta página é a Jarves '+VERSAO_JARVES+', Senhor Chefe. Servidor não respondeu agora pra eu conferir se tem versão nova — tenta de novo com internet.';
  if(numeroVersao(srv)>numeroVersao(VERSAO_JARVES))return '🔄 Tem versão nova, Senhor Chefe: servidor na '+srv+', esta página na '+VERSAO_JARVES+'. Fala “atualizar jarves” que eu limpo o cache velho e recarrego, sem apagar tua memória, notas nem lista.';
  return '⚙️ Tu já tá na versão mais nova, Senhor Chefe: Jarves '+VERSAO_JARVES+' (página e servidor iguais). Se algo parecer velho, fala “atualizar jarves” que eu recarrego limpa mesmo assim.';
 }
 try{if(window.caches&&caches.keys){const ks=await caches.keys();await Promise.all(ks.map(function(k){return caches.delete(k)}))}}catch(e){}
 try{if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations){const regs=await navigator.serviceWorker.getRegistrations();await Promise.all(regs.map(function(r){return r.unregister()}))}}catch(e){}
 setTimeout(function(){try{location.href='/?atualizada='+Date.now()}catch(e){}},900);
 return '🔄 Atualizando, Senhor Chefe: limpei o cache velho e vou recarregar buscando a Jarves '+(srv||VERSAO_JARVES)+' do servidor.'+NL+'Tua memória, notas, lista, contas e conversa guardada NÃO são apagadas — só a página velha sai.';
}

// ===== v97 fecho: retry seguro sem duplicar =====
// Todo POST proprio da pagina (rota relativa, menos /voz) ganha um codigo
// unico (requestId) — v212 ampliou das 4 rotas originais pra todas, porque
// o servidor agora so repete resposta guardada com codigo: sem codigo,
// pedido igual de proposito executa de novo. Se a ligacao cair no meio,
// tenta de novo 1 vez com o MESMO codigo: o servidor reconhece e devolve a
// resposta guardada, sem criar tarefa/rotina/memoria/email duas vezes.
(function(){
 const fetchOriginal=window.fetch.bind(window);
 function novoCodigo(){return 'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,10)}
 window.fetch=async function(url,opcoes){
  try{
   const rota=typeof url==='string'?url.split('?')[0]:'';
   if(opcoes&&opcoes.method==='POST'&&rota.charAt(0)==='/'&&rota.charAt(1)!=='/'&&rota!=='/voz'&&typeof opcoes.body==='string'){
    const corpo=JSON.parse(opcoes.body);
    if(corpo&&typeof corpo==='object'&&!Array.isArray(corpo)&&!corpo.requestId){
     corpo.requestId=novoCodigo();
     const op2=Object.assign({},opcoes,{body:JSON.stringify(corpo)});
     try{return await fetchOriginal(url,op2)}
     catch(e){await new Promise(function(r){setTimeout(r,1200)});return await fetchOriginal(url,op2)}
    }
   }
  }catch(e){}
  return fetchOriginal(url,opcoes);
 };
})();
function comandoOrcamento(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='🧾 Orçamento pronto, Senhor Chefe (offline): fala “orçamento vídeo de divulgação 150; capa do vídeo 50” que eu monto com total, sinal de 50%, restante e validade de 7 dias, copio e guardo neste aparelho. Quantidade: “orçamento 3x arte 40; vídeo 150”. “meu orçamento” mostra o último.';
 if(t==='orçamento'||t==='orcamento'||t==='faz orçamento'||t==='faz orcamento'||t==='cria orçamento')return ajuda;
 if(t==='meu orçamento'||t==='meu orcamento'||t==='último orçamento'||t==='ultimo orcamento'){
  let g=null;try{g=localStorage.getItem('jarves-orcamento')}catch(e){}
  return g?'🧾 Teu último orçamento guardado, Senhor Chefe:'+NL+NL+g:ajuda;
 }
 const m=t.match(/^(orçamento|orcamento)\\s+(.+)$/);
 if(!m)return null;
 const partes=m[2].split(';').map(function(x){return x.trim()}).filter(Boolean);
 const itens=[];let total=0;
 for(const parte of partes){
  const im=parte.match(/^(?:(\\d+)\\s*x\\s*)?(.+?)\\s+(\\d+(?:[.,]\\d{1,2})?)$/);
  if(!im)return '🧾 Não entendi o item “'+parte+'”, Senhor Chefe. '+ajuda;
  const qtd=im[1]?parseInt(im[1],10):1;
  const nome=im[2].trim();
  const unit=parseFloat(im[3].replace(',','.'));
  if(!(qtd>0)||!(unit>=0)||!nome)return ajuda;
  itens.push({qtd:qtd,nome:nome,unit:unit,sub:qtd*unit});
  total+=qtd*unit;
 }
 if(!itens.length)return ajuda;
 const brl=function(n){return 'R$ '+n.toFixed(2).replace('.',',')};
 const validade=new Date(Date.now()+7*24*60*60*1000).toLocaleDateString('pt-BR');
 const linhas=itens.map(function(i){return '• '+(i.qtd>1?i.qtd+'x ':'')+i.nome+' — '+brl(i.sub)+(i.qtd>1?' ('+brl(i.unit)+' cada)':'')});
 const texto=['🧾 ORÇAMENTO — Arthur Correia Pereira',''].concat(linhas).concat(['',
  'Total: '+brl(total),
  'Sinal pra começar (50%): '+brl(total/2),
  'Restante na entrega: '+brl(total/2),
  'Validade: até '+validade,
  'Pagamento via Pix. Qualquer dúvida, me chama aqui.']).join(NL);
 try{localStorage.setItem('jarves-orcamento',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '🧾 Orçamento pronto e copiado, Senhor Chefe — cola e manda pro cliente:'+NL+NL+texto;
}
function comandoCobranca(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='💸 Cobrança pronta, Senhor Chefe (offline): fala “cobrança vídeo de divulgação 150” que eu monto a mensagem educada pra mandar pro cliente, copio e guardo neste aparelho. Atrasou? “cobrança atrasada vídeo 150” monta a versão firme. Com data: “cobrança vídeo 150 vence 28/12”. “minha cobrança” mostra a última.';
 if(t==='cobrança'||t==='cobranca'||t==='faz cobrança'||t==='faz cobranca'||t==='cobrar cliente')return ajuda;
 if(t==='minha cobrança'||t==='minha cobranca'||t==='última cobrança'||t==='ultima cobranca'){
  let g=null;try{g=localStorage.getItem('jarves-cobranca')}catch(e){}
  return g?'💸 Tua última cobrança guardada, Senhor Chefe:'+NL+NL+g:ajuda;
 }
 const m=t.match(/^(cobrança|cobranca)\\s+(.+)$/);
 if(!m)return null;
 let resto=m[2].trim();
 const atrasada=/\\b(vencido|vencida|atrasado|atrasada)\\b/.test(resto);
 resto=resto.replace(/\\b(vencido|vencida|atrasado|atrasada)\\b/g,' ').replace(/\\s+/g,' ').trim();
 let vencimento='';
 const vm=resto.match(/\\bvence\\s+(\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?)\\b/);
 if(vm){vencimento=vm[1];resto=resto.replace(vm[0],' ').replace(/\\s+/g,' ').trim()}
 const im=resto.match(/^(.+?)\\s+(\\d+(?:[.,]\\d{1,2})?)$/);
 if(!im)return '💸 Não entendi o valor, Senhor Chefe. '+ajuda;
 const servico=im[1].trim().replace(/[.;:,]+$/,'');
 const valor=parseFloat(im[2].replace(',','.'));
 if(!servico||!(valor>0))return ajuda;
 const brl='R$ '+valor.toFixed(2).replace('.',',');
 let texto;
 if(atrasada){
  texto='Oi! Tudo bem? Passando pra falar do pagamento de '+brl+' referente a '+servico+(vencimento?', que venceu em '+vencimento:'')+' e ainda não caiu aqui. Consegue regularizar hoje via Pix? Se já pagou, me manda o comprovante pra eu dar baixa. Preciso fechar isso pra seguir com o trabalho. Obrigado pela compreensão! — Arthur';
 }else{
  texto='Oi! Tudo bem? Passando pra lembrar do pagamento de '+brl+' referente a '+servico+(vencimento?', com vencimento em '+vencimento:'')+'. Consegue fazer o Pix hoje? Se já pagou, me manda o comprovante pra eu dar baixa aqui. Obrigado! — Arthur';
 }
 try{localStorage.setItem('jarves-cobranca',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '💸 Cobrança '+(atrasada?'firme ':'educada ')+'pronta e copiada, Senhor Chefe — cola e manda pro cliente:'+NL+NL+texto;
}
function comandoProposta(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='🤝 Proposta pronta, Senhor Chefe (offline): fala “proposta edição de vídeo 50 em 2 dias” que eu monto o texto pra colar no 99Freelas, copio e guardo neste aparelho. Sem prazo também funciona: “proposta arte pra instagram 49,90”. “minha proposta” mostra a última.';
 if(t==='proposta'||t==='faz proposta'||t==='cria proposta'||t==='proposta 99freelas')return ajuda;
 if(t==='minha proposta'||t==='última proposta'||t==='ultima proposta'){
  let g=null;try{g=localStorage.getItem('jarves-proposta')}catch(e){}
  return g?'🤝 Tua última proposta guardada, Senhor Chefe:'+NL+NL+g:ajuda;
 }
 const m=t.match(/^(proposta)\\s+(.+)$/);
 if(!m)return null;
 let resto=m[2].trim();
 let prazo=0;
 const pm=resto.match(/\\b(?:em|prazo(?: de)?)\\s+(\\d+)\\s*dias?\\b/);
 if(pm){prazo=parseInt(pm[1],10);resto=resto.replace(pm[0],' ').replace(/\\s+/g,' ').trim()}
 const im=resto.match(/^(.+?)\\s+(\\d+(?:[.,]\\d{1,2})?)$/);
 if(!im)return '🤝 Não entendi o valor, Senhor Chefe. '+ajuda;
 const servico=im[1].trim().replace(/[.;:,]+$/,'');
 const valor=parseFloat(im[2].replace(',','.'));
 if(!servico||!(valor>0))return ajuda;
 const brl='R$ '+valor.toFixed(2).replace('.',',');
 const texto=[
  'Olá! Tudo bem? Vi teu projeto e consigo fazer: '+servico+'.',
  'Trabalho com edição de vídeo, artes pra divulgação e redes sociais, e entrego do jeito combinado, com ajuste se precisar.',
  'Valor fechado: '+brl+(prazo>0?' · Prazo: '+prazo+(prazo===1?' dia':' dias'):' · Prazo: a combinar contigo'),
  'Se fechar comigo, me passa os detalhes aqui no chat que já começo. Pagamento pela plataforma, seguro pros dois lados.',
  '— Arthur'
 ].join(NL);
 try{localStorage.setItem('jarves-proposta',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '🤝 Proposta pronta e copiada, Senhor Chefe — cola no projeto do 99Freelas:'+NL+NL+texto;
}
function comandoEntrega(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='✅ Entrega pronta, Senhor Chefe (offline): fala “entrega vídeo de divulgação” que eu monto a mensagem pro cliente, copio e guardo neste aparelho. Com link: “entrega vídeo link https://exemplo.com/arquivo”. “minha entrega” mostra a última.';
 if(t==='entrega'||t==='faz entrega'||t==='entrega pronta'||t==='cria entrega')return ajuda;
 if(t==='minha entrega'||t==='última entrega'||t==='ultima entrega'){
  let g=null;try{g=localStorage.getItem('jarves-entrega')}catch(e){}
  return g?'✅ Tua última entrega guardada, Senhor Chefe:'+NL+NL+g:ajuda;
 }
 const m=v.match(/^entrega\\s+(?:pronta\\s+)?(.+)$/i);
 if(!m)return null;
 let resto=m[1].trim();
 let link='';
 const lm=resto.match(/\\blink\\s+(https?:\\/\\/\\S+)/i);
 if(lm){link=lm[1];resto=resto.replace(lm[0],' ').replace(/\\s+/g,' ').trim()}
 const servico=resto.replace(/[.;:,]+$/,'').trim();
 if(!servico)return ajuda;
 const linhas=[
  'Olá! Entrega pronta: '+servico+'.',
  link?'Link pra baixar/conferir: '+link:'O arquivo segue aqui na conversa/plataforma, é só conferir.',
  'Confere com calma e, se quiser algum ajuste, me fala que eu ajeito.',
  'Se gostou do trabalho, tua avaliação na plataforma me ajuda demais a pegar os próximos serviços.',
  'Precisando de outro vídeo, arte ou divulgação, é só chamar. Obrigado pela confiança!',
  '— Arthur'
 ];
 const texto=linhas.join(NL);
 try{localStorage.setItem('jarves-entrega',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '✅ Entrega pronta e copiada, Senhor Chefe — cola na conversa do cliente:'+NL+NL+texto;
}
function comandoRecibo(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='🧾 Recibo pronto, Senhor Chefe (offline): fala “recibo vídeo de divulgação 150 pix” que eu monto o recibo com serviço, valor, forma de pagamento e data de hoje, copio e guardo neste aparelho. “meu recibo” mostra o último.';
 if(t==='recibo'||t==='faz recibo'||t==='recibo pronto'||t==='cria recibo')return ajuda;
 if(t==='meu recibo'||t==='último recibo'||t==='ultimo recibo'){
  let g=null;try{g=localStorage.getItem('jarves-recibo')}catch(e){}
  return g?'🧾 Teu último recibo guardado, Senhor Chefe:'+NL+NL+g:ajuda;
 }
 const m=v.match(/^recibo\\s+(?:pronto\\s+)?(.+)$/i);
 if(!m)return null;
 let resto=m[1].trim();
 let forma='';
 const fm=resto.match(/\\b(pix|dinheiro|cart[aã]o|transfer[eê]ncia|boleto)\\b/i);
 if(fm){forma=fm[1].toLowerCase();resto=resto.replace(fm[0],' ').replace(/\\s+/g,' ').trim()}
 const vm=resto.match(/(\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais)?\\s*$/i);
 if(!vm)return '🧾 Faltou o valor, Senhor Chefe. Fala assim: “recibo vídeo de divulgação 150 pix”.';
 const valor=parseFloat(vm[1].replace(',','.'));
 const servico=resto.slice(0,vm.index).replace(/[.;:,]+$/,'').trim();
 if(!servico||!(valor>0))return ajuda;
 const hoje=new Date().toLocaleDateString('pt-BR');
 const linhas=[
  'RECIBO',
  'Recebi o valor de R$ '+valor.toFixed(2).replace('.',',')+' referente a: '+servico+'.',
  forma?'Forma de pagamento: '+forma+'.':'Pagamento recebido.',
  'Data: '+hoje,
  'Obrigado pela confiança!',
  '— Arthur Correia Pereira'
 ];
 const texto=linhas.join(NL);
 try{localStorage.setItem('jarves-recibo',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '🧾 Recibo pronto e copiado, Senhor Chefe — cola na conversa do cliente:'+NL+NL+texto;
}
function comandoFiado(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='📒 Controle de fiado, Senhor Chefe (offline): fala “fiado João vídeo de divulgação 150” que eu anoto quem te deve e quanto. “meus fiados” lista tudo com o total. Recebeu? “pagou João” que eu baixo.';
 function ler(){try{return JSON.parse(localStorage.getItem('jarves-fiados')||'[]')}catch(e){return[]}}
 function salvar(a){try{localStorage.setItem('jarves-fiados',JSON.stringify(a))}catch(e){}}
 const brl=function(n){return 'R$ '+n.toFixed(2).replace('.',',')};
 if(t==='fiado'||t==='fiados'||t==='controle de fiado')return ajuda;
 if(t==='meus fiados'||t==='quem me deve'||t==='lista de fiados'||t==='meu fiado'){
  const a=ler();
  if(!a.length)return '📒 Ninguém te devendo anotado, Senhor Chefe. Pra anotar: “fiado João vídeo 150”.';
  const total=a.reduce(function(s,x){return s+x.valor},0);
  return ['📒 Quem te deve, Senhor Chefe:'].concat(a.map(function(x,i){return (i+1)+'. '+x.nome+' — '+x.servico+' — '+brl(x.valor)+' (desde '+x.data+')'})).concat(['Total a receber: '+brl(total),'Recebeu de alguém? Fala “pagou nome”.']).join(NL);
 }
 const mp=v.match(/^(?:pagou|baixar fiado|recebi de)\\s+(.+)$/i);
 if(mp){
  const nome=mp[1].trim().toLowerCase();
  const a=ler();
  const i=a.findIndex(function(x){return x.nome.toLowerCase().includes(nome)||nome.includes(x.nome.toLowerCase())});
  if(i<0)return '📒 Não achei fiado de “'+mp[1].trim()+'”, Senhor Chefe. Fala “meus fiados” pra ver a lista.';
  const pago=a.splice(i,1)[0];salvar(a);
  return '✅ Baixado, Senhor Chefe: '+pago.nome+' pagou '+brl(pago.valor)+' ('+pago.servico+'). '+(a.length?'Ainda faltam '+a.length+' fiado(s), total '+brl(a.reduce(function(s,x){return s+x.valor},0))+'.':'Ninguém mais te devendo anotado. 🎉');
 }
 const m=v.match(/^fiado\\s+(.+)$/i);
 if(!m)return null;
 const resto=m[1].trim();
 const vm=resto.match(/(\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais)?\\s*$/i);
 if(!vm)return '📒 Faltou o valor, Senhor Chefe. Fala assim: “fiado João vídeo de divulgação 150”.';
 const valor=parseFloat(vm[1].replace(',','.'));
 const antes=resto.slice(0,vm.index).replace(/[.;:,]+$/,'').trim();
 const partes=antes.split(/\\s+/);
 if(partes.length<2||!(valor>0))return ajuda;
 const nome=partes[0];
 const servico=partes.slice(1).join(' ');
 const a=ler();
 a.push({nome:nome,servico:servico,valor:valor,data:new Date().toLocaleDateString('pt-BR')});
 salvar(a);
 const total=a.reduce(function(s,x){return s+x.valor},0);
 return '📒 Anotado, Senhor Chefe: '+nome+' te deve '+brl(valor)+' ('+servico+'). Total a receber agora: '+brl(total)+' em '+a.length+' fiado(s). Fala “meus fiados” pra ver, “pagou '+nome+'” quando receber.';
}
function comandoPlacar(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim()};
 const tn=norm(t);
 function ler(){try{const a=JSON.parse(localStorage.getItem('jarves-feitos')||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
 function salvar(a){try{localStorage.setItem('jarves-feitos',JSON.stringify(a.slice(-500)))}catch(e){}}
 function diaDe(ts){const d=new Date(ts);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
 function tipoDe(x){
  if(/proposta|99freelas/.test(x))return '🤝 Proposta';
  if(/post|reels|stories|instagram|kwai|youtube|video|shorts|tiktok/.test(x))return '📱 Post/vídeo';
  if(/venda|vendi|comissao/.test(x))return '💵 Venda';
  if(/cliente|mensagem|whatsapp|responde/.test(x))return '💬 Cliente';
  if(/anuncio|legenda|titulo|gancho|roteiro|bio|descricao/.test(x))return '✍️ Conteúdo';
  return '✅ Feito';
 }
 const ajuda='🏅 Placar de feitos, Senhor Chefe (offline): fez alguma coisa pra render? Fala “fiz post no instagram”, “fiz proposta no 99freelas” ou “fiz vídeo do fone” que eu anoto com a hora. “meu placar” mostra os feitos de hoje, da semana e tua sequência de dias seguidos. Meta do dia: 3 feitos. Errou? “apaga último feito”.';
 if(tn==='placar'||tn==='meu placar'||tn==='placar do dia'||tn==='meus feitos'||tn==='o que eu fiz hoje'||tn==='minha sequencia'||tn==='minha sequência'){
  const feitos=ler();const hoje=diaDe(Date.now());
  const deHoje=feitos.filter(function(x){return diaDe(x.at)===hoje});
  const semana=feitos.filter(function(x){return x.at>Date.now()-7*864e5});
  const dias={};feitos.forEach(function(x){dias[diaDe(x.at)]=1});
  let seq=0;let cursor=new Date();cursor.setHours(12,0,0,0);
  if(!dias[diaDe(cursor.getTime())])cursor=new Date(cursor.getTime()-864e5);
  while(dias[diaDe(cursor.getTime())]){seq++;cursor=new Date(cursor.getTime()-864e5)}
  if(!feitos.length)return '🏅 Placar vazio ainda, Senhor Chefe.'+NL+ajuda;
  const barra='▓'.repeat(Math.min(deHoje.length,3))+'░'.repeat(Math.max(0,3-deHoje.length));
  const linhas=['🏅 Teu placar, Senhor Chefe:',
   'Hoje: '+deHoje.length+' feito(s) '+barra+' (meta do dia: 3)',
   'Últimos 7 dias: '+semana.length+' feito(s) · sequência: '+seq+' dia(s) seguidos'+(seq>=3?' 🔥 não quebra a sequência!':''),
   'Total anotado: '+feitos.length+' feito(s).'];
  if(deHoje.length){linhas.push('Feitos de hoje:');deHoje.forEach(function(x){linhas.push('• '+x.tipo+' — '+x.texto+' ('+new Date(x.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+')')})}
  else linhas.push('Hoje ainda nada anotado. Fez post, proposta ou vídeo? Fala “fiz ...” que eu marco.');
  if(deHoje.length>=3)linhas.push('✅ Meta do dia batida, Senhor Chefe. É assim que a frente anda.');
  return linhas.join(NL);
 }
 if(tn==='apaga ultimo feito'||tn==='apagar ultimo feito'||tn==='desfaz ultimo feito'){
  const feitos=ler();if(!feitos.length)return '🏅 Nenhum feito anotado pra apagar, Senhor Chefe.';
  const x=feitos.pop();salvar(feitos);
  return '🏅 Apaguei o último feito, Senhor Chefe: '+x.tipo+' — '+x.texto+'. Sobraram '+feitos.length+' anotado(s).';
 }
 let texto=null;
 const prefixos=['fiz ','feito: ','feito ','marcar feito ','marca feito ','conclui ','terminei '];
 for(let i=0;i<prefixos.length;i++){if(tn.indexOf(prefixos[i])===0){texto=v.slice(prefixos[i].length).trim();break}}
 if(texto===null)return null;
 if(!texto||norm(texto)==='backup'||norm(texto).indexOf('backup')===0)return null;
 const feitos=ler();const tipo=tipoDe(norm(texto));
 feitos.push({texto:texto,tipo:tipo,at:Date.now()});salvar(feitos);
 const hoje=diaDe(Date.now());
 const deHoje=feitos.filter(function(x){return diaDe(x.at)===hoje}).length;
 return '🏅 Marcado no placar, Senhor Chefe: '+tipo+' — '+texto+'.'+NL+'Hoje: '+deHoje+' de 3 feitos da meta'+(deHoje>=3?' ✅ meta batida!':' — faltam '+(3-deHoje)+'.')+' Fala “meu placar” pra ver a sequência.';
}
function comandoSeguranca(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/\\s+/g,' ').trim()};
 const tn=norm(t);
 function palavra(){try{return localStorage.getItem('jarves-palavra-seguranca')||'proteja o celeiro'}catch(e){return 'proteja o celeiro'}}
 function acoes(){try{const a=JSON.parse(localStorage.getItem('jarves-seguranca-acoes')||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
 function salvarAcoes(a){try{localStorage.setItem('jarves-seguranca-acoes',JSON.stringify(a.slice(-20)))}catch(e){}
  try{if(window.JarvesSeguranca&&window.JarvesSeguranca.definirAcoes)window.JarvesSeguranca.definirAcoes(JSON.stringify(a))}catch(e){}}
 const ponte=(window.JarvesSeguranca&&window.JarvesSeguranca.ativar)?window.JarvesSeguranca:null;
 const ajuda='🛡️ Modo segurança da casa, Senhor Chefe (v103):'+NL
  +'• Ligar: “ativar modo segurança” (dentro do app Android, com microfone permitido). Fica uma notificação visível “Jarves escutando + modo segurança” com botão Desligar — nada escondido, nada gravado, nada enviado.'+NL
  +'• Palavra-chave: a padrão é “proteja o celeiro”. Trocar: “trocar palavra de segurança para ...” (frase com 2+ palavras é mais segura que palavra solta). Ver a tua: “minha palavra de segurança”.'+NL
  +'• Ao ouvir a palavra: vibro forte, registro o horário, acendo/toco só aparelho que tu autorizou e abro a tela de emergência com botão grande 📞 LIGAR 190. Quem toca pra ligar é tu — eu NÃO ligo pra polícia sozinha, pra um engano não virar chamada falsa.'+NL
  +'• Autorizar luz/sirene: primeiro o aparelho tem que estar ✅ permitido (“minha casa”), depois “autorizar luz na segurança nome-do-aparelho”. Ver: “ações de segurança”. Tirar: “tirar nome da segurança”.'+NL
  +'• Desligar: “desligar proteção” apaga o alerta · “desativar modo segurança” para de escutar a palavra-chave.'+NL
  +'• Registro: “histórico de segurança” mostra os horários em que a palavra foi ouvida.';
 if(tn==='ajuda seguranca'||tn==='ajuda modo seguranca')return ajuda;
 let m=/^(?:trocar|mudar|definir|nova) palavra de seguranca (?:para |pra |e )?(.+)$/.exec(tn)
  ||/^palavra de seguranca (?:e|eh|sera|vai ser) (.+)$/.exec(tn);
 if(m){
  const nova=m[1].trim();
  if(nova.length<3)return '🛡️ Palavra muito curta, Senhor Chefe. Fala assim: “trocar palavra de segurança para proteja o celeiro” — frase com 2+ palavras dispara menos por engano.';
  try{localStorage.setItem('jarves-palavra-seguranca',nova)}catch(e){}
  try{if(ponte&&ponte.definirPalavra)ponte.definirPalavra(nova)}catch(e){}
  return '🛡️ Palavra-chave trocada, Senhor Chefe: agora é “'+nova+'”.'+(nova.indexOf(' ')<0?NL+'Aviso honesto: palavra solta dispara mais fácil por engano — frase tipo “proteja o celeiro” é mais segura.':'')+NL+'Pra valer com o app fechado, o modo segurança tem que estar ligado: “ativar modo segurança” dentro do app.';
 }
 if(tn==='minha palavra de seguranca'||tn==='qual minha palavra de seguranca'||tn==='palavra de seguranca')
  return '🛡️ Tua palavra-chave de segurança é “'+palavra()+'”, Senhor Chefe. Trocar: “trocar palavra de segurança para ...” · ligar a escuta dela: “ativar modo segurança” dentro do app.';
 if(tn==='modo seguranca'||tn==='status seguranca'||tn==='status do modo seguranca'){
  if(ponte&&ponte.estado){
   let e='';try{e=ponte.estado()}catch(x){}
   const ativa=e.indexOf('ativa=sim')>=0;
   return '🛡️ Modo segurança '+(ativa?'LIGADO ✅':'desligado')+', Senhor Chefe. Palavra-chave: “'+palavra()+'”. Ações autorizadas: '+acoes().length+'.'+NL+(ativa?'Fala a palavra-chave que eu vibro, registro, faço as ações autorizadas e abro a tela com o botão Ligar 190. Desligar: “desativar modo segurança”.':'Ligar: “ativar modo segurança”.')+NL+ajuda;
  }
  return '🛡️ Modo segurança só escuta dentro do meu app Android (jarves.apk v227), Senhor Chefe — pela página eu não fico ouvindo com o app fechado.'+NL+'Tua palavra-chave guardada: “'+palavra()+'”. Ações autorizadas: '+acoes().length+'.'+NL+ajuda;
 }
 if(/^(ativar|ligar|liga|comecar|iniciar) (o )?modo seguranca$/.test(tn)){
  if(!ponte)return '🛡️ Pra ativar o modo segurança precisa do app Android novo (jarves.apk v227), Senhor Chefe — é ele que escuta a palavra-chave com o app fechado, com notificação visível e botão Desligar.'+NL+'Passo único: baixa em https://jarves-ia.onrender.com/jarves.apk, instala, abre a Jarves, permite o microfone e fala “ativar modo segurança”. Tua palavra-chave: “'+palavra()+'”.';
  let r='';try{r=ponte.ativar(palavra(),JSON.stringify(acoes()))}catch(e){r='erro'}
  if(r==='sem-permissao')return '🛡️ Falta a permissão do microfone, Senhor Chefe. Toca no botão “👂 Escuta Jarves” aqui em cima do app, permite o microfone e fala “ativar modo segurança” de novo. Sem microfone eu não ouço a palavra-chave.';
  if(r!=='ok')return '🛡️ Não consegui ligar o modo segurança agora, Senhor Chefe. Confere o microfone do app e tenta “ativar modo segurança” de novo.';
  return '🛡️ Modo segurança LIGADO, Senhor Chefe ✅ Escuta local da palavra-chave “'+palavra()+'”, com notificação visível e botão Desligar — nada gravado, nada enviado.'+NL+'Ao ouvir a palavra: vibro, registro o horário, faço as '+acoes().length+' ação(ões) autorizada(s) e abro a tela de emergência com o botão grande Ligar 190 (quem toca és tu).'+NL+'Testa falando a palavra-chave. Desligar: “desativar modo segurança”.';
 }
 if(/^(desativar|desligar|desliga|parar) (o )?modo seguranca$/.test(tn)){
  try{if(ponte&&ponte.desativar)ponte.desativar()}catch(e){}
  return '🛡️ Modo segurança desligado, Senhor Chefe. Não escuto mais a palavra-chave. A escuta “Jarves” segue como estava; pra parar tudo, botão Desligar na notificação.';
 }
 if(tn==='desligar protecao'||tn==='desproteger'||tn==='desliga protecao'||tn==='protecao desligada'){
  try{if(ponte&&ponte.desproteger)ponte.desproteger()}catch(e){}
  return '🛡️ Proteção desligada, Senhor Chefe. O modo segurança continua escutando a palavra-chave até tu falar “desativar modo segurança”.';
 }
 if(tn==='historico de seguranca'||tn==='historico seguranca'||tn==='registro de seguranca'){
  let h='';try{if(ponte&&ponte.historico)h=ponte.historico()}catch(e){}
  if(!h)return '🛡️ Nenhum registro ainda, Senhor Chefe — a palavra-chave nunca foi ouvida (ou o app novo ainda não tá instalado). Ativar: “ativar modo segurança” dentro do app.';
  return '🛡️ Histórico do modo segurança, Senhor Chefe:'+NL+h.split(String.fromCharCode(10)).map(function(x,i){return (i+1)+'. '+x}).join(NL);
 }
 m=/^autorizar (luz|sirene|aparelho) (?:na seguranca |no modo seguranca |pra seguranca )?(.+)$/.exec(tn);
 if(m){
  const tipo=m[1];const alvo=m[2].trim();
  let casa=[];try{casa=JSON.parse(localStorage.getItem('jarves-casa')||'[]')}catch(e){}
  const x=casa.find(function(y){return norm(y.nome)===alvo})||casa.find(function(y){return norm(y.nome).indexOf(alvo)>=0});
  if(!x)return '🛡️ Não achei aparelho “'+alvo+'”, Senhor Chefe. Fala “minha casa” pra ver os cadastrados — a '+tipo+' da segurança tem que ser um aparelho da tua casa no Wi-Fi.';
  if(!x.permitido)return '🔒 '+x.nome+' tá bloqueado, Senhor Chefe — eu só mexo com tua permissão, um por um. Primeiro fala “permitir '+x.nome+'”, depois “autorizar '+tipo+' na segurança '+x.nome+'”.';
  const a=acoes().filter(function(y){return norm(y.nome)!==norm(x.nome)});
  a.push({nome:x.nome,endereco:x.endereco,acao:'ligar',tipo:tipo,at:Date.now()});
  salvarAcoes(a);
  return '🛡️ Autorizado, Senhor Chefe: ao ouvir a palavra-chave, eu ligo '+x.nome+' ('+x.endereco+', '+tipo+') — só ele, porque tu autorizou. São '+a.length+' ação(ões) de segurança. Tirar: “tirar '+x.nome+' da segurança”.';
 }
 m=/^(?:tirar|remover|apagar) (.+?) da seguranca$/.exec(tn);
 if(m){
  const alvo=m[1].trim();const a=acoes();
  const nova=a.filter(function(y){return norm(y.nome)!==alvo&&norm(y.nome).indexOf(alvo)<0});
  if(nova.length===a.length)return '🛡️ “'+alvo+'” não tá nas ações de segurança, Senhor Chefe. Ver: “ações de segurança”.';
  salvarAcoes(nova);
  return '🛡️ Tirei da segurança, Senhor Chefe. Sobraram '+nova.length+' ação(ões) autorizada(s).';
 }
 if(tn==='acoes de seguranca'||tn==='minhas acoes de seguranca'||tn==='acoes do modo seguranca'){
  const a=acoes();
  if(!a.length)return '🛡️ Nenhuma ação autorizada ainda, Senhor Chefe. Ao ouvir a palavra-chave eu vibro, registro e abro a tela do 190 — luz/sirene só se tu autorizar: “autorizar luz na segurança nome-do-aparelho” (aparelho ✅ permitido em “minha casa”).';
  return '🛡️ Ações autorizadas do modo segurança, Senhor Chefe:'+NL+a.map(function(x,i){return (i+1)+'. ligar '+x.nome+' ('+x.endereco+', '+x.tipo+')'}).join(NL)+NL+'Tirar uma: “tirar nome da segurança”.';
 }
 if(tn===norm(palavra())||tn==='proteja o celeiro')
  return '🛡️ Essa é tua palavra-chave de segurança, Senhor Chefe. Digitada aqui ela não dispara nada — ela vale falada, com o modo segurança ligado dentro do app (“ativar modo segurança”). Aí eu vibro, registro, faço as ações autorizadas e abro a tela com o botão Ligar 190.';
 return null;
}

function comandoCasa(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim()};
 const tn=norm(t);
 function ler(){try{const a=JSON.parse(localStorage.getItem('jarves-casa')||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
 function salvar(a){try{localStorage.setItem('jarves-casa',JSON.stringify(a.slice(-100)))}catch(e){}}
 function achar(a,alvo){return a.find(function(y){return norm(y.nome)===alvo})||a.find(function(y){return norm(y.nome).indexOf(alvo)>=0})}
// ===== v139: aprovacao geral + conectar a casa toda =====
 // Ordem do Senhor Chefe em 28/12/2026: "Eu aprovo todos pode mandar
 // ele si conectar". A aprovacao nasce registrada aqui e no aparelho;
 // revogar grava aprovado:false e vence a semente. Bloqueio manual de
 // um aparelho sempre vence a aprovacao geral. Descoberta continua so
 // no APK/Wi-Fi de casa; Mibo continua QR/senha no app oficial.
 function aprovacaoGeral(){
  try{
   const a=JSON.parse(localStorage.getItem('jarves-casa-aprovacao-geral')||'null');
   if(a&&typeof a.aprovado==='boolean')return a.aprovado?a:null;
  }catch(e){}
  return {aprovado:true,at:Date.parse('2026-12-28T17:03:00-03:00'),origem:'Senhor Chefe aprovou todos os aparelhos da casa'};
 }
 function registrarAprovacaoGeral(){
  const aprovacao={aprovado:true,at:Date.now(),origem:'Senhor Chefe aprovou todos os aparelhos da casa'};
  try{localStorage.setItem('jarves-casa-aprovacao-geral',JSON.stringify(aprovacao))}catch(e){}
  const lista=ler();let liberados=0;
  lista.forEach(function(x){
   if(x.bloqueadoManual)return;
   if(!x.permitido)liberados++;
   x.permitido=true;x.aprovadoGeral=true;
  });
  salvar(lista);
  return {aprovacao:aprovacao,total:lista.length,liberados:liberados,
   permitidos:lista.filter(function(x){return x.permitido}).length,
   bloqueados:lista.filter(function(x){return !x.permitido}).length};
 }
 function linhaAprovacaoGeral(){
  const a=aprovacaoGeral();
  if(!a)return '🔒 Aprovação geral: revogada neste aparelho — aparelho novo nasce bloqueado até tu aprovar.';
  let quando='';try{quando=new Date(a.at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}catch(e){}
  return '✅ Aprovação geral registrada'+(quando?' em '+quando:'')+': posso descobrir e registrar os aparelhos da casa aprovados. Bloqueio manual de um aparelho vence a geral.';
 }
 function estadoAppCasa(pacote){
  try{
   if(window.JarvesCasa&&window.JarvesCasa.appInstalado)
    return window.JarvesCasa.appInstalado(pacote)==='sim'?'✅ instalado':'❌ não instalado';
  }catch(e){}
  return 'estado só aparece dentro do APK';
 }
 function iniciarDescobertaCasa(){
  if(!(window.JarvesCasa&&window.JarvesCasa.descobrir)){
   return '🏠 Descobrir os aparelhos sozinha eu só consigo dentro do meu app Android (jarves.apk v227), no mesmo Wi-Fi da casa, Senhor Chefe — pela página eu não enxergo tua rede.'+NL+'Passo único: baixa em https://jarves-ia.onrender.com/jarves.apk, instala e abre no Wi-Fi de casa e fala “conectar casa tudo”.'+NL+'Cadastrar na mão segue valendo aqui: “aparelho tv 192.168.0.10”.';
  }
  try{window.JarvesCasa.descobrir()}catch(e){return '🏠 Não consegui começar a procura, Senhor Chefe. Confere se o celular tá no Wi-Fi de casa e tenta de novo.'}
  let tentativas=0;
  const relogio=setInterval(function(){
   tentativas++;
   let bruto='';
   try{bruto=window.JarvesCasa.resultado()}catch(e){}
   if(bruto==='rodando'&&tentativas<30)return;
   clearInterval(relogio);
   if(bruto==='sem-wifi'||bruto==='erro'||bruto==='rodando'||!bruto){
    add('🏠 Não achei tua rede, Senhor Chefe — confere se o celular tá no Wi-Fi de casa (não nos dados móveis) e fala “conectar casa tudo” de novo.','ia');
    return;
   }
   let achados=[];
   try{achados=JSON.parse(bruto)}catch(e){}
   if(!achados.length){
    add('🏠 Procurei no teu Wi-Fi e não achei aparelho respondendo, Senhor Chefe. TV/câmera desligada ou em outra rede não aparece. Cadastrar na mão: “aparelho tv 192.168.0.10”.','ia');
    return;
   }
   const geral=!!aprovacaoGeral();
   const a=ler();const novos=[];const jaTinha=[];
   achados.forEach(function(x){
    const portas=x.portas||[];
    const endereco=x.ip+(portas.indexOf(80)<0&&portas.indexOf(8080)>=0?':8080':'');
    const ja=a.find(function(y){return y.endereco.split(':')[0]===x.ip});
    if(ja){
     ja.online=true;ja.vistoEm=Date.now();
     if(geral&&!ja.bloqueadoManual){ja.permitido=true;ja.aprovadoGeral=true}
     jaTinha.push(x.ip);return;
    }
    const palpite=x.roteador?'roteador':(portas.indexOf(554)>=0?'camera':(portas.indexOf(8008)>=0?'tv':(portas.indexOf(7000)>=0?'tv':'aparelho')));
    const nome=palpite+'-'+x.ip.split('.')[3];
    a.push({nome:nome,endereco:endereco,permitido:geral,aprovadoGeral:geral,online:true,vistoEm:Date.now(),at:Date.now()});
    novos.push((geral?'✅ aprovado ':'🔒 bloqueado ')+nome+' · '+endereco+(portas.length?' (portas '+portas.join(', ')+')':''));
   });
   salvar(a);
   const linhas=['🏠 Achei '+achados.length+' aparelho(s) no teu Wi-Fi, Senhor Chefe:'];
   novos.forEach(function(l){linhas.push(l)});
   if(jaTinha.length)linhas.push('Já estavam cadastrados: '+jaTinha.join(', ')+(geral?' — mantive/aprovei pela tua aprovação geral, menos bloqueio manual.':''));
   linhas.push(geral
    ?'Registrei os achados ✅ aprovados pela tua aprovação geral. Ver tudo: “administrar casa”. Câmera Mibo ainda precisa estar cadastrada no app oficial com QR/senha; depois “abrir google home” vincula a conta. Controle eu só conto como feito se o aparelho confirmar.'
    :'Cada um nasceu 🔒 bloqueado — aprovação geral revogada aqui. Liberar: “aprovo todos os aparelhos” ou “permitir nome”. Ver tudo: “administrar casa”.');
   const msg=linhas.join(NL);
   add(msg,'ia');
   if(typeof falar==='function')falar(geral
    ?'Achei '+achados.length+' aparelhos no teu Wi-Fi, Senhor Chefe, e registrei aprovados pela tua aprovação geral.'
    :'Achei '+achados.length+' aparelhos no teu Wi-Fi, Senhor Chefe. Cada um nasceu bloqueado; fala aprovo todos os aparelhos pra liberar.');
  },2000);
  return '🏠 Procurando aparelhos no teu Wi-Fi, Senhor Chefe... leva uns segundos. Te aviso aqui quando terminar'+(aprovacaoGeral()?' e já registro os achados ✅ aprovados.':' — cada achado nasce 🔒 bloqueado.');
 }
 const ajuda='🏠 Casa no Wi-Fi, Senhor Chefe: tua aprovação geral tá registrada — “conectar casa tudo” descobre e registra os aparelhos aprovados; bloqueio manual de um aparelho vence a aprovação geral.'+NL+'• Cadastrar: “aparelho tv 192.168.0.10” (o endereço tu vê no app do roteador ou nas configurações do aparelho).'+NL+'• Painel: “administrar casa” / “o que tá no wi-fi” mostra tudo conectado, câmeras e a próxima decisão — tu é o cabeça.'+NL+'• Conectar tudo: “conectar casa tudo” registra tua aprovação geral, mostra Mibo/Home, descobre no Wi-Fi pelo APK e registra os achados aprovados.'+NL+'• Câmeras: “minhas câmeras” · “camera 1 vinculada” · “guia reset camera”.'+NL+'• Mibo Smart: “conectar mibo” guia o cadastro oficial · “abrir mibo” abre o app · “cadastrar camera mibo” passo a passo.'+NL+'• Google Home: “vincular google home” guia a vinculação da conta Mibo · “abrir google home” abre o app.'+NL+'• Ver: “minha casa” lista tudo e quem tá permitido.'+NL+'• Permissão: “aprovo todos os aparelhos” registra a geral · “permitir tv” libera um · “bloquear tv” trava um (vence a geral) · “revogar aprovação geral” para de aprovar os próximos · “bloquear todos” trava tudo.'+NL+'• Abrir o painel dele: “abrir aparelho tv” (só se tiver permitido e tu tiver no mesmo Wi-Fi).'+NL+'• Apagar: “apaga aparelho tv”.'+NL+'• Ligar/desligar: “ligar tv” / “desligar tv” (só permitido, dentro do app Android v95, mesmo Wi-Fi — tento os comandos locais comuns de tomada/luz inteligente).'+NL+'• Descobrir sozinha: “descobrir aparelhos” dentro do app Android (v94), no mesmo Wi-Fi — eu varro a rede, cadastro quem responder e, com tua aprovação geral, já registro ✅ aprovado.'+NL+'Honesto: eu não guardo senha de aparelho nenhum; câmera Mibo pede QR/senha no app oficial e controle só conto como feito se o aparelho confirmar.';
 if(tn==='casa'||tn==='ajuda casa'||tn==='casa wifi'||tn==='aparelhos')return ajuda;

 // ===== v129: Mibo Smart (Intelbras) + Google Home =====
 // Pesquisa 2026-12-28: cadastro de camera Mibo e no app oficial, com
 // QR code da etiqueta (ou NS+chave), Wi-Fi 2.4 GHz e senha digitada la.
 // Nao ha API publica oficial pra Jarves cadastrar sozinha nem guardar
 // senha. Depois de cadastrada, a conta Mibo vincula no Google Home/
 // Alexa pelas telas oficiais. ONVIF/RTSP local: modelos compativeis,
 // depois do cadastro no app, com chave da camera (ela nao guarda).
 function abrirAppCasa(pacote,url,nome){
  try{
   if(window.JarvesCasa&&window.JarvesCasa.abrirApp){
    const r=window.JarvesCasa.abrirApp(pacote);
    if(r==='ok')return '📱 Abrindo o '+nome+' no teu celular, Senhor Chefe. Login e senha só lá dentro, nunca pra mim.';
    if(r==='nao-instalado')return '📱 O '+nome+' não tá instalado neste celular, Senhor Chefe. Abri a página oficial pra tu instalar: '+url;
   }
  }catch(e){}
  try{window.open(url,'_blank')}catch(e){}
  return '📱 Abrindo a página oficial do '+nome+', Senhor Chefe: '+url+NL+'Dentro do meu app Android eu abro o app instalado direto; login e senha só lá dentro, nunca pra mim.';
 }
 const guiaMibo='📷 Mibo Smart, Senhor Chefe — a verdade primeiro: eu NÃO consigo cadastrar a câmera sozinha. A Intelbras exige o app oficial, tua conta, o QR code da etiqueta da câmera e a senha do Wi-Fi digitada lá dentro. Senha nunca pra mim nem no chat.'+NL
  +'O que eu faço: abro o app pra ti, te guio um passo por vez, registro o estado de cada câmera e administro o painel da casa.'+NL
  +'Cadastro, um passo por vez:'+NL
  +'1) Fala “abrir mibo” — eu abro o Mibo Smart (se não tiver, abro a loja oficial pra instalar).'+NL
  +'2) Entra na tua conta Mibo Smart lá dentro (conta Mibo é separada da Izy).'+NL
  +'3) Celular no Wi-Fi de casa 2.4 GHz (câmera Mibo não aceita 5 GHz), perto do roteador.'+NL
  +'4) No Mibo: + no canto superior → Câmera → escolhe o modelo → lê o QR code da etiqueta da câmera (ou digita número de série + chave de acesso da etiqueta).'+NL
  +'5) Segue a tela: o celular conecta no Wi-Fi temporário da câmera, tu escolhe o Wi-Fi de casa e digita a senha só no Mibo.'+NL
  +'6) Se ela não entrar: reset nela (botão RESET 5–10s até apitar/piscar) e repete do passo 4. Fala “guia reset camera” se travar.'+NL
  +'7) Imagem apareceu no Mibo? Me fala “camera 1 vinculada no mibo” (troca o número) que eu registro aqui.'+NL
  +'8) Aí fala “descobrir aparelhos” no meu app Android, no mesmo Wi-Fi: eu acho ela na rede e, com tua aprovação geral, já registro ✅ aprovada (bloqueio manual vence).'+NL
  +'Manual oficial: https://app-mibo.intelbras.com.br/manual.html';
 const guiaHome='🏠 Vincular o Mibo no Google Home, Senhor Chefe — primeiro a câmera tem que estar cadastrada e aparecendo no Mibo Smart (“conectar mibo”). Depois:'+NL
  +'1) Fala “abrir google home” — eu abro o app Google Home.'+NL
  +'2) No Google Home: + Adicionar → Vincular apps ou serviços / Compatível com o Google.'+NL
  +'3) Procura “Mibo Smart” (ou Intelbras) na lista e toca nele.'+NL
  +'4) Entra com tua conta Mibo Smart na tela oficial que abrir — senha só lá, nunca pra mim.'+NL
  +'5) Escolhe a casa/cômodo e confirma. As câmeras/aparelhos compatíveis aparecem no Google Home.'+NL
  +'6) Me fala “mibo vinculado no home” que eu registro no painel da casa.'+NL
  +'Honesto: quem controla pelo Google Home é o Google, com a conta que tu vinculou. Eu abro os apps, guio, registro e administro o que tu permitir aqui — não guardo senha nem prometo controle que o app não confirmar.'+NL
  +'Ajuda oficial do Google: https://support.google.com/googlehome/answer/9159862?hl=pt-BR';
 if(tn==='mibo'||tn==='mibo smart'||tn==='conectar mibo'||tn==='conectar no mibo'||tn==='ligar mibo'||tn==='cadastrar camera mibo'||tn==='cadastrar camera no mibo'||tn==='adicionar camera mibo'||tn==='vincular camera mibo'||tn==='guia mibo')return guiaMibo;
 if(/^(abrir|abre|abrir o|abre o) mibo( smart)?$/.test(tn))return abrirAppCasa('br.com.intelbras.mibocam','https://play.google.com/store/apps/details?id=br.com.intelbras.mibocam&hl=en_US','Mibo Smart');
 if(tn==='google home'||tn==='vincular google home'||tn==='conectar google home'||tn==='ligar google home'||tn==='vincular mibo no home'||tn==='mibo no google home'||tn==='guia google home')return guiaHome;
 if(/^(abrir|abre|abrir o|abre o) (google )?home$/.test(tn))return abrirAppCasa('com.google.android.apps.chromecast.app','https://support.google.com/googlehome/answer/9159862?hl=pt-BR','Google Home');
// v139: fluxo unico da casa toda, com a aprovacao geral dele.
 if(tn==='aprovo todos'||tn==='aprovar todos'||tn==='aprovo todos os aparelhos'||tn==='aprovar todos os aparelhos'||tn==='permitir todos'||tn==='liberar todos'||tn==='autorizar todos'||tn==='aprovo a casa toda'){
  const reg=registrarAprovacaoGeral();
  return '✅ Aprovação geral registrada, Senhor Chefe.'+NL
   +'Aparelhos já cadastrados: '+reg.total+' · ✅ aprovados agora: '+reg.permitidos+(reg.bloqueados?' · 🔒 '+reg.bloqueados+' segue(m) em bloqueio manual teu':'')+'.'+NL
   +'Próximo: no APK, no Wi-Fi de casa, fala “conectar casa tudo” que eu descubro e registro os outros já aprovados.'+NL
   +'Segurança mantida: câmera Mibo pede QR/senha só no app oficial e controle só conto como feito se o aparelho confirmar.';
 }
 if(tn==='revogar aprovacao geral'||tn==='cancelar aprovacao geral'||tn==='tirar aprovacao geral'||tn==='revoga aprovacao geral'){
  try{localStorage.setItem('jarves-casa-aprovacao-geral',JSON.stringify({aprovado:false,at:Date.now()}))}catch(e){}
  return '🔒 Aprovação geral revogada neste aparelho, Senhor Chefe. Quem já estava aprovado continua como está; aparelho novo nasce bloqueado. Travar tudo agora: “bloquear todos”. Voltar: “aprovo todos os aparelhos”.';
 }
 if(tn==='bloquear todos'||tn==='travar todos'||tn==='bloquear todos os aparelhos'){
  const lista=ler();lista.forEach(function(x){x.permitido=false;x.bloqueadoManual=true;x.aprovadoGeral=false});salvar(lista);
  return '🔒 Bloqueei todos os '+lista.length+' aparelho(s) cadastrado(s), Senhor Chefe. Esse bloqueio manual vence a aprovação geral até tu liberar de novo.';
 }
 if(tn==='conectar casa tudo'||tn==='conectar toda a casa'||tn==='conectar a casa toda'||tn==='conectar todos os aparelhos'||tn==='conecta a casa toda'||tn==='ligar casa toda'||tn==='vincular casa toda'||tn==='conectar casa'||tn==='conectar a casa'){
  const reg=registrarAprovacaoGeral();
  const cams=lerCameras();
  const vinculadas=cams.filter(function(c){return c.estado==='vinculada'}).length;
  let mh='';try{mh=localStorage.getItem('jarves-mibo-home')||''}catch(e){}
  const linhas=['🏠 Conectando a casa toda, Senhor Chefe:',
   linhaAprovacaoGeral(),
   '📶 Já cadastrados: '+reg.total+' ('+reg.permitidos+' ✅ aprovado(s)'+(reg.bloqueados?' · '+reg.bloqueados+' 🔒 bloqueio manual':'')+')',
   '📷 Mibo Smart: '+estadoAppCasa('br.com.intelbras.mibocam')+' · câmeras vinculadas registradas: '+vinculadas+'/'+cams.length,
   '🏠 Google Home: '+estadoAppCasa('com.google.android.apps.chromecast.app')+' · conta Mibo no Home: '+(mh==='vinculado'?'✅ vinculada registrada':'ainda não registrada')];
  if(window.JarvesCasa&&window.JarvesCasa.descobrir){
   linhas.push(iniciarDescobertaCasa());
   linhas.push('Depois da procura: “abrir mibo” pra cadastrar câmera com QR/senha só no app oficial; imagem no Mibo, aí “abrir google home” pra vincular a conta. Eu registro cada etapa em “administrar casa”.');
  }else{
   linhas.push('👉 Passo único no celular em casa: baixa em https://jarves-ia.onrender.com/jarves.apk, instala/abre no Wi-Fi da casa e fala “conectar casa tudo”. Aí eu descubro os aparelhos e registro todos ✅ aprovados.');
   linhas.push('Enquanto isso: “abrir mibo” abre o app oficial pra cadastrar câmera (QR + Wi-Fi 2.4 GHz, senha só lá); depois “abrir google home” vincula a conta Mibo.');
  }
  linhas.push('Controle: só digo que ligou/desligou se o aparelho confirmar a resposta.');
  return linhas.join(NL);
 }
 if(tn==='apps da casa'||tn==='aplicativos da casa'||tn==='casa conectada'){
  return '🏠 Apps da casa, Senhor Chefe:'+NL
   +'📷 Mibo Smart (Intelbras): câmeras e aparelhos Intelbras. “conectar mibo” guia · “abrir mibo” abre o app.'+NL
   +'🏠 Google Home: junta os apps compatíveis numa casa só. “vincular google home” guia · “abrir google home” abre o app.'+NL
   +'Ordem certa: 1) cadastrar câmera no Mibo (QR + Wi-Fi 2.4 GHz, senha só no app) → 2) vincular conta Mibo no Google Home → 3) “conectar casa tudo” aqui: com tua aprovação geral, descubro e registro os achados ✅ aprovados.'+NL
   +'Eu não guardo senha de conta, Wi-Fi nem câmera, e não cadastro sozinha o que exige QR/reset/senha — eu abro, guio e registro.';
 }
 let mm=/^camera\\s+(.+?)\\s+(?:vinculada|vinculado|cadastrada|cadastrado)\\s+(?:no|na)\\s+(mibo|google home|home)$/.exec(tn);
 if(mm){
  const alvoCam=mm[1].trim();const onde=mm[2]==='mibo'?'Mibo Smart':'Google Home';
  const cams=lerCameras();
  let i=cams.findIndex(function(c){return norm(c.nome)===('camera '+alvoCam)||norm(c.nome)===alvoCam});
  if(i<0){cams.push({nome:'camera '+alvoCam,estado:'vinculada'});i=cams.length-1}
  cams[i].estado='vinculada';cams[i].app=onde;salvarCameras(cams);
  return '📷 Registrado, Senhor Chefe: '+cams[i].nome+' ✅ vinculada no '+onde+'.'+NL+linhasCameras().join(NL)+NL+(onde==='Mibo Smart'?'Próximo: “vincular google home” pra juntar no Home, ou “conectar casa tudo” no meu app Android pra eu achar ela no Wi-Fi e registrar ✅ aprovada pela tua aprovação geral.':'Casa juntando, Senhor Chefe. “administrar casa” mostra o painel inteiro.');
 }
 if(tn==='mibo vinculado no home'||tn==='mibo vinculado no google home'){
  try{localStorage.setItem('jarves-mibo-home','vinculado')}catch(e){}
  return '🏠 Registrado, Senhor Chefe: conta Mibo Smart ✅ vinculada no Google Home.'+NL+'“administrar casa” mostra o painel. Controle pelo Home é do Google com tua conta; aqui tua aprovação geral vale pros aparelhos da casa, menos bloqueio manual.';
 }

 // ===== v105: painel de administracao da casa + 3 cameras =====
 // Ele e o cabeca: ela mostra tudo que ta no Wi-Fi e ele aprova um por um.
 // Seguranca/190 so depois da casa toda vinculada, sem pressa (ordem dele).
 function lerCameras(){try{const a=JSON.parse(localStorage.getItem('jarves-cameras')||'[]');if(Array.isArray(a)&&a.length)return a}catch(e){}return[{nome:'camera 1',estado:'a conferir'},{nome:'camera 2',estado:'a conferir'},{nome:'camera 3',estado:'a conferir'}]}
 function salvarCameras(a){try{localStorage.setItem('jarves-cameras',JSON.stringify(a.slice(0,20)))}catch(e){}}
 function iconeCamera(e){return e==='vinculada'?'✅':(e==='ligada'?'🟢':(e==='precisa reset'?'🔄':(e==='desligada'?'⚫':'❔')))}
 function linhasCameras(){return lerCameras().map(function(c,i){return (i+1)+'. 📷 '+c.nome+' — '+iconeCamera(c.estado)+' '+c.estado+(c.app?' ('+c.app+')':'')})}
 const guiaReset='📷 Resetar e vincular câmera desligada, Senhor Chefe — um passo por vez, no app oficial dela:'+NL
  +'1) Liga a câmera na tomada e espera a luzinha dela acender/piscar.'+NL
  +'2) Abre o app oficial da câmera no teu celular (o da marca dela) e entra na tua conta — senha só lá dentro, nunca pra mim.'+NL
  +'3) No app: + Adicionar aparelho → Câmera → lê o QR code da câmera (ou escolhe pelo Wi-Fi).'+NL
  +'4) Se ela não aparecer: segura o botãozinho RESET dela por uns 5 a 10 segundos (geralmente atrás ou embaixo, às vezes com um clipe) até apitar/piscar diferente — isso apaga o vínculo velho.'+NL
  +'5) Escolhe o Wi-Fi de casa (quase toda câmera só aceita rede 2.4 GHz; se o roteador tiver duas redes, usa a sem “5G” no nome) e digita a senha do Wi-Fi só no app oficial.'+NL
  +'6) Quando a imagem aparecer no app, me fala “camera 1 vinculada” (troca o número) que eu anoto aqui.'+NL
  +'7) Aí, dentro do meu app Android no mesmo Wi-Fi, fala “descobrir aparelhos” que eu acho ela na rede e, com tua aprovação geral, já registro ✅ aprovada (bloqueio manual vence).'+NL
  +'Honesto: eu não acesso imagem de câmera sem tua permissão e não invado nada — quem vincula é tu, no app oficial; eu administro e te mostro o estado.';
 if(/^(guia|como|ajuda).*(reset|vincular|camera)|^reset(ar)? (a )?camera|^vincular (a )?camera/.test(tn))return guiaReset;
 if(tn==='minhas cameras'||tn==='cameras'||tn==='cameras da casa'||tn==='minhas cameras da casa'){
  return ['📷 Tuas câmeras, Senhor Chefe ('+lerCameras().length+'):',...linhasCameras(),
   'Atualizar estado: “camera 1 ligada” · “camera 2 desligada” · “camera 3 precisa reset” · “camera 1 vinculada”.',
   'Câmera desligada/sem vínculo? Fala “guia reset camera” que eu te passo um passo por vez.',
   'Eu só mostro o estado que tu me diz e o que aparece no Wi-Fi com tua permissão — imagem eu não acesso sem tu autorizar.'].join(NL);
 }
 let mc=/^camera\\s+(.+?)\\s+(?:ta\\s+|esta\\s+)?(ligada|desligada|vinculada|precisa reset|precisa de reset|a conferir)$/.exec(tn);
 if(mc){
  const alvoCam=mc[1].trim();const estado=mc[2]==='precisa de reset'?'precisa reset':mc[2];
  const cams=lerCameras();
  let i=cams.findIndex(function(c){return norm(c.nome)===('camera '+alvoCam)||norm(c.nome)===alvoCam});
  if(i<0){cams.push({nome:'camera '+alvoCam,estado:estado});i=cams.length-1}else{cams[i].estado=estado}
  salvarCameras(cams);
  return '📷 Anotado, Senhor Chefe: '+cams[i].nome+' — '+iconeCamera(estado)+' '+estado+'.'+NL+linhasCameras().join(NL)+NL+(estado==='precisa reset'?'Fala “guia reset camera” que eu te guio um passo por vez.':(estado==='vinculada'?'Agora, no meu app Android no mesmo Wi-Fi, fala “descobrir aparelhos” que eu procuro ela na rede.':'Fala “administrar casa” pra ver o painel inteiro.'));
 }
 if(tn==='administrar casa'||tn==='painel da casa'||tn==='relatorio da casa'||tn==='o que ta no wi-fi'||tn==='o que ta no wifi'||tn==='o que tem no wi-fi'||tn==='o que tem no wifi'||tn==='administra a casa'||tn==='como ta a casa'||tn==='estado da casa'||tn==='estado casa'){
  const a=ler();const cams=lerCameras();
  const permitidos=a.filter(function(x){return x.permitido});
  const bloqueados=a.filter(function(x){return !x.permitido});
  const online=a.filter(function(x){return x.online});
  const vinculadas=cams.filter(function(c){return c.estado==='vinculada'}).length;
  const linhas=['🏠 Painel da casa, Senhor Chefe — tu é o cabeça, eu mostro tudo e só mexo com tua ordem:',linhaAprovacaoGeral(),
   '📶 Aparelhos no Wi-Fi cadastrados: '+a.length+' ('+permitidos.length+' ✅ permitido(s) · '+bloqueados.length+' 🔒 bloqueado(s)'+(online.length?' · '+online.length+' visto(s) online na última procura':'')+')'];
  if(a.length)a.forEach(function(x,i){linhas.push((i+1)+'. '+(x.permitido?'✅ permitido':'🔒 bloqueado')+(x.online?' · 🟢 online':'')+' — '+x.nome+' · '+x.endereco)});
  else linhas.push('Nenhum aparelho achado ainda. No meu app Android, no Wi-Fi de casa, fala “conectar casa tudo” que eu varro a rede e registro os achados '+(aprovacaoGeral()?'✅ aprovados pela tua aprovação geral.':'🔒 bloqueados, porque a aprovação geral tá revogada aqui.'));
  linhas.push('📷 Câmeras ('+vinculadas+'/'+cams.length+' vinculada(s)):');
  linhasCameras().forEach(function(l){linhas.push(l)});
  const proxCam=cams.find(function(c){return c.estado!=='vinculada'});
  if(bloqueados.length)linhas.push(aprovacaoGeral()?'👉 '+bloqueados.length+' aparelho(s) em bloqueio manual teu — esse bloqueio vence a aprovação geral. Liberar um: “permitir '+bloqueados[0].nome+'”.':'👉 Tua decisão: liberar tudo com “aprovo todos os aparelhos” ou um só com “permitir '+bloqueados[0].nome+'”.');
  else if(proxCam)linhas.push('👉 Próximo passo: vincular a '+proxCam.nome+' ('+proxCam.estado+'). Fala “guia reset camera” que eu te guio um passo por vez, sem pressa.');
  else linhas.push('✅ Casa vinculada, Senhor Chefe. Aí sim a gente liga o modo segurança/palavra-chave com calma, como tu mandou.');
  let mh='';try{mh=localStorage.getItem('jarves-mibo-home')||''}catch(e){}
  linhas.push('📱 Apps da casa: Mibo Smart '+estadoAppCasa('br.com.intelbras.mibocam')+(vinculadas?' · ✅ '+vinculadas+' câmera(s) vinculada(s)':' · “abrir mibo” cadastra com QR/senha oficial')+' · Google Home '+estadoAppCasa('com.google.android.apps.chromecast.app')+(mh==='vinculado'?' · ✅ Mibo vinculado':' · “abrir google home” vincula a conta')+'.');
  linhas.push('🛡️ Segurança/190: só depois da casa toda vinculada, sem pressa — ordem tua.');
  return linhas.join(NL);
 }

 if(/^(descobrir|procurar|buscar|achar|varrer)\\s+(os\\s+)?aparelhos/.test(tn)||tn==='descobrir casa'||tn==='descobrir wifi'||tn==='descobrir wi-fi'||tn==='descobrir aparelhos da casa')return iniciarDescobertaCasa();
 if(tn==='minha casa'||tn==='meus aparelhos'||tn==='aparelhos da casa'||tn==='lista de aparelhos'){
  const a=ler();
  if(!a.length)return '🏠 Nenhum aparelho cadastrado ainda, Senhor Chefe.'+NL+ajuda;
  const linhas=['🏠 Tua casa, Senhor Chefe ('+a.length+' aparelho(s)):'];
  a.forEach(function(x,i){linhas.push((i+1)+'. '+(x.permitido?'✅ permitido':'🔒 bloqueado')+' — '+x.nome+' · '+x.endereco)});
  linhas.push('Liberar um: “permitir nome” · abrir o painel: “abrir aparelho nome” (mesmo Wi-Fi).');
  return linhas.join(NL);
 }
 let m=/^(?:aparelho|novo aparelho|cadastra aparelho|cadastrar aparelho|adiciona aparelho)\\s+(.+?)\\s+((?:\\d{1,3}\\.){3}\\d{1,3}(?::\\d{2,5})?|[a-z0-9][a-z0-9.-]*\\.(?:local|lan|home))$/i.exec(v.trim());
 if(m){
  const nome=m[1].trim();const endereco=m[2].trim().toLowerCase();
  const partes=endereco.split(':')[0].split('.');
  if(partes.length===4&&partes.some(function(x){return Number(x)>255}))return '🏠 Endereço estranho, Senhor Chefe. Fala assim: “aparelho tv 192.168.0.10”.';
  const a=ler();const i=a.findIndex(function(x){return norm(x.nome)===norm(nome)});
  if(i>=0){a[i].endereco=endereco;if(aprovacaoGeral()&&!a[i].bloqueadoManual){a[i].permitido=true;a[i].aprovadoGeral=true}salvar(a);return '🏠 Aparelho atualizado, Senhor Chefe: '+nome+' · '+endereco+' ('+(a[i].permitido?'✅ aprovado':'🔒 bloqueado')+'). Fala “administrar casa” pra ver tudo.'}
  const geralManual=!!aprovacaoGeral();a.push({nome:nome,endereco:endereco,permitido:geralManual,aprovadoGeral:geralManual,at:Date.now()});salvar(a);
  return '🏠 Aparelho cadastrado, Senhor Chefe: '+nome+' · '+endereco+'. '+(geralManual?'Já entrou ✅ aprovado pela tua aprovação geral.':'Ele nasce 🔒 bloqueado — quando quiser que eu mexa nele, fala “permitir '+nome+'”.')+' Agora são '+a.length+' aparelho(s) na tua casa.';
 }
 m=/^(permitir|liberar|autorizar|bloquear|travar|desautorizar)\\s+(?:aparelho\\s+)?(.+)$/.exec(tn);
 if(m){
  const liberar=/^(permitir|liberar|autorizar)$/.test(m[1]);
  const alvo=m[2].trim();const a=ler();
  const _x=achar(a,alvo);const i=_x?a.indexOf(_x):-1;
  if(i<0)return '🏠 Não achei aparelho “'+alvo+'”, Senhor Chefe. Fala “minha casa” pra ver os cadastrados.';
  a[i].permitido=liberar;a[i].bloqueadoManual=!liberar;if(liberar)a[i].aprovadoGeral=false;salvar(a);
  return liberar?'✅ Permitido, Senhor Chefe: agora eu posso mexer em '+a[i].nome+' ('+a[i].endereco+'). Pra abrir o painel dele no mesmo Wi-Fi: “abrir aparelho '+a[i].nome+'”. Travar de novo: “bloquear '+a[i].nome+'”.':'🔒 Bloqueado manual, Senhor Chefe: não mexo mais em '+a[i].nome+' — esse bloqueio vence a aprovação geral até tu falar “permitir '+a[i].nome+'”.';
 }

 m=/^(ligar|liga|acender|acende|desligar|desliga)\\s+(?:o\\s+|a\\s+)?(?:aparelho\\s+)?(.+)$/.exec(tn);
 if(m&&!/^(alarme|escuta|voz|holograma|foco|para\\s|pro\\s)/.test(m[2])){
  const ligar=/^(ligar|liga|acender|acende)$/.test(m[1]);
  const alvo=m[2].trim();const a=ler();
  const x=achar(a,alvo);
  if(!x)return '🏠 Não achei aparelho “'+alvo+'”, Senhor Chefe. Cadastra (“aparelho '+alvo+' 192.168.0.10”) ou, no app, fala “descobrir aparelhos”. Fala “minha casa” pra ver os teus.';
  if(!x.permitido)return '🔒 '+x.nome+' tá bloqueado, Senhor Chefe — esse bloqueio manual vence a aprovação geral. Fala “permitir '+x.nome+'” que eu libero, aí manda “'+(ligar?'ligar ':'desligar ')+x.nome+'” de novo.';
  if(!(window.JarvesCasa&&window.JarvesCasa.comandar)){
   return '💡 '+(ligar?'Ligar':'Desligar')+' '+x.nome+' ('+x.endereco+') eu só consigo dentro do meu app Android novo (jarves.apk v227), no mesmo Wi-Fi da casa, Senhor Chefe — pela página eu não alcanço teu aparelho.'+NL+'Passo único: baixa em https://jarves-ia.onrender.com/jarves.apk, instala e abre no Wi-Fi de casa e fala “'+(ligar?'ligar ':'desligar ')+x.nome+'”. Ele já tá ✅ permitido.';
  }
  try{window.JarvesCasa.comandar(x.endereco,ligar?'ligar':'desligar')}catch(e){return '💡 Não consegui mandar o comando pra '+x.nome+', Senhor Chefe. Confere se o celular tá no Wi-Fi de casa e tenta de novo.'}
  let tent=0;
  const rel=setInterval(function(){
   tent++;let bruto='';
   try{bruto=window.JarvesCasa.resultadoComando()}catch(e){}
   if(bruto==='rodando'&&tent<20)return;
   clearInterval(rel);
   let msg;
   if(bruto&&bruto.indexOf('ok:')===0)msg='💡 '+(ligar?'Liguei':'Desliguei')+' '+x.nome+', Senhor Chefe ✅ Ele respondeu pelo comando local ('+bruto.slice(3)+'). Se não mudou nada aí, esse aparelho usa outro tipo de comando — me fala a marca/modelo que eu adapto.';
   else msg='💡 Mandei os comandos locais comuns pra '+x.nome+' ('+x.endereco+') e ele não confirmou, Senhor Chefe. Pode ser: celular fora do Wi-Fi de casa, aparelho desligado da tomada, ou ele só aceita comando pelo app/marca dele (sem senha eu não entro). Testa “abrir aparelho '+x.nome+'” pra ver se ele responde, e me fala a marca/modelo que eu adapto o comando.';
   add(msg,'ia');if(typeof falar==='function')falar(msg);
  },1000);
  return '💡 Mandando '+(ligar?'ligar':'desligar')+' pra '+x.nome+' ('+x.endereco+') pelo Wi-Fi, Senhor Chefe... te aviso aqui se ele confirmar.';
 }
 m=/^(?:abrir|abre)\\s+aparelho\\s+(.+)$/.exec(tn);
 if(m){
  const alvo=m[1].trim();const a=ler();
  const x=achar(a,alvo);
  if(!x)return '🏠 Não achei aparelho “'+alvo+'”, Senhor Chefe. Cadastra assim: “aparelho '+alvo+' 192.168.0.10”.';
  if(!x.permitido)return '🔒 '+x.nome+' tá bloqueado, Senhor Chefe — eu só mexo com tua permissão. Fala “permitir '+x.nome+'” que eu libero.';
  window.open('http://'+x.endereco,'_blank');
  return '🏠 Abrindo o painel de '+x.nome+' ('+x.endereco+'), Senhor Chefe. Se não abrir, confere se o celular tá no mesmo Wi-Fi da casa. Se ele pedir senha, digita tu mesmo na tela dele — senha não passa por mim.';
 }
 m=/^(?:apaga|apagar|remove|remover|esquece)\\s+aparelho\\s+(.+)$/.exec(tn);
 if(m){
  const alvo=m[1].trim();const a=ler();
  const _x=achar(a,alvo);const i=_x?a.indexOf(_x):-1;
  if(i<0)return '🏠 Não achei aparelho “'+alvo+'”, Senhor Chefe. Fala “minha casa” pra ver os cadastrados.';
  const x=a.splice(i,1)[0];salvar(a);
  return '🏠 Apaguei o aparelho '+x.nome+', Senhor Chefe. Sobraram '+a.length+' na tua casa.';
 }
 if(/^(aparelho|cadastra aparelho|cadastrar aparelho)\\b/.test(tn))return ajuda;
 return null;
}
function comandoIdeias(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim()};
 const tn=norm(t);
 function ler(){try{const a=JSON.parse(localStorage.getItem('jarves-ideias')||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
 function salvar(a){try{localStorage.setItem('jarves-ideias',JSON.stringify(a.slice(-300)))}catch(e){}}
 const ajuda='💡 Ideias, Senhor Chefe (offline): fala “ideia: vender bolo no pote” que eu guardo na hora, sem perder. “minhas ideias” lista tudo (abertas e feitas). Fez uma? “ideia feita 1”. Não presta mais? “apaga ideia 1”. Entra no meu dia, status, busca e backup.';
 if(tn==='ideia'||tn==='ideias'||tn==='ajuda ideias')return ajuda;
 if(tn==='minhas ideias'||tn==='lista de ideias'||tn==='quantas ideias'||tn==='ideias guardadas'){
  const a=ler();
  if(!a.length)return '💡 Nenhuma ideia guardada ainda, Senhor Chefe.'+NL+ajuda;
  const abertas=a.filter(function(x){return !x.feita}).length;
  const linhas=['💡 Tuas ideias, Senhor Chefe ('+abertas+' aberta(s), '+(a.length-abertas)+' feita(s)):'];
  a.forEach(function(x,i){linhas.push((i+1)+'. '+(x.feita?'✅':'💡')+' '+x.texto+' ('+new Date(x.at).toLocaleDateString('pt-BR')+')')});
  linhas.push('Fez alguma? Fala “ideia feita” + o número. Nova? “ideia: ...”');
  return linhas.join(NL);
 }
 let m=/^(?:ideia feita|feita ideia|fiz a ideia|conclui ideia|concluir ideia)\\s*(\\d+)$/.exec(tn);
 if(m){
  const a=ler();const i=parseInt(m[1],10)-1;
  if(i<0||i>=a.length)return '💡 Não achei a ideia '+m[1]+', Senhor Chefe. Fala “minhas ideias” pra ver os números.';
  a[i].feita=true;salvar(a);
  const abertas=a.filter(function(x){return !x.feita}).length;
  return '✅ Ideia feita, Senhor Chefe: '+a[i].texto+'. Restam '+abertas+' ideia(s) aberta(s). Fala “minhas ideias” pra escolher a próxima.';
 }
 m=/^(?:apaga ideia|apagar ideia|remove ideia|remover ideia|esquece ideia)\\s*(\\d+)$/.exec(tn);
 if(m){
  const a=ler();const i=parseInt(m[1],10)-1;
  if(i<0||i>=a.length)return '💡 Não achei a ideia '+m[1]+', Senhor Chefe. Fala “minhas ideias” pra ver os números.';
  const x=a.splice(i,1)[0];salvar(a);
  return '💡 Apaguei a ideia, Senhor Chefe: '+x.texto+'. Sobraram '+a.length+' guardada(s).';
 }
 m=/^(?:ideia|nova ideia|anota ideia|guarda ideia|ideia nova)\\s*:\\s*(.+)$/.exec(tn)||/^(?:nova ideia|anota ideia|guarda ideia|ideia nova)\\s+(.+)$/.exec(tn);
 if(m){
  const texto=v.replace(/^(nova ideia|anota ideia|guarda ideia|ideia nova|ideia)\\s*:?\\s*/i,'').trim();
  if(texto.length<3)return ajuda;
  const a=ler();a.push({texto:texto,feita:false,at:Date.now()});salvar(a);
  const abertas=a.filter(function(x){return !x.feita}).length;
  return '💡 Ideia guardada, Senhor Chefe (nº '+a.length+'): '+texto+NL+'Agora são '+abertas+' ideia(s) aberta(s). Fala “minhas ideias” quando quiser pegar uma pra fazer.';
 }
 return null;
}
function comandoAniversarios(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim()};
 const tn=norm(t);
 function ler(){try{const a=JSON.parse(localStorage.getItem('jarves-aniversarios')||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
 function salvar(a){try{localStorage.setItem('jarves-aniversarios',JSON.stringify(a.slice(-300)))}catch(e){}}
 function proxima(x){const agora=new Date();const hj=new Date(agora.getFullYear(),agora.getMonth(),agora.getDate());let d=new Date(agora.getFullYear(),x.mes-1,x.dia);if(d<hj)d=new Date(agora.getFullYear()+1,x.mes-1,x.dia);return {data:d,dias:Math.round((d-hj)/864e5)}}
 function quandoTxt(x){const pr=proxima(x);const base=String(x.dia).padStart(2,'0')+'/'+String(x.mes).padStart(2,'0')+(x.ano?'/'+x.ano:'');const idade=x.ano?' (faz '+(pr.data.getFullYear()-x.ano)+' anos)':'';if(pr.dias===0)return base+' — 🎂 É HOJE'+idade+'!';if(pr.dias===1)return base+' — amanhã'+idade;return base+' — em '+pr.dias+' dia(s), '+pr.data.toLocaleDateString('pt-BR')+idade}
 const ajuda='🎂 Aniversários, Senhor Chefe (offline): fala “aniversário da mãe 10/05” que eu guardo e nunca esqueço. Com ano também vale: “aniversário do João 03/09/1990” (eu digo quantos anos ele faz). “meus aniversários” lista por quem faz primeiro · “próximo aniversário” mostra o mais perto · “quantos dias pro aniversário da mãe” conta os dias · “apaga aniversário mãe” remove. Aviso no “meu dia” quando for hoje ou faltar até 7 dias.';
 if(tn==='aniversario'||tn==='aniversarios'||tn==='ajuda aniversario'||tn==='niver')return ajuda;
 if(tn==='meus aniversarios'||tn==='lista de aniversarios'||tn==='aniversarios guardados'||tn==='proximo aniversario'||tn==='proximos aniversarios'||tn==='aniversarios proximos'||tn==='quem faz aniversario'){
  const a=ler().slice().sort(function(x,y){return proxima(x).dias-proxima(y).dias});
  if(!a.length)return '🎂 Nenhum aniversário guardado ainda, Senhor Chefe.'+NL+ajuda;
  if(tn.indexOf('proximo')===0||tn.indexOf('proximos')===0)return '🎂 Próximo aniversário, Senhor Chefe: '+a[0].nome+' — '+quandoTxt(a[0])+'. Fala “meus aniversários” pra ver todos.';
  const linhas=['🎂 Teus aniversários guardados, Senhor Chefe ('+a.length+'), por quem faz primeiro:'];
  a.forEach(function(x,i){linhas.push((i+1)+'. '+x.nome+' — '+quandoTxt(x))});
  linhas.push('Novo? Fala “aniversário nome dia/mês”. Apagar? “apaga aniversário nome”.');
  return linhas.join(NL);
 }
 let m=/^(?:apaga|apagar|remove|remover|esquece) aniversario (?:d[aeo] )?(.+)$/.exec(tn);
 if(m){
  const alvo=m[1].trim();const a=ler();const i=a.findIndex(function(x){return norm(x.nome).indexOf(alvo)>=0});
  if(i<0)return '🎂 Não achei aniversário de “'+alvo+'”, Senhor Chefe. Fala “meus aniversários” pra ver quem tá guardado.';
  const x=a.splice(i,1)[0];salvar(a);
  return '🎂 Apaguei o aniversário de '+x.nome+', Senhor Chefe. Sobraram '+a.length+' guardado(s).';
 }
 m=/quantos dias (?:faltam )?(?:pro|para o|pra o|para) aniversario (?:d[aeo] )?(.+)$/.exec(tn);
 if(m){
  const alvo=m[1].trim();const a=ler();const x=a.find(function(y){return norm(y.nome).indexOf(alvo)>=0});
  if(!x)return '🎂 Não tenho o aniversário de “'+alvo+'” guardado, Senhor Chefe. Guarda assim: “aniversário '+alvo+' dia/mês”.';
  return '🎂 Aniversário de '+x.nome+', Senhor Chefe: '+quandoTxt(x)+'.';
 }
 m=/^(?:guarda |anota |novo )?anivers[aá]rio\\s+(?:d[aeo]\\s+)?(.+?)\\s+(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?$/i.exec(v.trim());
 if(m){
  const nome=m[1].trim();const dia=parseInt(m[2],10);const mes=parseInt(m[3],10);
  let ano=m[4]?parseInt(m[4],10):0;if(ano&&ano<100)ano+=ano>30?1900:2000;
  const maxDia=[31,29,31,30,31,30,31,31,30,31,30,31][mes-1];
  if(!nome||mes<1||mes>12||dia<1||dia>maxDia)return '🎂 Data estranha, Senhor Chefe. Fala assim: “aniversário da mãe 10/05” (dia/mês).';
  if(ano&&(ano<1900||ano>new Date().getFullYear()))return '🎂 Ano estranho, Senhor Chefe. Fala assim: “aniversário do João 03/09/1990”.';
  const a=ler();const i=a.findIndex(function(x){return norm(x.nome)===norm(nome)});
  const item={nome:nome,dia:dia,mes:mes,ano:ano,at:Date.now()};
  if(i>=0)a[i]=item;else a.push(item);
  salvar(a);
  return '🎂 Aniversário guardado, Senhor Chefe: '+nome+' — '+quandoTxt(item)+'.'+NL+(i>=0?'Atualizei a data que já estava guardada. ':'')+'Agora são '+a.length+' aniversário(s). Eu aviso no “meu dia” quando chegar perto.';
 }
 if(/^(?:guarda |anota |novo )?anivers[aá]rio\\b/i.test(v.trim()))return ajuda;
 return null;
}
function comandoCofrinho(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim()};
 const tn=norm(t);
 function ler(){try{const a=JSON.parse(localStorage.getItem('jarves-cofrinho')||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
 function salvar(a){try{localStorage.setItem('jarves-cofrinho',JSON.stringify(a.slice(-500)))}catch(e){}}
 function meta(){try{return Number(localStorage.getItem('jarves-cofrinho-meta')||0)||0}catch(e){return 0}}
 function brl(x){return 'R$ '+Number(x||0).toFixed(2).replace('.',',')}
 function saldo(a){return a.reduce(function(s2,x){return s2+(x.tipo==='tirou'?-x.valor:x.valor)},0)}
 function resumo(a){
  const total=saldo(a);const m=meta();
  if(!m)return '🐷 Cofrinho: '+brl(total)+' guardado(s) em '+a.length+' movimento(s). Sem meta ainda — fala “cofrinho meta 500” que eu acompanho quanto falta.';
  const pct=Math.min(100,Math.round(total/m*100));
  const barra='▓'.repeat(Math.round(pct/10))+'░'.repeat(10-Math.round(pct/10));
  return '🐷 Cofrinho: '+brl(total)+' de '+brl(m)+' '+barra+' '+pct+'%'+(total>=m?NL+'🏆 META BATIDA, Senhor Chefe! Juntou o que queria. Nova meta? “cofrinho meta 1000”.':NL+'Faltam '+brl(m-total)+' pra meta. Guardou mais? “guardei 20 no cofrinho”.');
 }
 const ajuda='🐷 Cofrinho, Senhor Chefe (offline): “cofrinho meta 500” define quanto tu quer juntar · “guardei 50 no cofrinho” anota o que guardou · “tirei 20 do cofrinho” anota retirada · “meu cofrinho” mostra saldo, barra de progresso e quanto falta · “apaga último cofrinho” corrige. Entra no meu dia, status, busca e backup.';
 if(tn==='cofrinho'||tn==='ajuda cofrinho')return ajuda;
 if(tn==='meu cofrinho'||tn==='cofrinho saldo'||tn==='quanto tenho no cofrinho'||tn==='quanto juntei'){
  const a=ler();
  if(!a.length&&!meta())return '🐷 Cofrinho vazio ainda, Senhor Chefe.'+NL+ajuda;
  const linhas=[resumo(a)];
  if(a.length){linhas.push('Últimos movimentos:');a.slice(-5).forEach(function(x){linhas.push('• '+(x.tipo==='tirou'?'tirou ':'guardou ')+brl(x.valor)+' em '+new Date(x.at).toLocaleDateString('pt-BR')+(x.desc?' — '+x.desc:''))})}
  return linhas.join(NL);
 }
 let m=/^(?:cofrinho meta|meta do cofrinho|meta cofrinho)\\s*(?:de\\s*)?r?\\$?\\s*(\\d+(?:[.,]\\d+)?)$/.exec(tn);
 if(m){
  const val=parseFloat(m[1].replace(',','.'));
  try{localStorage.setItem('jarves-cofrinho-meta',String(val))}catch(e){}
  return '🐷 Meta do cofrinho definida, Senhor Chefe: '+brl(val)+'.'+NL+resumo(ler());
 }
 if(tn==='apaga ultimo cofrinho'||tn==='apagar ultimo cofrinho'||tn==='desfaz ultimo cofrinho'){
  const a=ler();if(!a.length)return '🐷 Nenhum movimento no cofrinho pra apagar, Senhor Chefe.';
  const x=a.pop();salvar(a);
  return '🐷 Apaguei o último movimento, Senhor Chefe: '+(x.tipo==='tirou'?'tirou ':'guardou ')+brl(x.valor)+'.'+NL+resumo(a);
 }
 m=/^(?:guardei|guardar|depositei|coloquei|poupei)\\s+(?:r\\$\\s*)?(\\d+(?:[.,]\\d+)?)\\s*(?:reais\\s*)?(?:no cofrinho|pro cofrinho|para o cofrinho|na poupanca|de poupanca)?\\s*(.*)$/.exec(tn);
 if(m&&(/cofrinho|poupanca/.test(tn)||tn.indexOf('guardei')===0)){
  const val=parseFloat(m[1].replace(',','.'));const desc=(m[2]||'').trim();
  const a=ler();a.push({tipo:'guardou',valor:val,desc:desc,at:Date.now()});salvar(a);
  return '🐷 Guardado no cofrinho, Senhor Chefe: +'+brl(val)+(desc?' ('+desc+')':'')+'.'+NL+resumo(a);
 }
 m=/^(?:tirei|tirar|saquei|peguei)\\s+(?:r\\$\\s*)?(\\d+(?:[.,]\\d+)?)\\s*(?:reais\\s*)?(?:do cofrinho|no cofrinho|da poupanca)\\s*(.*)$/.exec(tn);
 if(m){
  const val=parseFloat(m[1].replace(',','.'));const desc=(m[2]||'').trim();
  const a=ler();a.push({tipo:'tirou',valor:val,desc:desc,at:Date.now()});salvar(a);
  return '🐷 Tirado do cofrinho, Senhor Chefe: -'+brl(val)+(desc?' ('+desc+')':'')+'.'+NL+resumo(a);
 }
 if(tn.indexOf('cofrinho')>=0)return null; // v227: so mencionar cofrinho e pergunta pro Gemini
 return null;
}
function comandoEstoque(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim()};
 const tn=norm(t);
 const brl=function(x){return 'R$ '+Number(x||0).toFixed(2).replace('.',',')};
 const num=function(x){return parseFloat(String(x).replace(/\\./g,'').replace(',','.'))};
 function ler(){try{const a=JSON.parse(localStorage.getItem('jarves-estoque')||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
 function salvar(a){try{localStorage.setItem('jarves-estoque',JSON.stringify(a.slice(-300)))}catch(e){}}
 function acha(a,nome){const n=norm(nome);let i=a.findIndex(function(x){return norm(x.produto)===n});if(i<0)i=a.findIndex(function(x){return norm(x.produto).indexOf(n)>=0||n.indexOf(norm(x.produto))>=0});return i}
 const ajuda='📦 Estoque, Senhor Chefe (offline): fala “estoque fone bluetooth 10 custo 30” que eu cadastro quantidade e custo. Chegou mais? “chegou 5 fone”. Saiu/vendeu da mão? “saiu 2 fone” — eu baixo e aviso se ficar baixo (2 ou menos) ou zerar. “meu estoque” lista tudo com o valor parado. “apaga estoque fone” remove o produto.';
 if(tn==='estoque'||tn==='controle de estoque')return ajuda;
 if(tn==='meu estoque'||tn==='estoque atual'||tn==='o que tenho no estoque'){
  const a=ler();
  if(!a.length)return '📦 Estoque vazio ainda, Senhor Chefe.'+NL+ajuda;
  const un=a.reduce(function(s,x){return s+x.qtd},0);
  const val=a.reduce(function(s,x){return s+x.qtd*(x.custo||0)},0);
  const linhas=['📦 Teu estoque, Senhor Chefe ('+a.length+' produto(s), '+un+' unidade(s)'+(val?' · valor parado no custo: '+brl(val):'')+'):'];
  a.slice().sort(function(x,y){return x.qtd-y.qtd}).forEach(function(x){linhas.push('• '+x.produto+': '+x.qtd+' unidade(s)'+(x.custo?' · custo '+brl(x.custo)+' cada':'')+(x.qtd===0?' 🔴 ZERADO':x.qtd<=2?' ⚠️ BAIXO':''))});
  const baixo=a.filter(function(x){return x.qtd<=2});
  if(baixo.length)linhas.push('⚠️ Repor logo: '+baixo.map(function(x){return x.produto+' ('+x.qtd+')'}).join(', ')+'.');
  return linhas.join(NL);
 }
 let m=/^apaga(?:r)? estoque\\s+(.+)$/.exec(tn);
 if(m){
  const a=ler();const i=acha(a,m[1]);
  if(i<0)return '📦 Não achei “'+m[1]+'” no estoque, Senhor Chefe. Fala “meu estoque” pra ver os nomes.';
  const x=a.splice(i,1)[0];salvar(a);
  return '📦 Tirei do estoque, Senhor Chefe: '+x.produto+' ('+x.qtd+' unidade(s)). Sobraram '+a.length+' produto(s).';
 }
 m=/^(?:chegou|chegaram|entrada(?: de estoque)?|entrou)\\s+(\\d+)\\s+(?:de\\s+)?(.+)$/.exec(tn);
 if(m){
  const q=parseInt(m[1],10);const nome=m[2].trim();const a=ler();const i=acha(a,nome);
  if(i<0){a.push({produto:nome,qtd:q,custo:0,at:Date.now()});salvar(a);return '📦 Estoque criado, Senhor Chefe: '+nome+' com '+q+' unidade(s). Quer custo? Fala “estoque '+nome+' '+q+' custo 30”.';}
  a[i].qtd+=q;a[i].at=Date.now();salvar(a);
  return '📦 Entrada anotada, Senhor Chefe: +'+q+' de '+a[i].produto+'. Agora tem '+a[i].qtd+' unidade(s).';
 }
 m=/^(?:saiu|sairam|saida(?: de estoque)?|baixa(?: de estoque)?|tirei do estoque)\\s+(\\d+)\\s+(?:de\\s+)?(.+)$/.exec(tn);
 if(m){
  const q=parseInt(m[1],10);const nome=m[2].trim();const a=ler();const i=acha(a,nome);
  if(i<0)return '📦 Não achei “'+nome+'” no estoque, Senhor Chefe. Fala “meu estoque” pra ver, ou cadastra: “estoque '+nome+' 10”.';
  if(q>a[i].qtd)return '📦 Não dá pra tirar '+q+' de '+a[i].produto+', Senhor Chefe: só tem '+a[i].qtd+' unidade(s) anotada(s). Confere a quantidade.';
  a[i].qtd-=q;a[i].at=Date.now();salvar(a);
  const aviso=a[i].qtd===0?NL+'🔴 ZEROU, Senhor Chefe: '+a[i].produto+' acabou no estoque.':a[i].qtd<=2?NL+'⚠️ ESTOQUE BAIXO: só restam '+a[i].qtd+' de '+a[i].produto+'. Hora de repor.':'';
  return '📦 Saída anotada, Senhor Chefe: -'+q+' de '+a[i].produto+'. Restam '+a[i].qtd+' unidade(s).'+aviso;
 }
 m=/^estoque\\s+(.+?)\\s+(\\d+)(?:\\s*(?:unidades?|un|pecas?))?(?:\\s+custo\\s*(?:de\\s*)?r?\\$?\\s*(\\d+(?:[.,]\\d+)?))?$/.exec(tn);
 if(m){
  const nome=m[1].trim();const q=parseInt(m[2],10);const custo=m[3]?num(m[3]):null;
  const a=ler();const i=acha(a,nome);
  if(i<0){a.push({produto:nome,qtd:q,custo:custo||0,at:Date.now()});salvar(a)}
  else{a[i].qtd=q;if(custo!==null)a[i].custo=custo;a[i].at=Date.now();salvar(a)}
  const x=a[i<0?a.length-1:i];
  return '📦 Estoque anotado, Senhor Chefe: '+x.produto+' = '+x.qtd+' unidade(s)'+(x.custo?' · custo '+brl(x.custo)+' cada · valor parado '+brl(x.qtd*x.custo):'')+'.'+(x.qtd<=2?NL+'⚠️ Já tá baixo (2 ou menos), fica de olho.':'')+NL+'Chegou mais: “chegou 5 '+x.produto+'”. Saiu: “saiu 1 '+x.produto+'”.';
 }
 if(tn.indexOf('estoque ')===0)return null; // v227
 return null;
}

function comandoTaxa(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='🧮 Taxa do anúncio, Senhor Chefe (offline): fala “taxa vendo 100 taxa 14% frete 20 custo 40” que eu mostro quanto a plataforma tira, quanto sobra pra ti e teu lucro. E “preço pra sobrar 80 taxa 14% frete 20” eu digo por quanto anunciar pra sobrar exatamente 80 depois da taxa e do frete.';
 const num=function(x){return parseFloat(String(x).replace(/\\./g,'').replace(',','.'))};
 const rs=function(x){return 'R$ '+x.toFixed(2).replace('.',',')};
 function campo(padroes){
  for(let i=0;i<padroes.length;i++){
   const m=padroes[i].exec(t);
   if(m)return num(m[1]);
  }
  return null;
 }
 if(t==='taxa'||t==='taxa do anúncio'||t==='taxa do anuncio'||t==='calculadora de taxa')return ajuda;
 const taxaM=/(?:taxa|comiss[aã]o da plataforma|plataforma tira)\\s*(?:de\\s*)?(\\d+(?:[.,]\\d+)?)\\s*%/.exec(t);
 const querSobra=/pre[cç]o pra sobrar|pre[cç]o para sobrar|anunciar pra sobrar|quero que sobre|pra sobrar/.test(t);
 if(!taxaM&&!querSobra)return null;
 if(!taxaM)return ajuda;
 const taxa=num(taxaM[1]);
 if(!(taxa>=0&&taxa<100))return '🧮 Taxa tem que ser de 0% até menos de 100%, Senhor Chefe. Exemplo: “taxa vendo 100 taxa 14% frete 20 custo 40”.';
 const frete=campo([/frete\\s*(?:de\\s*)?r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/,/envio\\s*(?:de\\s*)?r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/])||0;
 if(querSobra){
  const sobra=campo([/pre[cç]o pra sobrar\\s*r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/,/pre[cç]o para sobrar\\s*r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/,/anunciar pra sobrar\\s*r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/,/quero que sobre\\s*r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/,/pra sobrar\\s*r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/]);
  if(sobra===null||!(sobra>0))return ajuda;
  const preco=(sobra+frete)/(1-taxa/100);
  return '🧮 Pra sobrar '+rs(sobra)+' pra ti, Senhor Chefe:'+NL+
   '🏷️ Anuncia por '+rs(preco)+NL+
   '➖ Plataforma tira '+taxa.toFixed(1).replace('.',',')+'% = '+rs(preco*taxa/100)+(frete?NL+'➖ Frete: '+rs(frete):'')+NL+
   '✅ Sobra pra ti: '+rs(sobra)+' (confere a taxa real da tua conta antes de anunciar).';
 }
 const preco=campo([/vendo\\s*(?:por\\s*)?r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/,/pre[cç]o\\s*(?:de\\s*)?r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/,/an[uú]ncio por\\s*r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/]);
 if(preco===null||!(preco>0))return ajuda;
 const custo=campo([/custo\\s*(?:de\\s*)?r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/,/compro\\s*(?:por\\s*)?r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/,/comprei\\s*(?:por\\s*)?r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/,/paguei\\s*r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/]);
 const tira=preco*taxa/100;
 const sobra=preco-tira-frete;
 let r='🧮 Anúncio de '+rs(preco)+', Senhor Chefe:'+NL+
  '➖ Plataforma tira '+taxa.toFixed(1).replace('.',',')+'% = '+rs(tira)+
  (frete?NL+'➖ Frete: '+rs(frete):'')+NL+
  '✅ Sobra pra ti: '+rs(sobra);
 if(custo!==null){
  const lucro=sobra-custo;
  r+=NL+'📦 Teu custo: '+rs(custo)+NL+(lucro>=0?'📈 Lucro: '+rs(lucro):'⚠️ PREJUÍZO de '+rs(-lucro)+' — sobe o preço ou baixa o custo, Senhor Chefe.');
 }
 return r;
}
function comandoLinks(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='🔗 Cofre de links, Senhor Chefe (offline): fala “guarda link fone bluetooth https://...” que eu guardo teu link de afiliado com nome. “meus links” lista todos. “copia link fone” copia pra colar onde quiser. “abre link fone” abre o link. “apaga link fone” remove. Se guardar de novo com o mesmo nome, eu atualizo.';
 function ler(){try{return JSON.parse(localStorage.getItem('jarves-links')||'[]')}catch(e){return[]}}
 function salvar(a){try{localStorage.setItem('jarves-links',JSON.stringify(a))}catch(e){}}
 function acha(nome){const n=nome.toLowerCase().trim();const a=ler();const i=a.findIndex(function(x){return x.nome.toLowerCase()===n||x.nome.toLowerCase().includes(n)||n.includes(x.nome.toLowerCase())});return {a:a,i:i}}
 if(t==='cofre de links'||t==='links guardados'||t==='guardar link')return ajuda;
 if(t==='meus links'||t==='lista de links'||t==='meus links guardados'){
  const a=ler();
  if(!a.length)return '🔗 Nenhum link guardado ainda, Senhor Chefe. Pra guardar: “guarda link fone bluetooth https://...” com teu link de afiliado.';
  return ['🔗 Teus links guardados, Senhor Chefe ('+a.length+'):'].concat(a.map(function(x,i){return (i+1)+'. '+x.nome+' — '+x.url})).concat(['Pra copiar: “copia link nome”. Pra abrir: “abre link nome”.']).join(NL);
 }
 const mc=v.match(/^(?:copia link|copiar link|me passa o link(?: do| da| de)?|qual (?:é |e )?o link(?: do| da| de)?)\\s+(.+)$/i);
 if(mc){
  const r=acha(mc[1].trim().replace(/[?.;:,]+$/,''));
  if(r.i<0)return '🔗 Não achei link “'+mc[1].trim()+'”, Senhor Chefe. Fala “meus links” pra ver os guardados.';
  const x=r.a[r.i];let copiou=false;
  try{if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(x.url);copiou=true}}catch(e){}
  return '🔗 '+x.nome+': '+x.url+(copiou?NL+'✅ Copiei, Senhor Chefe — é só colar onde tu quiser.':'');
 }
 const ma=v.match(/^(?:abre link|abrir link|abre o link(?: do| da| de)?)\\s+(.+)$/i);
 if(ma){
  const r=acha(ma[1].trim().replace(/[?.;:,]+$/,''));
  if(r.i<0)return '🔗 Não achei link “'+ma[1].trim()+'”, Senhor Chefe. Fala “meus links” pra ver os guardados.';
  const x=r.a[r.i];try{window.open(x.url,'_blank')}catch(e){}
  return '🔗 Abrindo “'+x.nome+'”, Senhor Chefe: '+x.url;
 }
 const md=v.match(/^(?:apaga link|apagar link|remove link|exclui link)\\s+(.+)$/i);
 if(md){
  const r=acha(md[1].trim().replace(/[?.;:,]+$/,''));
  if(r.i<0)return '🔗 Não achei link “'+md[1].trim()+'”, Senhor Chefe. Fala “meus links” pra ver os guardados.';
  const fora=r.a.splice(r.i,1)[0];salvar(r.a);
  return '🗑️ Link apagado, Senhor Chefe: '+fora.nome+'. Restam '+r.a.length+' link(s) guardado(s).';
 }
 const m=v.match(/^(?:guarda link|guardar link|salva link|salvar link|anota link|novo link)\\s+(.+)$/i);
 if(!m)return null;
 const resto=m[1].trim();
 const mu=resto.match(/https?:\\/\\/\\S+/i);
 if(!mu)return '🔗 Me passa o link junto, Senhor Chefe: “guarda link fone bluetooth https://...” (nome primeiro, link depois).';
 const url=mu[0].replace(/[).,;]+$/,'');
 const nome=(resto.slice(0,mu.index)+' '+resto.slice(mu.index+mu[0].length)).replace(/\\s+/g,' ').replace(/^[ .;:,]+|[ .;:,]+$/g,'').trim()||'link sem nome';
 const a=ler();
 const i=a.findIndex(function(x){return x.nome.toLowerCase()===nome.toLowerCase()});
 let atualizou=false;
 if(i>=0){atualizou=true;a[i].url=url}else a.push({nome:nome,url:url,data:new Date().toLocaleDateString('pt-BR')});
 salvar(a);
 return (atualizou?'🔗 Link atualizado, Senhor Chefe: ':'🔗 Link guardado, Senhor Chefe: ')+nome+' — '+url+'. Agora são '+a.length+' link(s) no cofre. Fala “copia link '+nome+'” quando precisar colar.';
}
function comandoCliente(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='👥 Clientes, Senhor Chefe (offline): fala “cliente João 81999998888 gosta de fone bluetooth” que eu anoto nome, telefone e o que ele quer. Sem telefone também vale: “cliente Maria quer kit de cadeiras”. “meus clientes” lista todos. “chamar cliente João” abre o WhatsApp dele. “apaga cliente João” remove. Se falar de novo do mesmo cliente, eu atualizo.';
 function ler(){try{return JSON.parse(localStorage.getItem('jarves-clientes')||'[]')}catch(e){return[]}}
 function salvar(a){try{localStorage.setItem('jarves-clientes',JSON.stringify(a))}catch(e){}}
 function mostra(x){return x.nome+(x.fone?' · 📱 '+x.fone:' · sem telefone')+(x.interesse?' · quer: '+x.interesse:'')+' · desde '+(x.data||'')}
 function acha(nome){const n=nome.toLowerCase();const a=ler();const i=a.findIndex(function(x){return x.nome.toLowerCase()===n||x.nome.toLowerCase().includes(n)||n.includes(x.nome.toLowerCase())});return {a:a,i:i}}
 if(t==='cliente'||t==='clientes'||t==='controle de clientes'||t==='carteira de clientes')return ajuda;
 if(t==='meus clientes'||t==='lista de clientes'||t==='minha carteira de clientes'){
  const a=ler();
  if(!a.length)return '👥 Nenhum cliente anotado ainda, Senhor Chefe. Pra anotar: “cliente João 81999998888 gosta de fone bluetooth”.';
  return ['👥 Teus clientes, Senhor Chefe ('+a.length+'):'].concat(a.map(function(x,i){return (i+1)+'. '+mostra(x)})).concat(['Pra chamar no WhatsApp: “chamar cliente nome”.']).join(NL);
 }
 const mc=v.match(/^(?:chamar cliente|chama cliente|whatsapp do cliente|whatsapp cliente|falar com cliente|fala com cliente)\\s+(.+)$/i);
 if(mc){
  const r=acha(mc[1].trim());
  if(r.i<0)return '👥 Não achei cliente “'+mc[1].trim()+'”, Senhor Chefe. Fala “meus clientes” pra ver a lista.';
  const x=r.a[r.i];
  if(!x.fone)return '👥 '+x.nome+' tá sem telefone anotado, Senhor Chefe. Fala “cliente '+x.nome+' 81999998888” que eu completo.';
  let f=x.fone.replace(/\\D/g,'');
  if(f.length<=11)f='55'+f;
  window.open('https://wa.me/'+f,'_blank');
  return '📱 Abrindo o WhatsApp de '+x.nome+', Senhor Chefe ('+x.fone+').'+(x.interesse?' Ele quer: '+x.interesse+'.':'');
 }
 const ma=v.match(/^(?:apaga cliente|apagar cliente|remove cliente|remover cliente|exclui cliente|excluir cliente)\\s+(.+)$/i);
 if(ma){
  const r=acha(ma[1].trim());
  if(r.i<0)return '👥 Não achei cliente “'+ma[1].trim()+'”, Senhor Chefe. Fala “meus clientes” pra ver a lista.';
  const fora=r.a.splice(r.i,1)[0];salvar(r.a);
  return '🗑️ Cliente apagado, Senhor Chefe: '+fora.nome+'. Restam '+r.a.length+' cliente(s) anotado(s).';
 }
 const mq=v.match(/^(?:quem é o cliente|quem e o cliente|dados do cliente)\\s+(.+)$/i);
 if(mq){
  const r=acha(mq[1].trim());
  if(r.i<0)return '👥 Não achei cliente “'+mq[1].trim()+'”, Senhor Chefe. Fala “meus clientes” pra ver a lista.';
  return '👥 '+mostra(r.a[r.i])+', Senhor Chefe.'+(r.a[r.i].fone?' Fala “chamar cliente '+r.a[r.i].nome+'” pra abrir o WhatsApp.':'');
 }
 const m=v.match(/^(?:cliente|novo cliente|anota cliente|anotar cliente|cadastra cliente|cadastrar cliente)\\s+(.+)$/i);
 if(!m)return null;
 const resto=m[1].trim();
 const partes=resto.split(/\\s+/);
 const nome=partes[0].replace(/[.;:,]+$/,'');
 if(!nome)return ajuda;
 let resto2=partes.slice(1).join(' ');
 let fone='';
 const mf=resto2.match(/\\+?\\d[\\d ()-]{7,}\\d/);
 if(mf&&mf[0].replace(/\\D/g,'').length>=8){fone=mf[0].replace(/\\D/g,'');resto2=(resto2.slice(0,mf.index)+' '+resto2.slice(mf.index+mf[0].length)).trim()}
 const interesse=resto2.replace(/^(gosta de|quer|interesse|telefone|fone|whatsapp|zap|obs)[: ]+/i,'').replace(/[.;:,]+$/,'').trim();
 const a=ler();
 const i=a.findIndex(function(x){return x.nome.toLowerCase()===nome.toLowerCase()});
 let atualizou=false;
 if(i>=0){atualizou=true;if(fone)a[i].fone=fone;if(interesse)a[i].interesse=interesse}
 else a.push({nome:nome,fone:fone,interesse:interesse,data:new Date().toLocaleDateString('pt-BR')});
 salvar(a);
 const x=i>=0?a[i]:a[a.length-1];
 return (atualizou?'👥 Cliente atualizado, Senhor Chefe: ':'👥 Cliente anotado, Senhor Chefe: ')+mostra(x)+'. Agora são '+a.length+' cliente(s).'+(x.fone?' Fala “chamar cliente '+x.nome+'” pra abrir o WhatsApp.':' Fala “meus clientes” pra ver todos.');
}
function comandoPedido(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='📦 Pedidos, Senhor Chefe (offline): fala “pedido João fone bluetooth 49,90 entrega 28/12” que eu anoto cliente, item, valor e data. Sem data também vale: “pedido Maria vídeo 150”. “meus pedidos” lista por data de entrega com total. Entregou? “entreguei João” que eu baixo. Desistiu? “cancela pedido João”.';
 function ler(){try{return JSON.parse(localStorage.getItem('jarves-pedidos')||'[]')}catch(e){return[]}}
 function salvar(a){try{localStorage.setItem('jarves-pedidos',JSON.stringify(a))}catch(e){}}
 const brl=function(n){return 'R$ '+Number(n||0).toFixed(2).replace('.',',')};
 function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
 function mostra(x){return x?x.split('-').reverse().join('/'):'sem data'}
 function situacao(x){
  if(!x.entrega)return 'sem data de entrega anotada';
  const hoje=iso(new Date());
  if(x.entrega<hoje)return '⚠️ ATRASADO, era '+mostra(x.entrega);
  if(x.entrega===hoje)return '🔴 entrega HOJE';
  const dias=Math.round((new Date(x.entrega+'T12:00:00')-new Date(hoje+'T12:00:00'))/864e5);
  return 'entrega '+mostra(x.entrega)+(dias===1?' (amanhã)':' (em '+dias+' dias)');
 }
 if(t==='pedido'||t==='pedidos'||t==='controle de pedidos')return ajuda;
 if(t==='meus pedidos'||t==='meu pedido'||t==='lista de pedidos'||t==='pedidos abertos'||t==='o que tenho pra entregar'){
  const a=ler().slice().sort(function(x,y){if(!x.entrega)return 1;if(!y.entrega)return -1;return x.entrega<y.entrega?-1:1});
  if(!a.length)return '📦 Nenhum pedido aberto, Senhor Chefe. Pra anotar: “pedido João fone bluetooth 49,90 entrega 28/12”.';
  const total=a.reduce(function(s2,x){return s2+(x.valor||0)},0);
  return ['📦 Teus pedidos abertos, Senhor Chefe:'].concat(a.map(function(x,i){return (i+1)+'. '+x.nome+' — '+x.item+' — '+brl(x.valor)+' — '+situacao(x)})).concat(['Total dos pedidos: '+brl(total)+' em '+a.length+' pedido(s).','Entregou algum? Fala “entreguei nome”.']).join(NL);
 }
 const me=v.match(/^(?:entreguei|entrega feita|baixar pedido|apaga pedido|apagar pedido|cancela pedido|cancelar pedido)\\s+(.+)$/i);
 if(me){
  const nome=me[1].trim().toLowerCase();
  const a=ler();
  const i=a.findIndex(function(x){return x.nome.toLowerCase().includes(nome)||nome.includes(x.nome.toLowerCase())||x.item.toLowerCase().includes(nome)});
  if(i<0)return '📦 Não achei pedido de “'+me[1].trim()+'”, Senhor Chefe. Fala “meus pedidos” pra ver a lista.';
  const feito=a.splice(i,1)[0];salvar(a);
  const cancelou=/cancela|apaga/.test(t);
  return (cancelou?'🗑️ Pedido cancelado, Senhor Chefe: ':'✅ Entregue e baixado, Senhor Chefe: ')+feito.nome+' — '+feito.item+' — '+brl(feito.valor)+'. '+(a.length?'Ainda restam '+a.length+' pedido(s) aberto(s), total '+brl(a.reduce(function(s2,x){return s2+(x.valor||0)},0))+'.':'Nenhum pedido aberto. 🎉')+(cancelou?'':' Se quiser lançar a venda, fala “vendi '+feito.item+' '+String(feito.valor).replace('.',',')+'”.');
 }
 const m=v.match(/^pedido\\s+(.+)$/i);
 if(!m)return null;
 let resto=m[1].trim();
 let entrega=null;
 const md=resto.match(/\\bentrega(?:r)?\\s+(?:dia\\s+)?(\\d{1,2})(?:\\/(\\d{1,2})(?:\\/(\\d{2,4}))?)?\\s*$/i);
 if(md){
  const dia=parseInt(md[1],10);
  const agora=new Date();
  let mes=md[2]?parseInt(md[2],10)-1:agora.getMonth();
  let ano=md[3]?(md[3].length===2?2000+parseInt(md[3],10):parseInt(md[3],10)):agora.getFullYear();
  if(dia<1||dia>31||mes<0||mes>11)return '📦 Data de entrega estranha, Senhor Chefe. Fala assim: “pedido João fone 49,90 entrega 28/12”.';
  let d=new Date(ano,mes,dia);
  if(!md[2]&&iso(d)<iso(agora))d=new Date(ano,mes+1,dia);
  entrega=iso(d);
  resto=resto.slice(0,md.index).replace(/[.;:,]+$/,'').trim();
 }
 const vm=resto.match(/(\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais)?\\s*$/i);
 if(!vm)return '📦 Faltou o valor do pedido, Senhor Chefe. Fala assim: “pedido João fone bluetooth 49,90 entrega 28/12”.';
 const valor=parseFloat(vm[1].replace(',','.'));
 const antes=resto.slice(0,vm.index).replace(/[.;:,]+$/,'').trim();
 const partes=antes.split(/\\s+/);
 if(partes.length<2||!(valor>0))return ajuda;
 const nome=partes[0];
 const item=partes.slice(1).join(' ');
 const a=ler();
 a.push({nome:nome,item:item,valor:valor,entrega:entrega,data:new Date().toLocaleDateString('pt-BR')});
 salvar(a);
 const total=a.reduce(function(s2,x){return s2+(x.valor||0)},0);
 return '📦 Pedido anotado, Senhor Chefe: '+nome+' — '+item+' — '+brl(valor)+' — '+situacao(a[a.length-1])+'. Agora são '+a.length+' pedido(s) aberto(s), total '+brl(total)+'. Fala “meus pedidos” pra ver, “entreguei '+nome+'” quando entregar.';
}
function comandoConta(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='📄 Contas a pagar, Senhor Chefe (offline): fala “conta internet 99,90 vence dia 10” que eu anoto com vencimento. Também vale “conta luz 150 vence 10/01” ou sem data: “conta mercado 200”. “minhas contas” lista por vencimento com total. Pagou? “paguei conta internet” que eu baixo.';
 function ler(){try{return JSON.parse(localStorage.getItem('jarves-contas')||'[]')}catch(e){return[]}}
 function salvar(a){try{localStorage.setItem('jarves-contas',JSON.stringify(a))}catch(e){}}
 const brl=function(n){return 'R$ '+Number(n||0).toFixed(2).replace('.',',')};
 function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
 function mostra(isoTxt){return isoTxt?isoTxt.split('-').reverse().join('/'):'sem vencimento'}
 function situacao(x){
  if(!x.vencimento)return 'sem vencimento anotado';
  const hoje=iso(new Date());
  if(x.vencimento<hoje)return '⚠️ VENCIDA em '+mostra(x.vencimento);
  if(x.vencimento===hoje)return '🔴 vence HOJE';
  const dias=Math.round((new Date(x.vencimento+'T12:00:00')-new Date(hoje+'T12:00:00'))/864e5);
  return 'vence '+mostra(x.vencimento)+(dias===1?' (amanhã)':' (em '+dias+' dias)');
 }
 if(t==='conta'||t==='contas'||t==='contas a pagar'||t==='controle de contas')return ajuda;
 if(t==='minhas contas'||t==='minha conta'||t==='lista de contas'||t==='o que tenho pra pagar'||t==='contas pra pagar'){
  const a=ler().slice().sort(function(x,y){if(!x.vencimento)return 1;if(!y.vencimento)return -1;return x.vencimento<y.vencimento?-1:1});
  if(!a.length)return '📄 Nenhuma conta a pagar anotada, Senhor Chefe. Pra anotar: “conta internet 99,90 vence dia 10”.';
  const total=a.reduce(function(s2,x){return s2+(x.valor||0)},0);
  return ['📄 Tuas contas a pagar, Senhor Chefe:'].concat(a.map(function(x,i){return (i+1)+'. '+x.conta+' — '+brl(x.valor)+' — '+situacao(x)})).concat(['Total a pagar: '+brl(total)+' em '+a.length+' conta(s).','Pagou alguma? Fala “paguei conta nome”.']).join(NL);
 }
 const mp=v.match(/^(?:paguei conta|baixar conta|apaga conta|apagar conta|cancela conta)\\s+(.+)$/i);
 if(mp){
  const nome=mp[1].trim().toLowerCase();
  const a=ler();
  const i=a.findIndex(function(x){return x.conta.toLowerCase().includes(nome)||nome.includes(x.conta.toLowerCase())});
  if(i<0)return '📄 Não achei conta “'+mp[1].trim()+'”, Senhor Chefe. Fala “minhas contas” pra ver a lista.';
  const paga=a.splice(i,1)[0];salvar(a);
  return '✅ Baixada, Senhor Chefe: conta '+paga.conta+' de '+brl(paga.valor)+' paga. '+(a.length?'Ainda restam '+a.length+' conta(s), total '+brl(a.reduce(function(s2,x){return s2+(x.valor||0)},0))+'.':'Nenhuma conta a pagar anotada. 🎉')+' Se quiser lançar no saldo, fala “gastei '+String(paga.valor).replace('.',',')+' na conta '+paga.conta+'”.';
 }
 const m=v.match(/^conta\\s+(.+)$/i);
 if(!m)return null;
 let resto=m[1].trim();
 let vencimento=null;
 const mv=resto.match(/\\bvence(?:r)?\\s+(?:dia\\s+)?(\\d{1,2})(?:\\/(\\d{1,2})(?:\\/(\\d{2,4}))?)?\\s*$/i);
 if(mv){
  const dia=parseInt(mv[1],10);
  const agora=new Date();
  let mes=mv[2]?parseInt(mv[2],10)-1:agora.getMonth();
  let ano=mv[3]?(mv[3].length===2?2000+parseInt(mv[3],10):parseInt(mv[3],10)):agora.getFullYear();
  if(dia<1||dia>31||mes<0||mes>11)return '📄 Data de vencimento estranha, Senhor Chefe. Fala assim: “conta internet 99,90 vence dia 10” ou “conta luz 150 vence 10/01”.';
  let d=new Date(ano,mes,dia);
  if(!mv[2]&&iso(d)<iso(agora))d=new Date(ano,mes+1,dia);
  vencimento=iso(d);
  resto=resto.slice(0,mv.index).replace(/[.;:,]+$/,'').trim();
 }
 const vm=resto.match(/(\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais)?\\s*$/i);
 if(!vm)return '📄 Faltou o valor da conta, Senhor Chefe. Fala assim: “conta internet 99,90 vence dia 10”.';
 const valor=parseFloat(vm[1].replace(',','.'));
 const nome=resto.slice(0,vm.index).replace(/[.;:,]+$/,'').trim();
 if(!nome||!(valor>0))return ajuda;
 const a=ler();
 a.push({conta:nome,valor:valor,vencimento:vencimento,data:new Date().toLocaleDateString('pt-BR')});
 salvar(a);
 const total=a.reduce(function(s2,x){return s2+(x.valor||0)},0);
 return '📄 Conta anotada, Senhor Chefe: '+nome+' — '+brl(valor)+' — '+situacao(a[a.length-1])+'. Agora são '+a.length+' conta(s) a pagar, total '+brl(total)+'. Fala “minhas contas” pra ver, “paguei conta '+nome+'” quando pagar.';
}
function comandoVenda(v,t){
 const NL=String.fromCharCode(10);
 const ajuda='💵 Registro de vendas, Senhor Chefe (offline): fala “vendi fone bluetooth 49,90 comissão 4,99” que eu anoto. Sem comissão também vale: “vendi vídeo de divulgação 150”. “minhas vendas” lista com total vendido e total de comissão. Errou? “apaga última venda”.';
 function ler(){try{return JSON.parse(localStorage.getItem('jarves-vendas')||'[]')}catch(e){return[]}}
 function salvar(a){try{localStorage.setItem('jarves-vendas',JSON.stringify(a))}catch(e){}}
 const brl=function(n){return 'R$ '+n.toFixed(2).replace('.',',')};
 if(t==='venda'||t==='vendas'||t==='registro de vendas')return ajuda;
 if(t==='minhas vendas'||t==='minha venda'||t==='lista de vendas'||t==='quanto vendi'){
  const a=ler();
  if(!a.length)return '💵 Nenhuma venda anotada ainda, Senhor Chefe. Pra anotar: “vendi fone bluetooth 49,90 comissão 4,99”.';
  const tot=a.reduce(function(s,x){return s+x.valor},0);
  const com=a.reduce(function(s,x){return s+(x.comissao||0)},0);
  const hoje=new Date().toLocaleDateString('pt-BR');
  const deHoje=a.filter(function(x){return x.data===hoje});
  return ['💵 Tuas vendas, Senhor Chefe:'].concat(a.slice(-10).map(function(x,i){return (a.length-Math.min(10,a.length)+i+1)+'. '+x.produto+' — '+brl(x.valor)+(x.comissao?' (comissão '+brl(x.comissao)+')':'')+' em '+x.data})).concat(['Total: '+a.length+' venda(s), '+brl(tot)+' vendidos, comissão de '+brl(com)+'.','Hoje: '+deHoje.length+' venda(s).']).join(NL);
 }
 if(t==='apaga última venda'||t==='apaga ultima venda'||t==='desfaz venda'){
  const a=ler();
  if(!a.length)return '💵 Não tem venda anotada pra apagar, Senhor Chefe.';
  const x=a.pop();salvar(a);
  return '🗑️ Apaguei a última venda, Senhor Chefe: '+x.produto+' — '+brl(x.valor)+'. Restam '+a.length+' venda(s) anotadas.';
 }
 const m=v.match(/^vendi\\s+(.+)$/i);
 if(!m)return null;
 let resto=m[1].trim();
 let comissao=0;
 const cm=resto.match(/\\bcomiss[aã]o\\s*(?:de\\s*)?(\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais)?\\s*$/i);
 if(cm){comissao=parseFloat(cm[1].replace(',','.'));resto=resto.slice(0,cm.index).replace(/[.;:,]+$/,'').trim()}
 const vm=resto.match(/(\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais)?\\s*$/i);
 if(!vm)return '💵 Faltou o valor da venda, Senhor Chefe. Fala assim: “vendi fone bluetooth 49,90 comissão 4,99”.';
 const valor=parseFloat(vm[1].replace(',','.'));
 const produto=resto.slice(0,vm.index).replace(/[.;:,]+$/,'').trim();
 if(!produto||!(valor>0))return ajuda;
 const a=ler();
 a.push({produto:produto,valor:valor,comissao:comissao,data:new Date().toLocaleDateString('pt-BR')});
 salvar(a);
 const tot=a.reduce(function(s,x){return s+x.valor},0);
 const com=a.reduce(function(s,x){return s+(x.comissao||0)},0);
 return '💵 Venda anotada, Senhor Chefe: '+produto+' — '+brl(valor)+(comissao?' (comissão '+brl(comissao)+')':'')+'. Agora são '+a.length+' venda(s), '+brl(tot)+' vendidos e '+brl(com)+' de comissão. Fala “minhas vendas” pra ver a lista.';
}

// ===== v116: contas conectadas (preparo honesto pra agir nas contas) =====
// Mostra o estado real vindo do servidor (/contas): nenhuma conectada ainda,
// quais dá pra conectar pela tela oficial (OAuth) e o passo único dele.
// Nunca pede senha, nunca guarda senha, nada publica sem aprovação dele.

async function comandoMemoriaPermanente(v,t){
 const tn=String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 if(['memoria permanente','memoria no servidor','banco de memoria','minha memoria permanente'].indexOf(tn)<0)return null;
 const NL=String.fromCharCode(10);
 let dados=null;
 try{const r=await fetch('/diagnostico');if(r.ok)dados=await r.json()}catch(e){}
 const banco=dados&&dados.memoria?dados.memoria.bancoRemoto:null;
 if(banco&&banco.configurado){
  return '🧠 Memória permanente LIGADA, Senhor Chefe ✅'+NL+
  'Minha memória, tarefas, resultados e rotinas moram num banco externo gratuito: se o servidor reiniciar, eu baixo tudo de volta sozinha, sem tu precisar abrir no celular.'+NL+
  (banco.ultimoEnvio?'Último envio pro banco: '+banco.ultimoEnvio+'.':'Primeiro envio acontecendo agora.')+
  (banco.pendente?NL+'⏳ Tem gravação esperando subir'+(banco.tentativas?' (tentativa '+banco.tentativas+', eu tento de novo sozinha)':'')+'.':'')+
  (banco.ultimoErro?NL+'⚠️ Último erro do banco: '+banco.ultimoErro+' — tua cópia neste aparelho continua valendo e eu não descarto a gravação.':'');
 }
 return '🧠 Memória permanente, Senhor Chefe — o código já está pronto e reforçado (v140), falta só ligar:'+NL+
 'Hoje minha memória do servidor vive num arquivo que o Render grátis apaga ao reiniciar; eu me restauro da cópia do teu celular quando tu abre — fatos e memória contínua (episódios, preferências e aprendizado). Com o banco externo, eu sobrevivo sozinha, mesmo sem tu abrir; ele continua sendo o ideal.'+NL+
 '👉 Passo único teu (uma vez só): criar um banco Redis grátis no Upstash, copiar a URL REST e o token, e colar os dois no Render como JARVES_DB_URL e JARVES_DB_TOKEN. Nunca manda esses valores no chat — só direto no Render. Colou, eu ligo sozinha e aqui passa a mostrar ✅.';
}

async function comandoAgendaGoogle(v,t){
 const tn=String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 if(['agenda google','minha agenda google','compromissos google','meus compromissos google','agenda do google','calendario google'].indexOf(tn)<0)return null;
 const NL=String.fromCharCode(10);
 try{
  const r=await fetch('/google/agenda');const j=await r.json();
  if(!j.ok)return '📅 Agenda Google, Senhor Chefe: '+j.passo;
  if(!j.eventos.length)return '📅 Tua agenda Google ('+j.email+') tá livre nos próximos dias, Senhor Chefe — nenhum compromisso vindo.';
  return ['📅 Tua agenda Google, Senhor Chefe ('+j.email+') — próximos compromissos:'].concat(j.eventos.map(function(e){return '• '+e.quando+' — '+e.titulo+(e.onde?' · 📍 '+e.onde:'')})).concat(['Só leitura por enquanto: eu não crio nem apago compromisso sem tua ordem.']).join(NL);
 }catch(e){return '📅 Não consegui falar com meu servidor pra ler tua agenda Google agora, Senhor Chefe — tenta de novo com internet.'}
}
async function comandoGmailGoogle(v,t){
 const tn=String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 if(['meus emails','meu email','emails','gmail','meu gmail','caixa de entrada','emails novos','email novo'].indexOf(tn)<0)return null;
 const NL=String.fromCharCode(10);
 try{
  const r=await fetch('/google/gmail');const j=await r.json();
  if(!j.ok)return '📧 Gmail, Senhor Chefe: '+j.passo;
  if(!j.emails.length)return '📧 Tua caixa de entrada ('+j.email+') tá vazia, Senhor Chefe — nenhum email recente.';
  return ['📧 Teus emails mais recentes, Senhor Chefe ('+j.email+')'+(j.naoLidos?' — '+j.naoLidos+' não lido(s) nesta lista':'')+':'].concat(j.emails.map(function(e){return (e.naoLido?'🔵 ':'• ')+e.quando+' — '+e.de+NL+'   '+e.assunto+(e.trecho?NL+'   '+e.trecho:'')})).concat(['Só leitura por enquanto: eu não apago, não marco como lido nem respondo sem tua aprovação.']).join(NL);
 }catch(e){return '📧 Não consegui falar com meu servidor pra ler teu Gmail agora, Senhor Chefe — tenta de novo com internet.'}
}
async function comandoDriveGoogle(v,t){
 const tn=String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 if(['meus arquivos','meu drive','drive','drive google','arquivos do drive','meus documentos','documentos do drive'].indexOf(tn)<0)return null;
 const NL=String.fromCharCode(10);
 try{
  const r=await fetch('/google/drive');const j=await r.json();
  if(!j.ok)return '🗂️ Drive, Senhor Chefe: '+j.passo;
  if(!j.arquivos.length)return '🗂️ Teu Drive ('+j.email+') tá vazio, Senhor Chefe — nenhum arquivo recente.';
  return ['🗂️ Teus arquivos mais recentes no Drive, Senhor Chefe ('+j.email+'):'].concat(j.arquivos.map(function(a){return '• '+a.nome+' — '+a.tipo+(a.tamanho?' · '+a.tamanho:'')+NL+'   mexido em '+a.quando})).concat(['Só leitura por enquanto: eu vejo nome e data, não abro o conteúdo nem mexo em nada sem tua aprovação.']).join(NL);
 }catch(e){return '🗂️ Não consegui falar com meu servidor pra ler teu Drive agora, Senhor Chefe — tenta de novo com internet.'}
}
async function comandoYoutubeGoogle(v,t){
 const tn=String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 if(['meu canal','meus videos','meu canal youtube','canal no youtube','inscritos do canal','meu canal no youtube'].indexOf(tn)<0)return null;
 const NL=String.fromCharCode(10);
 try{
  const r=await fetch('/google/youtube');const j=await r.json();
  if(!j.ok)return '▶️ YouTube, Senhor Chefe: '+j.passo;
  const cab='▶️ Teu canal, Senhor Chefe: '+j.canal.nome+(j.canal.handle?' ('+j.canal.handle+')':'')+NL+'👥 '+j.canal.inscritos+' inscrito(s) · 🎬 '+j.canal.videos+' vídeo(s) · 👁️ '+j.canal.visualizacoes+' visualização(ões)';
  if(!j.recentes.length)return cab+NL+'Nenhum vídeo publicado ainda.';
  return [cab,'Vídeos mais recentes:'].concat(j.recentes.map(function(x){return '• '+x.titulo+NL+'   saiu em '+x.quando})).concat(['Só leitura por enquanto: eu vejo o canal, não posto nem mexo em vídeo sem tua aprovação.']).join(NL);
 }catch(e){return '▶️ Não consegui falar com meu servidor pra ler teu canal agora, Senhor Chefe — tenta de novo com internet.'}
}
async function comandoMarcarAgenda(v,t){
 const tn=String(t||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim();
 const NL=String.fromCharCode(10);
 const ajuda='📅 Pra eu marcar na tua agenda Google, Senhor Chefe, fala assim:'+NL+'“marca na agenda amanhã 9h gravar vídeo”'+NL+'Também aceito “hoje 18:30 postar reel” ou “29/12 9h reunião”. Eu mostro a prévia primeiro e só marco depois que tu disser “confirma marca”.';
 function lerPendente(){try{const p=JSON.parse(localStorage.getItem('jarves-marca-pendente')||'null');if(p&&p.expira>Date.now())return p}catch(e){}return null}
 function limparPendente(){try{localStorage.removeItem('jarves-marca-pendente')}catch(e){}}
 if(tn==='cancela marca'||tn==='cancelar marca'){
  if(!lerPendente())return '📅 Não tinha nada pendente pra cancelar, Senhor Chefe — nada foi marcado.';
  limparPendente();return '📅 Cancelado, Senhor Chefe — descartei a prévia e nada foi marcado na tua agenda.';
 }
 if(tn==='confirma marca'||tn==='confirmar marca'||tn==='confirma a marca'){
  const p=lerPendente();
  if(!p)return '📅 Não tem marca pendente aqui, Senhor Chefe (ou venceu os 10 minutos). Fala primeiro: “marca na agenda amanhã 9h gravar vídeo”, confere a prévia e depois “confirma marca”.';
  try{
   const r=await fetch('/google/agenda/criar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({titulo:p.titulo,inicioISO:p.inicioISO,duracaoMin:60,confirmacao:'confirma marca'})});
   const j=await r.json();
   if(!j.ok)return '📅 Ainda não marquei, Senhor Chefe: '+j.passo+NL+'A prévia continua guardada por uns minutos — depois do passo, fala “confirma marca” de novo.';
   limparPendente();
   return '✅ Marcado na tua agenda Google, Senhor Chefe: '+j.titulo+' — '+j.quando+' (1 hora).'+(j.link?NL+'🔗 '+j.link:'')+NL+'Fala “agenda google” que eu mostro ele na lista.';
  }catch(e){return '📅 Não consegui falar com meu servidor pra marcar agora, Senhor Chefe — nada foi marcado. Tenta “confirma marca” de novo com internet.'}
 }
 const m=tn.match(/^(?:marca|marcar|cria|criar|agenda|agendar)(?:\\s+na\\s+(?:minha\\s+)?agenda|\\s+compromisso|\\s+na\\s+agenda\\s+google)?\\s*(.*)$/);
 if(!m)return null;
 const _explicitoAgenda=/^(?:marca|marcar|agenda|agendar)\\b/.test(tn)||/\\b(?:na\\s+(?:minha\\s+)?agenda|compromisso|agenda\\s+google)\\b/.test(tn); // v227: 'cria X' comum nao e agenda
 const restoOriginal=String(v||'').replace(/^(?:marca|marcar|cria|criar|agenda|agendar)(?:\\s+na\\s+(?:minha\\s+)?agenda|\\s+compromisso|\\s+na\\s+agenda\\s+google)?\\s*/i,'').trim();
 if(!m[1])return _explicitoAgenda?ajuda:null;
 const dm=m[1].match(/^(hoje|amanha|(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?)\\s+(?:as\\s+)?(\\d{1,2})(?:[:h](\\d{2}))?h?\\s+(.+)$/);
 if(!dm)return _explicitoAgenda?ajuda:null; // v227
 const agora=new Date();const data=new Date(agora.getFullYear(),agora.getMonth(),agora.getDate());
 if(dm[1]==='amanha')data.setDate(data.getDate()+1);
 else if(dm[2]){let ano=dm[4]?Number(dm[4]):agora.getFullYear();if(ano<100)ano+=2000;data.setFullYear(ano,Number(dm[3])-1,Number(dm[2]));if(!dm[4]&&data<new Date(agora.getFullYear(),agora.getMonth(),agora.getDate()))data.setFullYear(ano+1)}
 const hora=Number(dm[5]),minuto=Number(dm[6]||0);
 if(hora>23||minuto>59)return '📅 Essa hora não confere, Senhor Chefe ('+dm[5]+':'+(dm[6]||'00')+'). Fala de novo tipo “marca na agenda amanhã 9h gravar vídeo”.';
 data.setHours(hora,minuto,0,0);
 let titulo=String(dm[7]||'').trim().replace(/\\s+/g,' ');
 const tituloOriginal=restoOriginal.replace(/^(hoje|amanh[ãa]|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?)\\s+(?:[àa]s\\s+)?\\d{1,2}(?:[:h]\\d{2})?h?\\s+/i,'').trim();
 if(tituloOriginal)titulo=tituloOriginal;
 if(!titulo)return ajuda;
 titulo=titulo.charAt(0).toUpperCase()+titulo.slice(1);
 const quando=data.toLocaleString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
 try{localStorage.setItem('jarves-marca-pendente',JSON.stringify({titulo:titulo,inicioISO:data.toISOString(),expira:Date.now()+10*60000}))}catch(e){}
 return '📅 Prévia, Senhor Chefe — ainda NÃO marquei nada:'+NL+'• '+titulo+NL+'• '+quando+' (1 hora) na tua agenda Google'+NL+'Tá certo? Fala “confirma marca” que eu marco de verdade, ou “cancela marca” pra descartar. Vale por 10 minutos.';
}
async function comandoEnviarEmail(v,t){
 const tn=String(t||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim();
 const NL=String.fromCharCode(10);
 const ajuda='📧 Pra eu mandar email pelo teu Gmail, Senhor Chefe, fala assim:'+NL+'“manda email pra fulano@exemplo.com assunto: preço do fone texto: Oi, o fone sai por 49,90. Quer que eu reserve?”'+NL+'Eu mostro a prévia primeiro e só envio depois que tu disser “confirma email”. Nada sai sem tua aprovação.';
 function lerPendente(){try{const p=JSON.parse(localStorage.getItem('jarves-email-pendente')||'null');if(p&&p.expira>Date.now())return p}catch(e){}return null}
 function limparPendente(){try{localStorage.removeItem('jarves-email-pendente')}catch(e){}}
 if(tn==='cancela email'||tn==='cancelar email'){
  if(!lerPendente())return '📧 Não tinha email pendente pra cancelar, Senhor Chefe — nada foi enviado.';
  limparPendente();return '📧 Cancelado, Senhor Chefe — descartei a prévia e nada foi enviado.';
 }
 if(tn==='confirma email'||tn==='confirmar email'||tn==='confirma o email'||tn==='envia email'||tn==='manda o email'){
  const p=lerPendente();
  if(!p)return '📧 Não tem email pendente aqui, Senhor Chefe (ou venceu os 10 minutos). Fala primeiro: “manda email pra fulano@exemplo.com assunto: oi texto: tudo bem?”, confere a prévia e depois “confirma email”.';
  try{
   const r=await fetch('/google/gmail/enviar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({para:p.para,assunto:p.assunto,texto:p.texto,confirmacao:'confirma email'})});
   const j=await r.json();
   if(!j.ok)return '📧 Ainda não enviei, Senhor Chefe: '+j.passo+NL+'A prévia continua guardada por uns minutos — depois do passo, fala “confirma email” de novo.';
   limparPendente();
   return '✅ Email enviado pelo teu Gmail, Senhor Chefe:'+NL+'• Pra: '+j.para+NL+'• Assunto: '+j.assunto+NL+'Fala “meus emails” que eu mostro tua caixa.';
  }catch(e){return '📧 Não consegui falar com meu servidor pra enviar agora, Senhor Chefe — nada foi enviado. Tenta “confirma email” de novo com internet.'}
 }
 const m=String(v||'').match(/^(?:manda|mandar|envia|enviar|escreve|escrever)\\s+(?:um\\s+)?e-?mail\\s+(?:pra|para|pro)\\s+(\\S+@\\S+\\.\\S+)\\s+assunto:\\s*(.+?)\\s+texto:\\s*([\\s\\S]+)$/i);
 if(!m){
  if(/^(?:manda|mandar|envia|enviar|escreve|escrever)\\s+(?:um\\s+)?e-?mail\\b/i.test(String(v||'').trim()))return ajuda;
  return null;
 }
 const para=m[1].replace(/[.,;]+$/,'').slice(0,120);
 const assunto=m[2].trim().slice(0,150);
 const texto=m[3].trim().slice(0,3000);
 if(!para||!assunto||!texto)return ajuda;
 try{localStorage.setItem('jarves-email-pendente',JSON.stringify({para:para,assunto:assunto,texto:texto,expira:Date.now()+10*60000}))}catch(e){}
 return '📧 Prévia, Senhor Chefe — ainda NÃO enviei nada:'+NL+'• Pra: '+para+NL+'• Assunto: '+assunto+NL+'• Texto: '+texto+NL+'Tá certo? Fala “confirma email” que eu envio de verdade pelo teu Gmail, ou “cancela email” pra descartar. Vale por 10 minutos.';
}

// ===== v143: criar documento no Drive com aprovacao =====
async function comandoCriarDocumento(v,t){
 const tn=String(t||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim();
 const NL=String.fromCharCode(10);
 const ajuda='🗂️ Pra eu criar um documento no teu Drive, Senhor Chefe, fala assim:'+NL+'“cria documento: lista de preços | fone bluetooth 49,90, capa 19,90”'+NL+'Eu mostro a prévia primeiro e só crio depois que tu disser “confirma documento”. Nada é criado sem tua aprovação.';
 function lerPendente(){try{const p=JSON.parse(localStorage.getItem('jarves-documento-pendente')||'null');if(p&&p.expira>Date.now())return p}catch(e){}return null}
 function limparPendente(){try{localStorage.removeItem('jarves-documento-pendente')}catch(e){}}
 if(tn==='cancela documento'||tn==='cancelar documento'){
  if(!lerPendente())return '🗂️ Não tinha documento pendente pra cancelar, Senhor Chefe — nada foi criado.';
  limparPendente();return '🗂️ Cancelado, Senhor Chefe — descartei a prévia e nada foi criado no teu Drive.';
 }
 if(tn==='confirma documento'||tn==='confirmar documento'||tn==='confirma o documento'||tn==='cria o documento'){
  const p=lerPendente();
  if(!p)return '🗂️ Não tem documento pendente aqui, Senhor Chefe (ou venceu os 10 minutos). Fala primeiro: “cria documento: título | texto”, confere a prévia e depois “confirma documento”.';
  try{
   const r=await fetch('/google/drive/criar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({titulo:p.titulo,texto:p.texto,confirmacao:'confirma documento'})});
   const j=await r.json();
   if(!j.ok)return '🗂️ Ainda não criei, Senhor Chefe: '+j.passo+NL+'A prévia continua guardada por uns minutos — depois do passo, fala “confirma documento” de novo.';
   limparPendente();
   return '✅ Documento criado no teu Drive, Senhor Chefe:'+NL+'• '+j.titulo+(j.link?NL+'• '+j.link:'')+NL+'Fala “meus arquivos” que eu mostro teu Drive.';
  }catch(e){return '🗂️ Não consegui falar com meu servidor pra criar agora, Senhor Chefe — nada foi criado. Tenta “confirma documento” de novo com internet.'}
 }
 const m=String(v||'').match(/^(?:cria|criar|faz|fazer|monta|montar|salva|salvar)\\s+(?:um\\s+)?documento(?:\\s+no\\s+drive)?\\s*:\\s*(.+?)\\s*\\|\\s*([\\s\\S]+)$/i);
 if(!m){
  if(/^(?:cria|criar|faz|fazer|monta|montar|salva|salvar)\\s+(?:um\\s+)?documento\\b/i.test(String(v||'').trim()))return ajuda;
  return null;
 }
 const titulo=m[1].trim().slice(0,120);
 const texto=m[2].trim().slice(0,20000);
 if(!titulo||!texto)return ajuda;
 try{localStorage.setItem('jarves-documento-pendente',JSON.stringify({titulo:titulo,texto:texto,expira:Date.now()+10*60000}))}catch(e){}
 return '🗂️ Prévia, Senhor Chefe — ainda NÃO criei nada:'+NL+'• Título: '+titulo+NL+'• Texto: '+texto+NL+'Tá certo? Fala “confirma documento” que eu crio de verdade no teu Drive, ou “cancela documento” pra descartar. Vale por 10 minutos.';
}
async function comandoResumoGoogle(v,t){
 const tn=String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 if(['meu google','resumo google','resumo do google','tudo do google','minha conta google','google tudo'].indexOf(tn)<0)return null;
 const NL=String.fromCharCode(10);
 async function busca(rota){try{const r=await fetch(rota);return await r.json()}catch(e){return {ok:false,passo:'sem resposta do meu servidor agora'}}}
 const partes=await Promise.all([busca('/google/agenda'),busca('/google/gmail'),busca('/google/drive'),busca('/google/youtube')]);
 const agenda=partes[0],gmail=partes[1],drive=partes[2],yt=partes[3];
 if(!agenda.ok&&!gmail.ok&&!drive.ok&&!yt.ok)
  return '🌐 Teu Google, Senhor Chefe: ainda não consigo ler nada dele. '+(agenda.passo||'Fala “conectar google” que eu mostro o passo único.');
 const linhas=['🌐 Teu Google num lugar só, Senhor Chefe:'];
 const pendentes=[];
 if(agenda.ok){linhas.push('📅 Agenda: '+(agenda.eventos.length?agenda.eventos.slice(0,3).map(function(e){return e.titulo+' ('+e.quando+')'}).join(' · '):'nenhum compromisso próximo'))}
 else pendentes.push('agenda');
 if(gmail.ok){linhas.push('📧 Emails: '+gmail.naoLidos+' não lido(s) nos recentes'+(gmail.emails.length?' — último: '+gmail.emails[0].assunto+' (de '+gmail.emails[0].de+')':''))}
 else pendentes.push('emails');
 if(drive.ok){linhas.push('🗂️ Drive: '+(drive.arquivos.length?drive.arquivos.slice(0,3).map(function(a){return a.nome}).join(' · '):'nenhum arquivo recente'))}
 else pendentes.push('Drive');
 if(yt.ok){linhas.push('▶️ Canal '+yt.canal.nome+': '+yt.canal.inscritos+' inscrito(s) · '+yt.canal.videos+' vídeo(s) · '+yt.canal.visualizacoes+' visualização(ões)')}
 else pendentes.push('canal do YouTube');
 if(pendentes.length)linhas.push('⏳ Ainda pendente: '+pendentes.join(', ')+' — fala “conectar google” e aprova a leitura na tela oficial que eu passo a mostrar aqui também.');
 linhas.push('Só leitura por enquanto: eu vejo tudo, não mexo em nada sem tua aprovação. Detalhe de cada um: “agenda google”, “meus emails”, “meus arquivos”, “meu canal”.');
 return linhas.join(NL);
}
async function comandoContasConectadas(v,t){
 const NL=String.fromCharCode(10);
 const tn=String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 const gatilhos=['contas conectadas','minhas contas conectadas','conectar contas','conectar minha conta','ligar minhas contas','conectar google','conectar youtube','conectar instagram','conectar shopee','conectar gmail','minhas contas do google','contas ligadas','conectar todos os apps','conectar todos meus apps','conectar meus apps','meus apps','central de conexoes','minhas conexoes','conectar tudo','ligar todos os apps'];
 if(!gatilhos.some(function(g){return tn===g||tn.startsWith(g+' ')}))return null;
 if(['conectar todos os apps','conectar todos meus apps','conectar meus apps','meus apps','central de conexoes','minhas conexoes','conectar tudo','ligar todos os apps'].some(function(g){return tn===g||tn.startsWith(g+' ')})){
  let dados=null;
  try{const r=await fetch('/conexoes');if(r.ok)dados=await r.json()}catch(e){}
  if(!dados)return '🔗 Central de conexões, Senhor Chefe: não consegui falar com meu servidor agora pra conferir o estado real. Nada foi conectado sem tua confirmação e eu nunca peço senha no chat.';
  const rotulo={ativo:'✅ ativo',preparado_aguardando_render:'🛠️ preparado, falta valor só no Render',aguardando_confirmacao_oficial:'👉 aguardando tua confirmação oficial',aguardando_aparelho:'📱 aguardando teste no aparelho',aguardando_tela_oficial:'👉 aguardando tela oficial',rota_oficial_futura:'🧭 rota oficial futura',somente_abrir_e_preparar:'↗️ abrir/preparar, sem integração fingida'};
  const linhas=['🔗 Central de conexões da Jarves, Senhor Chefe — estado real, sem fingir:'];
  (dados.apps||[]).forEach(function(a){linhas.push('• '+a.nome+': '+(rotulo[a.estado]||a.estado)+' — '+a.proximoPasso)});
  linhas.push('📌 Fila de ativação:');(dados.filaAtivacao||[]).forEach(function(x){linhas.push(x)});
  linhas.push('🛡️ '+dados.regra);
  return linhas.join(NL);
 }
 if(t.startsWith('conectar google')||t.startsWith('conectar gmail')||t.startsWith('conectar youtube')){
  try{window.open('/auth/google','_blank')}catch(e){}
  return '🔗 Abrindo a tela oficial do Google, Senhor Chefe — tu confirma lá com teu toque, tua senha nunca passa por mim nem pelo chat.'+NL+
  'Se aparecer uma pagina minha explicando um passo unico, e porque falta ligar a chave do Google no meu servidor: me fala que eu te guio num passo so.'+NL+
  'Depois de confirmar, volta aqui e fala “contas conectadas” que eu mostro teu email ligado.';
 }
 const nomes={google:'Google (Gmail/Drive)',youtube:'YouTube',instagram:'Instagram'};
 let dados=null;
 try{const r=await fetch('/contas');if(r.ok)dados=await r.json()}catch(e){}
 if(!dados)return '🔗 Contas conectadas, Senhor Chefe: não consegui falar com meu servidor agora pra conferir. O que eu sei: nenhuma conta tua está conectada em mim ainda, e eu nunca peco nem guardo tua senha. Quando a internet voltar, fala "contas conectadas" de novo que eu confiro na hora.';
 const conectadas=(dados.conectadas||[]).map(function(c){return nomes[c]||c});
 const emailGoogle=dados.google&&dados.google.email?dados.google.email:null;
 const disponiveis=(dados.disponiveis||[]).map(function(c){return nomes[c]||c});
 const linhas=['🔗 Tuas contas na Jarves, Senhor Chefe:'];
 linhas.push(conectadas.length?('✅ Conectadas: '+conectadas.join(', ')+(emailGoogle?' ('+emailGoogle+')':'')):'❌ Nenhuma conta conectada ainda — por isso eu ainda não ajo sozinha no teu YouTube/Instagram/Gmail igual o Muse.');
 if(disponiveis.length)linhas.push('🛠️ Dá pra conectar pela tela oficial do serviço (sem me passar senha): '+disponiveis.join(', ')+'. Shopee entra depois, quando ela liberar a rota oficial pra mim.');
 linhas.push('🛡️ Regra que nao muda: conectar só na tela oficial do serviço, com teu toque; eu nunca peco senha no chat, não guardo senha, não publico nem mando nada sem tua aprovação, e tu pode revogar quando quiser no próprio serviço.');
 linhas.push('👉 Passo único teu, quando quiser: fala "conectar youtube" (ou google/instagram) que eu te levo pra tela oficial e tu só confirma lá. O resto eu faço.');
 return linhas.join(NL);
}
async function comandoIas(v,t){
 const tn=String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 if(['minhas ias','minhas ia','quais ias','quais suas ias','ia rapida','groq'].indexOf(tn)<0)return null;
 const NL=String.fromCharCode(10);
 try{
  const r=await fetch('/ias'); const j=await r.json();
  return '🤖 Minhas IAs, Senhor Chefe:'+NL+
  '1) Gemini — cérebro principal: pesquisa com fontes, foto, voz e assunto complexo ✅ ativa'+NL+
  '2) Groq ('+(j.groqModelo||'openai/gpt-oss-20b')+') — resposta ligeira pra pergunta curta: '+(j.groqAtiva?'✅ ativa':'⏳ pronta, falta ligar a chave grátis no Render')+NL+
  '3) Manus — DESATIVADO por ordem tua em 29/12: nao entra, nao ajuda e nao gasta nada ⛔'+NL+
  (j.groqAtiva?'Pergunta curta vai pra Groq e, se ela falhar, caio pro Gemini; se o Gemini falhar no chat ou numa tarefa em segundo plano, caio pra Groq — trabalho não para.':'Pra ligar: cria a chave grátis no console.groq.com e cola só no Render, em Environment, nome GROQ_API_KEY. Nunca manda a chave no chat. Sem ela, o Gemini segue respondendo tudo.');
 }catch(e){return '🤖 Gemini é meu cérebro principal, Senhor Chefe. A Groq grátis tá preparada pra resposta ligeira e o Manus esta desativado. Servidor não respondeu agora pra eu conferir se a Groq já foi ligada.'}
}
async function comandoStatus(v,t){
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim()};
 const tn=norm(t);
 const gatilhos=['status','teu status','seu status','status da jarves','como tu ta','como voce ta','como vc ta','painel','teu painel','diagnostico','autoteste','teste completo'];
 if(gatilhos.indexOf(tn)<0)return null;
 function contar(chave){try{const a=JSON.parse(localStorage.getItem(chave)||'[]');return Array.isArray(a)?a.length:0}catch(e){return 0}}
 function ler(chave){try{return localStorage.getItem(chave)}catch(e){return null}}
 let servidor='sem resposta agora (posso estar offline ou o Render acordando)';
 try{
  const ctrl=new AbortController();const timer=setTimeout(function(){ctrl.abort()},6000);
  const r=await fetch('/health',{signal:ctrl.signal});clearTimeout(timer);
  if(r.ok){const j=await r.json();servidor='no ar ✅ (versão '+(j.versao||'?')+')'}
 }catch(e){}
 let bateria='';
 try{if(navigator.getBattery){const b=await navigator.getBattery();bateria=String.fromCharCode(10)+'🔋 Bateria do aparelho: '+Math.round(b.level*100)+'%'+(b.charging?' (carregando)':'')}}catch(e){}
 const NL=String.fromCharCode(10);
 return '📟 Meu status, Senhor Chefe:'+NL+
 '⚙️ Jarves '+VERSAO_JARVES+' · criador e dono: Arthur Correia Pereira, o Senhor Chefe'+NL+
 '🌐 Servidor: '+servidor+NL+'👁️ Vigilância: fala “fica de olho em ...” que eu confiro de 6 em 6h e só aviso se mudar · “minhas vigilâncias” lista'+NL+'💸 Custo: só rotas grátis — Claude removido a teu pedido, nada pago'+NL+
 '📶 Internet neste aparelho: '+(navigator.onLine?'ligada':'desligada (o básico offline continua)')+NL+
 '📱 App Android de verdade: fala “app android” — o APK v85 da Jarves já está compilado (🤖 assistente padrão do celular + ⏰ alarme toca com o app fechado + bolinha abre painel por cima de qualquer tela sem interromper + escuta “Jarves” com o app fechado + 🖥️ ler tela de outros apps com a tua permissão em Acessibilidade), com o passo único pra instalar no teu celular.'+NL+'👂 Escuta “Jarves”: “ativar escuta” liga o microfone enquanto eu estiver aberta — fala “Jarves” que minha bolinha acende, eu pergunto “O que manda, Senhor Chefe?” e executo o que tu falar em seguida (também vale “Jarves, que horas são” numa frase só). “desativar escuta” desliga. “ler minha tela” lê a tela com tua permissão na hora. Honesto: com o app fechado, bolinha sobre outros apps e ler tela de outros apps só no app Android de verdade, com tuas permissões.'+NL+'📱 App Android (APK v85): compilado e assinado ✅ — 🤖 assistente padrão (fala “assistente padrão” dentro do app) + ⏰ alarme com app fechado (despertador do Android, reagenda ao reiniciar) + bolinha abre PAINEL por cima de qualquer tela sem sair do app + escuta “Jarves” com app fechado executando no painel + ler tela de outros apps (Acessibilidade, só quando tu toca); fala “app android” pro passo de instalar'+NL+
 '👂 Escuta “Jarves”: '+(window.__jarvesEscuta?'ligada 🎙️ (fala “Jarves” que eu acordo; “desativar escuta” desliga)':'desligada (fala “ativar escuta”)')+NL+
 '📥 Fila offline: '+contar('jarves-fila-offline')+' pergunta(s) guardada(s) pra mandar sozinha quando a internet voltar (fala “minha fila”)'+NL+
 '🧠 Memória neste aparelho: '+contar('jarvesMemoria')+' coisa(s) · 💬 conversa guardada: '+contar('jarves-historico')+' mensagem(ns)'+NL+
 '📝 Notas: '+contar('jarves-notas')+' · 🛒 lista: '+contar('jarves-lista')+' item(ns) · 📅 compromissos: '+contar('jarves-compromissos')+' · ⏰ alarmes: '+contar('jarves-alarmes')+NL+
 '💰 Movimentos de dinheiro guardados: '+contar('jarves-dinheiro')+NL+
 '💵 Vendas anotadas: '+contar('jarves-vendas')+' · 📒 fiados a receber: '+contar('jarves-fiados')+' · 📄 contas a pagar: '+contar('jarves-contas')+' · 📦 pedidos abertos: '+contar('jarves-pedidos')+' · 👥 clientes: '+contar('jarves-clientes')+' · 🔗 links guardados: '+contar('jarves-links')+' · 🏅 feitos anotados: '+contar('jarves-feitos')+' · 📦 produtos no estoque: '+contar('jarves-estoque')+' · 🐷 movimentos do cofrinho: '+contar('jarves-cofrinho')+' · 💡 ideias guardadas: '+contar('jarves-ideias')+' · 🎂 aniversários guardados: '+contar('jarves-aniversarios')+' · 🏠 aparelhos da casa: '+contar('jarves-casa')+NL+
 '🔊 Minha voz: '+(ler('jarves-voz')==='off'?'desligada (“volta a falar” liga)':'ligada, '+(fonteVoz()==='servidor'?'masculina de mordomo do servidor':'do aparelho — '+nomeVozAtual())+' (fala “voz masculina”, “voz do aparelho” ou “testar voz”)')+' · 🧊 holograma 3D: '+(ler('jarves-holo')==='off'?'desligado':'ligado')+NL+
 '📲 Instalada como app neste aparelho: '+((window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone?'sim ✅ (abre pelo ícone, sem barra do navegador)':'ainda não — fala “instalar jarves” que eu te guio num passo')+NL+
 '👆 Tua digital neste aparelho: '+(ler('jarvesDigital')?'registrada ✅':'ainda não registrada — fala “minha digital” pra registrar')+
 bateria+NL+
 'Fala “ajuda” pra ver tudo que eu sei fazer.';
}
// ===== v140: validacao real do APK, somente leitura =====
// Nao pede permissao nem dispara microfone/bolinha/alarme/leitura de tela.
// Le o estado nativo pela ponte e mede a latencia do servidor; entrega um
// checklist honesto e o proximo passo unico, na ordem que destrava o uso.
async function comandoTestaCelular(v,t){
 const tn=normCena(t).trim();
 const gatilhos=['testa celular','testar celular','testa meu celular','diagnostico celular','diagnostico do celular','permissoes do celular','testa o apk','testar apk'];
 if(gatilhos.indexOf(tn)<0)return null;
 const NL=String.fromCharCode(10);
 const inicio=(window.performance&&performance.now)?performance.now():Date.now();
 let saude=null,latencia=null;
 try{
  const ctrl=new AbortController();const timer=setTimeout(function(){ctrl.abort()},7000);
  const r=await fetch('/health?ts='+Date.now(),{cache:'no-store',signal:ctrl.signal});
  clearTimeout(timer);
  if(r.ok){saude=await r.json();latencia=Math.round(((window.performance&&performance.now)?performance.now():Date.now())-inicio)}
 }catch(e){}
 const linhas=['📱 Teste do celular, Senhor Chefe — só leitura, não liguei nada sozinha:'];
 linhas.push((saude?'✅':'⏳')+' Servidor: '+(saude?('no ar '+saude.versao+' · resposta em '+latencia+' ms'+(latencia>3000?' (lento: Render grátis acordando)':'')):'sem resposta agora (pode estar acordando ou sem internet)'));
 let estado=null;
 try{
  if(window.JarvesDiagnostico&&window.JarvesDiagnostico.estadoCelular)
   estado=JSON.parse(window.JarvesDiagnostico.estadoCelular());
 }catch(e){estado=null}
 if(!estado){
  linhas.push('⏳ Permissões nativas: tu está na página/PWA, então eu não enxergo microfone, bolinha, Acessibilidade nem alarme do Android.');
  linhas.push('👉 Próximo passo único: baixa em https://jarves-ia.onrender.com/jarves.apk, instala/abre e fala “testa celular” dentro dele.');
  return linhas.join(NL);
 }
 function linha(bom,texto){linhas.push((bom?'✅':'⏳')+' '+texto)}
 linha(numeroVersao(estado.versaoApp)>=numeroVersao(VERSAO_APK_ATUAL),'APK '+estado.versaoApp+' (atual '+VERSAO_APK_ATUAL+') · página '+VERSAO_JARVES+' · Android '+(estado.android||'?')+' · rede '+(estado.rede||'desconhecida'));
 linha(!!estado.microfone,'Microfone: '+(estado.microfone?'permitido':'sem permissão'));
 linha(!!estado.reconhecimentoVoz,'Reconhecimento de voz do Android: '+(estado.reconhecimentoVoz?'disponível':'indisponível neste aparelho'));
 linha(!!estado.sobreposicao,'Bolinha sobre outros apps: '+(estado.sobreposicao?'permitida':'sem permissão'));
 linha(!!estado.acessibilidade,'Ler tela (Acessibilidade): '+(estado.acessibilidade?'ligada':'desligada'));
 linha(!!estado.notificacoes,'Notificações: '+(estado.notificacoes?'permitidas':'desligadas'));
 linha(!!estado.alarmeExato,'Alarme exato com app fechado: '+(estado.alarmeExato?'permitido':'sem permissão'));
 linha(!!estado.bateriaSemRestricao,'Bateria sem restrição pra Jarves: '+(estado.bateriaSemRestricao?'sim':'não (Android pode atrasar escuta/alarme)'));
 linha(!!estado.assistentePadrao,'Assistente padrão: '+(estado.assistentePadrao?'Jarves':'outro app'));
 let prox=null;
 if(numeroVersao(estado.versaoApp)<numeroVersao(VERSAO_APK_ATUAL))prox='baixa https://jarves-ia.onrender.com/jarves.apk e instala o APK '+VERSAO_APK_ATUAL+' por cima, sem apagar dados';
 else if(!estado.microfone)prox='toca em 🎤 Áudio e permite o microfone; depois fala “testa celular” de novo';
 else if(!estado.sobreposicao)prox='liga “permitir sobre outros apps” pra Jarves e volta';
 else if(!estado.acessibilidade)prox='liga Jarves em Configurações → Acessibilidade → Apps instalados';
 else if(!estado.notificacoes)prox='permite notificações da Jarves';
 else if(!estado.alarmeExato)prox='permite alarmes e lembretes exatos pra Jarves';
 else if(!estado.bateriaSemRestricao)prox='tira a Jarves da otimização de bateria';
 else if(!estado.assistentePadrao)prox='fala “assistente padrão” e escolhe a Jarves';
 linhas.push(prox?('👉 Próximo passo único: '+prox+'.'):'🏆 Permissões principais de pé. Agora testa de verdade: 🎤 Áudio, bolinha, “alarme em 1 minuto” e Ler tela.');
 return linhas.join(NL);
}

// ===== v109: autoteste completo =====
// Um comando confere o nucleo inteiro e diz, sem enrolacao, o que esta
// de pe, o que esta pendente e qual e o proximo passo unico.
async function comandoAutoteste(v,t){
 const tn=normCena(t).trim();
 const gatilhos=['testa tudo','autoteste','teste completo','testa a jarves','testar tudo','conferir tudo','diagnostico completo','como tu esta de verdade'];
 if(gatilhos.indexOf(tn)<0)return null;
 const NL=String.fromCharCode(10);
 const linhas=[]; let ok=0,total=0,prox=null;
 function marca(bom,texto,passo){
  total++;
  if(bom){ok++;linhas.push('✅ '+texto)}
  else{linhas.push('⏳ '+texto);if(!prox&&passo)prox=passo}
 }
 function contar(chave){try{const a=JSON.parse(localStorage.getItem(chave)||'[]');return Array.isArray(a)?a.length:0}catch(e){return 0}}
 function lerTxt(chave){try{return localStorage.getItem(chave)}catch(e){return null}}
 async function pegar(url){
  try{
   const ctrl=new AbortController();const timer=setTimeout(function(){ctrl.abort()},7000);
   const r=await fetch(url+'?ts='+Date.now(),{cache:'no-store',signal:ctrl.signal});clearTimeout(timer);
   if(!r.ok)return null;return await r.json();
  }catch(e){return null}
 }
 marca(!!navigator.onLine,'Internet neste aparelho: '+(navigator.onLine?'ligada':'desligada (o basico offline continua)'),'liga a internet/Wi-Fi e fala “testa tudo” de novo');
 const saude=await pegar('/health');
 marca(!!saude,'Servidor (meu computador no Render): '+(saude?('no ar, versao '+(saude.versao||'?')):'sem resposta agora — pode estar acordando'),'espera uns 30 segundos e fala “testa tudo” de novo');
 if(saude)marca(saude.versao===VERSAO_JARVES,'Pagina e servidor na mesma versao: pagina '+VERSAO_JARVES+' · servidor '+(saude.versao||'?'),'fala “atualizar jarves” que eu limpo o cache velho e recarrego');
 const diag=await pegar('/diagnostico');
 marca(!!diag,'Memoria do servidor: '+(diag?((diag.memoria.fatos||0)+' fato(s), '+(diag.memoria.rotinas||0)+' rotina(s), '+(diag.memoria.tarefasPendentes||0)+' tarefa(s) pendente(s)'):'nao conferida agora'),'fala “sincroniza memoria” com internet que eu reenvio tudo do aparelho');
 const ias=await pegar('/ias');
 marca(!!ias,'Cerebro Gemini: '+(ias?'ativo (pesquisa, foto, voz, assunto complexo)':'nao conferido agora'),'espera o servidor acordar e testa de novo');
 if(ias)marca(!!ias.groqAtiva,'Groq gratis (resposta ligeira): '+(ias.groqAtiva?'ativa':'pronta, falta ligar a chave gratis no Render — sem ela o Gemini responde tudo'),'se quiser a Groq: chave gratis no console.groq.com colada so no Render (GROQ_API_KEY), nunca no chat');
 const memLocal=contar('jarvesMemoria');
 marca(memLocal>0,'Memoria neste aparelho: '+memLocal+' coisa(s) guardada(s) (restaura o servidor sozinha ao abrir)','fala “lembra que ...” alguma coisa tua que eu guardo pra sempre');
 const fila=contar('jarves-fila-offline');
 marca(fila===0,'Fila offline: '+(fila===0?'vazia, nada esperando internet':fila+' pergunta(s) esperando a internet voltar'),'com internet, fala “minha fila” que eu mando tudo sozinha');
 marca(true,'Rotinas automaticas neste aparelho: '+contar('jarves-rotinas')+' (disparam todo dia no servidor)');
 let casa=[];try{casa=JSON.parse(localStorage.getItem('jarves-casa')||'[]')}catch(e){}
 const permitidos=casa.filter(function(x){return x.permitido}).length;
 let aprovCasa=true;try{const ac=JSON.parse(localStorage.getItem('jarves-casa-aprovacao-geral')||'null');if(ac&&ac.aprovado===false)aprovCasa=false}catch(e){}
 marca(casa.length>0,'Casa no Wi-Fi: '+casa.length+' aparelho(s) cadastrado(s), '+permitidos+' aprovado(s)'+(aprovCasa?' · aprovacao geral registrada':' · aprovacao geral revogada'),'no app Android, no Wi-Fi de casa, fala “conectar casa tudo”');
 marca(lerTxt('jarves-voz')!=='off','Minha voz: '+(lerTxt('jarves-voz')==='off'?'desligada':'ligada ('+(fonteVoz()==='servidor'?'masculina de mordomo do servidor':'do aparelho')+')'),'fala “volta a falar” que eu ligo a voz de novo');
 marca(!!window.__jarvesEscuta,'Escuta “Jarves”: '+(window.__jarvesEscuta?'ligada, fala “Jarves” que eu acordo':'desligada'),'fala “ativar escuta” e permite o microfone');
 const instalada=(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone;
 marca(!!instalada,'Instalada como app neste aparelho: '+(instalada?'sim, abre pelo icone':'ainda nao'),'fala “instalar jarves” que eu te guio num passo');
 marca(!!lerTxt('jarvesDigital'),'Tua digital registrada neste aparelho: '+(lerTxt('jarvesDigital')?'sim':'ainda nao'),'fala “minha digital” aqui na Jarves e registra com teu dedo');
 const ponte=!!window.JarvesAndroid;
 marca(ponte,'App Android de verdade (bolinha em qualquer tela, ler tela, casa, alarme fechado): '+(ponte?'tu esta dentro dele agora':'tu esta na pagina — isso so o APK faz'),'fala “app android”, instala o APK e abre por ele');
 const nota=Math.round(ok/total*100);
 return ['🩺 Autoteste da Jarves '+VERSAO_JARVES+', Senhor Chefe — '+ok+' de '+total+' de pe ('+nota+'%):']
  .concat(linhas)
  .concat([prox?('👉 Proximo passo unico: '+prox+'.'):'🏆 Tudo de pe, Senhor Chefe. Manda a proxima ordem.'])
  .join(NL);
}

function comandoBusca(v,t){
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'')};
 const tn=norm(t);
 if(tn==='procura'||tn==='busca'||tn==='acha'||tn==='procurar'||tn==='buscar')return '🔎 Me diz o que procurar, Senhor Chefe: “procura aniversário” — eu busco na tua memória, notas, lista, compromissos, conversa, vendas, fiados, contas, pedidos, clientes, links e estoque guardados, mesmo offline.';
 const m=/^(procura|procurar|busca|buscar|acha|achar)\\s+(?:por\\s+)?(.+)$/.exec(tn);
 if(!m)return null;
 const termo=m[2].trim();
 if(termo.length<2)return '🔎 Termo muito curto, Senhor Chefe. Fala assim: “procura aniversário”.';
 function ler(chave){try{const a=JSON.parse(localStorage.getItem(chave)||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
 function textoDe(x){if(typeof x==='string')return x;if(!x)return '';if(x.tipo==='guardou'||x.tipo==='tirou')return 'cofrinho — '+(x.tipo==='tirou'?'tirou ':'guardou ')+'R$ '+Number(x.valor||0).toFixed(2).replace('.',',')+(x.desc?' ('+x.desc+')':'');if(x.produto&&x.qtd!==undefined)return x.produto+' — estoque: '+x.qtd+' unidade(s)'+(x.custo?' (custo R$ '+Number(x.custo).toFixed(2).replace('.',',')+' cada)':'')+(x.qtd<=2?' ⚠️ baixo':'');if(x.produto)return x.produto+' — R$ '+Number(x.valor||0).toFixed(2).replace('.',',')+(x.comissao?' (comissão R$ '+Number(x.comissao).toFixed(2).replace('.',',')+')':'')+' em '+(x.data||'');if(x.dia&&x.mes)return 'aniversário de '+x.nome+' — '+String(x.dia).padStart(2,'0')+'/'+String(x.mes).padStart(2,'0')+(x.ano?'/'+x.ano:'');if(x.texto&&x.feita!==undefined)return 'ideia '+(x.feita?'feita':'aberta')+': '+x.texto;if(x.tipo&&x.texto)return x.tipo+' — feito: '+x.texto;if(x.url)return x.nome+' — link guardado: '+x.url;if(x.interesse!==undefined||x.fone!==undefined)return x.nome+' — cliente'+(x.fone?' · '+x.fone:'')+(x.interesse?' · quer: '+x.interesse:'');if(x.item)return x.nome+' — pedido: '+x.item+' — R$ '+Number(x.valor||0).toFixed(2).replace('.',',')+(x.entrega?' (entrega '+x.entrega.split('-').reverse().join('/')+')':' (sem data de entrega)');if(x.conta)return x.conta+' — R$ '+Number(x.valor||0).toFixed(2).replace('.',',')+(x.vencimento?' (vence '+x.vencimento.split('-').reverse().join('/')+')':' (sem vencimento)');if(x.nome)return x.nome+' — '+(x.servico||'')+' — R$ '+Number(x.valor||0).toFixed(2).replace('.',',')+' (desde '+(x.data||'')+')';return String(x.texto||x.t||x.fact||'')}
 const fontes=[
  ['🧠 Memória',ler('jarvesMemoria')],
  ['📝 Notas',ler('jarves-notas')],
  ['🛒 Lista',ler('jarves-lista')],
  ['📅 Compromissos',ler('jarves-compromissos')],
  ['💬 Conversa',ler('jarves-historico')],
  ['💵 Vendas',ler('jarves-vendas')],
  ['📒 Fiados',ler('jarves-fiados')],
  ['📄 Contas a pagar',ler('jarves-contas')],
  ['📦 Pedidos',ler('jarves-pedidos')],
  ['👥 Clientes',ler('jarves-clientes')],
  ['🔗 Links guardados',ler('jarves-links')],
  ['🏅 Feitos do placar',ler('jarves-feitos')],
  ['📦 Estoque',ler('jarves-estoque')],
  ['🐷 Cofrinho',ler('jarves-cofrinho')],
  ['💡 Ideias',ler('jarves-ideias')],
  ['🎂 Aniversários',ler('jarves-aniversarios')],
  ['🏠 Casa (aparelhos)',ler('jarves-casa')]
 ];
 const NL=String.fromCharCode(10);const linhas=[];let total=0;
 for(const f of fontes){
  const achados=[];
  for(const x of f[1]){
   const tx=textoDe(x);
   if(tx&&norm(tx)!==tn&&norm(tx).indexOf(termo)>=0&&achados.indexOf(tx)<0)achados.push(tx);
  }
  if(achados.length){total+=achados.length;linhas.push(f[0]+':');achados.slice(0,5).forEach(function(tx){linhas.push('• '+(tx.length>140?tx.slice(0,140)+'…':tx))});if(achados.length>5)linhas.push('• …e mais '+(achados.length-5))}
 }
 if(!total)return '🔎 Não achei “'+termo+'” na tua memória, notas, lista, compromissos, conversa, vendas, fiados, contas, pedidos, clientes, links nem estoque guardados, Senhor Chefe. Se quiser guardar: “guarda que ...” ou “anota ...”.';
 return '🔎 Achei '+total+' coisa(s) com “'+termo+'”, Senhor Chefe:'+NL+linhas.join(NL);
}
async function comandoMemoriaSync(v,t){
 if(t==='sincroniza memória'||t==='sincroniza memoria'||t==='sincronizar memória'||t==='status da memória'||t==='status da memoria'||t==='memória do servidor'||t==='memoria do servidor')return await sincronizarMemoria(false);
 function lerLocal(){try{return JSON.parse(localStorage.getItem('jarvesMemoria')||'[]')}catch(e){return[]}}
 function gravarLocal(a){try{localStorage.setItem('jarvesMemoria',JSON.stringify(a))}catch(e){}}
 const chave=function(x){return String(x).toLowerCase().trim().replace(/\\s+/g,' ')};
 async function servidor(){try{const r=await fetch('/memory');const j=await r.json();return (j.facts||[]).map(function(f){return f.fact})}catch(e){return null}}
 const mg=/^(guarda que|guardar que|aprende que|aprender que|lembra que|lembrar que)\\s+(.+)$/.exec(t);
 if(mg){
  const fato=v.replace(/^(guarda que|guardar que|aprende que|aprender que|lembra que|lembrar que)\\s+/i,'').trim();
  if(!fato)return 'Me diz o que guardar, Senhor Chefe: “guarda que meu aniversário é dia 10”.';
  const local=lerLocal();const jaLocal=local.some(function(x){return chave(x)===chave(fato)});
  if(!jaLocal){local.push(fato);gravarLocal(local)}
  try{const lap=JSON.parse(localStorage.getItem('jarvesEsquecidos')||'[]').filter(function(e){const _e=String((e&&e.chave)||e||'');return !(chave(fato)===_e||chave(fato).indexOf(_e)>=0)});localStorage.setItem('jarvesEsquecidos',JSON.stringify(lap))}catch(e){} // v188: reaprender limpa lapide; v211: lapide pode ter carimbo
  let noServidor=null;
  try{const r=await fetch('/memory/fact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fact:fato})});noServidor=r.ok}catch(e){noServidor=false}
  if(jaLocal&&noServidor)return '🧠 Isso eu já lembrava, Senhor Chefe — não repeti: '+fato;
  return noServidor?'🧠 Guardado no aparelho e no servidor, Senhor Chefe: '+fato+'\\nFala “o que tu lembra” pra conferir.':'🧠 Guardado neste aparelho, Senhor Chefe (servidor não respondeu agora): '+fato;
 }
 if(t==='o que tu lembra'||t==='minha memória'||t==='minha memoria'||t==='o que você lembra'||t==='o que voce lembra'){
  const local=lerLocal();const serv=await servidor();
  const vistos={};const tudo=[];
  let lapLembra=[];try{lapLembra=JSON.parse(localStorage.getItem('jarvesEsquecidos')||'[]')}catch(e){}
  local.concat(serv||[]).forEach(function(x){const k=chave(x);const esq=lapLembra.some(function(e){const _e=String((e&&e.chave)||e||'');return k===_e||k.indexOf(_e)>=0});if(k&&!vistos[k]&&!esq){vistos[k]=1;tudo.push(x)}}); // v188
  if(serv===null)return tudo.length?'🧠 Eu lembro (só do aparelho agora, servidor não respondeu), Senhor Chefe:\\n• '+tudo.join('\\n• '):'🧠 Ainda não guardei nada, Senhor Chefe. Fala: “guarda que ...”';
  // sincroniza: o que só está no servidor desce pro aparelho
  gravarLocal(tudo);
  return tudo.length?'🧠 Eu lembro de '+tudo.length+' coisa(s), Senhor Chefe (aparelho + servidor, sem repetir):\\n• '+tudo.join('\\n• ')+'\\nPra apagar uma: “esquece ...”':'🧠 Ainda não guardei nada, Senhor Chefe. Fala: “guarda que ...”';
 }
 const me=/^esquece\\s+(.+)$/.exec(t);
 if(me){
  const alvo=me[1].trim();
  const local=lerLocal();const ficam=local.filter(function(x){return chave(x).indexOf(chave(alvo))<0});
  const tirouLocal=local.length-ficam.length;gravarLocal(ficam);
  try{const lap=JSON.parse(localStorage.getItem('jarvesEsquecidos')||'[]').filter(function(e){return String((e&&e.chave)||e||'')!==chave(alvo)});lap.push({chave:chave(alvo),at:new Date().toISOString()});localStorage.setItem('jarvesEsquecidos',JSON.stringify(lap.slice(-200)))}catch(e){} // v188: lapide local; v211: com carimbo, esquecer de novo vence reaprendido
  let tirouServ=0,servOk=false;
  try{const r=await fetch('/memory/forget',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fact:alvo})});const j=await r.json();servOk=r.ok;tirouServ=j.removed||0}catch(e){}
  if(!tirouLocal&&!tirouServ)return '🧠 Não achei isso na minha memória, Senhor Chefe: '+alvo+'\\nFala “o que tu lembra” pra ver o que tem.';
  return '🧠 Esquecido, Senhor Chefe: tirei '+(tirouLocal+tirouServ>1?(tirouLocal+' do aparelho e '+tirouServ+' do servidor'):'da memória')+' — “'+alvo+'”.'+(servOk?'':' (servidor não respondeu; apaguei do aparelho)');
 }
 return null;
}
function comandoComparador(v,t){
 const ajuda='⚖️ Comparador de preço, Senhor Chefe (offline):\\n“compara 500g 12,90 com 1kg 22,90”\\n“compara 12,90 500g com 22,90 1kg” (a ordem não importa)\\n“compara 350ml 4,50 com 2l 9,90” · “compara 6 un 18,00 com 12 un 30,00”\\n“preço por unidade 12,90 500g” mostra o preço unitário de um produto só.\\nEu digo qual compensa e quanto tu economiza.';
 if(t==='compara'||t==='comparador'||t==='comparar'||t==='qual compensa'||t==='preço por unidade'||t==='preco por unidade')return ajuda;
 const num=function(x){return parseFloat(String(x).replace(/\\./g,'').replace(',','.'))};
 const rs=function(x){return 'R$ '+x.toFixed(2).replace('.',',')};
 const UN={'g':['peso',1,'g'],'grama':['peso',1,'g'],'gramas':['peso',1,'g'],'kg':['peso',1000,'g'],'quilo':['peso',1000,'g'],'quilos':['peso',1000,'g'],'ml':['volume',1,'ml'],'l':['volume',1000,'ml'],'litro':['volume',1000,'ml'],'litros':['volume',1000,'ml'],'un':['unidade',1,'un'],'unidade':['unidade',1,'un'],'unidades':['unidade',1,'un']};
 function lado(txt){
  const m=/(\\d+(?:[.,]\\d+)?)\\s*(gramas?|kg|quilos?|g|ml|litros?|l|unidades?|un)\\b/.exec(txt);
  if(!m)return null;
  const resto=txt.replace(m[0],' ');
  const pm=/(\\d+(?:[.,]\\d+)?)/.exec(resto);
  if(!pm)return null;
  const u=UN[m[2]];const qtd=num(m[1])*u[1];const preco=num(pm[1]);
  if(!(qtd>0&&preco>0))return null;
  return {familia:u[0],base:u[2],qtd:qtd,preco:preco,unit:preco/qtd,rotulo:m[1].replace('.',',')+m[2]};
 }
 function porCem(x){return x.base==='un'?rs(x.unit)+' por unidade':rs(x.unit*100)+' por 100'+x.base}
 const corpo=t.replace(/^(compara|comparar|comparador|qual compensa|preço por unidade|preco por unidade)\\s+/,'');
 if(corpo===t)return null;
 const partes=corpo.split(/\\s+(?:com|vs|versus|ou)\\s+/);
 if(partes.length===1){
  const a=lado(partes[0]);if(!a)return null; // v227: comparar sem numeros e pergunta pro Gemini
  let r='⚖️ '+a.rotulo+' por '+rs(a.preco)+', Senhor Chefe:\\n💰 '+porCem(a);
  if(a.base!=='un')r+='\\n💰 '+rs(a.unit*1000)+' por '+(a.base==='g'?'1kg':'1l');
  return r+'\\nCompara com outro: “compara '+a.rotulo+' '+rs(a.preco).replace('R$ ','')+' com 1kg 22,90”.';
 }
 const a=lado(partes[0]),b=lado(partes[1]);
 if(!a||!b)return null; // v227
 if(a.familia!==b.familia)return '⚖️ Não dá pra comparar '+a.rotulo+' com '+b.rotulo+', Senhor Chefe: um é '+a.familia+' e o outro é '+b.familia+'. Compara peso com peso, volume com volume, unidade com unidade.';
 const vence=a.unit<b.unit?a:b, perde=vence===a?b:a;
 if(Math.abs(a.unit-b.unit)<0.0000001)return '⚖️ Empate, Senhor Chefe: '+a.rotulo+' por '+rs(a.preco)+' e '+b.rotulo+' por '+rs(b.preco)+' saem pelo mesmo preço unitário ('+porCem(a)+'). Leva o que tu precisar.';
 const ecoPct=(perde.unit-vence.unit)/perde.unit*100;
 const ecoMesmo=(perde.unit-vence.unit)*perde.qtd;
 return '⚖️ Comparando, Senhor Chefe:\\n1) '+a.rotulo+' por '+rs(a.preco)+' = '+porCem(a)+'\\n2) '+b.rotulo+' por '+rs(b.preco)+' = '+porCem(b)+'\\n✅ Compensa o de '+vence.rotulo+' ('+rs(vence.preco)+'): '+ecoPct.toFixed(1).replace('.',',')+'% mais barato no preço unitário.\\n💰 Na quantidade do outro ('+perde.rotulo+') tu economiza '+rs(ecoMesmo)+'.';
}
function comandoSemana(v,t){
 if(!(t==='minha semana'||t==='relatório da semana'||t==='relatorio da semana'||t==='resumo da semana'||t==='como foi minha semana'||t==='minha semana em resumo'))return null;
 function ler(k){try{return JSON.parse(localStorage.getItem(k)||'[]')}catch(e){return []}}
 function brl(x){return 'R$ '+Number(x||0).toFixed(2).replace('.',',')}
 const NL=String.fromCharCode(10);const agora=Date.now();const ini=agora-7*864e5;
 const L=[];L.push('📊 Tua semana, Senhor Chefe — últimos 7 dias (offline, deste aparelho):');
 const mov=ler('jarves-dinheiro');let ganhou=0,gastou=0,maior=null,nSem=0;
 mov.forEach(function(x){if(x.at>=ini){nSem++;if(x.tipo==='gasto'){gastou+=x.valor;if(!maior||x.valor>maior.valor)maior=x}else ganhou+=x.valor}});
 L.push('💰 Dinheiro: ganhou '+brl(ganhou)+' · gastou '+brl(gastou)+' · sobrou '+brl(ganhou-gastou)+' ('+nSem+' movimento(s) na semana).');
 if(maior)L.push('🧾 Maior gasto: '+brl(maior.valor)+(maior.desc?' — '+maior.desc:'')+' em '+new Date(maior.at).toLocaleDateString('pt-BR')+'.');
 else L.push('🧾 Nenhum gasto registrado na semana. Fala: gastei 20 no mercado.');
 const comp=ler('jarves-compromissos').filter(function(x){return x.at>=agora-864e5&&x.at<=agora+7*864e5}).sort(function(a,b){return a.at-b.at});
 L.push(comp.length?'📅 Compromissos até 7 dias: '+comp.map(function(x){return new Date(x.at).toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'})+' '+horaTxt(x.at)+' '+x.texto}).join('; '):'📅 Nenhum compromisso nos próximos 7 dias.');
 const futuros=alarmes.filter(function(a){return a.at>agora}).sort(function(a,b){return a.at-b.at});
 L.push(futuros.length?'⏰ Alarmes marcados: '+futuros.map(function(a){return horaTxt(a.at)+(a.label?' ('+a.label+')':'')}).join('; '):'⏰ Nenhum alarme marcado.');
 const lista=ler('jarves-lista');L.push(lista.length?'🛒 Lista de compras ('+lista.length+'): '+lista.join(', '):'🛒 Lista de compras vazia.');
 const pedidos=ler('jarves-pedidos');const atrasados=pedidos.filter(function(x){return x.entrega&&x.entrega<hojeIso});const entregaHoje=pedidos.filter(function(x){return x.entrega===hojeIso});const proxP=pedidos.filter(function(x){return x.entrega&&x.entrega>hojeIso}).sort(function(a,b){return a.entrega<b.entrega?-1:1})[0];
 linhas.push(!pedidos.length?'📦 Nenhum pedido aberto. Fala: pedido João fone 49,90 entrega 28/12.':(atrasados.length?'⚠️ Pedido(s) ATRASADO(s): '+atrasados.map(function(x){return x.nome+' ('+x.item+', era '+x.entrega.split('-').reverse().join('/')+')'}).join(', ')+'. Fala “meus pedidos”.':'')+(entregaHoje.length?'📦 Entrega HOJE: '+entregaHoje.map(function(x){return x.nome+' ('+x.item+' '+brl(x.valor)+')'}).join(', ')+'. ':'')+(!atrasados.length&&!entregaHoje.length?(proxP?'📦 Próxima entrega: '+proxP.nome+' ('+proxP.item+') em '+proxP.entrega.split('-').reverse().join('/')+'.':'📦 '+pedidos.length+' pedido(s) aberto(s) sem data de entrega.'):(proxP?' Próxima: '+proxP.nome+' em '+proxP.entrega.split('-').reverse().join('/')+'.':'')));
 const cofD=ler('jarves-cofrinho');const cofSaldo=cofD.reduce(function(s2,x){return s2+(x.tipo==='tirou'?-x.valor:x.valor)},0);let cofMeta=0;try{cofMeta=Number(localStorage.getItem('jarves-cofrinho-meta')||0)||0}catch(e){}linhas.push(!cofD.length&&!cofMeta?'🐷 Cofrinho vazio. Quer juntar pra algo? Fala: cofrinho meta 500.':'🐷 Cofrinho: '+brl(cofSaldo)+(cofMeta?' de '+brl(cofMeta)+' ('+Math.min(100,Math.round(cofSaldo/cofMeta*100))+'%)'+(cofSaldo>=cofMeta?' 🏆 meta batida!':' · faltam '+brl(cofMeta-cofSaldo)):' sem meta definida')+'.');
 const estoqueD=ler('jarves-estoque');const baixoE=estoqueD.filter(function(x){return x.qtd<=2});linhas.push(!estoqueD.length?'📦 Estoque vazio anotado. Tem produto em mãos? Fala: estoque fone 10.':'📦 Estoque: '+estoqueD.length+' produto(s), '+estoqueD.reduce(function(s2,x){return s2+x.qtd},0)+' unidade(s)'+(baixoE.length?' · ⚠️ baixo/zerado: '+baixoE.map(function(x){return x.produto+' ('+x.qtd+')'}).join(', '):' · nenhum baixo')+'.');
 const notas=ler('jarves-notas');L.push(notas.length?'📝 Notas ('+notas.length+'): '+notas.slice(-3).map(function(x){return x.texto}).join('; '):'📝 Nenhuma nota.');
 const mem=ler('jarvesMemoria');L.push('🧠 Memória neste aparelho: '+mem.length+' coisa(s) guardada(s).');
 const vendas=ler('jarves-vendas');const vSem=vendas.filter(function(x){const pp=String(x.data||'').split('/');if(pp.length!==3)return false;const dt=new Date(+pp[2],+pp[1]-1,+pp[0]).getTime();return dt>=ini-864e5});const vTot=vSem.reduce(function(s2,x){return s2+(x.valor||0)},0);const vCom=vSem.reduce(function(s2,x){return s2+(x.comissao||0)},0);
 L.push(vSem.length?'💵 Vendas na semana: '+vSem.length+' · '+brl(vTot)+' vendidos · comissão '+brl(vCom)+'.':'💵 Nenhuma venda anotada na semana. Vendeu? Fala: vendi produto valor comissão valor.');
 const fiados=ler('jarves-fiados');const fTot=fiados.reduce(function(s2,x){return s2+(x.valor||0)},0);
 L.push(fiados.length?'📒 Fiados a receber: '+brl(fTot)+' de '+fiados.length+' pessoa(s) ('+fiados.map(function(x){return x.nome+' '+brl(x.valor)}).join(', ')+').':'📒 Ninguém te devendo anotado.');
 const contas=ler('jarves-contas');const limite=new Date(agora+7*864e5);const limIso=limite.getFullYear()+'-'+String(limite.getMonth()+1).padStart(2,'0')+'-'+String(limite.getDate()).padStart(2,'0');const cSem=contas.filter(function(x){return x.vencimento&&x.vencimento<=limIso}).sort(function(a,b){return a.vencimento<b.vencimento?-1:1});const cTot=cSem.reduce(function(s2,x){return s2+(x.valor||0)},0);
 L.push(cSem.length?'📄 Contas vencidas ou vencendo em 7 dias: '+cSem.map(function(x){return x.conta+' '+brl(x.valor)+' ('+x.vencimento.split('-').reverse().join('/')+')'}).join(', ')+' · total '+brl(cTot)+'.':'📄 Nenhuma conta vencendo nos próximos 7 dias.');
 L.push('Copiei o relatório pra tu colar onde quiser, Senhor Chefe.');
 const texto=L.join(NL);
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return texto;
}
function comandoStories(v,t){
 if(t==='stories'||t==='story'||t==='sequencia de stories'||t==='sequência de stories')return '📱 Stories de venda, Senhor Chefe (offline):\\n“stories fone bluetooth sem fio 49,90”\\n“meus stories” mostra os últimos que gerei.\\nMonto a sequência de 5 telas (dor, achado, preço, prova, chamada) pra postar no Instagram/WhatsApp e copio tudo.';
 if(t==='meus stories'||t==='meu stories'||t==='ultimos stories'||t==='últimos stories'){let u='';try{u=localStorage.getItem('jarves-stories')||''}catch(e){}return u?'📱 Teus últimos stories guardados, Senhor Chefe:\\n\\n'+u:'📱 Ainda não gerei stories neste aparelho. Fala: “stories fone bluetooth sem fio 49,90”.'}
 const m=/^(?:stories|story)\\s+(?:de\\s+|do\\s+|para\\s+|pra\\s+)?(.+)$/.exec(t);
 if(!m)return null;
 let resto=(m[1]||'').trim();let preco='';
 const mp=/(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais|r\\$)?$/.exec(resto);
 if(mp&&resto.length>mp[0].length+2){preco=mp[1].replace('.',',');if(!/,\\d{2}$/.test(preco))preco=preco+',00';resto=resto.slice(0,mp.index).trim()}
 if(!resto||resto.length<3)return null;
 const prod=resto.charAt(0).toUpperCase()+resto.slice(1);
 const telas=[
  '1️⃣ Pergunta (enquete): “Tu também sofre com isso em casa? 👀” — enquete SIM / MUITO',
  '2️⃣ Achado: “Achei esse '+resto+' e tinha que mostrar 🏠” — foto/vídeo do produto na mão',
  '3️⃣ Preço: “'+prod+(preco?' por só R$ '+preco:' com preço bom')+' 🔥” — preço grande na tela',
  '4️⃣ Prova: “Olha funcionando 👇” — vídeo curto usando, sem enrolação',
  '5️⃣ Chamada: “Link tá na bio / responde EU QUERO que mando 💬” — seta pra baixo'
 ];
 const texto=telas.join('\\n');
 try{localStorage.setItem('jarves-stories',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '📱 Sequência de 5 stories pronta, Senhor Chefe (offline) — já copiei tudo pra colar:\\n\\n'+texto+'\\n\\nPosta um atrás do outro, mesmo fundo, e confere o preço no link antes. “meus stories” mostra de novo.';
}
function comandoGancho(v,t){
 if(t==='gancho'||t==='ganchos'||t==='gancho video'||t==='gancho de video'||t==='gancho de vídeo')return '🎣 Ganchos de abertura do vídeo, Senhor Chefe (offline):\\n“gancho fone bluetooth sem fio 49,90”\\n“meu gancho” mostra os últimos que gerei.\\nMonto 5 frases pros primeiros 3 segundos do Shorts/Reels/Kwai, pra pessoa não passar direto, e copio a 1ª.';
 if(t==='meu gancho'||t==='meus ganchos'||t==='ultimo gancho'||t==='último gancho'){let u='';try{u=localStorage.getItem('jarves-gancho')||''}catch(e){}return u?'🎣 Teus últimos ganchos guardados, Senhor Chefe:\\n\\n'+u:'🎣 Ainda não gerei gancho neste aparelho. Fala: “gancho fone bluetooth sem fio 49,90”.'}
 const m=/^gancho\\s+(?:de\\s+|do\\s+|para\\s+|pra\\s+)?(.+)$/.exec(t);
 if(!m)return null;
 let resto=(m[1]||'').trim();let preco='';
 const mp=/(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais|r\\$)?$/.exec(resto);
 if(mp&&resto.length>mp[0].length+2){preco=mp[1].replace('.',',');if(!/,\\d{2}$/.test(preco))preco=preco+',00';resto=resto.slice(0,mp.index).trim()}
 if(!resto||resto.length<3)return null;
 const prod=resto.charAt(0).toUpperCase()+resto.slice(1);
 const lista=[
  'Para tudo! Esse '+resto+(preco?' por R$ '+preco:'')+' tu precisa ver 👀',
  'Tu ainda não tem '+resto+'? Olha isso aqui 👇',
  'Achei o '+resto+' que o povo tá procurando'+(preco?' — R$ '+preco:'')+' 🔥',
  'Não compra '+resto+' antes de ver esse vídeo ⚠️',
  prod+' bom e barato existe, e eu achei pra ti 🏠'
 ];
 const texto=lista.map(function(x,i){return (i+1)+'. '+x}).join('\\n');
 try{localStorage.setItem('jarves-gancho',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(lista[0])}catch(e){}
 return '🎣 5 ganchos prontos, Senhor Chefe (offline) — o 1º já copiei pra colar:\\n\\n'+texto+'\\n\\nFala o gancho nos primeiros 3 segundos e põe o mesmo texto grande na tela do vídeo. Confere o preço no link antes de gravar. “meu gancho” mostra de novo.';
}
function comandoDescricao(v,t){
 if(t==='descrição'||t==='descricao'||t==='descrição youtube'||t==='descricao youtube'||t==='descrição do youtube'||t==='descricao do youtube')return '▶️ Descrição do YouTube pronta, Senhor Chefe (offline):\\n“descrição youtube fone bluetooth sem fio 49,90”\\n“minha descrição” mostra a última que gerei.\\nMonto descrição com chamada pro teu link, capítulos e hashtags, e copio pra colar. Troca o [cola teu link] pelo teu link de afiliado.';
 if(t==='minha descrição'||t==='minha descricao'||t==='ultima descrição'||t==='última descrição'){let u='';try{u=localStorage.getItem('jarves-descricao')||''}catch(e){}return u?'▶️ Tua última descrição guardada, Senhor Chefe:\\n\\n'+u:'▶️ Ainda não gerei descrição neste aparelho. Fala: “descrição youtube fone bluetooth sem fio 49,90”.'}
 const m=/^descri[cç][aã]o\\s+(?:youtube\\s+|do youtube\\s+|yt\\s+)?(.+)$/.exec(t);
 if(!m)return null;
 let resto=(m[1]||'').trim();let preco='';
 const mp=/(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais|r\\$)?$/.exec(resto);
 if(mp&&resto.length>mp[0].length+2){preco=mp[1].replace('.',',');if(!/,\\d{2}$/.test(preco))preco=preco+',00';resto=resto.slice(0,mp.index).trim()}
 if(!resto||resto.length<3)return null;
 const prod=resto.charAt(0).toUpperCase()+resto.slice(1);
 const tags=resto.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9 ]/g,' ').split(/\\s+/).filter(function(x){return x.length>2}).slice(0,5).map(function(x){return '#'+x}).join(' ');
 const texto='🛍️ '+prod+(preco?' por R$ '+preco+' (confere o preço atual no link, pode mudar)':'')+'\\n\\n👉 Compra pelo meu link: [cola teu link]\\n\\nAchei esse achadinho pra ti, Senhor Chefe. Confere preço, frete e prazo na loja antes de fechar. Se te ajudou, se inscreve no canal que todo dia tem achadinho novo pra casa.\\n\\n⏱️ Capítulos:\\n00:00 O achadinho\\n00:10 Preço e onde comprar\\n00:20 Vale a pena?\\n\\n'+(tags?tags+' ':'')+'#achadinhos #oferta #achadinhospracasa';
 try{localStorage.setItem('jarves-descricao',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '▶️ Descrição do YouTube pronta e copiada, Senhor Chefe (offline):\\n\\n'+texto+'\\n\\nCola na descrição do vídeo e troca o [cola teu link] pelo teu link. “minha descrição” mostra de novo.';
}
function comandoBio(v,t){
 if(t==='bio'||t==='bio loja'||t==='bio instagram'||t==='cria bio'||t==='faz bio')return '🪪 Bio pronta da loja, Senhor Chefe (offline):\\n“bio achadinhos pra casa”\\n“bio instagram achadinhos pra casa”\\n“minha bio” mostra a última que gerei.\\nMonto 3 opções curtas com chamada pro teu link e copio a 1ª pra colar.';
 if(t==='minha bio'||t==='minhas bios'){let u='';try{u=localStorage.getItem('jarves-bio')||''}catch(e){}return u?'🪪 Tua última bio guardada, Senhor Chefe:\\n\\n'+u:'🪪 Ainda não gerei bio neste aparelho. Fala: “bio achadinhos pra casa”.'}
 const m=/^bio\\s+(?:(instagram|youtube|kwai|shopee|tiktok)\\s+)?(.+)$/.exec(t);
 if(!m)return null;
 const tema=(m[2]||'').trim();
 if(!tema||tema.length<3)return null;
 const nome=tema.charAt(0).toUpperCase()+tema.slice(1);
 const lista=[
  '🛍️ '+nome+'\\nAchadinhos úteis todo dia\\n👇 Teu link aqui embaixo',
  '🏠 '+nome+' | Ofertas pra casa\\nProduto bom, preço conferido\\n🔗 Link na bio',
  '✨ '+nome+'\\nEu acho, tu economiza\\n📩 Chama no direct · link abaixo'
 ];
 const texto=lista.map(function(x,i){return 'Opção '+(i+1)+' ('+x.length+' caracteres):\\n'+x}).join('\\n\\n');
 try{localStorage.setItem('jarves-bio',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(lista[0])}catch(e){}
 return '🪪 3 bios prontas, Senhor Chefe (offline) — a opção 1 já copiei pra colar:\\n\\n'+texto+'\\n\\nCola no perfil e confere se teu link tá clicável embaixo. “minha bio” mostra de novo.';
}
function comandoTitulo(v,t){
 if(t==='titulo'||t==='título'||t==='titulos'||t==='títulos')return '🔎 Títulos que o povo procura, Senhor Chefe (offline):\\n“titulo fone bluetooth sem fio 49,90”\\n“titulo youtube kit 6 cadeiras” · “titulo shopee luminária”\\n“meu titulo” mostra os últimos que gerei.\\nGero 5 opções e copio pra ti colar.';
 if(t==='meu titulo'||t==='meu título'||t==='meus titulos'||t==='meus títulos'){let u='';try{u=localStorage.getItem('jarves-titulo')||''}catch(e){}return u?'🔎 Teus últimos títulos, Senhor Chefe:\\n\\n'+u:'🔎 Ainda não gerei título neste aparelho. Fala: “titulo fone bluetooth sem fio 49,90”.'}
 const m=/^t[ií]tulos?\\s+(?:(youtube|shopee|instagram|kwai|mercado livre|magalu)\\s+)?(.+)$/.exec(t);
 if(!m)return null;
 let resto=(m[2]||'').trim();let preco='';
 const mp=/(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais|r\\$)?$/.exec(resto);
 if(mp&&resto.length>mp[0].length+2){preco=mp[1].replace('.',',');if(!/,\\d{2}$/.test(preco))preco=preco+',00';resto=resto.slice(0,mp.index).trim()}
 if(!resto)return null;
 const prod=resto.charAt(0).toUpperCase()+resto.slice(1);
 const precoTxt=preco?' por R$ '+preco+'? Confere o preço atual':' vale a pena?';
 const lista=[
  prod+precoTxt+' | Achadinhos pra Casa',
  'Achei: '+prod+' — olha isso antes de comprar',
  prod+': onde comprar com teu link na descrição',
  'Achadinho do dia: '+prod+(preco?' (R$ '+preco+' quando postei)':''),
  prod+' — preço, onde comprar e link pra conferir'
 ];
 const texto=lista.map(function(x,i){return (i+1)+'. '+x}).join('\\n');
 try{localStorage.setItem('jarves-titulo',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(lista[0])}catch(e){}
 return '🔎 5 títulos prontos, Senhor Chefe (offline) — o 1º já copiei pra colar:\\n\\n'+texto+'\\n\\nUsa o que combina com teu vídeo/post e confere o preço na loja antes de publicar. “meu titulo” mostra de novo.';
}
function comandoResposta(v,t){
 const menu='💬 Respostas prontas pra comprador, Senhor Chefe (offline, copio pra ti colar no WhatsApp/Instagram):\\n“resposta preço fone bluetooth 49,90”\\n“resposta entrega” · “resposta estoque” · “resposta link”\\n“resposta desconto” · “resposta pix” · “resposta troca”\\n“resposta garantia” · “resposta oi” · “resposta obrigado”\\nTroca o [cola teu link] pelo teu link antes de mandar.';
 if(t==='resposta'||t==='respostas'||t==='minhas respostas'||t==='resposta comprador')return menu;
 const m=/^respostas?\\s+(preço|preco|entrega|estoque|disponível|disponivel|link|desconto|pix|pagamento|troca|garantia|oi|olá|ola|obrigado)\\b\\s*:?\\s*(.*)$/.exec(t);
 if(!m)return null;
 const tipo=m[1].normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');
 let resto=(m[2]||'').trim();let preco='';
 const mp=/(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais|r\\$)?$/.exec(resto);
 if(mp&&resto.length>mp[0].length+2){preco=mp[1].replace('.',',');if(!/,\\d{2}$/.test(preco))preco=preco+',00';resto=resto.slice(0,mp.index).trim()}
 const produto=resto||'esse produto';
 const textos={
  preco:'Oi! 😊 O '+produto+(preco?' tá R$ '+preco:' tá com preço bom')+' no link: [cola teu link] — confere lá o valor atual e o frete pro teu endereço, pode mudar. Qualquer dúvida me chama aqui!',
  entrega:'Oi! 😊 A entrega é feita pela loja do link: [cola teu link]. Lá tu coloca teu CEP e vê o prazo e o frete certinho antes de pagar.',
  disponivel:'Oi! 😊 Tá disponível sim pelo link: [cola teu link]. Corre que o estoque da loja pode acabar. Se não abrir, me avisa aqui.',
  estoque:'Oi! 😊 Tá disponível sim pelo link: [cola teu link]. Corre que o estoque da loja pode acabar. Se não abrir, me avisa aqui.',
  link:'Oi! 😊 É esse aqui o link: [cola teu link]. Toca, confere o preço e finaliza por lá, é seguro.',
  desconto:'Oi! 😊 O melhor preço é o do link: [cola teu link] — lá aparecem os cupons e descontos da loja na hora de pagar. Confere lá!',
  pix:'Oi! 😊 Pagando pelo link dá pra escolher Pix, cartão ou boleto, do jeito que a loja oferecer: [cola teu link]. Não manda Pix pra ninguém fora da loja, tá?',
  pagamento:'Oi! 😊 Pagando pelo link dá pra escolher Pix, cartão ou boleto, do jeito que a loja oferecer: [cola teu link]. Não manda Pix pra ninguém fora da loja, tá?',
  troca:'Oi! 😊 Troca e devolução é direto com a loja pelo link da compra: [cola teu link]. Lá tem as regras e o prazo certinho.',
  garantia:'Oi! 😊 A garantia é a da loja/fabricante que aparece na página do produto: [cola teu link]. Confere lá antes de fechar.',
  oi:'Oi! 😊 Tudo bem? Vi que tu se interessou pelo '+produto+'. Quer que eu te mande o link com o preço?',
  ola:'Oi! 😊 Tudo bem? Vi que tu se interessou pelo '+produto+'. Quer que eu te mande o link com o preço?',
  obrigado:'Por nada! 😊 Obrigado tu pela confiança. Quando comprar, me conta aqui se chegou tudo certinho. E fica de olho que sempre posto achadinho novo!'
 };
 const texto=textos[tipo]||menu;
 try{localStorage.setItem('jarves-resposta',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '💬 Resposta pronta e copiada, Senhor Chefe (offline):\\n\\n'+texto+'\\n\\nCola no WhatsApp/Instagram e troca o [cola teu link] pelo teu link. “resposta” mostra todos os tipos.';
}
function comandoLegenda(v,t){
 const ajuda='✍️ Legenda pronta, Senhor Chefe: “legenda fone bluetooth 49,90” eu monto a legenda do post com chamada pro teu link e hashtags, copio e guardo neste aparelho. “hashtags fone bluetooth” mostra só as hashtags. “minha legenda” mostra a última. Funciona offline.';
 if(t==='minha legenda'||t==='ultima legenda'||t==='última legenda'){
  let g=null;try{g=localStorage.getItem('jarves-legenda')}catch(e){}
  return g?'✍️ Tua última legenda guardada, Senhor Chefe:\\n'+g:ajuda;
 }
 const m=/^(legenda|hashtags?|texto do post)(?:\\s+(?:pra|para|de|do|da))?\\s*:?\\s*(.*)$/.exec(t);
 if(!m)return null;
 let resto=(m[2]||'').trim();
 if(!resto)return ajuda;
 let preco='';
 const mp=/(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais|r\\$)?$/.exec(resto);
 if(mp&&/\\d/.test(mp[1])&&resto.length>mp[0].length+2){preco=mp[1].replace('.',',');if(!/,\\d{2}$/.test(preco))preco=preco+',00';resto=resto.slice(0,mp.index).trim()}
 const produto=resto.replace(/\\s+/g,' ');
 const semAcento=produto.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');
 const parar=['de','da','do','das','dos','com','sem','pra','para','em','no','na','e','o','a','um','uma','kit'];
 const palavras=semAcento.split(/[^a-z0-9]+/).filter(function(x){return x.length>2&&parar.indexOf(x)<0});
 const tags=['#achadinhos','#achadinhospracasa','#oferta','#promocao','#comprasonline'];
 if(palavras.length)tags.push('#'+palavras.join(''));
 palavras.slice(0,4).forEach(function(x){const h='#'+x;if(tags.indexOf(h)<0)tags.push(h)});
 const hashtags=tags.slice(0,10).join(' ');
 if(m[1].indexOf('hashtag')===0)return '✍️ Hashtags pra '+produto+', Senhor Chefe:\\n'+hashtags+'\\nCola no fim da legenda. Quer a legenda inteira? Fala “legenda '+produto+'”.';
 const nome=produto.charAt(0).toUpperCase()+produto.slice(1);
 const linhas=['🔥 '+nome+' — achadinho que vale a pena!',
  preco?'💰 Só R$ '+preco+' (confere o preço atual no link, pode mudar).':'💰 Preço e desconto no link — confere lá, pode mudar.',
  '👉 Toca no link da descrição/bio e garante o teu antes que acabe.',
  '💬 Comenta “EU QUERO” que eu te mando o link.',
  hashtags];
 const texto=linhas.join('\\n');
 try{localStorage.setItem('jarves-legenda',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '✍️ Legenda pronta e copiada, Senhor Chefe (guardada neste aparelho, mesmo offline):\\n\\n'+texto+'\\n\\nCola no Instagram/Kwai/YouTube junto do vídeo. “minha legenda” mostra de novo.';
}
function comandoPlano(v,t){
 const ajuda='🗓️ Plano de posts da semana, Senhor Chefe: “plano de posts fone bluetooth, kit 6 cadeiras, luminária” eu monto 7 dias de vídeo revezando teus produtos, formato e horário, e deixo guardado neste aparelho. Sem produto eu uso tuas lojas. “plano de hoje” mostra o de hoje · “meu plano” mostra a semana toda. Funciona offline.';
 function ler(){try{return JSON.parse(localStorage.getItem('jarves-plano')||'null')}catch(e){return null}}
 if(t==='meu plano'||t==='plano da semana salvo'){
  const p=ler();
  if(!p||!p.dias||!p.dias.length)return ajuda;
  return '🗓️ Teu plano guardado, Senhor Chefe:\\n'+p.dias.map(function(d){return d.texto}).join('\\n')+'\\n“plano de posts” monta um novo.';
 }
 if(t==='plano de hoje'||t==='o que posto hoje'||t==='o que postar hoje'){
  const p=ler();
  if(!p||!p.dias)return '🗓️ Ainda não tem plano guardado, Senhor Chefe. Fala “plano de posts” que eu monto a semana e já te digo o de hoje.';
  const hoje=new Date().toDateString();
  const d=p.dias.filter(function(x){return new Date(x.data).toDateString()===hoje})[0];
  if(!d)return '🗓️ Teu plano guardado não cobre hoje, Senhor Chefe. Fala “plano de posts” que eu monto um novo começando hoje.';
  return '🗓️ Post de hoje, Senhor Chefe:\\n'+d.texto+'\\nGrava, posta com teu link na descrição e me chama que eu monto o anúncio e o roteiro.';
 }
 const m=/^(plano de posts?|plano de postagens?|plano da semana|ideias? de posts?)(?:\\s+(?:com|pra|para|de))?\\s*:?\\s*(.*)$/.exec(t); // v227: 'o que postar nos stories' e pergunta pro Gemini
 if(!m)return null;
 let produtos=(m[2]||'').split(/,|\\s+e\\s+/).map(function(x){return x.trim()}).filter(function(x){return x.length>1});
 if(!produtos.length)produtos=['achadinho da Shopee','produto do Mercado Livre','item da tua loja Magalu','guia do afiliado da Kiwify','camiseta da tua loja T&M'];
 const formatos=['🎬 Roteiro rápido: mostra o problema e resolve com o produto em 30s','📣 Anúncio direto: preço na tela e teu link na descrição','🔍 Teste de verdade: usa na frente da câmera, sem corte','⚖️ Comparação: o jeito antigo x o jeito com o produto','❓ Responde dúvida: pega a pergunta que o povo mais faz','🏷️ Oferta do dia: destaca desconto e urgência sem inventar preço','♻️ Repete o melhor da semana com título novo'];
 const horarios=['12h','18h','20h','19h','12h','20h','18h'];
 const dias=[];
 for(let i=0;i<7;i++){
  const data=new Date();data.setDate(data.getDate()+i);
  const nome=data.toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit'});
  const prod=produtos[i%produtos.length];
  dias.push({data:data.toISOString(),texto:'• '+nome+' às '+horarios[i]+' — '+prod+': '+formatos[i]});
 }
 try{localStorage.setItem('jarves-plano',JSON.stringify({criadoEm:Date.now(),dias:dias}))}catch(e){}
 const texto='🗓️ Plano de posts da semana pronto, Senhor Chefe (guardado neste aparelho, mesmo offline):\\n'+dias.map(function(d){return d.texto}).join('\\n')+'\\nTodo vídeo com teu link na descrição. “plano de hoje” mostra só o de hoje. Quer o texto de algum dia? Fala “roteiro '+produtos[0]+'” ou “anúncio '+produtos[0]+'”.';
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return texto;
}
function comandoMeta(v,t){
 const ajuda='🏆 Meta de vendas, Senhor Chefe: “meta 1000 comissão 5” eu digo quantas vendas faltam pra bater R$ 1.000 ganhando R$ 5 por venda. “meta 1000 em 30 dias comissão 5” eu divido por dia. “meta 1000 preço 49,90 comissão 10%” eu calculo o ganho pela comissão. Funciona offline.';
 const num=function(x){return parseFloat(String(x).replace(/\\./g,'').replace(',','.'))};
 const rs=function(x){return 'R$ '+x.toFixed(2).replace('.',',')};
 if(t==='meta'||t==='meta de vendas'||t==='minha meta')return ajuda;
 if(!t.includes('meta')&&!t.includes('quantas vendas'))return null;
 let m=/meta\\s+(?:de\\s+)?r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/.exec(t)||/(?:fazer|ganhar|juntar)\\s+r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/.exec(t);
 if(!m)return null; // v227: pergunta de meta sem numero vai pro Gemini
 const meta=num(m[1]);
 if(!(meta>0))return ajuda;
 let ganho=0;
 const mp=/(?:pre[cç]o|produto|venda)\\s+(?:de\\s+)?r?\\$?\\s*(\\d+(?:[.,]\\d+)?)[^0-9%]*?(?:comiss[aã]o\\s+(?:de\\s+)?)?(\\d+(?:[.,]\\d+)?)\\s*%/.exec(t);
 if(mp){const preco=num(mp[1]),pc=num(mp[2]);if(preco>0&&pc>0)ganho=preco*pc/100}
 if(!ganho){const mg=/(?:comiss[aã]o|ganho|lucro|ganhando)\\s+(?:de\\s+)?r?\\$?\\s*(\\d+(?:[.,]\\d+)?)(?!\\s*%)/.exec(t);if(mg)ganho=num(mg[1])}
 if(!(ganho>0)){
  return '🏆 Meta de '+rs(meta)+', Senhor Chefe. Quantas vendas depende do ganho por venda:\\n• Ganhando R$ 2,00/venda: '+Math.ceil(meta/2)+' vendas\\n• Ganhando R$ 5,00/venda: '+Math.ceil(meta/5)+' vendas\\n• Ganhando R$ 10,00/venda: '+Math.ceil(meta/10)+' vendas\\nMe diz o teu ganho: “meta '+Math.round(meta)+' comissão 5”.';
 }
 const vendas=Math.ceil(meta/ganho);
 let r='🏆 Meta de '+rs(meta)+' ganhando '+rs(ganho)+' por venda, Senhor Chefe:\\n🛒 Precisa de '+vendas+' venda(s) = '+rs(vendas*ganho)+' no bolso.';
 const md=/em\\s+(\\d+)\\s+dias?/.exec(t);
 if(md){const dias=parseInt(md[1],10);if(dias>0)r+='\\n📅 Em '+dias+' dias: '+Math.ceil(vendas/dias)+' venda(s) por dia ('+rs(meta/dias)+' por dia).'}
 else r+='\\n📅 Em 30 dias: '+Math.ceil(vendas/30)+' venda(s) por dia. Em 7 dias: '+Math.ceil(vendas/7)+' por dia.';
 r+='\\nBora postar, Senhor Chefe — cada vídeo é uma chance de venda.';
 return r;
}
function comandoDesconto(v,t){
 const ajuda='🏷️ Desconto e parcelamento, Senhor Chefe: “desconto 20% de 150” eu digo quanto tu paga e quanto economiza. “parcela 1200 em 12x” eu digo quanto fica por mês. “parcela 1200 em 12x com juros de 2% ao mês” eu mostro o total com juros. Funciona offline.';
 const num=function(x){return parseFloat(String(x).replace(/\\./g,'').replace(',','.'))};
 const rs=function(x){return 'R$ '+x.toFixed(2).replace('.',',')};
 if(t==='desconto'||t==='parcelamento'||t==='parcela'||t==='parcelas')return ajuda;
 let m=/^(?:parcela|parcelamento|parcelar|divide|dividir)\\s+r?\\$?\\s*(\\d+(?:[.,]\\d+)?)\\s+(?:em\\s+)?(\\d{1,2})\\s*(?:x|vezes|meses)?(?:\\s+com\\s+juros\\s+de\\s+(\\d+(?:[.,]\\d+)?)\\s*%\\s*(?:ao\\s+m[eê]s|a\\.?m\\.?)?)?$/.exec(t);
 if(!m)m=/^r?\\$?\\s*(\\d+(?:[.,]\\d+)?)\\s+em\\s+(\\d{1,2})\\s*(?:x|vezes)(?:\\s+com\\s+juros\\s+de\\s+(\\d+(?:[.,]\\d+)?)\\s*%\\s*(?:ao\\s+m[eê]s|a\\.?m\\.?)?)?$/.exec(t);
 if(m){
  const total=num(m[1]),n=parseInt(m[2],10),j=m[3]?num(m[3]):0;
  if(total>0&&n>=1&&n<=60){
   if(j>0){const i=j/100;const pmt=total*i/(1-Math.pow(1+i,-n));const tot=pmt*n;
    return '🏷️ '+rs(total)+' em '+n+'x com juros de '+String(j).replace('.',',')+'% ao mês, Senhor Chefe:\\n💳 '+n+'x de '+rs(pmt)+'\\n💰 Total pago: '+rs(tot)+' (juros de '+rs(tot-total)+')\\n⚠️ Se der pra pagar à vista ou em menos vezes, tu economiza esse juros.'}
   return '🏷️ '+rs(total)+' em '+n+'x sem juros, Senhor Chefe: '+n+'x de '+rs(total/n)+' por mês.\\nTotal continua '+rs(total)+'.'
  }
  return ajuda;
 }
 m=/desconto\\s+(?:de\\s+)?(\\d+(?:[.,]\\d+)?)\\s*%\\s+(?:de|sobre|em|num|numa|do|da)\\s+r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/.exec(t);
 if(!m){const m2=/r?\\$?\\s*(\\d+(?:[.,]\\d+)?)\\s+com\\s+(\\d+(?:[.,]\\d+)?)\\s*%\\s+de\\s+desconto/.exec(t);if(m2)m=[m2[0],m2[2],m2[1]]}
 if(m){const pc=num(m[1]),preco=num(m[2]);
  if(pc>0&&pc<100&&preco>0){const eco=preco*pc/100;
   return '🏷️ '+rs(preco)+' com '+String(pc).replace('.',',')+'% de desconto, Senhor Chefe:\\n✅ Tu paga: '+rs(preco-eco)+'\\n💰 Economiza: '+rs(eco)+'\\nEm 3x sem juros: '+rs((preco-eco)/3)+' por mês.'}
  return ajuda;
 }
 if(t.startsWith('desconto')||t.startsWith('parcela'))return ajuda;
 return null;
}
function comandoLucro(v,t){
 const ajuda='📈 Lucro e margem, Senhor Chefe: “lucro compro 30 vendo 50” eu mostro lucro, margem e markup. “preço compro 30 quero 50% de lucro” eu digo por quanto vender. “comissão 10% de 49,90” eu digo quanto tu ganha por venda. Funciona offline.';
 const num=function(x){return parseFloat(String(x).replace(/\\./g,'').replace(',','.'))};
 const rs=function(x){return 'R$ '+x.toFixed(2).replace('.',',')};
 const pc=function(x){return x.toFixed(1).replace('.',',')+'%'};
 if(t==='lucro'||t==='margem'||t==='preço'||t==='preco'||t==='comissão'||t==='comissao')return ajuda;
 let m=/comiss[aã]o\\s+(?:de\\s+)?(\\d+(?:[.,]\\d+)?)\\s*%\\s+(?:de|sobre|em|num|numa|do|da)\\s+r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/.exec(t);
 if(m){const p=num(m[1]),preco=num(m[2]);if(p>0&&preco>0){const ganho=preco*p/100;return '📈 Comissão de '+pc(p)+' sobre '+rs(preco)+': tu ganha '+rs(ganho)+' por venda, Senhor Chefe.\\nPra fazer R$ 100,00 precisa de '+Math.ceil(100/ganho)+' venda(s). Pra R$ 500,00, '+Math.ceil(500/ganho)+' venda(s).'}}
 m=/(?:pre[cç]o|vender|venda)?\\s*(?:compro|custo|comprei|paguei)\\s+r?\\$?\\s*(\\d+(?:[.,]\\d+)?)[^0-9%]*?(?:quero|margem|lucro|markup)?\\s*(?:de\\s+)?(\\d+(?:[.,]\\d+)?)\\s*%/.exec(t);
 if(m&&(t.includes('preço')||t.includes('preco')||t.includes('quero')||t.includes('margem'))){const custo=num(m[1]),p=num(m[2]);if(custo>0&&p>0&&p<1000){const venda=custo*(1+p/100);return '📈 Comprando por '+rs(custo)+' e querendo '+pc(p)+' de lucro sobre o custo: vende por '+rs(venda)+', Senhor Chefe.\\nLucro por venda: '+rs(venda-custo)+' · margem sobre o preço de venda: '+pc((venda-custo)/venda*100)+'.'}}
 m=/(?:lucro\\s+)?(?:compro|custo|comprei|paguei)\\s+r?\\$?\\s*(\\d+(?:[.,]\\d+)?)\\s*(?:e\\s+)?(?:vendo|venda|vendi|por)\\s+r?\\$?\\s*(\\d+(?:[.,]\\d+)?)/.exec(t);
 if(m){const custo=num(m[1]),venda=num(m[2]);if(custo>0&&venda>0){const lucro=venda-custo;if(lucro<=0)return '⚠️ Aí não tem lucro, Senhor Chefe: comprou por '+rs(custo)+' e vende por '+rs(venda)+' = '+rs(lucro)+'. Sobe o preço ou baixa o custo.';return '📈 Comprou por '+rs(custo)+' e vende por '+rs(venda)+':\\n💰 Lucro: '+rs(lucro)+' por venda\\n📊 Margem sobre a venda: '+pc(lucro/venda*100)+'\\n📊 Markup sobre o custo: '+pc(lucro/custo*100)+'\\nVendendo 10: '+rs(lucro*10)+' de lucro. Vendendo 30: '+rs(lucro*30)+'.'}}
 if(t.startsWith('lucro')||t.startsWith('margem')||t.startsWith('comissão')||t.startsWith('comissao'))return ajuda;
 return null;
}
function comandoRoteiro(v,t){
 const ajuda='🎬 Roteiro de vídeo, Senhor Chefe: fala “roteiro fone bluetooth sem fio 49,90” que eu monto gancho, fala de 30 segundos, legenda e hashtags prontos pra gravar, já copiado. Sem preço também funciona: “roteiro kit 6 cadeiras”. Funciona offline.';
 if(t==='roteiro'||t==='roteiro de vídeo'||t==='roteiro de video'||t==='cria roteiro'||t==='faz roteiro')return ajuda;
 const m=/^(cria|faz|gera|monta|criar|fazer|gerar|montar)?\\s*(um\\s+)?roteiro\\s+(de\\s+v[íi]deo\\s+)?(de\\s+|do\\s+|da\\s+|pra\\s+|para\\s+)?(.+)$/.exec(t);
 if(!m)return null;
 let resto=m[5].trim();
 let preco='';
 const pm=/(?:\\s+por)?\\s+r?\\$?\\s*(\\d{1,6}(?:[.,]\\d{2})?)\\s*(reais)?$/.exec(resto);
 if(pm&&resto.length>pm[0].length){const num=parseFloat(pm[1].replace(',','.'));if(num>0){preco='R$ '+num.toFixed(2).replace('.',',');resto=resto.slice(0,resto.length-pm[0].length).trim()}}
 if(!resto)return ajuda;
 const nome=resto.charAt(0).toUpperCase()+resto.slice(1);
 const tags=resto.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').split(/[^a-z0-9]+/).filter(function(w){return w.length>2}).slice(0,4).map(function(w){return '#'+w}).join(' ');
 const linhas=['🎬 ROTEIRO PRONTO — '+nome,'','1) GANCHO (0-3s, olhando pra câmera):','“Para de pagar caro! Olha esse achadinho que eu achei pra tua casa!”','','2) MOSTRA O PRODUTO (3-15s):','“Isso aqui é '+resto+'. Mostra de perto, gira na mão e fala o benefício principal dele.”','','3) PREÇO E CHAMADA (15-30s):'];
 linhas.push(preco?'“E tá só '+preco+'! O link tá na minha bio e na descrição. Corre que acaba rápido!”':'“O link tá na minha bio e na descrição. Corre que acaba rápido!”');
 linhas.push('','📝 LEGENDA PRA COLAR:');
 linhas.push('🔥 '+nome+(preco?' por só '+preco:'')+'! Link na bio 👆 '+(tags?tags+' ':'')+'#achadinhospracasa #promoção #kwai');
 const texto=linhas.join('\\n');
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '🎬 Teu roteiro pronto, Senhor Chefe — já copiei, é só gravar seguindo os 3 passos:\\n\\n'+texto+'\\n\\nQuer outro? Fala “roteiro” + produto + preço.';
}
function comandoAnuncio(v,t){
 const ajuda='📣 Anúncio pronto, Senhor Chefe: fala “anúncio fone bluetooth sem fio 49,90” que eu monto o texto de divulgação pronto pra colar no WhatsApp e no Instagram, já copiado. Sem preço também funciona: “anúncio kit 6 cadeiras”. Funciona offline.';
 if(t==='anúncio'||t==='anuncio'||t==='cria anúncio'||t==='faz anúncio'||t==='gera anúncio'||t==='anúncio pronto')return ajuda;
 const m=/^(cria|faz|gera|monta|criar|fazer|gerar|montar)?\\s*(um\\s+)?an[úu]ncio\\s+(de\\s+|do\\s+|da\\s+|pra\\s+|para\\s+)?(.+)$/.exec(t);
 if(!m)return null;
 let resto=m[4].trim();
 let preco='';
 const pm=/(?:\\s+por)?\\s+r?\\$?\\s*(\\d{1,6}(?:[.,]\\d{2})?)\\s*(reais)?$/.exec(resto);
 if(pm&&resto.length>pm[0].length){const num=parseFloat(pm[1].replace(',','.'));if(num>0){preco='R$ '+num.toFixed(2).replace('.',',');resto=resto.slice(0,resto.length-pm[0].length).trim()}}
 if(!resto)return ajuda;
 const nome=resto.charAt(0).toUpperCase()+resto.slice(1);
 const tags=resto.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').split(/[^a-z0-9]+/).filter(function(w){return w.length>2}).slice(0,4).map(function(w){return '#'+w}).join(' ');
 const linhas=['🔥 ACHADINHO PRA CASA! 🔥','✅ '+nome];
 if(preco)linhas.push('💰 Só '+preco+' — preço que cabe no bolso!');
 linhas.push('📦 Produto que o povo procura, qualidade que tu merece.');
 linhas.push('👉 Quer o teu? Chama no WhatsApp ou toca no link da bio que eu te mando o link direto!');
 linhas.push('⏰ Corre que acaba rápido, Senhor Chefe aprova! 😄');
 if(tags)linhas.push(tags+' #achadinhospracasa #promoção');
 const texto=linhas.join('\\n');
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '📣 Teu anúncio pronto, Senhor Chefe — já copiei, é só colar no WhatsApp ou no Instagram:\\n\\n'+texto+'\\n\\nQuer outro? Fala “anúncio” + produto + preço.';
}
function comandoSenha(v,t){
 const ajuda='🔐 Senha forte, Senhor Chefe: fala “gera senha” (16 caracteres), “gera senha 20”, “gera senha sem símbolos” ou “gera pin 6” (só números). Gero aqui no aparelho, sem internet, e não guardo em lugar nenhum — copia e guarda no teu cofre.';
 const pin=/^(gera|cria|faz|gerar|criar)\\s+(um\\s+)?pin(\\s+de)?\\s*(\\d{1,2})?$/.exec(t);
 const sen=/^(gera|cria|faz|gerar|criar)\\s+(uma\\s+)?senha(\\s+forte)?(\\s+de)?\\s*(\\d{1,2})?\\s*(caracteres|letras|números|numeros)?\\s*(sem s[ií]mbolos|com s[ií]mbolos|só números|so numeros|só letras|so letras)?$/.exec(t);
 if(t==='senha forte'||t==='gerador de senha')return ajuda;
 if(!pin&&!sen)return null;
 let tam,conjuntos;
 if(pin){tam=parseInt(pin[4]||'6',10);conjuntos=['0123456789']}
 else{
  tam=parseInt(sen[5]||'16',10);
  const modo=sen[7]||'';
  if(/números|numeros/.test(modo))conjuntos=['0123456789'];
  else if(/letras/.test(modo))conjuntos=['abcdefghijklmnopqrstuvwxyz','ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  else if(/sem/.test(modo))conjuntos=['abcdefghijklmnopqrstuvwxyz','ABCDEFGHIJKLMNOPQRSTUVWXYZ','0123456789'];
  else conjuntos=['abcdefghijklmnopqrstuvwxyz','ABCDEFGHIJKLMNOPQRSTUVWXYZ','0123456789','!@#$%&*?'];
 }
 const min=pin?4:8,max=pin?12:64;
 if(tam<min||tam>max)return '🔐 Tamanho fora do limite, Senhor Chefe: '+(pin?'PIN de 4 a 12 números':'senha de 8 a 64 caracteres')+'. '+ajuda;
 const todos=conjuntos.join('');
 function sorteia(n){const a=new Uint32Array(1);const limite=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=limite);return a[0]%n}
 let chars=[];
 conjuntos.forEach(function(c){chars.push(c[sorteia(c.length)])});
 while(chars.length<tam)chars.push(todos[sorteia(todos.length)]);
 for(let i=chars.length-1;i>0;i--){const j=sorteia(i+1);const tmp=chars[i];chars[i]=chars[j];chars[j]=tmp}
 const senha=chars.join('');
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(senha)}catch(e){}
 return '🔐 Tua '+(pin?'PIN':'senha forte')+' de '+tam+' caracteres, Senhor Chefe:'+String.fromCharCode(10)+senha+String.fromCharCode(10)+'Copiei pra área de transferência (se o aparelho deixar). Não guardei em lugar nenhum — salva no teu cofre e não manda pra ninguém. Quer outra? Fala “gera senha” de novo.';
}
function comandoConversor(v,t){
 const unidades={
  mm:{d:'distancia',f:0.001,n:'mm'},milimetro:{d:'distancia',f:0.001,n:'mm'},
  cm:{d:'distancia',f:0.01,n:'cm'},centimetro:{d:'distancia',f:0.01,n:'cm'},
  m:{d:'distancia',f:1,n:'m'},metro:{d:'distancia',f:1,n:'m'},
  km:{d:'distancia',f:1000,n:'km'},quilometro:{d:'distancia',f:1000,n:'km'},
  milha:{d:'distancia',f:1609.344,n:'milhas'},polegada:{d:'distancia',f:0.0254,n:'polegadas'},
  pe:{d:'distancia',f:0.3048,n:'pés'},pes:{d:'distancia',f:0.3048,n:'pés'},
  g:{d:'peso',f:1,n:'g'},grama:{d:'peso',f:1,n:'g'},
  kg:{d:'peso',f:1000,n:'kg'},quilo:{d:'peso',f:1000,n:'kg'},quilograma:{d:'peso',f:1000,n:'kg'},
  libra:{d:'peso',f:453.592,n:'libras'},tonelada:{d:'peso',f:1000000,n:'toneladas'},
  ml:{d:'volume',f:1,n:'ml'},litro:{d:'volume',f:1000,n:'litros'},l:{d:'volume',f:1000,n:'litros'},
  segundo:{d:'tempo',f:1,n:'segundos'},minuto:{d:'tempo',f:60,n:'minutos'},min:{d:'tempo',f:60,n:'minutos'},
  hora:{d:'tempo',f:3600,n:'horas'},dia:{d:'tempo',f:86400,n:'dias'},
  celsius:{d:'temperatura',f:1,n:'°C'},grau:{d:'temperatura',f:1,n:'°C'},centigrado:{d:'temperatura',f:1,n:'°C'},
  fahrenheit:{d:'temperatura',f:1,n:'°F'}
 };
 function semAcento(x){return x.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'')}
 function acha(x){x=semAcento(x);if(unidades[x])return unidades[x];if(x.endsWith('s')&&unidades[x.slice(0,-1)])return unidades[x.slice(0,-1)];return null}
 function fmt(x){let r=Math.round(x*10000)/10000;return String(r).replace('.',',')}
 const ajuda='🔁 Conversor, Senhor Chefe: fala “converte 5 km em milhas”, “converte 2 kg em gramas”, “converte 1 litro em ml”, “converte 90 minutos em horas” ou “converte 30 graus em fahrenheit”. Funciona offline.';
 if(t==='conversor'||t==='converte'||t==='converter')return ajuda;
 const m=t.match(/^(?:converte|converter)?\\s*(\\d+(?:[.,]\\d+)?)\\s*([a-zç°]+)\\s+(?:em|para|pra)\\s+([a-zç°]+)$/);
 if(!m){if(/^(converte|converter)\\b/.test(t))return ajuda;return null}
 const de=acha(m[2]),para=acha(m[3]);
 if(!de||!para){if(/^(converte|converter)\\b/.test(t))return '🔁 Não conheço uma dessas unidades, Senhor Chefe. '+ajuda;return null}
 if(de.d!==para.d)return '🔁 Isso não converte, Senhor Chefe: '+de.n+' é '+de.d+' e '+para.n+' é '+para.d+'. '+ajuda;
 const valor=parseFloat(m[1].replace(',','.'));
 let resultado;
 if(de.d==='temperatura'){resultado=(de.n==='°C'&&para.n==='°F')?valor*9/5+32:(de.n==='°F'&&para.n==='°C')?(valor-32)*5/9:valor}
 else resultado=valor*de.f/para.f;
 return '🔁 '+fmt(valor)+' '+de.n+' = '+fmt(resultado)+' '+para.n+', Senhor Chefe. (offline)';
}
function comandoAcoesHoje(v,t){
 const NL=String.fromCharCode(10);
 const n=t.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 if(!/^(minhas 3 acoes( de hoje)?|minhas tres acoes( de hoje)?|3 acoes de hoje|o que eu faco hoje|o que faco hoje|meu plano de hoje|plano de acao de hoje|por onde comeco hoje|por onde comeco)$/.test(n))return null;
 function ler(k){try{const x=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(x)?x:[]}catch(e){return[]}}
 function brl(x){return 'R$ '+Number(x||0).toFixed(2).replace('.',',')}
 const agora=new Date();
 const hojeIso=agora.getFullYear()+'-'+String(agora.getMonth()+1).padStart(2,'0')+'-'+String(agora.getDate()).padStart(2,'0');
 const acoes=[];
 // urgencia 1: pedido atrasado ou de hoje
 const pedidos=ler('jarves-pedidos').filter(function(x){return x.entrega&&x.entrega<=hojeIso}).sort(function(a,b){return a.entrega<b.entrega?-1:1});
 if(pedidos.length){const x=pedidos[0];acoes.push('📦 '+(x.entrega<hojeIso?'Pedido ATRASADO':'Pedido pra entregar HOJE')+': '+x.nome+' — '+x.item+(x.valor?' ('+brl(x.valor)+')':'')+'. Entregou? Fala “entreguei '+x.nome+'”.')}
 // urgencia 2: conta vencida ou vencendo hoje
 const contas=ler('jarves-contas').filter(function(x){return x.vencimento&&x.vencimento<=hojeIso}).sort(function(a,b){return a.vencimento<b.vencimento?-1:1});
 if(contas.length){const x=contas[0];acoes.push('📄 Conta '+(x.vencimento<hojeIso?'VENCIDA':'vencendo HOJE')+': '+x.conta+' '+brl(x.valor)+'. Fala “minhas contas” pra ver todas — eu não pago por ti, só te lembro.')}
 // urgencia 3: compromisso de hoje que ainda vem
 const comp=ler('jarves-compromissos').filter(function(x){return x.at>Date.now()&&new Date(x.at).toDateString()===agora.toDateString()}).sort(function(a,b){return a.at-b.at});
 if(comp.length){const x=comp[0];acoes.push('📅 Compromisso hoje às '+new Date(x.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+': '+x.texto+'.')}
 // dinheiro parado: fiado
 const fiados=ler('jarves-fiados');
 if(fiados.length){const tot=fiados.reduce(function(s2,x){return s2+(x.valor||0)},0);acoes.push('📒 Cobrar fiado: '+brl(tot)+' de '+fiados.length+' pessoa(s) ('+fiados.slice(0,3).map(function(x){return x.nome}).join(', ')+'). Fala “cobrança” que eu monto a mensagem pronta.')}
 // meta do dia: placar 3 feitos
 const feitos=ler('jarves-feitos').filter(function(x){return new Date(x.at).toDateString()===agora.toDateString()});
 if(feitos.length<3)acoes.push('🏅 Meta de hoje: '+feitos.length+' de 3 feitos. Falta '+(3-feitos.length)+' — posta 1 produto da loja (fala “plano de posts”) ou manda 1 proposta. Fez? Fala “fiz ...” que eu anoto no placar.');
 else acoes.push('🏅 Meta de hoje batida: '+feitos.length+' feitos. Boa, Senhor Chefe — o resto é lucro.');
 // ideia aberta mais antiga
 const ideias=ler('jarves-ideias').filter(function(x){return !x.feita});
 if(ideias.length)acoes.push('💡 Tira 1 ideia do papel: “'+ideias[0].texto+'”. Fala “trabalha nisso: '+ideias[0].texto+'” que eu trabalho em segundo plano e te mostro o resultado.');
 // estoque baixo
 const estoque=ler('jarves-estoque').filter(function(x){return (x.qtd||0)<=2});
 if(estoque.length)acoes.push('📦 Estoque baixo: '+estoque.slice(0,3).map(function(x){return x.nome+' ('+(x.qtd||0)+')'}).join(', ')+'. Fala “meu estoque” pra conferir antes de anunciar.');
 const top=acoes.slice(0,3);
 const linhas=['🎯 Tuas 3 ações de hoje, Senhor Chefe — uma de cada vez, nessa ordem:'];
 top.forEach(function(x,i){linhas.push((i+1)+'. '+x)});
 if(acoes.length>3)linhas.push('Depois dessas tem mais '+(acoes.length-3)+' na fila — fala de novo que eu reordeno.');
 linhas.push('Começa pela 1. Terminou? Me fala o que fez que eu anoto e te passo a próxima.');
 return linhas.join(NL);
}

async function comandoMeuDia(v,t){
 if(!(t==='meu dia'||t==='resumo do dia'||t.includes('como tá meu dia')||t.includes('como ta meu dia')||t==='bom dia'))return null;
 function ler(k){try{return JSON.parse(localStorage.getItem(k)||'[]')}catch(e){return []}}
 function brl(x){return 'R$ '+x.toFixed(2).replace('.',',')}
 const agora=new Date();
 const linhas=[];
 linhas.push('☀️ Teu dia, Senhor Chefe — '+agora.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'})+', '+agora.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+'.');
 const futuros=alarmes.filter(function(a){return a.at>Date.now()}).sort(function(a,b){return a.at-b.at});
 linhas.push(futuros.length?'⏰ Alarmes: '+futuros.map(function(a){return horaTxt(a.at)+(a.label?' ('+a.label+')':'')}).join('; '):'⏰ Nenhum alarme marcado.');
 const comp=ler('jarves-compromissos').filter(function(x){return x.at>Date.now()-864e5}).sort(function(a,b){return a.at-b.at});const compHoje=comp.filter(function(x){return new Date(x.at).toDateString()===agora.toDateString()});linhas.push(compHoje.length?'📅 Compromissos de hoje: '+compHoje.map(function(x){return horaTxt(x.at)+' '+x.texto}).join('; '):(comp.length?'📅 Próximo compromisso: '+new Date(comp[0].at).toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'})+' '+horaTxt(comp[0].at)+' '+comp[0].texto+'.':'📅 Nenhum compromisso marcado. Fala: compromisso amanhã às 10h dentista.'));
 const lista=ler('jarves-lista');
 linhas.push(lista.length?'🛒 Lista de compras ('+lista.length+'): '+lista.join(', '):'🛒 Lista de compras vazia.');
 const mov=ler('jarves-dinheiro');const hoje=agora.toDateString();let g=0,e=0,gHoje=0;
 mov.forEach(function(x){if(x.tipo==='gasto'){g+=x.valor;if(new Date(x.at).toDateString()===hoje)gHoje+=x.valor}else e+=x.valor});
 linhas.push('💰 Saldo '+brl(e-g)+' | gasto de hoje '+brl(gHoje)+'.');
 const vendas=ler('jarves-vendas');const hojeTxt=agora.toLocaleDateString('pt-BR');const vHoje=vendas.filter(function(x){return x.data===hojeTxt});const comTot=vendas.reduce(function(s2,x){return s2+(x.comissao||0)},0);
 linhas.push(vendas.length?'💵 Vendas: '+vHoje.length+' hoje · '+vendas.length+' no total · comissão acumulada '+brl(comTot)+'.':'💵 Nenhuma venda anotada. Vendeu? Fala: vendi produto valor comissão valor.');
 const fiados=ler('jarves-fiados');const fTot=fiados.reduce(function(s2,x){return s2+(x.valor||0)},0);
 linhas.push(fiados.length?'📒 Fiados a receber: '+brl(fTot)+' de '+fiados.length+' pessoa(s) ('+fiados.map(function(x){return x.nome}).join(', ')+'). Fala “meus fiados” pra ver.':'📒 Ninguém te devendo anotado.');
 const contas=ler('jarves-contas');const hojeIso=agora.getFullYear()+'-'+String(agora.getMonth()+1).padStart(2,'0')+'-'+String(agora.getDate()).padStart(2,'0');const vencidas=contas.filter(function(x){return x.vencimento&&x.vencimento<hojeIso});const deHojeC=contas.filter(function(x){return x.vencimento===hojeIso});const proxC=contas.filter(function(x){return x.vencimento&&x.vencimento>hojeIso}).sort(function(a,b){return a.vencimento<b.vencimento?-1:1})[0];
 linhas.push(!contas.length?'📄 Nenhuma conta a pagar anotada. Fala: conta internet 99,90 vence dia 10.':(vencidas.length?'⚠️ Conta(s) VENCIDA(s): '+vencidas.map(function(x){return x.conta+' '+brl(x.valor)+' (venceu '+x.vencimento.split('-').reverse().join('/')+')'}).join(', ')+'. Fala “minhas contas”.':'')+(deHojeC.length?'📄 Conta(s) vencendo HOJE: '+deHojeC.map(function(x){return x.conta+' '+brl(x.valor)}).join(', ')+'. ':'')+(!vencidas.length&&!deHojeC.length?(proxC?'📄 Próxima conta: '+proxC.conta+' '+brl(proxC.valor)+' vence '+proxC.vencimento.split('-').reverse().join('/')+'.':'📄 '+contas.length+' conta(s) a pagar sem vencimento anotado.'):(proxC?' Próxima: '+proxC.conta+' '+brl(proxC.valor)+' vence '+proxC.vencimento.split('-').reverse().join('/')+'.':'')));
 const feitosD=ler('jarves-feitos');const fHoje=feitosD.filter(function(x){return new Date(x.at).toDateString()===hoje});linhas.push('🏅 Placar de hoje: '+fHoje.length+' de 3 feitos da meta'+(fHoje.length?' ('+fHoje.map(function(x){return x.texto}).join('; ')+')':' — fez post, proposta ou vídeo? Fala: fiz ...')+'.');
 const ideiasD=ler('jarves-ideias');const ideiasAbertas=ideiasD.filter(function(x){return !x.feita});linhas.push(ideiasAbertas.length?'💡 Ideias abertas ('+ideiasAbertas.length+'): '+ideiasAbertas.slice(0,3).map(function(x){return x.texto}).join('; ')+(ideiasAbertas.length>3?' …e mais '+(ideiasAbertas.length-3):'')+'. Fala “minhas ideias”.':'💡 Nenhuma ideia aberta guardada. Teve ideia de renda ou vídeo? Fala: ideia: ...');
 const anivD=ler('jarves-aniversarios');const anivProx=anivD.map(function(x){const hj=new Date(agora.getFullYear(),agora.getMonth(),agora.getDate());let d=new Date(agora.getFullYear(),x.mes-1,x.dia);if(d<hj)d=new Date(agora.getFullYear()+1,x.mes-1,x.dia);return {nome:x.nome,dias:Math.round((d-hj)/864e5),data:d}}).sort(function(a,b){return a.dias-b.dias});const anivHoje=anivProx.filter(function(x){return x.dias===0});const anivSemana=anivProx.filter(function(x){return x.dias>0&&x.dias<=7});linhas.push(anivHoje.length?'🎂 Aniversário HOJE: '+anivHoje.map(function(x){return x.nome}).join(', ')+'! Manda os parabéns, Senhor Chefe.':(anivSemana.length?'🎂 Aniversário chegando: '+anivSemana.map(function(x){return x.nome+' em '+x.dias+' dia(s) ('+x.data.toLocaleDateString('pt-BR')+')'}).join('; ')+'.':(anivD.length?'🎂 Próximo aniversário: '+anivProx[0].nome+' em '+anivProx[0].dias+' dia(s) ('+anivProx[0].data.toLocaleDateString('pt-BR')+').':'🎂 Nenhum aniversário guardado. Fala: aniversário da mãe 10/05.')));
 const notas=ler('jarves-notas');linhas.push(notas.length?'📝 Notas ('+notas.length+'): '+notas.slice(-3).map(function(x){return x.texto}).join('; '):'📝 Nenhuma nota. Fala: anota ...');
 try{const fo=JSON.parse(localStorage.getItem('jarves-foco')||'null');if(fo&&fo.endsAt>Date.now())linhas.push('🎯 Foco rodando'+(fo.label?' ('+fo.label+')':'')+', acaba às '+horaTxt(fo.endsAt)+'.')}catch(e){}
 const mem=ler('jarvesMemoria');
 linhas.push(mem.length?'🧠 Memória: '+mem.length+' coisa(s) guardada(s) neste aparelho.':'🧠 Memória vazia neste aparelho. Fala: guarda que ...');
 try{
   const r=await fetch('/tasks');const j=await r.json();
   linhas.push(j.tasks&&j.tasks.length?'📋 Tarefas abertas ('+j.tasks.length+'): '+j.tasks.map(function(x){return x.item}).join('; '):'📋 Nenhuma tarefa aberta.');
 }catch(err){linhas.push('📋 Tarefas: sem internet agora pra conferir no servidor.')}
 linhas.push('Manda o próximo passo, Senhor Chefe.');
 return linhas.join(String.fromCharCode(10));
}
function comandoVoz(v,t){
 function estado(){try{return localStorage.getItem('jarves-voz')==='off'?'off':'on'}catch(e){return 'on'}}
 function grava(x){try{localStorage.setItem('jarves-voz',x)}catch(e){}}
 if(t==='para de falar'||t==='desliga a voz'||t==='desligar a voz'||t==='voz off'||t==='fica quieta'||t==='sem voz'){
   grava('off');try{speechSynthesis.cancel()}catch(e){}try{if(window.__jarvesAudioAtual)window.__jarvesAudioAtual.pause()}catch(e){}
   return '🔇 Voz desligada, Senhor Chefe. Respondo só escrevendo. Fala “volta a falar” quando quiser ouvir de novo. Alarme continua apitando e falando.';
 }
 if(t==='volta a falar'||t==='liga a voz'||t==='ligar a voz'||t==='voz on'||t==='pode falar'||t==='com voz'){
   grava('on');
   return '🔊 Voz ligada de novo, Senhor Chefe. Voltei a responder falando.';
 }
 if(t==='voz'){
   if(estado()==='on'){grava('off');try{speechSynthesis.cancel()}catch(e){}return '🔇 Voz desligada, Senhor Chefe. Toca em Voz de novo ou fala “volta a falar” pra ligar.'}
   grava('on');return '🔊 Voz ligada, Senhor Chefe. Voltei a responder falando.';
 }
 const tn=t.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');
 if(tn==='testar voz'||tn==='testa voz'||tn==='teste de voz'||tn==='testa a voz'){
   grava('on');
   return 'Às suas ordens, Senhor Chefe. Sou a Jarves, o seu mordomo digital. Pronta para ajudar no que o senhor precisar.';
 }
 if(tn==='voz masculina'||tn==='voz de homem'||tn==='voz mordomo'||tn==='voz do jarvis'||tn==='voz jarvis'||tn==='voz de mordomo'||tn==='voz do servidor'||tn==='voz servidor'){
   grava('on');
   try{localStorage.setItem('jarves-voz-fonte','servidor')}catch(e){}
   return '🎩 Pronto, Senhor Chefe. Voz masculina de mordomo do servidor ligada — não dependo mais da voz do teu aparelho. Fala “testar voz” pra ouvir. Se a internet cair, volto pra voz do aparelho sozinha; pra ficar só nela, fala “voz do aparelho”.';
 }
 if(tn==='voz do aparelho'||tn==='voz aparelho'||tn==='voz do celular'||tn==='voz celular'){
   grava('on');
   try{localStorage.setItem('jarves-voz-fonte','aparelho')}catch(e){}
   return '🎙️ Pronto, Senhor Chefe. Voltei pra voz do aparelho: '+nomeVozAtual()+'. Pra voltar pro mordomo do servidor, fala “voz masculina”.';
 }
 if(tn==='voz feminina'||tn==='voz de mulher'){
   grava('on');
   const fem=vozesOrdenadas().filter(function(v){return generoVoz(v)==='feminina'})[0];
   if(fem){
     try{localStorage.setItem('jarves-voz-escolhida',fem.voiceURI||fem.name);localStorage.setItem('jarves-voz-manual','1');localStorage.setItem('jarves-voz-fonte','aparelho')}catch(e){}
     return '🎙️ Pronto, Senhor Chefe. Voz feminina ligada: '+fem.name+'. Pra voltar pro mordomo, fala “voz masculina”.';
   }
   return '🎙️ Não achei voz feminina em português neste aparelho, Senhor Chefe. Fala “trocar voz” que eu listo as que tem.';
 }
 if(tn==='voz automatica'||tn==='voz natural automatica'){
   try{localStorage.removeItem('jarves-voz-escolhida');localStorage.removeItem('jarves-voz-manual')}catch(e){}
   grava('on');
   return '🎙️ Voz automática ligada, Senhor Chefe: escolho sozinha a voz masculina de mordomo mais natural em português deste aparelho. Agora estou usando: '+nomeVozAtual()+'. Fala “testar voz” pra ouvir.';
 }
 const escolha=/^voz (\\d{1,2})$/.exec(tn);
 if(escolha){
   const lista=vozesOrdenadas();const n=parseInt(escolha[1],10);
   if(!lista.length)return '🎙️ Este aparelho ainda não mostrou nenhuma voz em português pra mim, Senhor Chefe. Abre de novo daqui a pouco ou confere as vozes nas configurações do celular.';
   if(n<1||n>lista.length)return '🎙️ Não tem voz número '+n+', Senhor Chefe. Fala “trocar voz” que eu listo as '+lista.length+' vozes em português deste aparelho.';
   const v=lista[n-1];
   try{localStorage.setItem('jarves-voz-escolhida',v.voiceURI||v.name);localStorage.setItem('jarves-voz-manual','1');localStorage.setItem('jarves-voz-fonte','aparelho')}catch(e){}
   grava('on');
   return '🎙️ Pronto, Senhor Chefe. Agora falo com a voz '+n+': '+v.name+'. Ficou guardada neste aparelho.';
 }
 if(tn==='voz natural'||tn==='trocar voz'||tn==='troca voz'||tn==='minhas vozes'||tn==='lista vozes'||tn==='listar vozes'||tn==='qual tua voz'||tn==='qual e tua voz'){
   const lista=vozesOrdenadas();const NL=String.fromCharCode(10);
   if(!lista.length)return '🎙️ Este aparelho ainda não mostrou nenhuma voz em português pra mim, Senhor Chefe. A qualidade da minha voz depende das vozes instaladas no teu celular — nas configurações de texto para fala dá pra baixar voz em português mais natural, de graça.';
   const atual=nomeVozAtual();
   const linhas=lista.slice(0,12).map(function(v,i){return (i+1)+'. '+v.name+' ('+(v.lang||'pt')+' · '+(generoVoz(v)||'gênero não sei')+')'+(v.name===atual?' ← usando agora':'')});
   return '🎩 Minha voz agora é: '+(fonteVoz()==='servidor'?'masculina de mordomo do servidor (não depende do aparelho)':atual+' (do aparelho)')+', Senhor Chefe, sem clonar voz de ninguém.'+NL+'Vozes em português neste aparelho, masculina primeiro:'+NL+linhas.join(NL)+NL+'Fala “voz masculina” pra voz de mordomo do servidor, “voz do aparelho” pra voltar pra voz do celular, “voz 2” (o número) pra trocar na mão, ou “testar voz” pra ouvir.';
 }
 return null;
}
function comandoCompromisso(v,t){
 function ler(){try{return JSON.parse(localStorage.getItem('jarves-compromissos')||'[]')}catch(e){return []}}
 function gravar(a){try{localStorage.setItem('jarves-compromissos',JSON.stringify(a))}catch(e){}}
 function fmt(ts){const d=new Date(ts);return d.toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit'})+' às '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}
 if(t==='meus compromissos'||t==='compromissos'||t==='minha agenda'||t==='agenda'){
   const f=ler().filter(function(x){return x.at>Date.now()-864e5}).sort(function(a,b){return a.at-b.at});
   return f.length?'📅 Teus compromissos, Senhor Chefe:'+String.fromCharCode(10)+f.map(function(x){return '• '+fmt(x.at)+' — '+x.texto}).join(String.fromCharCode(10)):'📅 Nenhum compromisso marcado, Senhor Chefe. Fala assim: compromisso amanhã às 10h dentista.';
 }
 if(t==='limpa compromissos'||t==='limpar compromissos'||t==='apaga compromissos'){gravar([]);return '📅 Agenda limpa, Senhor Chefe.'}
 let m=t.match(/^(cancela|cancelar|apaga|apagar|tira|tirar)( o)? compromisso (.+)$/);
 if(m){
   const alvo=m[3].trim();const antes=ler();const depois=antes.filter(function(x){return x.texto.toLowerCase().indexOf(alvo)<0});
   gravar(depois);
   return depois.length<antes.length?'📅 Cancelei o compromisso “'+alvo+'”, Senhor Chefe.':'📅 Não achei compromisso com “'+alvo+'”, Senhor Chefe. Fala “meus compromissos” pra ver a lista.';
 }
 if(!/^(compromisso|marca compromisso|marcar compromisso|novo compromisso|agenda|agendar)\\b/.test(t))return null;
 const d=new Date();let explicito=false;
 const dm=t.match(/\\b(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?\\b/);
 if(dm){d.setDate(parseInt(dm[1],10));d.setMonth(parseInt(dm[2],10)-1);if(dm[3])d.setFullYear(parseInt(dm[3],10)<100?2000+parseInt(dm[3],10):parseInt(dm[3],10));explicito=true}
 else if(t.indexOf('depois de amanhã')>=0||t.indexOf('depois de amanha')>=0){d.setDate(d.getDate()+2);explicito=true}
 else if(t.indexOf('amanhã')>=0||t.indexOf('amanha')>=0){d.setDate(d.getDate()+1);explicito=true}
 else{
   const dias={'domingo':0,'segunda':1,'terça':2,'terca':2,'quarta':3,'quinta':4,'sexta':5,'sábado':6,'sabado':6};
   for(const nome in dias){if(new RegExp('\\\\b'+nome+'\\\\b').test(t)){let dif=(dias[nome]-d.getDay()+7)%7;if(dif===0)dif=7;d.setDate(d.getDate()+dif);explicito=true;break}}
   if(t.indexOf('hoje')>=0)explicito=true;
 }
 let hora=9,min=0,semHora=true;
 const hm=t.match(/(?:às|as|pras|para as)\\s*(\\d{1,2})(?:[:h](\\d{2})?)?\\b/)||t.match(/\\b(\\d{1,2})[:h](\\d{2})?\\b/);
 if(hm){hora=parseInt(hm[1],10);min=parseInt(hm[2]||'0',10);semHora=false}
 if(hora>23||min>59)return '📅 Hora estranha, Senhor Chefe. Fala assim: compromisso amanhã às 10h dentista.';
 d.setHours(hora,min,0,0);
 if(d.getTime()<=Date.now()&&!explicito)d.setDate(d.getDate()+1);
 let texto=v.replace(/^(compromisso|marca compromisso|marcar compromisso|novo compromisso|agenda|agendar)\\b/i,'')
   .replace(/(^|\\s)(depois de amanhã|depois de amanha|amanhã|amanha|hoje|domingo|segunda|terça|terca|quarta|quinta|sexta|sábado|sabado)(-feira)?(?=\\s|$)/gi,' ')
   .replace(/\\b\\d{1,2}\\/\\d{1,2}(\\/\\d{2,4})?\\b/g,'')
   .replace(/(?:às|as|pras|para as)\\s*\\d{1,2}(?:[:h]\\d{0,2})?\\b/gi,'')
   .replace(/\\b\\d{1,2}[:h]\\d{0,2}\\b/g,'')
   .replace(/\\s+/g,' ').replace(/^[\\s:,-]+/,'').replace(/^(pra|para)\\s+/i,'').trim();
 if(!texto)return '📅 Marca assim, Senhor Chefe: compromisso amanhã às 10h dentista. Me diz o que é o compromisso.';
 const lista=ler();lista.push({at:d.getTime(),texto:texto});gravar(lista);
 try{if(d.getTime()>Date.now()&&d.getTime()-Date.now()<2147483647)agendarAlarme(d.getTime(),'Compromisso: '+texto)}catch(e){}
 return '📅 Compromisso marcado, Senhor Chefe: '+fmt(d.getTime())+' — '+texto+(semHora?' (sem hora dita, pus 09:00)':'')+'. Fica guardado no aparelho, mesmo offline, e na hora eu apito se a Jarves estiver aberta. Fala “meus compromissos” pra ver.';
}
function comandoStatusWhats(v,t){
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()};
 const tn=norm(t);
 const ajuda='📲 Status do WhatsApp pronto, Senhor Chefe: “status whatsapp fone bluetooth 49,90” eu monto 3 textos curtos pro teu status vender, copio o 1º e guardo neste aparelho. “meu status whatsapp” mostra o último. Funciona offline e é grátis.';
 if(tn==='meu status whatsapp'||tn==='ultimo status whatsapp'||tn==='status whatsapp guardado'){
  let g=null;try{g=localStorage.getItem('jarves-status-whats')}catch(e){}
  return g?'📲 Teu último status do WhatsApp guardado, Senhor Chefe:\\n'+g:ajuda;
 }
 const m=/^(?:status whatsapp|status do whatsapp|texto pro status|texto para o status|status pra vender)(?:\\s+(?:pra|para|de|do|da))?\\s*:?\\s*(.*)$/.exec(tn);
 if(!m)return null;
 let resto=(m[1]||'').trim();
 if(!resto)return ajuda;
 let preco='';
 const mp=/(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+(?:[.,]\\d{1,2})?)\\s*(?:reais|r\\$)?$/.exec(resto);
 if(mp&&resto.length>mp[0].length+2){preco=mp[1].replace('.',',');if(!/,\\d{2}$/.test(preco))preco=preco+',00';resto=resto.slice(0,mp.index).trim()}
 const produto=resto.replace(/\\s+/g,' ');
 const nome=produto.charAt(0).toUpperCase()+produto.slice(1);
 const precoTxt=preco?'Só R$ '+preco+' 💰':'Preço no link 💰';
 const opcoes=[
  '🔥 ACHADINHO DO DIA 🔥\\n'+nome+'\\n'+precoTxt+'\\n👉 Chama no privado que mando o link!',
  '👀 Tu viu isso?\\n'+nome+' — '+precoTxt.toLowerCase()+'\\nCorre que acaba! 🏃💨\\nLink no privado 📲',
  '✅ Testado e aprovado!\\n'+nome+'\\n'+precoTxt+' (confere no link)\\nComenta EU QUERO 👇'];
 const texto=opcoes.map(function(o,i){return (i+1)+'.\\n'+o}).join('\\n\\n');
 try{localStorage.setItem('jarves-status-whats',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(opcoes[0])}catch(e){}
 return '📲 Status do WhatsApp pronto e 1ª opção copiada, Senhor Chefe (guardado neste aparelho, mesmo offline):\\n\\n'+texto+'\\n\\nCola no status com a foto/vídeo do produto. “meu status whatsapp” mostra de novo.';
}
function comandoLinkWhats(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()};
 const tn=norm(t);
 const ajuda='🔗 Link de WhatsApp pronto, Senhor Chefe: “link whatsapp 81999998888 quero o fone bluetooth” eu monto o link que abre teu WhatsApp já com a mensagem escrita, copio e guardo neste aparelho. Cola na bio, no anúncio ou no status. “meu link whatsapp” mostra o último. Funciona offline e é grátis.';
 if(tn==='meu link whatsapp'||tn==='ultimo link whatsapp'||tn==='link whatsapp guardado'){
  let g=null;try{g=localStorage.getItem('jarves-link-whats')}catch(e){}
  return g?'🔗 Teu último link de WhatsApp guardado, Senhor Chefe:'+NL+g:ajuda;
 }
 const m=/^(?:gera(?:r)? link (?:de |do )?whatsapp|link (?:de |do )?whatsapp|link wa|whatsapp link)\\s*:?\\s*(.*)$/.exec(tn);
 if(!m)return null;
 const resto=(m[1]||'').trim();
 if(!resto)return ajuda;
 const mn=/([+\\d][\\d\\s().-]{7,}\\d)/.exec(resto);
 if(!mn)return ajuda+NL+'Me passa o número com DDD, tipo: link whatsapp 81999998888 quero o fone';
 let numero=mn[1].replace(/\\D/g,'');
 if(numero.length===10||numero.length===11)numero='55'+numero;
 if(numero.length<12||numero.length>13)return '🔗 Número estranho, Senhor Chefe: confere o DDD + número (ex.: 81999998888) e tenta de novo.';
 let msg=resto.slice(mn.index+mn[1].length).trim().replace(/^[:\\-–—]\\s*/,'');
 if(!msg)msg='Oi! Vi teu anúncio e quero saber mais 😊';
 const link='https://wa.me/'+numero+'?text='+encodeURIComponent(msg);
 try{localStorage.setItem('jarves-link-whats',link)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(link)}catch(e){}
 return '🔗 Link de WhatsApp pronto e copiado, Senhor Chefe (guardado neste aparelho, mesmo offline):'+NL+NL+link+NL+NL+'Quem tocar abre teu WhatsApp com a mensagem “'+msg+'” já escrita. Cola na bio do Instagram, no anúncio ou no status. “meu link whatsapp” mostra de novo.';
}
function comandoPix(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()};
 const tn=norm(t);
 const ajuda='💠 Pix copia e cola pronto, Senhor Chefe (offline, sem taxa): “pix copia e cola tua-chave 49,90 fone bluetooth” eu monto o código que o cliente cola no banco dele e paga o valor certo, copio e guardo neste aparelho. A chave pode ser e-mail, telefone com DDD ou chave aleatória. Sem valor também vale: “pix copia e cola tua-chave” e o cliente digita quanto. “meu pix” mostra o último. Eu só monto o código — quem paga é o cliente, eu não mexo em dinheiro.';
 if(tn==='meu pix'||tn==='ultimo pix'||tn==='pix guardado'){
  let g=null;try{g=localStorage.getItem('jarves-pix')}catch(e){}
  return g?'💠 Teu último Pix copia e cola guardado, Senhor Chefe:'+NL+g:ajuda;
 }
 const m=/^(?:gera(?:r)? pix|pix copia e cola|copia e cola pix|pix)[:\\s]+(.*)$/.exec(tn);
 if(!m)return null;
 const resto=(m[1]||'').trim();
 if(!resto||resto==='copia e cola')return ajuda;
 const partes=resto.split(/\\s+/);
 let chave=partes[0].replace(/[,;]$/,'');
 const digitos=chave.replace(/\\D/g,'');
 if(/^\\+?\\d[\\d().-]*$/.test(chave)&&(digitos.length===10||digitos.length===11))chave='+55'+digitos;
 else if(/^\\+?\\d[\\d().-]*$/.test(chave)&&digitos.length===13&&digitos.indexOf('55')===0)chave='+'+digitos;
 if(chave.length<5)return ajuda+NL+'Me passa a chave Pix certinha primeiro, tipo: pix copia e cola loja@exemplo.com 49,90 fone';
 let valor=null,desc='';
 const resto2=partes.slice(1).join(' ');
 const mv=/(\\d{1,6}(?:[.,]\\d{1,2})?)/.exec(resto2);
 if(mv&&parseFloat(mv[1].replace(',','.'))>0){valor=parseFloat(mv[1].replace(',','.'));desc=resto2.slice(mv.index+mv[1].length).trim()}
 else desc=resto2.trim();
 const campo=function(id,val){return id+String(val.length).padStart(2,'0')+val};
 const conta=campo('00','br.gov.bcb.pix')+campo('01',chave)+(desc?campo('02',desc.slice(0,40)):'');
 let payload=campo('00','01')+campo('26',conta)+campo('52','0000')+campo('53','986');
 if(valor)payload+=campo('54',valor.toFixed(2));
 payload+=campo('58','BR')+campo('59','SENHOR CHEFE')+campo('60','RECIFE')+campo('62',campo('05','***'))+'6304';
 let crc=0xFFFF;
 for(let i=0;i<payload.length;i++){crc^=payload.charCodeAt(i)<<8;for(let j=0;j<8;j++)crc=(crc&0x8000)?((crc<<1)^0x1021):(crc<<1);crc&=0xFFFF}
 const codigo=payload+crc.toString(16).toUpperCase().padStart(4,'0');
 try{localStorage.setItem('jarves-pix',codigo)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(codigo)}catch(e){}
 const fmt=function(n){return 'R$ '+n.toFixed(2).replace('.',',')};
 return '💠 Pix copia e cola pronto e copiado, Senhor Chefe (guardado neste aparelho, mesmo offline):'+NL+NL+codigo+NL+NL+(valor?'Valor já vem preenchido: '+fmt(valor)+(desc?' · '+desc:'')+'.':'Sem valor fixo: o cliente digita quanto vai pagar.')+' Manda esse código pro cliente colar no app do banco dele. Confere a chave antes de mandar. “meu pix” mostra de novo.';
}
function comandoOferta(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()};
 const tn=norm(t);
 const ajuda='🔥 Oferta pronta, Senhor Chefe (offline): “oferta de 79,90 por 49,90 fone bluetooth sem fio” eu calculo quantos % OFF, quanto o cliente economiza, o parcelamento em 3x sem juros e monto o texto pronto pra postar no status, Instagram e Kwai — copio e guardo neste aparelho. “minha oferta” mostra a última.';
 if(tn==='minha oferta'||tn==='ultima oferta'||tn==='oferta guardada'){
  let g=null;try{g=localStorage.getItem('jarves-oferta')}catch(e){}
  return g?'🔥 Tua última oferta guardada, Senhor Chefe:'+NL+NL+g:ajuda;
 }
 const m=/^(?:monta(?:r)? oferta|oferta|promocao)(?:[:\\s]+(.*))?$/.exec(tn);
 if(!m)return null;
 const resto=(m[1]||'').trim();
 if(!resto)return ajuda;
 const num=function(x){return parseFloat(String(x).replace(/\\./g,'').replace(',','.'))};
 let de=null,por=null,produto='';
 const m1=/^de\\s+r?\\$?\\s*(\\d[\\d.,]*)\\s+por\\s+r?\\$?\\s*(\\d[\\d.,]*)\\s*(.*)$/.exec(resto);
 if(m1){de=num(m1[1]);por=num(m1[2]);produto=(m1[3]||'').trim()}
 else{
  const m2=/^(.*?)\\s+de\\s+r?\\$?\\s*(\\d[\\d.,]*)\\s+por\\s+r?\\$?\\s*(\\d[\\d.,]*)$/.exec(resto);
  if(m2){produto=(m2[1]||'').trim();de=num(m2[2]);por=num(m2[3])}
 }
 if(!de||!por||!(de>0)||!(por>0))return ajuda+NL+'Me passa assim: oferta de 79,90 por 49,90 fone bluetooth';
 if(por>=de)return '🔥 Calma, Senhor Chefe: o preço novo ('+por+') não tá menor que o antigo ('+de+'), então não é oferta. Confere os valores e manda de novo, tipo: oferta de 79,90 por 49,90 fone bluetooth';
 const fmt=function(n){return 'R$ '+n.toFixed(2).replace('.',',')};
 const off=Math.round((1-por/de)*100);
 const economia=de-por;
 const parcela=por/3;
 const nome=produto?produto.charAt(0).toUpperCase()+produto.slice(1):'Achadinho do dia';
 const texto='🔥 OFERTA: '+nome+NL+'De '+fmt(de)+' por só '+fmt(por)+' ('+off+'% OFF)'+NL+'💰 Tu economiza '+fmt(economia)+' · ou 3x de '+fmt(parcela)+' sem juros'+NL+'👉 Chama no link da bio antes que acabe!';
 try{localStorage.setItem('jarves-oferta',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '🔥 Oferta pronta e copiada, Senhor Chefe (guardada neste aparelho, mesmo offline):'+NL+NL+texto+NL+NL+'É só colar no status do WhatsApp, no Instagram ou na legenda do vídeo. “minha oferta” mostra de novo.';
}
function comandoCupom(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()};
 const tn=norm(t);
 const ajuda='🎟️ Cupom pronto, Senhor Chefe (offline): “cupom fone bluetooth 49,90 desconto 10% codigo CHEFE10 validade 7 dias” eu monto o texto do cupom com o preço final, a data que vence, copio e guardo neste aparelho. Sem código eu invento um (CHEFE10). “meu cupom” mostra o último.';
 if(tn==='meu cupom'||tn==='ultimo cupom'||tn==='cupom guardado'){
  let g=null;try{g=localStorage.getItem('jarves-cupom')}catch(e){}
  return g?'🎟️ Teu último cupom guardado, Senhor Chefe:'+NL+NL+g:ajuda;
 }
 const m=/^(?:monta(?:r)? cupom|cupom)(?:[:\\s]+(.*))?$/.exec(tn);
 if(!m)return null;
 const resto=(m[1]||'').trim();
 if(!resto)return ajuda;
 const mpct=/(\\d+(?:[.,]\\d+)?)\\s*%/.exec(resto);
 if(!mpct)return ajuda+NL+'Me passa a porcentagem, tipo: cupom fone bluetooth 49,90 desconto 10%';
 const pct=parseFloat(mpct[1].replace(',','.'));
 if(!(pct>0)||pct>90)return '🎟️ Calma, Senhor Chefe: desconto de '+pct+'% não fecha a conta. Usa entre 1% e 90%, tipo: cupom fone bluetooth 49,90 desconto 10%';
 const mcod=/codigo\\s+([a-z0-9_-]+)/.exec(resto);
 const codigo=(mcod?mcod[1]:'chefe'+Math.round(pct)).toUpperCase();
 const mval=/validade\\s+(\\d+)\\s*dias?/.exec(resto)||/(\\d+)\\s*dias?\\s+de\\s+validade/.exec(resto);
 const dias=mval?Math.min(365,Math.max(1,parseInt(mval[1],10))):7;
 const vence=new Date();vence.setDate(vence.getDate()+dias);
 const pad=function(n){return (n<10?'0':'')+n};
 const dataVence=pad(vence.getDate())+'/'+pad(vence.getMonth()+1)+'/'+vence.getFullYear();
 let restoLimpo=resto.replace(/codigo\\s+[a-z0-9_-]+/,' ').replace(/validade\\s+\\d+\\s*dias?/,' ').replace(/\\d+\\s*dias?\\s+de\\s+validade/,' ').replace(/desconto\\s*/,' ').replace(/\\d+(?:[.,]\\d+)?\\s*%/,' ');
 let preco=null;
 const mpreco=/(?:r\\$\\s*)?(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+,\\d{2}|\\d+\\.\\d{2})/.exec(restoLimpo);
 if(mpreco){preco=parseFloat(mpreco[1].replace(/\\./g,'').replace(',','.'));restoLimpo=restoLimpo.replace(mpreco[0],' ')}
 const produto=restoLimpo.replace(/\\s+/g,' ').trim();
 const nome=produto?produto.charAt(0).toUpperCase()+produto.slice(1):'Achadinhos Pra Casa';
 const fmt=function(n){return 'R$ '+n.toFixed(2).replace('.',',')};
 const pctTxt=(pct%1===0?String(Math.round(pct)):String(pct).replace('.',','))+'%';
 let texto='🎟️ CUPOM '+codigo+': '+pctTxt+' OFF em '+nome;
 if(preco&&preco>0){const final=preco*(1-pct/100);texto+=NL+'De '+fmt(preco)+' por só '+fmt(final)+' com o cupom'}
 texto+=NL+'👉 Usa o código '+codigo+' no link da bio'+NL+'⏰ Vale até '+dataVence+' ('+dias+(dias===1?' dia':' dias')+') — corre antes que vença!';
 try{localStorage.setItem('jarves-cupom',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '🎟️ Cupom pronto e copiado, Senhor Chefe (guardado neste aparelho, mesmo offline):'+NL+NL+texto+NL+NL+'É só colar no status do WhatsApp, no Instagram ou na legenda do vídeo. “meu cupom” mostra de novo.';
}
function comandoSorteio(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()};
 const tn=norm(t);
 const ajuda='🎁 Sorteio pronto, Senhor Chefe (offline): “sorteio fone bluetooth sem fio em 7 dias” eu monto a legenda completa do sorteio (prêmio, regras, data do resultado e aviso anti-golpe), copio e guardo neste aparelho. Também vale “sorteio kit 6 cadeiras data 10/01” e com valor: “sorteio fone bluetooth 49,90 em 7 dias”. Sem data eu marco pra daqui a 7 dias. “meu sorteio” mostra o último.';
 if(tn==='meu sorteio'||tn==='ultimo sorteio'||tn==='sorteio guardado'){
  let g=null;try{g=localStorage.getItem('jarves-sorteio')}catch(e){}
  return g?'🎁 Teu último sorteio guardado, Senhor Chefe:'+NL+NL+g:ajuda;
 }
 const m=/^(?:monta(?:r)? sorteio|sorteio)(?:[:\\s]+(.*))?$/.exec(tn);
 if(!m)return null;
 const resto=(m[1]||'').trim();
 if(!resto)return ajuda;
 const pad=function(n){return (n<10?'0':'')+n};
 let restoLimpo=resto;
 let dataTxt=null;
 const mdata=/(?:data\\s+|dia\\s+|em\\s+)?(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?/.exec(restoLimpo);
 const mdias=/(?:em|daqui a|daqui|faltam?)\\s+(\\d+)\\s*dias?/.exec(restoLimpo)||/(\\d+)\\s*dias?\\s+(?:pro|para o|pra o)\\s+sorteio/.exec(restoLimpo);
 if(mdata){
  const dia=parseInt(mdata[1],10),mes=parseInt(mdata[2],10);
  let ano=mdata[3]?parseInt(mdata[3],10):new Date().getFullYear();
  if(ano<100)ano+=2000;
  if(dia<1||dia>31||mes<1||mes>12)return '🎁 Data estranha, Senhor Chefe. Usa assim: sorteio fone bluetooth data 10/01';
  let d=new Date(ano,mes-1,dia);
  if(!mdata[3]&&d<new Date(new Date().toDateString()))d=new Date(ano+1,mes-1,dia);
  dataTxt=pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear();
  restoLimpo=restoLimpo.replace(mdata[0],' ');
 }else{
  const dias=mdias?Math.min(365,Math.max(1,parseInt(mdias[1],10))):7;
  const d=new Date();d.setDate(d.getDate()+dias);
  dataTxt=pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear();
  if(mdias)restoLimpo=restoLimpo.replace(mdias[0],' ');
 }
 let preco=null;
 const mpreco=/(?:r\\$\\s*)?(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+,\\d{2}|\\d+\\.\\d{2})/.exec(restoLimpo);
 if(mpreco){preco=parseFloat(mpreco[1].replace(/\\./g,'').replace(',','.'));restoLimpo=restoLimpo.replace(mpreco[0],' ')}
 const produto=restoLimpo.replace(/\\s+/g,' ').trim();
 if(!produto)return ajuda+NL+'Me diz o prêmio, tipo: sorteio fone bluetooth sem fio em 7 dias';
 const nome=produto.charAt(0).toUpperCase()+produto.slice(1);
 const fmt=function(n){return 'R$ '+n.toFixed(2).replace('.',',')};
 let texto='🎁 SORTEIO NA ACHADINHOS PRA CASA!'+NL+'🏆 Prêmio: '+nome+(preco&&preco>0?' (vale '+fmt(preco)+')':'')+NL+NL+'Pra participar:'+NL+'1️⃣ Segue a loja aqui no Instagram'+NL+'2️⃣ Curte esta foto'+NL+'3️⃣ Marca 2 amigos nos comentários (pode comentar várias vezes, amigos diferentes)'+NL+'4️⃣ Compartilha nos stories e marca a loja'+NL+NL+'📅 Resultado: '+dataTxt+', nos stories'+NL+'⏰ O ganhador tem 48h pra responder, senão sorteio de novo'+NL+'⚠️ A loja NUNCA pede senha nem Pix pra entregar prêmio. Se pedirem, é golpe!'+NL+NL+'Boa sorte! 🍀 #sorteio #achadinhos #achadinhospracasa';
 try{localStorage.setItem('jarves-sorteio',texto)}catch(e){}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(texto)}catch(e){}
 return '🎁 Sorteio pronto e copiado, Senhor Chefe (guardado neste aparelho, mesmo offline):'+NL+NL+texto+NL+NL+'Confere o prêmio e a data antes de postar — só posta sorteio que tu vai entregar de verdade. “meu sorteio” mostra de novo.';
}
async function comandoInstalar(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()};
 const tn=norm(t);
 const quer=/^(instalar( a)?( jarves| app)?|instala( a)?( jarves| app)?|virar app|icone na tela inicial|adicionar a tela inicial|colocar na tela inicial|conferir instalacao|ja instalei|jarves instalada|to instalada|esta instalada)\\??$/.test(tn);
 if(!quer)return null;
 let instalada=false;
 try{instalada=!!((window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone)}catch(e){}
 let sw='não conferido';
 try{
  if('serviceWorker' in navigator){const reg=await navigator.serviceWorker.getRegistration();sw=reg?'pronto ✅ (o básico funciona offline)':'ainda registrando — recarrega a página uma vez'}
  else sw='este navegador não tem service worker';
 }catch(e){sw='não consegui conferir agora'}
 const promptPronto=typeof p!=='undefined'&&!!p;
 const cab='📲 Instalar a Jarves como app, Senhor Chefe:'+NL+
  '• Modo agora: '+(instalada?'app instalado ✅ (sem barra do navegador)':'navegador (ainda não instalada neste aparelho)')+NL+
  '• Base offline (service worker): '+sw+NL+
  '• Ícone: PNG 192 e 512 prontos no servidor (era o que faltava pro Chrome liberar)';
 if(instalada){
  return cab+NL+NL+'Já tô instalada neste aparelho, Senhor Chefe — é só abrir pelo meu ícone na tela inicial. Honesto: bolinha por cima dos outros apps, alarme com o app fechado e assistente padrão são do app Android de verdade (APK v85, fala “app android”) — a página instalada sozinha não faz isso.';
 }
 if(promptPronto){
  try{
   p.prompt();
   const escolha=await p.userChoice;
   if(escolha&&escolha.outcome==='accepted'){try{localStorage.setItem('jarves-instalada','sim')}catch(e){}return cab+NL+NL+'✅ Instalando, Senhor Chefe! Daqui a pouco meu ícone aparece na tua tela inicial — abre por ele que eu venho como app, sem barra do navegador.'}
   return cab+NL+NL+'Tu fechou a janela de instalar, Senhor Chefe. Quando quiser, fala “instalar jarves” de novo ou toca no botão verde “Instalar no celular” aqui em cima.';
  }catch(e){}
 }
 return cab+NL+NL+'Um passo só, Senhor Chefe, no Chrome do celular:'+NL+
  '1️⃣ Toca nos 3 pontinhos ⋮ no canto de cima do Chrome'+NL+
  '2️⃣ Toca em “Instalar app” (ou “Adicionar à tela inicial”)'+NL+
  '3️⃣ Confirma em “Instalar”'+NL+
  'Pronto: meu ícone fica na tela inicial e eu abro como app, com o básico offline. Se aparecer o botão verde “Instalar no celular” aqui em cima da página, pode tocar nele direto.'+NL+
  'Honesto: isso é o app pela tela inicial. Bolinha por cima dos apps, assistente padrão, ler tela direto e casa no Wi-Fi ainda precisam do app Android de verdade.';
}
function lerFilaOffline(){try{const a=JSON.parse(localStorage.getItem('jarves-fila-offline')||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
function guardarFilaOffline(a){try{localStorage.setItem('jarves-fila-offline',JSON.stringify(a.slice(-20)))}catch(e){}}
function enfileirarOffline(v){const a=lerFilaOffline();if(a.some(function(x){return x&&x.texto===v}))return a.length;a.push({texto:v,at:Date.now()});guardarFilaOffline(a);return a.length}
function comandoFila(v,t){
 const NL=String.fromCharCode(10);
 const norm=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()};
 const tn=norm(t);
 if(/^(limpa|apaga|esvazia) (a )?fila( offline)?$/.test(tn)){
  const n=lerFilaOffline().length;guardarFilaOffline([]);
  return n?'🧹 Fila offline limpa, Senhor Chefe: apaguei '+n+' pergunta(s) guardada(s).':'📥 Tua fila offline já tava vazia, Senhor Chefe.';
 }
 if(!/^(minha fila|fila offline|fila|perguntas guardadas|o que ta na fila|o que esta na fila)\\??$/.test(tn))return null;
 const a=lerFilaOffline();
 if(!a.length)return '📥 Tua fila offline tá vazia, Senhor Chefe. Se a internet cair, a pergunta que tu fizer pro Gemini fica guardada aqui e eu mando sozinha quando a internet voltar — nada se perde.';
 const linhas=a.map(function(x,i){
  let hora='';try{hora=' ('+new Date(x.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+')'}catch(e){}
  return (i+1)+'. “'+x.texto+'”'+hora;
 });
 return '📥 Fila offline, Senhor Chefe — '+a.length+' pergunta(s) guardada(s)'+(navigator.onLine?', mandando agora...':', esperando a internet voltar:')+NL+linhas.join(NL)+NL+'Fala “limpa fila” se quiser apagar sem mandar.';
}
let enviandoFila=false;
async function enviarFilaOffline(){
 if(enviandoFila||!navigator.onLine)return;
 let a=lerFilaOffline();if(!a.length)return;
 enviandoFila=true;
 try{
  add('📶 Internet de volta, Senhor Chefe — mandando '+a.length+' pergunta(s) que tavam guardadas na fila offline...','ia');
  while(a.length){
   const item=a[0];
   const r=await fetch('/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:item.texto})});
   if(!r.ok)throw new Error('chat '+r.status);
   const j=await r.json();
   const resp='↩️ Resposta da pergunta guardada “'+item.texto+'”: '+(j.reply||j.error||'Sem resposta.');
   add(resp,'ia');falar(j.reply||'');
   a=a.slice(1);guardarFilaOffline(a);
  }
  add('✅ Fila offline vazia, Senhor Chefe — mandei tudo que tava guardado.','ia');
 }catch(e){
  add('📴 Ainda não consegui mandar a fila offline, Senhor Chefe — fica tudo guardado e eu tento de novo quando a internet firmar.','ia');
 }
 enviandoFila=false;
}
addEventListener('online',function(){enviarFilaOffline()});
addEventListener('offline',function(){add('📴 Internet caiu, Senhor Chefe. O básico offline continua (lista, dinheiro, notas, agenda, cofrinho e os comandos prontos) e pergunta pro Gemini eu guardo na fila pra mandar sozinha quando voltar.','ia')});
setTimeout(function(){const a=lerFilaOffline();if(!a.length)return;if(navigator.onLine)enviarFilaOffline();else add('📴 Tem '+a.length+' pergunta(s) guardada(s) na fila offline, Senhor Chefe — mando sozinha quando a internet voltar. Fala “minha fila” pra ver.','ia')},1500);
async function comando(v){mostrarCenaAssunto(v);const t0=v.toLowerCase().trim();const _tnVig=t0.normalize('NFD').replace(/[\u0300-\u036f]/g,'');if(/^(jarves[, ]*)?(fica de olho|monitora|vigia)\b/.test(_tnVig)||/^(minhas vigilancias|o que (tu|voce|vc) (ta|esta) vigiando|para de vigiar|parar de vigiar|confere (a |as |minha |minhas )?vigilancia)/.test(_tnVig))return null; // v223: vigilancia mora no servidor, pagina nao intercepta
if(/^(jarves[, ]*)?((minhas? )?perguntas? pendentes?|cancela(r)? pergunta pendente|apaga(r)? pergunta pendente|remove(r)? pergunta pendente)\b/.test(_tnVig))return null; // v236: pergunta pendente mora no servidor, pagina nao intercepta
const cpalco0=comandoPalco(v,t0);if(cpalco0)return cpalco0;const cresumo=comandoResumoTexto(v,t0);if(cresumo)return cresumo;const ctrad=await comandoTraduzir(v,t0);if(ctrad)return ctrad;const ccorr=await comandoCorrigir(v,t0);if(ccorr)return ccorr;const chash=comandoHashtags(v,t0);if(chash)return chash;if(t0==='ajuda'||t0==='menu'||t0.includes('o que tu sabe fazer')||t0.includes('o que você sabe fazer')||t0.includes('teus comandos'))return ['⚙️ O que eu sei fazer, Senhor Chefe:','☀️ Meu dia: “meu dia” junta data, compromissos, alarmes, lista, dinheiro, vendas, fiados, notas, memória e tarefas num resumo só.','🎤 Voz: toca em Áudio e fala; eu respondo falando. “para de falar” desliga minha voz e “volta a falar” liga de novo (fica guardado no aparelho; alarme fala sempre). Minha voz é masculina, estilo mordomo, gerada no servidor (não depende da voz do teu celular) · “voz masculina” liga a do servidor · “voz do aparelho” volta pra voz do celular · “trocar voz” lista as vozes do aparelho · “testar voz” me faz falar uma frase. Sem internet ou se o servidor falhar, uso a voz do aparelho sozinha.','📅 Compromissos: “compromisso amanhã às 10h dentista” · “compromisso 28/12 às 14:30 reunião” · “meus compromissos” · “cancela compromisso dentista” (fica no aparelho, mesmo offline; na hora eu apito se a Jarves estiver aberta).','⏰ Alarme e lembrete: “alarme em 5 minutos”, “alarme às 7:30 pra acordar” ou “me lembra de postar o vídeo amanhã às 7h” · “meus lembretes” lista com data e hora · “cancela lembrete 1”. No app Android eu toco mesmo com o app fechado (vibra, despertador e tela cheia) e reagendo sozinha se o celular reiniciar.','🛒 Lista de compras: “adiciona leite na lista” · “minha lista” · “tira leite da lista” · “limpa lista” (fica no aparelho, mesmo offline).','💰 Dinheiro: “gastei 20 no mercado” · “ganhei 50 de comissão” · “meu saldo” · “meus gastos” · “apaga último gasto” (fica no aparelho, mesmo offline).','🧮 Conta: “calcula 20% de 150” · “quanto é 12 x 8” · “troco de 50 paguei 37” (funciona offline).','📝 Notas: “anota comprar parafuso” · “minhas notas” · “apaga nota parafuso” · “limpa notas” (fica no aparelho, mesmo offline).','💾 Backup: “meu backup” baixa um arquivo com lista, dinheiro, notas, compromissos, alarmes, memória, vendas, fiados e contas deste aparelho e copia o texto (funciona offline). Pra voltar: “restaurar backup” e escolhe o arquivo, ou cola o texto do backup aqui no chat.','💬 Conversa: guardo as últimas 100 mensagens neste aparelho e restauro quando tu abre de novo, mesmo offline. “minha conversa” mostra o resumo · “copia conversa” copia tudo e baixa jarves-conversa.txt pra mandar pros manos · “limpar conversa” apaga. 📝 Resumir texto offline: “resume esse texto:” + texto colado devolve as frases principais e os números/datas, copiado pra colar — sem mandar o texto pra servidor nenhum.','🌐 Tradutor: “traduz pra inglês: bom dia” · “traduz pra espanhol: quanto custa?” · “como se fala obrigado em inglês” · “traduz: hello my friend” detecta a língua sozinha; a tradução vem copiada pra colar e frases básicas funcionam sem internet.','✍️ Corrigir texto: “corrige: teu texto aqui” ou “melhora esse texto: ...” devolve corrigido e bonito, copiado pra colar, mantendo sentido e valores.','🎯 Foco de trabalho: “foco 25 minutos pra postar vídeo” · “meu foco” mostra quanto falta · “para o foco” cancela. Quando acaba eu apito e falo (deixa a Jarves aberta; fica guardado no aparelho, mesmo offline).','🔁 Conversor offline: “converte 5 km em milhas” · “converte 2 kg em gramas” · “converte 30 graus em fahrenheit” · “converte 90 minutos em horas” (distância, peso, volume, tempo e temperatura, sem internet).','🔐 Senha forte offline: “gera senha” (16 caracteres) · “gera senha 20” · “gera senha sem símbolos” · “gera pin 6” (só números). Gero aqui no aparelho, sem internet, e não guardo a senha em lugar nenhum.','🏷️ Desconto e parcelamento offline: “desconto 20% de 150” diz quanto tu paga e economiza · “parcela 1200 em 12x” diz quanto fica por mês, com ou sem juros.','⚖️ Comparador de preço offline: “compara 500g 12,90 com 1kg 22,90” diz qual compensa, o preço por 100g/100ml/unidade e quanto economiza · “preço por unidade 12,90 500g” mostra o preço unitário de um produto só.','📊 Relatório da semana offline: “minha semana” junta ganhou/gastou dos últimos 7 dias, maior gasto, vendas e comissão da semana, fiados a receber, compromissos da semana, lista, notas e alarmes num resumo só e copia pra colar onde quiser.','📱 Stories de venda offline: “stories fone bluetooth sem fio 49,90” monta sequência de 5 telas (enquete, achado, preço, prova, chamada), copia tudo e guarda no aparelho · “meus stories” mostra os últimos.','🎣 Ganchos de vídeo offline: “gancho fone bluetooth sem fio 49,90” monta 5 frases pros primeiros 3 segundos do Shorts/Reels/Kwai, copia a 1ª e guarda no aparelho · “meu gancho” mostra os últimos.','▶️ Descrição do YouTube offline: “descrição youtube fone bluetooth sem fio 49,90” monta descrição com chamada pro teu link, capítulos e hashtags, copia e guarda no aparelho · “minha descrição” mostra a última.','🪪 Bio da loja offline: “bio achadinhos pra casa” monta 3 bios curtas com chamada pro teu link, copia a 1ª e guarda no aparelho · “minha bio” mostra a última.','🔎 Títulos offline: “titulo fone bluetooth sem fio 49,90” gera 5 títulos que o povo procura (YouTube/Shopee/Instagram), copia o 1º e guarda no aparelho · “meu titulo” mostra os últimos.','💬 Respostas pra comprador offline: “resposta preço fone bluetooth 49,90” monta a resposta pronta e copia pra colar no WhatsApp/Instagram · tipos: entrega, estoque, link, desconto, pix, troca, garantia, oi, obrigado · “resposta” mostra o menu.','✍️ Legenda offline: “legenda fone bluetooth 49,90” monta legenda com chamada pro teu link e hashtags, copia e guarda no aparelho · “hashtags fone bluetooth” só as hashtags · “minha legenda” mostra a última.','🗓️ Plano de posts offline: “plano de posts fone bluetooth, kit 6 cadeiras” monta 7 dias de vídeo revezando produto, formato e horário e guarda no aparelho · “plano de hoje” mostra o de hoje · “meu plano” mostra a semana.','🏆 Meta de vendas offline: “meta 1000 comissão 5” diz quantas vendas faltam pra bater a meta · “meta 1000 em 30 dias comissão 5” divide por dia · “meta 1000 preço 49,90 comissão 10%” calcula pelo preço.','📈 Lucro e margem offline: “lucro compro 30 vendo 50” mostra lucro, margem e markup · “preço compro 30 quero 50% de lucro” diz por quanto vender · “comissão 10% de 49,90” diz quanto tu ganha por venda.','🎬 Roteiro de vídeo offline: “roteiro fone bluetooth sem fio 49,90” monta gancho, fala de 30 segundos, legenda e hashtags prontos pra gravar pro Kwai/Instagram/YouTube, já copiado.','📣 Anúncio pronto offline: “anúncio fone bluetooth sem fio 49,90” monta o texto de divulgação pronto pra colar no WhatsApp/Instagram e copia pra área de transferência. Sem preço também funciona: “anúncio kit 6 cadeiras”.','🧠 Memória sincronizada: “guarda que ...” guarda no aparelho E no servidor (sem repetir) · “o que tu lembra” junta os dois · “esquece ...” apaga dos dois · “sincroniza memória” confere os dois lados. Se o Render reiniciar e apagar o servidor, ao abrir aqui eu restauro sozinha do teu aparelho — inclusive a memória contínua (episódios, preferências e o que aprendi estudando), que sincroniza sozinha ao abrir.','📋 Tarefa em segundo plano: “tarefa ...” · “trabalha nisso: ...” ela comeca na hora, faz ate 5 seguidas sem travar e mostra o resultado quando tu voltar · “minhas tarefas” mostra o que ela esta fazendo agora · “resultados” · “avisa quando terminar” liga a notificacao neste aparelho · “cancela tarefa 1” tira da fila · “refaz tarefa 1” tenta de novo na hora. Agendar pra depois: “daqui a 10 minutos trabalha nisso: escreve um anúncio” · “trabalha nisso daqui a 1 hora: ...” · “agenda trabalho depois de amanhã às 7h: ...” · “segunda-feira às 7h trabalha nisso: ...” — ela espera a hora e faz sozinha.','📥 Pergunta pendente: se minha cota grátis estourar no meio de uma pergunta, eu guardo ela sozinha e tento de novo depois, sem tu mandar outra vez — a resposta chega aqui uma vez só. “minhas perguntas pendentes” lista o que tá esperando (com tentativas e próxima tentativa) · “cancela pergunta pendente 1” cancela uma · “cancela pergunta pendente todas” cancela tudo.','🔁 Rotinas automáticas: “todo dia às 7h trabalha nisso: escreve 3 ideias de post” ela faz sozinha todo dia nesse horário, sem tu pedir de novo · “minhas rotinas” lista · “cancela rotina 1” apaga. O resultado aparece quando tu abrir a Jarves.','🔎 Pesquisa com fontes: “pesquisa com fontes ...” ou “pesquisa profunda ...” eu pesquiso na internet de verdade (busca do Google no Gemini) e respondo com os links das fontes · “pesquisar ...” abre no Google · pergunta de notícia/preço de hoje eu já pesquiso sozinha.','🧊 Palco holográfico: a tela grande é o palco azul de montagem e a conversa fica numa telinha pequena (dá pra minimizar no – e expandir no ⛶). “criar uma moto” / “montar um carro” monta peça por peça no palco com as etapas aparecendo uma a uma · “montagem 3d” monta a Jarves · “desliga holograma” apaga o palco.','🎚️ Qualidade gráfica: “qualidade economica” deixa leve pro celular fraco (menos partículas/FPS, sem blur/sombra), “qualidade equilibrada” é o padrão, “qualidade alta” reforça o visual; “qualidade” mostra o modo atual. Fica guardado no aparelho.','📦 Pacote pros manos: “pacote pros manos” monta o resumo feito/falta/próximo passo pronto pra copiar e mandar pros manos ajudarem · “o que falta na jarves” mostra só o que falta · “teu progresso” mostra a estimativa honesta.','🏬 Minhas lojas: “minhas lojas” lista todas as tuas frentes com link (Magalu, estampas T&M, Kiwify, Méliuz, 99Freelas, Instagram, YouTube) · “abrir mercado livre/magalu/kiwify/méliuz/99freelas/shopee” abre o site · “meu kiwify” · “meu méliuz” · “meu 99freelas” · “minha loja de estampas” abre direto a tua página.','📱 Abrir: “abrir youtube/instagram/whatsapp/kwai/google” · “meu instagram” · “meu youtube” · “minha loja”.','🗺️ Mapa: “mapa Recife” · 📞 Ligar: “ligar para 81...” · 🕐 “que horas” / “que dia”.','📷 Foto: toca na câmera que eu olho e explico. 🖥️ Tela: toca no monitor que eu leio tua tela.','🔎 Busca offline: “procura aniversário” / “busca parafuso” / “acha leite” procura na tua memória, notas, lista, compromissos, conversa, vendas, fiados e contas, sem precisar de internet.','📟 Status dela: “status” / “como tu tá” mostra versão, servidor, memória, notas, lista, compromissos, voz, holograma e digital num painel só.','🧾 Orçamento pronto offline: “orçamento vídeo 150; capa 50” monta o orçamento com total, sinal de 50% e validade, copia e guarda no aparelho · “meu orçamento” mostra o último.','💸 Cobrança pronta offline: “cobrança vídeo de divulgação 150” monta a mensagem educada pra cobrar o cliente, copia e guarda no aparelho · “cobrança atrasada vídeo 150” versão firme · “cobrança vídeo 150 vence 28/12” com vencimento · “minha cobrança” mostra a última.','🤝 Proposta pronta offline: “proposta edição de vídeo 50 em 2 dias” monta o texto pra colar no 99Freelas (serviço, valor fechado, prazo, pagamento pela plataforma), copia e guarda no aparelho · sem prazo também funciona · “minha proposta” mostra a última.','✅ Entrega pronta offline: “entrega vídeo de divulgação” monta a mensagem de entrega pro cliente com pedido de avaliação, copia e guarda no aparelho · com link: “entrega vídeo link https://...” · “minha entrega” mostra a última.','🧾 Recibo pronto offline: “recibo vídeo de divulgação 150 pix” monta o recibo com serviço, valor, forma de pagamento e data, copia e guarda no aparelho · “meu recibo” mostra o último.','📒 Fiado offline: “fiado João vídeo 150” anota quem te deve · “meus fiados” lista com total · “pagou João” baixa quando receber.','💵 Vendas offline: “vendi fone bluetooth 49,90 comissão 4,99” anota a venda · “minhas vendas” lista com total vendido e comissão · “apaga última venda” corrige.','🏅 Placar de feitos offline: “fiz post no instagram” · “fiz proposta no 99freelas” · “fiz vídeo do fone” anota com a hora e o tipo · “meu placar” mostra feitos de hoje (meta: 3), da semana e tua sequência de dias seguidos · “apaga último feito” corrige. Entra no “meu dia”, no status, na busca e no backup.','💡 Ideias offline: “ideia: vender bolo no pote” guarda na hora · “minhas ideias” lista abertas e feitas · “ideia feita 1” marca feita · “apaga ideia 1” remove. Entra no “meu dia”, no status, na busca e no backup.','🎂 Aniversários offline: “aniversário da mãe 10/05” guarda e nunca esquece · “aniversário do João 03/09/1990” diz quantos anos ele faz · “meus aniversários” lista por quem faz primeiro · “próximo aniversário” · “quantos dias pro aniversário da mãe” · “apaga aniversário mãe” remove. Aviso no “meu dia” hoje e até 7 dias antes.','🐷 Cofrinho offline: “cofrinho meta 500” define a meta · “guardei 50 no cofrinho” anota · “tirei 20 do cofrinho” retira · “meu cofrinho” mostra saldo, barra de progresso e quanto falta · “apaga último cofrinho” corrige. Entra no “meu dia”, no status, na busca e no backup.','📦 Estoque offline: “estoque fone bluetooth 10 custo 30” cadastra com quantidade e custo · “chegou 5 fone” soma · “saiu 2 fone” baixa e avisa se ficar baixo (2 ou menos) ou zerar · “meu estoque” lista com valor parado · “apaga estoque fone” remove. Entra no “meu dia”, no status, na busca e no backup.',
'🧮 Taxa do anúncio offline: “taxa vendo 100 taxa 14% frete 20 custo 40” mostra quanto a plataforma tira, quanto sobra e teu lucro · “preço pra sobrar 80 taxa 14% frete 20” diz por quanto anunciar pra sobrar 80.','🔗 Cofre de links offline: “guarda link fone bluetooth https://...” guarda teu link de afiliado com nome · “meus links” lista · “copia link fone” copia pra colar · “abre link fone” abre · “apaga link fone” remove.','👥 Clientes offline: “cliente João 81999998888 gosta de fone bluetooth” anota nome, telefone e interesse · “meus clientes” lista · “chamar cliente João” abre o WhatsApp dele · “apaga cliente João” remove. Sem telefone também vale: “cliente Maria quer kit de cadeiras”.','📦 Pedidos offline: “pedido João fone bluetooth 49,90 entrega 28/12” anota cliente, item, valor e data · “meus pedidos” lista por entrega com total e avisa atrasado · “entreguei João” baixa quando entregar · “cancela pedido João” apaga.','📄 Contas a pagar offline: “conta internet 99,90 vence dia 10” anota a conta com vencimento · “conta luz 150 vence 10/01” também vale · “minhas contas” lista por vencimento com total e avisa vencida/hoje · “paguei conta internet” baixa quando pagar.','🛡️ Modo segurança da casa (v103): “ativar modo segurança” dentro do app escuta tua palavra-chave (padrão “proteja o celeiro”, troca em “trocar palavra de segurança para ...”) com notificação visível e botão Desligar, nada gravado/enviado; ao ouvir, vibra, registra o horário, liga só luz/sirene autorizada (“autorizar luz na segurança nome”) e abre tela de emergência com botão grande Ligar 190 — quem toca é o Senhor Chefe, sem ligação automática. “histórico de segurança” mostra os registros.','🏠 Casa no Wi-Fi offline: “aparelho tv 192.168.0.10” cadastra o aparelho (nasce bloqueado) · “minha casa” lista · “permitir tv” libera eu mexer, “bloquear tv” trava · “abrir aparelho tv” abre o painel dele no mesmo Wi-Fi (só permitido) · “apaga aparelho tv” remove. Não guardo senha de aparelho; descobrir sozinha no Wi-Fi é o próximo degrau do app Android.','📲 Status do WhatsApp offline: “status whatsapp fone bluetooth 49,90” monta 3 textos curtos pro status vender, copia o 1º e guarda no aparelho · “meu status whatsapp” mostra o último. Só rota grátis: o Claude foi removido a teu pedido, nada pago.','🔗 Link de WhatsApp offline: “link whatsapp 81999998888 quero o fone bluetooth” monta o link que abre teu WhatsApp já com a mensagem escrita, copia e guarda no aparelho · “meu link whatsapp” mostra o último.','💠 Pix copia e cola offline: “pix copia e cola tua-chave 49,90 fone bluetooth” monta o código Pix com valor certo pra cliente pagar, copia e guarda no aparelho · “meu pix” mostra o último. Eu só monto o código, não mexo em dinheiro.','🔥 Oferta pronta offline: “oferta de 79,90 por 49,90 fone bluetooth” calcula % OFF, economia e 3x sem juros e monta o texto pronto pra postar, copia e guarda no aparelho · “minha oferta” mostra a última.','🎟️ Cupom pronto offline: “cupom fone bluetooth 49,90 desconto 10% codigo CHEFE10 validade 7 dias” monta o cupom com preço final e data que vence, copia e guarda no aparelho · sem código eu invento um · “meu cupom” mostra o último.','🎁 Sorteio pronto offline: “sorteio fone bluetooth sem fio em 7 dias” monta a legenda completa do sorteio (prêmio, regras, data do resultado e aviso anti-golpe), copia e guarda no aparelho · também vale “sorteio kit 6 cadeiras data 10/01” · “meu sorteio” mostra o último.','📲 Instalar como app: “instalar jarves” confere se já tô instalada neste aparelho, abre a janela de instalar quando o Chrome libera e, se não liberar, te guia num passo só (⋮ do Chrome → Instalar app) pra meu ícone ficar na tela inicial com o básico offline. Ícones PNG 192/512 prontos no servidor.','📥 Fila offline: sem internet (ou se a ligação falhar) tua pergunta pro Gemini fica guardada no aparelho e eu mando sozinha quando a internet voltar ou quando tu reabrir — nada se perde. “minha fila” mostra o que tá guardado · “limpa fila” apaga sem mandar. Eu aviso quando a internet cai e quando volta.',
'🔗 Conectar apps: “conectar todos os apps” mostra a central com o estado real de cada app e a fila de ativação oficial; “contas conectadas” resume as contas. Senha/chave nunca no chat e nada é publicado sem tua aprovação.',
'👁️ Vigilância: fala “fica de olho no preço do fone bluetooth” que eu confiro de 6 em 6h (quando o servidor tá acordado) e só te aviso se mudar — sem mudança, silêncio. “minhas vigilâncias” lista, “confere vigilância agora” força, “para de vigiar 1” para.',
'📥 Pergunta pendente: se a cota grátis estourar numa pergunta, eu guardo e tento sozinha de novo depois (até 6 tentativas), e a resposta chega uma vez só. “minhas perguntas pendentes” lista, “cancela pergunta pendente 1” cancela.',
'Fora isso, pergunta qualquer coisa que o Gemini responde.'].join(String.fromCharCode(10));const catual=await comandoAtualizar(v,t0);if(catual)return catual;const ctarefa=await comandoTarefasAviso(v,t0);if(ctarefa)return ctarefa;const cetapas=await comandoEtapas(v,t0);if(cetapas)return cetapas;const cagendar=await comandoAgendarTrabalho(v,t0);if(cagendar)return cagendar;const crotina=await comandoRotinas(v,t0);if(crotina)return crotina;const csw=comandoStatusWhats(v,t0);if(csw)return csw;const clw=comandoLinkWhats(v,t0);if(clw)return clw;const cpix=comandoPix(v,t0);if(cpix)return cpix;const cofe=comandoOferta(v,t0);if(cofe)return cofe;const ccup=comandoCupom(v,t0);if(ccup)return ccup;const csor=comandoSorteio(v,t0);if(csor)return csor;const cinst=await comandoInstalar(v,t0);if(cinst)return cinst;const cfila=comandoFila(v,t0);if(cfila){if(navigator.onLine)setTimeout(enviarFilaOffline,300);return cfila}const cmem=await comandoMemoriaSync(v,t0);if(cmem)return cmem;const cbusca=comandoBusca(v,t0);if(cbusca)return cbusca;const capp=comandoAppAndroid(v,t0);if(capp)return capp;const cesc=comandoEscuta(v,t0);if(cesc)return cesc;const cdoc=await comandoCriarDocumento(v,t0);if(cdoc)return cdoc;const cmarca=await comandoMarcarAgenda(v,t0);if(cmarca)return cmarca;const cemail=await comandoEnviarEmail(v,t0);if(cemail)return cemail;const cagenda=await comandoAgendaGoogle(v,t0);if(cagenda)return cagenda;const cgmail=await comandoGmailGoogle(v,t0);if(cgmail)return cgmail;const cdrive=await comandoDriveGoogle(v,t0);if(cdrive)return cdrive;const cyt=await comandoYoutubeGoogle(v,t0);if(cyt)return cyt;const cgoog=await comandoResumoGoogle(v,t0);if(cgoog)return cgoog;const ccontas=await comandoContasConectadas(v,t0);if(ccontas)return ccontas;const cmemp=await comandoMemoriaPermanente(v,t0);if(cmemp)return cmemp;const cias=await comandoIas(v,t0);if(cias)return cias;const ccel=await comandoTestaCelular(v,t0);if(ccel)return ccel;const cteste=await comandoAutoteste(v,t0);if(cteste)return cteste;const cstatus=await comandoStatus(v,t0);if(cstatus)return cstatus;const cseg=comandoSeguranca(v,t0);if(cseg)return cseg;const ccasa=comandoCasa(v,t0);if(ccasa)return ccasa;const cplacar=comandoPlacar(v,t0);if(cplacar)return cplacar;const cideias=comandoIdeias(v,t0);if(cideias)return cideias;const caniv=comandoAniversarios(v,t0);if(caniv)return caniv;const ccof=comandoCofrinho(v,t0);if(ccof)return ccof;const cest=comandoEstoque(v,t0);if(cest)return cest;const ctaxa=comandoTaxa(v,t0);if(ctaxa)return ctaxa;const clink=comandoLinks(v,t0);if(clink)return clink;const ccli=comandoCliente(v,t0);if(ccli)return ccli;const cped=comandoPedido(v,t0);if(cped)return cped;const cconta=comandoConta(v,t0);if(cconta)return cconta;const cven=comandoVenda(v,t0);if(cven)return cven;const cfia=comandoFiado(v,t0);if(cfia)return cfia;const crec=comandoRecibo(v,t0);if(crec)return crec;const cent=comandoEntrega(v,t0);if(cent)return cent;const cprop=comandoProposta(v,t0);if(cprop)return cprop;const ccob=comandoCobranca(v,t0);if(ccob)return ccob;const corc=comandoOrcamento(v,t0);if(corc)return corc;const cantec=comandoAntecipacao(v,t0);if(cantec)return cantec;const cpalco=comandoPalco(v,t0);if(cpalco)return cpalco;const cqual=comandoQualidade(v,t0);if(cqual)return cqual;const cholo=comandoHolo(v,t0);if(cholo)return cholo;const cmanos=comandoManos(v,t0);if(cmanos)return cmanos;const clojas=comandoLojas(v,t0);if(clojas)return clojas;const ccomp=comandoComparador(v,t0);if(ccomp)return ccomp;const csem=comandoSemana(v,t0);if(csem)return csem;const csto=comandoStories(v,t0);if(csto)return csto;const cgan=comandoGancho(v,t0);if(cgan)return cgan;const cdesc=comandoDescricao(v,t0);if(cdesc)return cdesc;const cbio=comandoBio(v,t0);if(cbio)return cbio;const ctitulo=comandoTitulo(v,t0);if(ctitulo)return ctitulo;const cresposta=comandoResposta(v,t0);if(cresposta)return cresposta;const clegenda=comandoLegenda(v,t0);if(clegenda)return clegenda;const cplano=comandoPlano(v,t0);if(cplano)return cplano;const cmeta=comandoMeta(v,t0);if(cmeta)return cmeta;const cdes=comandoDesconto(v,t0);if(cdes)return cdes;const cluc=comandoLucro(v,t0);if(cluc)return cluc;const crot=comandoRoteiro(v,t0);if(crot)return crot;const canu=comandoAnuncio(v,t0);if(canu)return canu;const csen=comandoSenha(v,t0);if(csen)return csen;const cconv=comandoConversor(v,t0);if(cconv)return cconv;const cf=comandoFoco(v,t0);if(cf)return cf;const ch=comandoHistorico(v,t0);if(ch)return ch;const cv=comandoVoz(v,t0);if(cv)return cv;const cr=comandoRestaurar(v,t0);if(cr)return cr;const cb=comandoBackup(v,t0);if(cb)return cb;const cp=comandoCompromisso(v,t0);if(cp)return cp;const cn=comandoNota(v,t0);if(cn)return cn;const cacoes=comandoAcoesHoje(v,t0);if(cacoes)return cacoes;const cm=await comandoMeuDia(v,t0);if(cm)return cm;const cc=comandoCalcula(v,t0);if(cc)return cc;const cl=comandoLista(v,t0);if(cl)return cl;const cd=comandoDinheiro(v,t0);if(cd)return cd;const ca=await comandoAlarme(v,v.toLowerCase());if(ca)return ca;const t=v.toLowerCase();const apps={youtube:'https://youtube.com',instagram:'https://instagram.com',shopee:'https://shopee.com.br',whatsapp:'https://wa.me',kwai:'https://kwai.com',google:'https://google.com'};for(const k in apps){if(t.includes('abrir '+k)||t.includes('abre '+k)||t.includes('abre o '+k)||t.includes('abre a '+k)||t.includes('abrir o '+k)||t.includes('abrir a '+k)){window.open(apps[k],'_blank');return 'Abrindo '+k+', Senhor Chefe.'}}if(t.startsWith('pesquisa com fontes ')||t.startsWith('pesquisa profunda ')||t==='pesquisa com fontes'){const q=v.replace(/^pesquisa (com fontes|profunda) ?/i,'').trim();if(!q)return 'Me diz o que pesquisar, Senhor Chefe. Ex.: “pesquisa com fontes fone bluetooth mais vendido hoje”.';const r=await fetch('/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:q,pesquisar:true})});const j=await r.json();return j.reply||j.error||'Não consegui pesquisar agora, Senhor Chefe.'}if(t.startsWith('pesquisar ')||t.startsWith('pesquisa ')){const q=encodeURIComponent(v.replace(/^pesquisa(r)? /i,''));window.open('https://www.google.com/search?q='+q,'_blank');return 'Pesquisando pra ti.'}if(t.startsWith('lembra que ')||t.startsWith('lembrar que ')){const f=v.replace(/^lembra(r)? que /i,'');await fetch('/memory/fact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fact:f})});return 'Guardado na memória: '+f}if(t.includes('que horas'))return 'Agora são '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+'.';if(t.includes('que dia'))return 'Hoje é '+new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'})+'.';if(t.startsWith('trabalha nisso')||t.startsWith('faz em segundo plano')||t.startsWith('trabalha em segundo plano')){const item=v.replace(/^(trabalha nisso:?|faz em segundo plano:?|trabalha em segundo plano:?)\\s*/i,'').trim();if(!item)return 'Me diz no que trabalhar, Senhor Chefe: “trabalha nisso: escreve um anúncio do fone”. Eu faço no meu computador e te mostro o resultado quando tu voltar.';try{const f=lerFilaLocal();if(!f.pending.some(function(x){return String(x.item||x).toLowerCase()===item.toLowerCase()}))f.pending.push({item:item,at:new Date().toISOString()});gravarFilaLocal(f)}catch(e){} try{await fetch('/task',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item:item})})}catch(e){return 'Guardei a tarefa neste aparelho, Senhor Chefe, e mando pra fila assim que a internet voltar — não se perdeu: '+item}return '🛠️ Peguei, Senhor Chefe: '+item+'. Vou trabalhar nisso em segundo plano no meu computador — pode fechar o app. Quando tu voltar eu te mostro o resultado aqui, ou fala “resultados”.'}if(t.startsWith('tarefa ')||t.startsWith('me lembra de ')||t.startsWith('lembra de ')){const item=v.replace(/^(tarefa|me lembra de|lembra de) /i,'');await fetch('/task',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item})});return 'Tarefa guardada, Senhor Chefe: '+item+'. Vou te lembrar dela aqui.'}if(t.includes('minhas tarefas')||t.includes('o que falta')){const r=await fetch('/tasks');const j=await r.json();const NL2=String.fromCharCode(10);if(!j.tasks.length)return 'Nenhuma tarefa aberta, Senhor Chefe. Manda “trabalha nisso: ...” que eu comeco na hora.';const linhas=['📋 Tuas tarefas em segundo plano, Senhor Chefe:'];j.tasks.forEach(function(x,i){const marca=(j.fila&&j.fila.atual===x.item)?'🛠️ fazendo agora':(x.quando&&Date.parse(x.quando)>Date.now()?'🗓️ agendada pra '+new Date(x.quando).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):(x.status==='parada'?'⏸️ parada esperando a etapa anterior — fala “refaz tarefa '+(i+1)+'” que eu retomo':(x.status==='aguardando'?'⏳ esperando pra tentar de novo':'⏳ na fila')));linhas.push((i+1)+'. '+marca+' — '+x.item)});linhas.push('Fala “resultados” que eu mostro o que ja terminei.');return linhas.join(NL2)}if(t.includes('resultados')||t.includes('o que tu fez')){const r=await fetch('/results');const j=await r.json();if(j.results.length){try{const _maiorRes=j.results.reduce(function(m,x){return String(x.at||'')>m?String(x.at||''):m},'');if(_maiorRes){localStorage.setItem('jarves-resultados-vistos',_maiorRes);await fetch('/results/visto',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ateEm:_maiorRes})})}}catch(e){}}return j.results.length?j.results.map(x=>(x.erro?'⚠️ ':'✅ ')+x.item+': '+x.result).join(' | '):'Ainda nenhum resultado, Senhor Chefe.'}if(t==='minha loja'||t==='abre minha loja'||t==='abrir minha loja'){window.open('https://www.magazinevoce.com.br/magazineachadinhopralar/','_blank');return 'Abrindo tua loja, Senhor Chefe.'}if(t==='meu instagram'||t==='abre meu instagram'||t==='abrir meu instagram'){window.open('https://instagram.com/malvado.1998','_blank');return 'Abrindo teu Instagram.'}if(t==='meu youtube'||t==='abre meu youtube'||t==='abrir meu youtube'){window.open('https://youtube.com/@achadinhospracasa-081','_blank');return 'Abrindo teu YouTube.'}if(t.includes('aparelhos da casa')||t.includes('minha casa'))return 'Pra pesquisar os aparelhos no Wi-Fi eu preciso do meu app Android e da tua permissão por aparelho, Senhor Chefe. Pela página eu não enxergo teu Wi-Fi.';if(t.startsWith('pesquisa profunda ')){const q=v.replace(/^pesquisa profunda /i,'');await fetch('/task',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item:'Pesquisa profunda e entrega resumo com fontes e próximos passos: '+q})});return 'Pesquisando em segundo plano, Senhor Chefe. Pergunta resultados daqui a pouco.'}if(t.includes('abrir mapa')||t.startsWith('mapa ')){const q=encodeURIComponent(v.replace(/^(abrir )?mapa ?/i,'')||'Recife');window.open('https://www.google.com/maps/search/'+q,'_blank');return 'Abrindo mapa.'}if(t.startsWith('ligar para ')){const n=v.replace(/^ligar para /i,'').replace(/[^0-9+]/g,'');if(n){location.href='tel:'+n;return 'Ligando...'}return 'Me diz o número pra ligar, Senhor Chefe.'}return null}
form.onsubmit=async e=>{e.preventDefault();desbloquearAudio();const v=text.value.trim();if(!v)return;text.value='';add(v,'eu');mostrarCenaAssunto(v);estadoAudio('pensando');try{const c=await comando(v);if(c){add(c,'ia',false);mostrarCenaAssunto(v+' '+c);if(window.__jarvesNaoGravar){window.__jarvesNaoGravar=false}else{gravarHistorico(c,'ia')}falar(c);return}if(!navigator.onLine){const n=enfileirarOffline(v);const msgOffline='📴 Sem internet agora, Senhor Chefe — guardei tua pergunta na fila offline ('+n+' guardada(s)). Quando a internet voltar eu mando sozinha e te trago a resposta. Fala “minha fila” pra ver.';add(msgOffline,'ia',false);gravarHistorico(msgOffline,'ia');return}let _hist=[];try{_hist=JSON.parse(localStorage.getItem('jarves-historico')||'[]').slice(-9,-1).map(function(m){return {papel:m.c==='eu'?'Senhor Chefe':'Jarves',texto:String(m.t||'').slice(0,400)}})}catch(e){}const r=await fetch('/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:v,historico:_hist,requestId:'chat-'+Date.now()+'-'+Math.random().toString(36).slice(2,10)})});const j=await r.json();const respostaFinal=j.reply||j.error||'Sem resposta.';add(respostaFinal,'ia',false);mostrarCenaAssunto(v+' '+respostaFinal);gravarHistorico(respostaFinal,'ia');falar(respostaFinal)}catch(x){const n=enfileirarOffline(v);const msgErro='📴 Não consegui ligar agora, Senhor Chefe — guardei tua pergunta na fila offline ('+n+' guardada(s)) e mando sozinha quando a ligação voltar. Fala “minha fila” pra ver.';add(msgErro,'ia',false);gravarHistorico(msgErro,'ia')}finally{if(window.__jarvesEstadoAudio==='pensando')estadoAudio('pronta')}};

// ===== v78: escuta por palavra de ativação "Jarves" (PWA aberta) =====
// Limite honesto: escuta sempre ligada com app fechado, bolinha sobre outros
// apps e ler tela de outros apps exigem o app Android de verdade (serviço em
// primeiro plano + sobreposição + acessibilidade/projeção de mídia, com as
// permissões do Senhor Chefe). Aqui funciona com a Jarves aberta na tela.
let escutaRec=null,escutaLigada=false,aguardandoComando=false,ultimaFalaJarves=0;
function normEscuta(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\\s+/g,' ').trim()}
function detectarJarves(frase){
 const n=normEscuta(frase);
 const m=n.match(/\\b(jarves|jarvis|jarve|jarvi|jarbis|jarbes)\\b/);
 if(!m)return null;
 const resto=n.slice(m.index+m[0].length).replace(/^(por favor|ai|ei|ola|oi)\\b/,'').trim();
 return {resto:resto};
}
function bolhaEstado(classe){
 const b=document.getElementById('bolha');if(!b)return;
 b.classList.remove('escutando','ativa');if(classe)b.classList.add(classe);
}
function acordarJarves(resto){
 mostrarCena('voz','O que manda, Senhor Chefe?');
 bolhaEstado('ativa');aguardandoComando=true;
 try{if(navigator.vibrate)navigator.vibrate(120)}catch(e){}
 if(resto&&resto.length>2){
   aguardandoComando=false;
   add('⚙️ O que manda, Senhor Chefe? Entendi: “'+resto+'” — fazendo.','ia');
   setTimeout(function(){bolhaEstado(escutaLigada?'escutando':'');executarComandoFalado(resto)},900);
   return;
 }
 add('⚙️ O que manda, Senhor Chefe? Tô escutando — fala o comando (ex.: “que horas são”, “ler minha tela”, “meu dia”).','ia');
 ultimaFalaJarves=Date.now();falar('O que manda, Senhor Chefe?',true);
 setTimeout(function(){if(aguardandoComando)bolhaEstado('escutando')},3500);
 setTimeout(function(){if(aguardandoComando){aguardandoComando=false;add('👂 Não ouvi comando, Senhor Chefe — continuo escutando. Fala “Jarves” quando quiser.','ia')}},20000);
}
function executarComandoFalado(cmd){
 const n=normEscuta(cmd);
 if(/^(ler|le|olha|olhar|ve|ver) (a |minha )?tela/.test(n)||n==='ler minha tela'||n==='le minha tela'){
   add('🖥️ Lendo tua tela, Senhor Chefe — aceita a permissão que o celular mostrar.','ia');
   document.getElementById('tela').click();return;
 }
 text.value=cmd;form.requestSubmit();
}
function pararEscuta(avisar){
 escutaLigada=false;window.__jarvesEscuta=false;aguardandoComando=false;
 try{if(escutaRec)escutaRec.stop()}catch(e){}
 escutaRec=null;bolhaEstado('');
 const bar=document.getElementById('escutaBar');if(bar)bar.style.display='none';
 if(avisar)add('🔇 Escuta desligada, Senhor Chefe. Microfone fechado. Fala “ativar escuta” quando quiser de novo.','ia');
}
function iniciarEscuta(){
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){add('👂 Teu navegador não liberou escuta contínua aqui, Senhor Chefe. Abre a Jarves instalada no Chrome e toca em “ativar escuta” — ou usa o botão 🎤 Áudio pra falar uma vez.','ia');return false}
 if(escutaLigada)return true;
 escutaLigada=true;window.__jarvesEscuta=true;
 const bar=document.getElementById('escutaBar');if(bar)bar.style.display='block';
 bolhaEstado('escutando');
 const rec=new SR();escutaRec=rec;
 rec.lang='pt-BR';rec.continuous=true;rec.interimResults=true;rec.maxAlternatives=5;
 rec.onresult=function(e){
   if(speechSynthesis&&speechSynthesis.speaking)return;
   if(Date.now()-ultimaFalaJarves<900)return;
   for(let i=e.resultIndex;i<e.results.length;i++){
     let frase=e.results[i][0].transcript||'';
     for(let a=1;a<e.results[i].length;a++){const alt=e.results[i][a].transcript||'';if(detectarJarves(alt)&&!detectarJarves(frase))frase=alt}
     if(!e.results[i].isFinal){estadoAudio('ouvindo','“'+frase.slice(-60)+'”');if(aguardandoComando||detectarJarves(frase))text.value=frase;continue}
     if(aguardandoComando){
       const d=detectarJarves(frase);
       aguardandoComando=false;bolhaEstado('escutando');
       executarComandoFalado(d&&d.resto?d.resto:frase);
       return;
     }
     const d=detectarJarves(frase);
     if(d){acordarJarves(d.resto);return}
   }
 };
 rec.onerror=function(e){
   if(e&&(e.error==='no-speech'||e.error==='network'||e.error==='aborted'))return;
   if(e&&(e.error==='not-allowed'||e.error==='service-not-allowed')){
     pararEscuta(false);
     add('👂 Sem permissão de microfone, Senhor Chefe. Libera o microfone pra Jarves nas configurações do Chrome/app e fala “ativar escuta” de novo.','ia');
   }
 };
 rec.onend=function(){
   if(escutaLigada){setTimeout(function(){if(escutaLigada)try{rec.start()}catch(x){setTimeout(function(){if(escutaLigada)try{rec.start()}catch(y){}},600)}},150)}
 };
 try{rec.start()}catch(e){}
 add('👂 Escuta ligada, Senhor Chefe — microfone aberto enquanto eu estiver aberta. Fala “Jarves” que minha bolinha acende e eu pergunto o que manda. Pra desligar: botão vermelho aí em cima ou fala “desativar escuta”. Honesto: com o app fechado eu ainda não escuto — isso é do app Android de verdade.','ia');
 ultimaFalaJarves=Date.now();falar('Escuta ligada, Senhor Chefe. Fala Jarves que eu acordo.',true);
 return true;
}
function comandoAppAndroid(v,t){
 const n=normEscuta(t);
 if(/^(assistente padrao|virar assistente|assistente do celular|meu assistente|assistente)$/.test(n)){
  const NL2=String.fromCharCode(10);
  try{
   if(window.JarvesAndroid&&window.JarvesAndroid.ehAssistentePadrao){
    if(window.JarvesAndroid.ehAssistentePadrao()==='sim')return '🤖 Já sou teu assistente padrão, Senhor Chefe ✅ Segura o botão início (ou faz o gesto do assistente) em qualquer tela que eu apareço.';
    setTimeout(function(){try{window.JarvesAndroid.abrirAssistentePadrao()}catch(e){}},400);
    return '🤖 Abrindo a tela do Android, Senhor Chefe: escolhe a Jarves como assistente padrão e confirma. Depois disso, segurar o botão início (ou o gesto do assistente) me chama em qualquer tela, no lugar do Gemini.';
   }
  }catch(e){}
  return '🤖 Pra eu virar teu assistente padrão precisa do app Android novo (jarves.apk v227), Senhor Chefe — fala “app android”. Depois de instalar, abre a Jarves e fala “assistente padrão” que eu abro a tela certa do Android pra tu escolher a Jarves. Aí segurar o botão início me chama em qualquer tela.';
 }
 if(!/^(app android|baixar app|instalar apk|apk|bolinha sobre (os )?apps|app de verdade)$/.test(n))return null;
 const NL=String.fromCharCode(10);
 try{const a=document.createElement('a');a.href='/jarves.apk';a.download='jarves.apk';document.body.appendChild(a);a.click();a.remove()}catch(e){}
 return '📱 App Android da Jarves pronto, Senhor Chefe — compilado e assinado (jarves.apk v227, descoberta de aparelhos no Wi-Fi + assistente padrão + alarme com app fechado + painel por cima de qualquer tela).'+NL+
 'O que ele faz que esta página não faz:'+NL+
 '🤖 Assistente padrão (novo na v85): dentro do app, fala “assistente padrão” que eu abro a tela do Android pra tu escolher a Jarves no lugar do Gemini — depois, segurar o botão início (ou o gesto do assistente) me chama em qualquer tela.'+NL+
 '⏰ Alarme com o app FECHADO (v84): marca “alarme em 5 minutos” ou “alarme às 7:30” aqui dentro do app e pode fechar tudo — na hora eu vibro, toco o despertador e abro na tua tela. Se o celular reiniciar, eu reagendo sozinha. “cancelar alarme” cancela de verdade.'+NL+
 '🫧 Bolinha ⚙️ sobre qualquer app — arrasta; toca e abre meu PAINEL por cima da tela atual (v83), sem sair do app em que tu tá: conversa comigo, toca “🖥️ Ler tela” que eu leio a tela de trás e digo o que fazer, “✕ Fechar” volta pra onde tu tava; segura a bolinha pra desligar.'+NL+
 '👂 Escuta “Jarves” com o app fechado: notificação fixa “Jarves escutando” com botão Desligar; tu fala “Jarves”, eu pergunto “O que manda, Senhor Chefe?” e o comando abre no painel por cima da tua tela, sem trocar de app.'+NL+
 '🖥️ Ler tela de outros apps (novo na v80): no app, botão “Ler tela” — na primeira vez ele abre Acessibilidade pra tu ligar a Jarves (apps instalados); depois, tocando em “Ler tela”, eu leio o texto da tela e te digo o que fazer. Só leio quando tu toca, não gravo tela sozinha.'+NL+
 'Passo único teu: já comecei a baixar o jarves.apk aqui (link direto: https://jarves-ia.onrender.com/jarves.apk) — quando baixar, toca nele, toca Instalar (se o Android perguntar, permite instalar deste app) e abre a Jarves. Instala por cima, sem apagar dados. Pra testar o alarme: fala “alarme em 1 minuto”, fecha o app e espera tocar. Aí são 3 toques dentro dela: “👂 Escuta Jarves” (permite o microfone), “🫧 Bolinha” (permite sobre outros apps) e “🖥️ Ler tela” (liga em Acessibilidade).'+NL+
 '🛡️ Modo segurança (novo na v103): dentro do app, fala “ativar modo segurança” e permite o microfone — fico escutando tua palavra-chave (padrão “proteja o celeiro”) com notificação visível. Ao ouvir: vibro, registro, ligo só a luz/sirene que tu autorizou e abro a tela de emergência com botão grande Ligar 190.'+NL+'🏠 Casa no Wi-Fi (novo na v95): dentro do app, no Wi-Fi de casa, fala “descobrir aparelhos” que eu varro a rede e cada um nasce 🔒 bloqueado; “permitir nome” libera e “ligar nome”/“desligar nome” manda o comando local comum de tomada/luz inteligente — só digo que ligou se ele confirmar.'+NL+'Honesto: ainda não testado no teu celular — se travar em alguma permissão, me manda a foto da tela que eu te digo o toque exato.';
}
function comandoEscuta(v,t){
 const n=normEscuta(t);
 if(/^(ativar|liga|ligar|comecar|iniciar) (a )?escuta$/.test(n)||n==='escuta jarves'||n==='modo escuta'){
   return iniciarEscuta()?'👂 Pronto, Senhor Chefe: escuta ligada. Fala “Jarves”.':'👂 Não consegui ligar a escuta neste navegador, Senhor Chefe.';
 }
 if(/^(desativar|desliga|desligar|parar|para) (a )?escuta$/.test(n)){
   pararEscuta(false);return '🔇 Escuta desligada, Senhor Chefe. Microfone fechado.';
 }
 if(n==='ler minha tela'||n==='le minha tela'||n==='olha minha tela'||n==='ler a tela'){
   setTimeout(function(){document.getElementById('tela').click()},300);
   return '🖥️ Lendo tua tela, Senhor Chefe — aceita a permissão que o celular mostrar. No app Android isso fica direto, sem pedir toda vez.';
 }
 if(n==='jarves'||n==='jarvis'){setTimeout(function(){acordarJarves('')},300);return '⚙️ O que manda, Senhor Chefe?'}
 return null;
}
document.getElementById('escutaOff').onclick=function(){pararEscuta(true)};
let micOuvindo=false,micTimer=null;
function micFim(){micOuvindo=false;if(micTimer){clearTimeout(micTimer);micTimer=null}const b=document.getElementById('mic');if(b)b.textContent='🎤 Áudio'}
function micErroMsg(cod){const m={'permissao':'🎤 Sem permissão de microfone, Senhor Chefe. Toca em Permitir quando o Android perguntar — ou vai em Configurações → Apps → Jarves → Permissões → Microfone e liga. Depois toca no 🎤 Áudio de novo.','9':'🎤 Sem permissão de microfone, Senhor Chefe. Vai em Configurações → Apps → Jarves → Permissões → Microfone, liga e toca no 🎤 Áudio de novo.','not-allowed':'🎤 Sem permissão de microfone aqui, Senhor Chefe. Libera o microfone pra Jarves no navegador/app e toca no 🎤 Áudio de novo.','service-not-allowed':'🎤 O celular bloqueou o reconhecimento de voz, Senhor Chefe. Confere se o app do Google está ativo e tenta de novo.','indisponivel':'🎤 Este celular não tem reconhecimento de voz disponível, Senhor Chefe. Ativa o app do Google (ou escreve que eu respondo).','7':'👂 Não ouvi nada, Senhor Chefe. Toca no 🎤 Áudio e fala perto do celular.','no-speech':'👂 Não ouvi nada, Senhor Chefe. Toca no 🎤 Áudio e fala perto do celular.','6':'👂 Demorou e não ouvi fala, Senhor Chefe. Toca no 🎤 Áudio e fala logo em seguida.','speech-timeout':'👂 Demorou e não ouvi fala, Senhor Chefe. Toca no 🎤 Áudio e fala logo em seguida.','2':'📴 Sem internet pro reconhecimento de voz, Senhor Chefe. Confere a conexão e tenta de novo.','network':'📴 Sem internet pro reconhecimento de voz, Senhor Chefe. Confere a conexão e tenta de novo.','audio-capture':'🎤 Não achei microfone neste aparelho, Senhor Chefe.','8':'🎤 Microfone ocupado por outro app, Senhor Chefe. Fecha o outro app e toca no 🎤 Áudio de novo.','busy':'🎤 Microfone ocupado, Senhor Chefe. Espera um segundo e toca no 🎤 Áudio de novo.'};return m[String(cod)]||'🎤 O áudio falhou agora, Senhor Chefe ('+cod+'). Toca no 🎤 Áudio de novo — se repetir, escreve que eu respondo.'}
window.__jarvesAudioPronto=function(){estadoAudio('ouvindo','fala aí, Senhor Chefe')};
window.__jarvesAudioParcial=function(f){if(f){text.value=f;estadoAudio('ouvindo','“'+String(f).slice(-60)+'”')}};
window.__jarvesAudioResultado=function(f){micFim();const frase=String(f||'').trim();if(!frase){estadoAudio('pronta');add('👂 Não entendi nada, Senhor Chefe. Toca no 🎤 Áudio e fala de novo, perto do celular.','ia');return}text.value=frase;form.requestSubmit()};
window.__jarvesAudioErro=function(cod){if(String(cod)==='5')return;micFim();estadoAudio('pronta');add(micErroMsg(cod),'ia')};
document.getElementById('mic').onclick=function(){desbloquearAudio();if(micOuvindo){try{if(window.JarvesAudio&&window.JarvesAudio.pararAudio)window.JarvesAudio.pararAudio()}catch(e){}micFim();estadoAudio('pronta');return}micOuvindo=true;const b=document.getElementById('mic');if(b)b.textContent='🔴 Ouvindo…';estadoAudio('ouvindo','fala aí, Senhor Chefe');micTimer=setTimeout(function(){if(micOuvindo){micFim();estadoAudio('pronta');add('👂 Não ouvi nada, Senhor Chefe. Toca no 🎤 Áudio e fala logo em seguida, perto do celular.','ia')}},20000);try{if(window.JarvesAudio&&window.JarvesAudio.ouvirUmaVez){window.JarvesAudio.ouvirUmaVez();return}}catch(e){}const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){micFim();estadoAudio('pronta');add('🎤 Aqui neste navegador o microfone não liberou, Senhor Chefe. Usa o app Android novo da Jarves (botão 🎤 Áudio funciona nele) ou escreve que eu respondo.','ia');return}const r=new SR();r.lang='pt-BR';r.interimResults=true;r.continuous=false;r.maxAlternatives=5;let enviado=false,ultimo='';r.onresult=function(e){let frase='';for(let i=0;i<e.results.length;i++)frase+=e.results[i][0].transcript;ultimo=frase.trim();text.value=ultimo;estadoAudio('ouvindo','“'+ultimo.slice(-60)+'”');if(e.results[e.results.length-1].isFinal&&ultimo&&!enviado){enviado=true;micFim();form.requestSubmit()}};r.onerror=function(e){if(enviado)return;micFim();estadoAudio('pronta');if(e&&e.error&&e.error!=='aborted')add(micErroMsg(e.error),'ia')};r.onend=function(){if(!enviado&&ultimo){enviado=true;micFim();form.requestSubmit()}else if(!enviado&&micOuvindo){micFim();estadoAudio('pronta')}};try{r.start()}catch(e){micFim();estadoAudio('pronta');add(micErroMsg('busy'),'ia')}};
document.querySelectorAll('#atalhos button').forEach(function(b){b.onclick=function(){text.value=b.dataset.cmd;form.requestSubmit()}});
document.getElementById('alarmeBtn').onclick=()=>{text.value='alarme em 5 minutos';text.focus()};
document.getElementById('bolha').onclick=function(){if(!escutaLigada){iniciarEscuta()}else{acordarJarves('')}};
document.getElementById('tela').onclick=async()=>{try{const stream=await navigator.mediaDevices.getDisplayMedia({video:true});const v=document.createElement('video');v.srcObject=stream;await v.play();await new Promise(r=>setTimeout(r,600));const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d').drawImage(v,0,0);stream.getTracks().forEach(t=>t.stop());estadoAudio('pensando');const img=c.toDataURL('image/jpeg',0.8).split(',')[1];const r=await fetch('/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'Lê esta tela do celular do Senhor Chefe em tempo real: diz o que está aparecendo e o que ele pode fazer agora, curto e direto em pt-BR.',imageBase64:img,mimeType:'image/jpeg'})});const j=await r.json();add(j.reply||j.error||'Não consegui ler.','ia');falar(j.reply||'')}catch(e){add('Sem permissão pra ler a tela aqui, Senhor Chefe. No app Android isso fica direto.','ia')}};
document.getElementById('foto').onclick=()=>document.getElementById('arq').click();document.getElementById('arq').onchange=e=>{const f=e.target.files[0];if(!f)return;const rd=new FileReader();rd.onload=async()=>{estadoAudio('pensando');const img=String(rd.result).split(',')[1];const r=await fetch('/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'Olha esta foto que o Senhor Chefe mandou e diz o que é, o que está escrito e o que ele pode fazer, curto e direto em pt-BR.',imageBase64:img,mimeType:f.type||'image/jpeg'})});const j=await r.json();add(j.reply||'Não consegui olhar a foto.','ia');falar(j.reply||'')};rd.readAsDataURL(f)};
let p;addEventListener('appinstalled',()=>{try{localStorage.setItem('jarves-instalada','sim')}catch(e){}const b=document.getElementById('install');if(b)b.style.display='none'});addEventListener('beforeinstallprompt',e=>{e.preventDefault();p=e;document.getElementById('install').style.display='block'});document.getElementById('install').onclick=()=>p&&p.prompt();if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js?v='+VERSAO_JARVES,{updateViaCache:'none'}).then(function(r){try{r.update()}catch(e){}});</script></body></html>`));
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, ...(process.env.GEMINI_API_BASE_URL?{httpOptions:{baseUrl:process.env.GEMINI_API_BASE_URL}}:{}) });
const GEMINI_MODELO=process.env.GEMINI_MODEL||'gemini-3.5-flash';
const GEMINI_MODELO_RESERVA=process.env.GEMINI_MODEL_FALLBACK||'gemini-3.5-flash-lite';
app.get('/health', (req,res)=>{ const banco=bancoRemotoStatus(); res.json({ok:true,versao:VERSAO_JARVES,criador:'Arthur Correia Pereira, o Senhor Chefe',custo:'somente rotas gratuitas',uptime_s:Math.round(process.uptime()),ias:{gemini:!!process.env.GEMINI_API_KEY,groq:groqAtiva()},providers:{gemini:{configured:!!process.env.GEMINI_API_KEY,model:GEMINI_MODELO},groq:{configured:groqAtiva(),model:GROQ_MODELO}},vigilancias:{ativas:listarVigilancias().length,maxAtivas:VIGILANCIA_MAX_ATIVAS},perguntasPendentes:{pendentes:listarPerguntasPendentes().length,max:PERGUNTA_PENDENTE_MAX,maxTentativas:PERGUNTA_PENDENTE_MAX_TENTATIVAS},estudoOcioso:(()=>{const e=estudoOciosoStatus();return {ativo:e.ativo,estudando:e.estudando,feitosHoje:e.feitosHoje,maxDia:e.maxDia,total:e.total,ultimoTema:e.ultimoTema,ultimoEstudoEm:e.ultimoEstudoEm,avisoPendente:e.avisoPendente?{tema:e.avisoPendente.tema,quando:e.avisoPendente.quando}:null};})(),persistence:{configured:banco.configurado,mode:banco.modo,degraded:banco.degradado,cache_ttl_ms:banco.cacheTtlMs,last_read:banco.ultimaLeitura,last_write:banco.ultimoEnvio,last_error:banco.ultimoErro}}); });

app.get('/auditoria', limiteRequisicoes(30), (req,res)=>res.json({versao:VERSAO_JARVES,etapa:'JARVES 3.0 etapas 1+3 - auditoria atualizada e qualidade grafica',aparelho:'Samsung Galaxy A07 4GB RAM',inventario:{servidor:'index.js (Node ESM, Express)',memoria:'memory.js + memoria-continua.js + banco externo opcional',holograma:'holo-assets.js + holo-obj-assets.js + public/holo',android:'android/ (bolinha, ler tela, assistente, escuta, alarme, casa, seguranca)',apkReal:VERSAO_APK_ATUAL},qualidadeGrafica:{modos:['economica','equilibrada (padrao)','alta'],comando:'qualidade economica/equilibrada/alta no chat da pagina',guardado:'no aparelho (localStorage jarves-qualidade)',controla:'particulas, FPS do canvas, resolucao do canvas, sombras e blur'},checklist:{feito:['voz nao le lista/ajuda inteira + chat rola sozinho (v237): resumoPraFalar fala introducao/frases iniciais + resto na tela, texto completo fica na tela; falta ouvir no A07','pergunta pendente nao se perde (v236): cota 429/timeout no chat guarda a pergunta (max 5), tenta sozinha com espera crescente ate 6 tentativas e entrega a resposta ou aviso honesto de falha uma vez so (v220); minhas perguntas pendentes / cancela pergunta pendente N/todas com lapide','agendar trabalho do jeito que ele fala (v233): daqui a N minutos/horas, depois de amanha e dia da semana, limite 1 minuto a 7 dias, so com verbo de trabalho','melhorar tudo teste v229 (v231): estrategia com plano 7 dias/refaz fraca, fato direto, fato estavel local, voz paralela, bracos de montagem+aneis no palco','velocidade e nao repetir (v230): saudacao/conta/hora local na hora, sem frase-muleta repetida, fato historico sem pesquisa travando','holograma fundo limpo so objeto move, pecas reais','modos de qualidade grafica reais (v226)','resposta direta sem narrar tela','memoria/tarefas/rotinas/vigilancia/estudo ocioso','pesquisa com fontes antes de responder fato','voz masculina servidor com fallback','casa Mibo/Home guiado com permissao','Google OAuth com aprovacao'],parcial:['memoria permanente externa aguarda JARVES_DB_URL/TOKEN no Render (hoje local-degradado + copia no aparelho)','Groq aguarda GROQ_API_KEY no Render (health groq:false)','Google aguarda client no Render','APK v227 baixavel em /jarves.apk, aguarda instalacao/teste no A07'],pendente:['teste fisico A07 completo (voz, holograma, qualidade)','cameras vinculadas de verdade','etapas restantes do Prompt Master']},regra:'nada removido; sem senha/chave no chat; aprovacao pra dinheiro/mensagem/conta/comando fisico'}));
// Diagnostico honesto (v98): o que esta de pe, sem expor chave nem dado sensivel.
app.get('/diagnostico', limiteRequisicoes(30), (req,res)=>{
  const m=getMemory();
  res.json({versao:VERSAO_JARVES,servidor:'no ar',memoria:{fatos:(m.facts||[]).length,tarefasPendentes:(m.pending||[]).filter(x=>!x.done).length,rotinas:(m.routines||[]).length,versaoMemoria:m.versaoMemoria||0,armazenamento:bancoRemotoStatus().configurado?('banco externo permanente ligado'+(bancoRemotoStatus().ultimoEnvio?' · ultimo envio '+bancoRemotoStatus().ultimoEnvio:' · aguardando primeiro envio')):'arquivo local com backup (Render gratis apaga ao reiniciar; copia no aparelho restaura fatos e memoria continua ao abrir; banco permanente pronto na v128, falta JARVES_DB_URL/JARVES_DB_TOKEN no Render)',bancoRemoto:bancoRemotoStatus()},fila:filaStatus(),seguranca:{rateLimit:true,mesmaOrigem:true,tokenAtivo:!!process.env.JARVES_TOKEN,idempotenciaPersistente:true,bloqueioFinanceiro:true,confirmacaoGoogleServidor:true},ias:{gemini:'ativa',groq:groqAtiva()?'ativa':'pronta, falta GROQ_API_KEY no Render',groqModelo:GROQ_MODELO},contas:(contaGoogle()?('google conectado: '+contaGoogle().email):(googleConfigurado()?'google pronto pra conectar em /auth/google':'google aguardando GOOGLE_CLIENT_ID/SECRET no Render'))});
});
// Estrutura pronta pras contas (v98): lista o que pode conectar via OAuth
// oficial quando o Senhor Chefe autorizar na tela do servico. Nenhuma senha
// guardada, nada publicado sem aprovacao, acesso revogavel no servico.
// ===== v131: conectar a conta Google de verdade (OAuth oficial) =====
// Ele confirma na tela do Google; senha nunca passa pela Jarves nem pelo
// chat. O token de renovacao fica cifrado (AES-256-GCM) com chave derivada
// do GOOGLE_CLIENT_SECRET, que so mora no Render. Sem as duas variaveis no
// Render, /auth/google mostra o passo unico dele e nada quebra.
const GOOGLE_ID=()=>String(process.env.GOOGLE_CLIENT_ID||'').trim();
const GOOGLE_SECRET=()=>String(process.env.GOOGLE_CLIENT_SECRET||'').trim();
const googleConfigurado=()=>!!(GOOGLE_ID()&&GOOGLE_SECRET());
const _estadosGoogle=new Map();
function _cifrarToken(texto){
  const chave=crypto.createHash('sha256').update(GOOGLE_SECRET()).digest();
  const iv=crypto.randomBytes(12);
  const c=crypto.createCipheriv('aes-256-gcm',chave,iv);
  const dados=Buffer.concat([c.update(String(texto),'utf8'),c.final()]);
  return [iv.toString('base64'),c.getAuthTag().toString('base64'),dados.toString('base64')].join('.');
}
function _paginaGoogle(titulo,corpo){
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+titulo+' — Jarves</title><style>body{font-family:system-ui,sans-serif;background:#0b1220;color:#f9fafb;margin:0;padding:24px;line-height:1.6}h1{color:#38bdf8;font-size:22px}code{background:#1f2937;padding:2px 6px;border-radius:6px;word-break:break-all}a{color:#38bdf8}li{margin:8px 0}</style></head><body><h1>⚙️ '+titulo+'</h1>'+corpo+'<p><a href="/">← Voltar pra Jarves</a></p></body></html>';
}
app.get('/auth/google/status', limiteRequisicoes(30), (req,res)=>{
  const c=contaGoogle();
  res.json({versao:VERSAO_JARVES,configurado:googleConfigurado(),
    conectado:!!c,email:c?c.email:null,nome:c?c.nome:null,
    conectadoEm:c?c.conectadoEm:null,escopos:c?c.escopos:null,
    passo:googleConfigurado()?(c?'conta ligada; fala "contas conectadas" na Jarves':'abrir /auth/google e confirmar na tela oficial do Google')
      :'criar o cliente OAuth no Google Cloud e colar GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET so no Render (nunca no chat)'});
});
app.get('/auth/google', limiteRequisicoes(10), (req,res)=>{
  if(!googleConfigurado()){
    const volta='https://'+String(req.headers.host||'jarves-ia.onrender.com')+'/auth/google/callback';
    return res.type('html').send(_paginaGoogle('Falta um passo pra ligar tua conta Google',
      '<p>Senhor Chefe, o código já está pronto. Falta só a chave do Google no meu servidor — passo único, uma vez só:</p><ol>'+
      '<li>Abre <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">console.cloud.google.com/apis/credentials</a> logado na tua conta.</li>'+
      '<li>Cria um projeto (nome: Jarves) e depois <b>Criar credenciais → ID do cliente OAuth → Aplicativo da Web</b>.</li>'+
      '<li>Em <b>URIs de redirecionamento autorizados</b>, cola exatamente: <code>'+volta+'</code></li>'+
      '<li>O Google mostra um <b>ID do cliente</b> e um <b>segredo</b>. Cola os dois <b>só no Render</b> (serviço jarves-ia → Environment) como <code>GOOGLE_CLIENT_ID</code> e <code>GOOGLE_CLIENT_SECRET</code>. Nunca manda esses valores no chat.</li>'+
      '<li>Depois volta aqui e fala “conectar google” de novo que eu te levo pra tela oficial.</li></ol>'+
      '<p>Se travar em qualquer tela, me manda print que eu te guio num passo só.</p>'));
  }
  const estado=crypto.randomBytes(16).toString('hex');
  _estadosGoogle.set(estado,Date.now()+10*60000);
  for(const [k,v] of _estadosGoogle) if(v<Date.now()) _estadosGoogle.delete(k);
  const volta='https://'+String(req.headers.host||'jarves-ia.onrender.com')+'/auth/google/callback';
  const url='https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({
    client_id:GOOGLE_ID(),redirect_uri:volta,response_type:'code',
    scope:'openid email profile https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/drive.metadata.readonly https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/youtube.readonly',access_type:'offline',prompt:'consent',state:estado}).toString();
  res.redirect(url);
});
app.get('/auth/google/callback', limiteRequisicoes(10), async (req,res)=>{
  const {code,state,error}=req.query||{};
  if(error) return res.type('html').send(_paginaGoogle('Conexao cancelada','<p>Senhor Chefe, a tela do Google voltou sem confirmar ('+String(error).slice(0,80)+'). Nada foi ligado. Quando quiser, fala “conectar google” de novo.</p>'));
  if(!code||!state||!_estadosGoogle.has(String(state))||_estadosGoogle.get(String(state))<Date.now())
    return res.status(400).type('html').send(_paginaGoogle('Link vencido','<p>Esse link de conexao venceu ou nao confere, Senhor Chefe. Volta pra Jarves e fala “conectar google” que eu gero um novo.</p>'));
  _estadosGoogle.delete(String(state));
  try{
    const volta='https://'+String(req.headers.host||'jarves-ia.onrender.com')+'/auth/google/callback';
    const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({code:String(code),client_id:GOOGLE_ID(),client_secret:GOOGLE_SECRET(),
        redirect_uri:volta,grant_type:'authorization_code'}).toString(),
      signal:AbortSignal.timeout(15000)});
    const tok=await r.json().catch(()=>({}));
    if(!r.ok||!tok.access_token) throw new Error('token HTTP '+r.status);
    const ru=await fetch('https://openidconnect.googleapis.com/v1/userinfo',
      {headers:{Authorization:'Bearer '+tok.access_token},signal:AbortSignal.timeout(15000)});
    const info=await ru.json().catch(()=>({}));
    if(!ru.ok||!info.email) throw new Error('userinfo HTTP '+ru.status);
    salvarContaGoogle({email:info.email,nome:info.name||'',escopos:tok.scope||'openid email profile https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/drive.metadata.readonly https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/youtube.readonly',
      tokenCifrado:tok.refresh_token?_cifrarToken(tok.refresh_token):''});
    return res.type('html').send(_paginaGoogle('Conta Google conectada ✅',
      '<p>Pronto, Senhor Chefe: <b>'+String(info.email).replace(/[<>&"]/g,'')+'</b> ligada na Jarves pela tela oficial do Google.</p>'+
      '<p>Tua senha nunca passou por mim. Eu nao publico nem mando nada sem tua aprovacao, e tu pode revogar quando quiser em myaccount.google.com/permissions.</p>'+
      '<p>Volta pra Jarves e fala “contas conectadas” pra ver.</p>'));
  }catch(e){
    return res.status(502).type('html').send(_paginaGoogle('Nao consegui concluir',
      '<p>Senhor Chefe, o Google respondeu mas a conexao nao fechou ('+String(e&&e.message||e).slice(0,120)+'). Nada foi guardado. Tenta “conectar google” de novo; se repetir, me avisa.</p>'));
  }
});
app.post('/auth/google/desconectar', limiteRequisicoes(10), tokenOpcional, (req,res)=>{
  removerContaGoogle();
  res.json({ok:true,aviso:'conta Google desligada da Jarves; pra revogar de vez, myaccount.google.com/permissions'});
});

function _decifrarToken(txt){
  const [iv,tag,dados]=String(txt||'').split('.').map(x=>Buffer.from(x||'','base64'));
  const chave=crypto.createHash('sha256').update(GOOGLE_SECRET()).digest();
  const d=crypto.createDecipheriv('aes-256-gcm',chave,iv);d.setAuthTag(tag);
  return Buffer.concat([d.update(dados),d.final()]).toString('utf8');
}
// v132: agenda Google somente leitura. Token renovado no servidor, nunca
// sai daqui; sem conta/permissao devolve o passo unico, sem quebrar nada.
app.get('/google/agenda', limiteRequisicoes(30), tokenOpcional, async (req,res)=>{
  const c=contaGoogle();
  if(!googleConfigurado())return res.json({ok:false,passo:'falta ligar a chave do Google no meu servidor — fala “conectar google” que eu mostro o passo único. Depois eu leio tua agenda aqui.'});
  if(!c||!c.tokenCifrado)return res.json({ok:false,passo:'tua conta Google ainda não está ligada em mim. Fala “conectar google”, confirma na tela oficial do Google e aprova a leitura da agenda — depois fala “agenda google” de novo.'});
  if(!String(c.escopos||'').includes('calendar'))return res.json({ok:false,passo:'tua conta está ligada, mas sem permissão de agenda ainda. Fala “conectar google” de novo e aprova a leitura da agenda na tela oficial — depois eu mostro aqui.'});
  try{
    const rt=await fetch('https://oauth2.googleapis.com/token',{method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:GOOGLE_ID(),client_secret:GOOGLE_SECRET(),
        refresh_token:_decifrarToken(c.tokenCifrado),grant_type:'refresh_token'}).toString(),
      signal:AbortSignal.timeout(15000)});
    const tok=await rt.json().catch(()=>({}));
    if(!rt.ok||!tok.access_token)throw new Error('renovar token HTTP '+rt.status);
    const q=new URLSearchParams({timeMin:new Date().toISOString(),maxResults:'10',singleEvents:'true',orderBy:'startTime',timeZone:'America/Sao_Paulo'});
    const re=await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?'+q.toString(),
      {headers:{Authorization:'Bearer '+tok.access_token},signal:AbortSignal.timeout(15000)});
    const dados=await re.json().catch(()=>({}));
    if(!re.ok)throw new Error('agenda HTTP '+re.status);
    const eventos=(dados.items||[]).map(e=>{
      const ini=(e.start&&(e.start.dateTime||e.start.date))||'';
      let quando=ini;
      try{quando=new Date(ini).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}catch(x){}
      return {titulo:String(e.summary||'(sem título)').slice(0,120),quando,onde:String(e.location||'').slice(0,80)};
    });
    res.json({ok:true,email:c.email,eventos});
  }catch(e){res.json({ok:false,passo:'o Google não deixou eu ler a agenda agora ('+String(e&&e.message||e).slice(0,100)+'). Se repetir, fala “conectar google” e aprova de novo na tela oficial.'})}
});
// v137: primeira escrita numa conta dele — criar compromisso na agenda
// Google, so depois do "confirma marca" dele na pagina (previa antes).
// Escopo calendar.events no OAuth oficial; sem conta/permissao devolve o
// passo unico e nada e criado. Nao apaga nem muda compromisso.
app.post('/google/agenda/criar', limiteRequisicoes(10), tokenOpcional, async (req,res)=>{
  const c=contaGoogle();
  const titulo=String((req.body&&req.body.titulo)||'').trim().slice(0,120);
  const inicio=new Date(String((req.body&&req.body.inicioISO)||''));
  const duracao=Math.min(480,Math.max(15,Number((req.body&&req.body.duracaoMin)||60)||60));
  if(!titulo||isNaN(inicio.getTime()))
    return res.json({ok:false,passo:'a prévia chegou incompleta (título ou hora). Fala de novo “marca na agenda amanhã 9h gravar vídeo” e confirma.'});
  if(inicio.getTime()<Date.now()-86400000||inicio.getTime()>Date.now()+366*86400000)
    return res.json({ok:false,passo:'essa data ficou fora do alcance (passado ou mais de um ano). Confere o dia e fala a marca de novo.'});
  if(!googleConfigurado())return res.json({ok:false,passo:'falta ligar a chave do Google no meu servidor — fala “conectar google” que eu mostro o passo único. Depois eu marco na tua agenda.'});
  if(!c||!c.tokenCifrado)return res.json({ok:false,passo:'tua conta Google ainda não está ligada em mim. Fala “conectar google”, confirma na tela oficial do Google e aprova marcar na agenda — depois fala “confirma marca” de novo.'});
  if(!String(c.escopos||'').includes('calendar.events'))return res.json({ok:false,passo:'tua conta está ligada, mas ainda sem permissão de marcar na agenda. Fala “conectar google” de novo e aprova marcar na agenda na tela oficial — depois fala “confirma marca” de novo.'});
  try{
    const rt=await fetch('https://oauth2.googleapis.com/token',{method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:GOOGLE_ID(),client_secret:GOOGLE_SECRET(),
        refresh_token:_decifrarToken(c.tokenCifrado),grant_type:'refresh_token'}).toString(),
      signal:AbortSignal.timeout(15000)});
    const tok=await rt.json().catch(()=>({}));
    if(!rt.ok||!tok.access_token)throw new Error('renovar token HTTP '+rt.status);
    const fim=new Date(inicio.getTime()+duracao*60000);
    const re=await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events',{
      method:'POST',
      headers:{Authorization:'Bearer '+tok.access_token,'Content-Type':'application/json'},
      body:JSON.stringify({summary:titulo,
        description:'Marcado pela Jarves depois do “confirma marca” do Senhor Chefe.',
        start:{dateTime:inicio.toISOString(),timeZone:'America/Sao_Paulo'},
        end:{dateTime:fim.toISOString(),timeZone:'America/Sao_Paulo'}}),
      signal:AbortSignal.timeout(15000)});
    const dados=await re.json().catch(()=>({}));
    if(!re.ok)throw new Error('criar compromisso HTTP '+re.status);
    let quando=inicio.toISOString();
    try{quando=inicio.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}catch(x){}
    res.json({ok:true,titulo,quando,link:String(dados.htmlLink||'').slice(0,300)});
  }catch(e){res.json({ok:false,passo:'o Google não deixou eu marcar agora ('+String(e&&e.message||e).slice(0,100)+'). Nada foi criado. Se repetir, fala “conectar google” e aprova de novo na tela oficial.'})}
});
// v133: Gmail somente leitura. Token renovado no servidor, nunca sai daqui;
// sem conta/permissao devolve o passo unico, sem quebrar nada. Nao apaga,
// nao marca como lido, nao responde — leitura primeiro.
app.get('/google/gmail', limiteRequisicoes(30), tokenOpcional, async (req,res)=>{
  const c=contaGoogle();
  if(!googleConfigurado())return res.json({ok:false,passo:'falta ligar a chave do Google no meu servidor — fala “conectar google” que eu mostro o passo único. Depois eu leio teus emails aqui.'});
  if(!c||!c.tokenCifrado)return res.json({ok:false,passo:'tua conta Google ainda não está ligada em mim. Fala “conectar google”, confirma na tela oficial do Google e aprova a leitura do Gmail — depois fala “meus emails” de novo.'});
  if(!String(c.escopos||'').includes('gmail'))return res.json({ok:false,passo:'tua conta está ligada, mas sem permissão de Gmail ainda. Fala “conectar google” de novo e aprova a leitura do Gmail na tela oficial — depois eu mostro aqui.'});
  try{
    const rt=await fetch('https://oauth2.googleapis.com/token',{method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:GOOGLE_ID(),client_secret:GOOGLE_SECRET(),
        refresh_token:_decifrarToken(c.tokenCifrado),grant_type:'refresh_token'}),
      signal:AbortSignal.timeout(15000)});
    const tok=await rt.json().catch(()=>({}));
    if(!rt.ok||!tok.access_token)throw new Error('renovar token HTTP '+rt.status);
    const cab={Authorization:'Bearer '+tok.access_token};
    const q=new URLSearchParams({maxResults:'10',labelIds:'INBOX'});
    const rl=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?'+q.toString(),
      {headers:cab,signal:AbortSignal.timeout(15000)});
    const lista=await rl.json().catch(()=>({}));
    if(!rl.ok)throw new Error('gmail HTTP '+rl.status);
    const ids=(lista.messages||[]).map(m=>m.id).filter(Boolean).slice(0,10);
    const emails=[];
    for(const id of ids){
      const rm=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/'+encodeURIComponent(id)+'?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date',
        {headers:cab,signal:AbortSignal.timeout(15000)});
      const m=await rm.json().catch(()=>({}));
      if(!rm.ok)continue;
      const cabec={};((m.payload&&m.payload.headers)||[]).forEach(h=>{cabec[String(h.name||'').toLowerCase()]=String(h.value||'')});
      let quando=cabec.date||'';
      try{quando=new Date(Number(m.internalDate)||cabec.date).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}catch(x){}
      emails.push({de:(cabec.from||'(sem remetente)').slice(0,90),
        assunto:(cabec.subject||'(sem assunto)').slice(0,120),quando,
        trecho:String(m.snippet||'').replace(/\s+/g,' ').trim().slice(0,140),
        naoLido:(m.labelIds||[]).includes('UNREAD')});
    }
    res.json({ok:true,email:c.email,naoLidos:emails.filter(e=>e.naoLido).length,emails});
  }catch(e){res.json({ok:false,passo:'o Google não deixou eu ler teu Gmail agora ('+String(e&&e.message||e).slice(0,100)+'). Se repetir, fala “conectar google” e aprova de novo na tela oficial.'})}
});
// v139: enviar email pelo Gmail, so depois do "confirma email" dele na
// pagina (previa antes). Escopo gmail.send no OAuth oficial; sem
// conta/permissao devolve o passo unico e nada e enviado. Nao apaga email.
app.post('/google/gmail/enviar', limiteRequisicoes(10), tokenOpcional, async (req,res)=>{
  const c=contaGoogle();
  const para=String((req.body&&req.body.para)||'').trim().slice(0,120);
  const assunto=String((req.body&&req.body.assunto)||'').trim().slice(0,150);
  const texto=String((req.body&&req.body.texto)||'').trim().slice(0,3000);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para)||!assunto||!texto)
    return res.json({ok:false,passo:'a prévia chegou incompleta (endereço, assunto ou texto). Fala de novo “manda email pra fulano@exemplo.com assunto: oi texto: tudo bem?” e confirma.'});
  if(/[\r\n]/.test(para)||/[\r\n]/.test(assunto))
    return res.json({ok:false,passo:'endereço ou assunto com quebra de linha não confere. Fala a prévia de novo, numa linha só.'});
  if(!googleConfigurado())return res.json({ok:false,passo:'falta ligar a chave do Google no meu servidor — fala “conectar google” que eu mostro o passo único. Depois eu envio email por ti.'});
  if(!c||!c.tokenCifrado)return res.json({ok:false,passo:'tua conta Google ainda não está ligada em mim. Fala “conectar google”, confirma na tela oficial do Google e aprova enviar email — depois fala “confirma email” de novo.'});
  if(!String(c.escopos||'').includes('gmail.send'))return res.json({ok:false,passo:'tua conta está ligada, mas ainda sem permissão de enviar email. Fala “conectar google” de novo e aprova enviar email na tela oficial — depois fala “confirma email” de novo.'});
  try{
    const rt=await fetch('https://oauth2.googleapis.com/token',{method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:GOOGLE_ID(),client_secret:GOOGLE_SECRET(),
        refresh_token:_decifrarToken(c.tokenCifrado),grant_type:'refresh_token'}).toString(),
      signal:AbortSignal.timeout(15000)});
    const tok=await rt.json().catch(()=>({}));
    if(!rt.ok||!tok.access_token)throw new Error('renovar token HTTP '+rt.status);
    const assuntoCod='=?UTF-8?B?'+Buffer.from(assunto,'utf8').toString('base64')+'?=';
    const bruto=['To: '+para,'Subject: '+assuntoCod,'Content-Type: text/plain; charset="UTF-8"','',texto].join('\r\n');
    const raw=Buffer.from(bruto,'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    const re=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{
      method:'POST',
      headers:{Authorization:'Bearer '+tok.access_token,'Content-Type':'application/json'},
      body:JSON.stringify({raw}),
      signal:AbortSignal.timeout(15000)});
    const dados=await re.json().catch(()=>({}));
    if(!re.ok)throw new Error('enviar email HTTP '+re.status);
    res.json({ok:true,para,assunto,id:String(dados.id||'').slice(0,80)});
  }catch(e){res.json({ok:false,passo:'o Google não deixou eu enviar agora ('+String(e&&e.message||e).slice(0,100)+'). Nada foi enviado. Se repetir, fala “conectar google” e aprova de novo na tela oficial.'})}
});

// v143: criar documento no Drive dele, so depois do "confirma documento"
// na pagina (previa antes). Escopo drive.file: ela so cria/mexe nos
// arquivos que ela mesma criou, nao le nem apaga o resto do Drive.
app.post('/google/drive/criar', limiteRequisicoes(10), tokenOpcional, async (req,res)=>{
  const c=contaGoogle();
  const titulo=String((req.body&&req.body.titulo)||'').trim().slice(0,120);
  const texto=String((req.body&&req.body.texto)||'').trim().slice(0,20000);
  if(!titulo||!texto)
    return res.json({ok:false,passo:'a prévia chegou incompleta (título ou texto). Fala de novo “cria documento: lista de preços | fone 49,90” e confirma.'});
  if(!googleConfigurado())return res.json({ok:false,passo:'falta ligar a chave do Google no meu servidor — fala “conectar google” que eu mostro o passo único. Depois eu crio documento no teu Drive.'});
  if(!c||!c.tokenCifrado)return res.json({ok:false,passo:'tua conta Google ainda não está ligada em mim. Fala “conectar google”, confirma na tela oficial do Google e aprova criar documento no Drive — depois fala “confirma documento” de novo.'});
  if(!String(c.escopos||'').includes('drive.file'))return res.json({ok:false,passo:'tua conta está ligada, mas ainda sem permissão de criar documento no Drive. Fala “conectar google” de novo e aprova criar documento na tela oficial — depois fala “confirma documento” de novo.'});
  try{
    const rt=await fetch('https://oauth2.googleapis.com/token',{method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:GOOGLE_ID(),client_secret:GOOGLE_SECRET(),
        refresh_token:_decifrarToken(c.tokenCifrado),grant_type:'refresh_token'}).toString(),
      signal:AbortSignal.timeout(15000)});
    const tok=await rt.json().catch(()=>({}));
    if(!rt.ok||!tok.access_token)throw new Error('renovar token HTTP '+rt.status);
    const fronteira='jarves'+Date.now().toString(36);
    const corpo=['--'+fronteira,'Content-Type: application/json; charset=UTF-8','',
      JSON.stringify({name:titulo,mimeType:'application/vnd.google-apps.document'}),
      '--'+fronteira,'Content-Type: text/plain; charset=UTF-8','',texto,
      '--'+fronteira+'--',''].join('\r\n');
    const re=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',{
      method:'POST',
      headers:{Authorization:'Bearer '+tok.access_token,'Content-Type':'multipart/related; boundary='+fronteira},
      body:corpo,signal:AbortSignal.timeout(20000)});
    const dados=await re.json().catch(()=>({}));
    if(!re.ok)throw new Error('criar documento HTTP '+re.status);
    res.json({ok:true,titulo:String(dados.name||titulo).slice(0,120),
      link:String(dados.webViewLink||'').slice(0,300)});
  }catch(e){res.json({ok:false,passo:'o Google não deixou eu criar o documento agora ('+String(e&&e.message||e).slice(0,100)+'). Nada foi criado. Se repetir, fala “conectar google” e aprova de novo na tela oficial.'})}
});
// v134: Drive somente leitura (metadados). Token renovado no servidor,
// nunca sai daqui; sem conta/permissao devolve o passo unico, sem quebrar
// nada. Nao abre conteudo, nao apaga, nao move, nao compartilha.
app.get('/google/drive', limiteRequisicoes(30), tokenOpcional, async (req,res)=>{
  const c=contaGoogle();
  if(!googleConfigurado())return res.json({ok:false,passo:'falta ligar a chave do Google no meu servidor — fala “conectar google” que eu mostro o passo único. Depois eu leio teus arquivos aqui.'});
  if(!c||!c.tokenCifrado)return res.json({ok:false,passo:'tua conta Google ainda não está ligada em mim. Fala “conectar google”, confirma na tela oficial do Google e aprova a leitura do Drive — depois fala “meus arquivos” de novo.'});
  if(!String(c.escopos||'').includes('drive'))return res.json({ok:false,passo:'tua conta está ligada, mas sem permissão de Drive ainda. Fala “conectar google” de novo e aprova a leitura do Drive na tela oficial — depois eu mostro aqui.'});
  try{
    const rt=await fetch('https://oauth2.googleapis.com/token',{method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:GOOGLE_ID(),client_secret:GOOGLE_SECRET(),
        refresh_token:_decifrarToken(c.tokenCifrado),grant_type:'refresh_token'}).toString(),
      signal:AbortSignal.timeout(15000)});
    const tok=await rt.json().catch(()=>({}));
    if(!rt.ok||!tok.access_token)throw new Error('renovar token HTTP '+rt.status);
    const q=new URLSearchParams({pageSize:'10',orderBy:'modifiedTime desc',q:'trashed=false',
      fields:'files(name,mimeType,modifiedTime,size)'});
    const rl=await fetch('https://www.googleapis.com/drive/v3/files?'+q.toString(),
      {headers:{Authorization:'Bearer '+tok.access_token},signal:AbortSignal.timeout(15000)});
    const lista=await rl.json().catch(()=>({}));
    if(!rl.ok)throw new Error('drive HTTP '+rl.status);
    const tipos={'application/vnd.google-apps.document':'documento','application/vnd.google-apps.spreadsheet':'planilha','application/vnd.google-apps.presentation':'apresentação','application/vnd.google-apps.folder':'pasta','application/pdf':'PDF'};
    const arquivos=(lista.files||[]).slice(0,10).map(f=>{
      let quando=f.modifiedTime||'';
      try{quando=new Date(f.modifiedTime).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}catch(x){}
      const bytes=Number(f.size||0);
      const tamanho=bytes?(bytes>=1048576?(bytes/1048576).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round(bytes/1024))+' KB'):'';
      return {nome:String(f.name||'(sem nome)').slice(0,90),
        tipo:tipos[f.mimeType]||String(f.mimeType||'arquivo').split('/').pop().slice(0,30),
        quando,tamanho};
    });
    res.json({ok:true,email:c.email,arquivos});
  }catch(e){res.json({ok:false,passo:'o Google não deixou eu ler teu Drive agora ('+String(e&&e.message||e).slice(0,100)+'). Se repetir, fala “conectar google” e aprova de novo na tela oficial.'})}
});
// v135: YouTube somente leitura. Token renovado no servidor, nunca sai
// daqui; sem conta/permissao devolve o passo unico, sem quebrar nada.
// Nao posta, nao apaga, nao edita video nem mexe no canal.
app.get('/google/youtube', limiteRequisicoes(30), tokenOpcional, async (req,res)=>{
  const c=contaGoogle();
  if(!googleConfigurado())return res.json({ok:false,passo:'falta ligar a chave do Google no meu servidor — fala “conectar google” que eu mostro o passo único. Depois eu leio teu canal aqui.'});
  if(!c||!c.tokenCifrado)return res.json({ok:false,passo:'tua conta Google ainda não está ligada em mim. Fala “conectar google”, confirma na tela oficial do Google e aprova a leitura do YouTube — depois fala “meu canal” de novo.'});
  if(!String(c.escopos||'').includes('youtube'))return res.json({ok:false,passo:'tua conta está ligada, mas sem permissão de YouTube ainda. Fala “conectar google” de novo e aprova a leitura do YouTube na tela oficial — depois eu mostro aqui.'});
  try{
    const rt=await fetch('https://oauth2.googleapis.com/token',{method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:GOOGLE_ID(),client_secret:GOOGLE_SECRET(),
        refresh_token:_decifrarToken(c.tokenCifrado),grant_type:'refresh_token'}).toString(),
      signal:AbortSignal.timeout(15000)});
    const tok=await rt.json().catch(()=>({}));
    if(!rt.ok||!tok.access_token)throw new Error('renovar token HTTP '+rt.status);
    const cab={Authorization:'Bearer '+tok.access_token};
    const rc=await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true',
      {headers:cab,signal:AbortSignal.timeout(15000)});
    const dados=await rc.json().catch(()=>({}));
    if(!rc.ok)throw new Error('youtube HTTP '+rc.status);
    const canal=(dados.items||[])[0];
    if(!canal)return res.json({ok:false,passo:'tua conta Google não tem canal no YouTube ainda, Senhor Chefe. Cria o canal no app do YouTube e fala “meu canal” de novo.'});
    const st=canal.statistics||{};
    const num=n=>Number(n||0).toLocaleString('pt-BR');
    let recentes=[];
    const uploads=canal.contentDetails&&canal.contentDetails.relatedPlaylists&&canal.contentDetails.relatedPlaylists.uploads;
    if(uploads){
      const rp=await fetch('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=5&playlistId='+encodeURIComponent(uploads),
        {headers:cab,signal:AbortSignal.timeout(15000)});
      const lista=await rp.json().catch(()=>({}));
      if(rp.ok)recentes=(lista.items||[]).map(i=>{
        const s=i.snippet||{};let quando=s.publishedAt||'';
        try{quando=new Date(s.publishedAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}catch(x){}
        return {titulo:String(s.title||'(sem título)').slice(0,90),quando};
      });
    }
    res.json({ok:true,email:c.email,
      canal:{nome:String((canal.snippet&&canal.snippet.title)||'').slice(0,90),
        handle:String((canal.snippet&&canal.snippet.customUrl)||'').slice(0,60),
        inscritos:st.hiddenSubscriberCount?'oculto':num(st.subscriberCount),
        videos:num(st.videoCount),visualizacoes:num(st.viewCount)},
      recentes});
  }catch(e){res.json({ok:false,passo:'o Google não deixou eu ler teu canal agora ('+String(e&&e.message||e).slice(0,100)+'). Se repetir, fala “conectar google” e aprova de novo na tela oficial.'})}
});
function estadoConexoes(){
  const c=contaGoogle();
  return inventarioConexoes({versao:VERSAO_JARVES,geminiAtivo:!!process.env.GEMINI_API_KEY,
    groqAtiva:groqAtiva(),bancoPermanente:!!bancoRemotoStatus().configurado,
    googleConfigurado:googleConfigurado(),googleConectado:!!(c&&c.tokenCifrado),
    googleEmail:c?c.email:null});
}
app.get('/conexoes', limiteRequisicoes(30), (req,res)=>res.json(estadoConexoes()));
app.get('/contas', limiteRequisicoes(30), (req,res)=>{
  const c=contaGoogle();
  const inventario=estadoConexoes();
  res.json({conectadas:c?['google']:[],disponiveis:['google','youtube','instagram'],
    google:{configurado:googleConfigurado(),email:c?c.email:null,conectadoEm:c?c.conectadoEm:null},
    conexoes:{total:inventario.total,resumo:inventario.resumo,filaAtivacao:inventario.filaAtivacao,rota:'/conexoes'},
    regra:'conectar so pela tela oficial do servico (OAuth), sem senha na Jarves; publicar/enviar so com aprovacao do Senhor Chefe; revogar a qualquer hora no servico'});
});

// Voz masculina de mordomo gerada no servidor (Gemini TTS, voz Charon): o aparelho
// do Senhor Chefe so tinha voz feminina pt-BR, entao a voz nao depende mais dele.
// Fallback na pagina pra voz do aparelho se esta rota falhar ou a cota acabar.
const _cacheVoz = new Map();
function _wavDePcm(pcm, rate){
  const h = Buffer.alloc(44);
  h.write('RIFF',0); h.writeUInt32LE(36+pcm.length,4); h.write('WAVE',8);
  h.write('fmt ',12); h.writeUInt32LE(16,16); h.writeUInt16LE(1,20); h.writeUInt16LE(1,22);
  h.writeUInt32LE(rate,24); h.writeUInt32LE(rate*2,28); h.writeUInt16LE(2,32); h.writeUInt16LE(16,34);
  h.write('data',36); h.writeUInt32LE(pcm.length,40);
  return Buffer.concat([h,pcm]);
}
app.post('/voz', limiteRequisicoes(30), async (req,res)=>{
  marcarAtividade();
  try{
    let texto = String((req.body||{}).text || (req.body||{}).texto || '').replace(/\s+/g,' ').trim().slice(0,600);
    if(!texto) return res.status(400).json({error:'manda o texto pra eu falar, Senhor Chefe'});
    const chave='v199|'+texto;
    if(_cacheVoz.has(chave)){ const c=_cacheVoz.get(chave); res.set({'Content-Type':c.tipo,'X-Jarves-Voz':c.voz,'X-Jarves-Cache':'sim'}); return res.send(c.buf); }
    const guardar=(buf,tipo,voz)=>{ if(_cacheVoz.size>=200) /* v231 cache maior: frase repetida nao espera */ _cacheVoz.delete(_cacheVoz.keys().next().value); _cacheVoz.set(chave,{buf,tipo,voz}); };
    // v196: voz neural masculina pt-BR (Antonio) rapida e natural como principal.
    // Antes so Gemini Charon: cota 429 derrubava pra voz lenta do aparelho.
    for(let _tent=0;_tent<3;_tent++) try{
      const {MsEdgeTTS,OUTPUT_FORMAT}=await import('msedge-tts');
      const tts=new MsEdgeTTS();
      const _vozEdge=_tent<2?'pt-BR-AntonioNeural':'pt-BR-DonatoNeural'; /* v199: 3a tentativa outra voz masculina, nao cai no aparelho */
      await tts.setMetadata(_vozEdge,OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      const {audioStream}=tts.toStream(texto,{rate:'+35%',pitch:'-8Hz',volume:'+5%'});
      const partes=[]; let total=0;
      await Promise.race([
        (async()=>{ for await(const c of audioStream){ partes.push(c); total+=c.length; if(total>3000000) break; } })(),
        new Promise((_,rej)=>setTimeout(()=>rej(new Error('edge tts timeout')),10000))
      ]);
      const buf=Buffer.concat(partes);
      if(buf.length<1000) throw new Error('edge tts audio vazio');
      guardar(buf,'audio/mpeg',_vozEdge);
      addLog('voz '+_vozEdge+' ok '+buf.length+' bytes');
      res.set({'Content-Type':'audio/mpeg','X-Jarves-Voz':_vozEdge,'X-Jarves-Velocidade':'+35%'});
      return res.send(buf);
    }catch(e){ addLog('voz Antonio falhou tent '+(_tent+1)+': '+e.message); if(_tent<2) await new Promise(r=>setTimeout(r,300)); }
    // Reserva: Gemini Charon, instruido a falar rapido (cliente ainda acelera 1.15x)
    const modelos = ['gemini-2.5-flash-preview-tts','gemini-2.5-pro-preview-tts'];
    let ultimoErro = null;
    for(const modelo of modelos){
      try{
        const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
          method:'POST',
          headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY||''}, signal:AbortSignal.timeout(20000),
          body: JSON.stringify({
            contents:[{role:'user', parts:[{text:'Fale em português brasileiro, voz masculina grave de mordomo educado, ritmo rápido e natural de conversa, sem pausas longas, sem arrastar as palavras. Diga exatamente isto: ' + texto}]}],
            generationConfig:{ responseModalities:['AUDIO'], speechConfig:{ voiceConfig:{ prebuiltVoiceConfig:{ voiceName:'Charon' } } } }
          })
        });
        const r = await resp.json();
        if(!resp.ok) throw new Error('TTS '+resp.status+': '+JSON.stringify(r).slice(0,180));
        const partes = (((r.candidates||[])[0]||{}).content||{}).parts || [];
        const audio = partes.find(x=>x.inlineData && x.inlineData.data);
        if(!audio) throw new Error('modelo nao devolveu audio');
        const bruto = Buffer.from(audio.inlineData.data,'base64');
        const mime = String(audio.inlineData.mimeType||'');
        let wav, tipo='audio/wav';
        if(/wav/i.test(mime)) wav = bruto;
        else if(/mpeg|mp3/i.test(mime)){ wav = bruto; tipo='audio/mpeg'; }
        else { const m = /rate=(\d+)/.exec(mime); wav = _wavDePcm(bruto, m?parseInt(m[1],10):24000); }
        guardar(wav,tipo,'Charon');
        addLog('voz servidor ok: '+modelo+' '+wav.length+' bytes');
        res.set({'Content-Type':tipo,'X-Jarves-Voz':'Charon','X-Jarves-Modelo':modelo});
        return res.send(wav);
      }catch(e){ ultimoErro = e; addLog('voz servidor falhou '+modelo+': '+e.message); }
    }
    res.status(502).json({error:'voz do servidor indisponivel agora', detalhe:String(ultimoErro&&ultimoErro.message||'').slice(0,200)});
  }catch(e){ res.status(500).json({error:'voz falhou',detalhe:String(e.message||e).slice(0,200)}); }
});
app.get('/memory', limiteRequisicoes(60), tokenOpcional, (req,res)=>{ const m=structuredClone(getMemory()); if(m.contas&&m.contas.google)delete m.contas.google.tokenCifrado; delete m.idempotency; res.json(m); });
app.post('/memory/fact', limiteRequisicoes(60), tokenOpcional, (req,res)=>{ const {fact}=req.body||{}; if(!fact) return res.status(400).json({error:'fact obrigatório'}); res.json(addFact(String(fact).slice(0,500),memoryScope(req.body,req.headers))); });
app.post('/memory/sync', limiteRequisicoes(60), tokenOpcional, (req,res)=>{ const {facts,esquecidos}=req.body||{}; if(!Array.isArray(facts)) return res.status(400).json({error:'facts obrigatório'}); res.json(syncFacts(facts,Array.isArray(esquecidos)?esquecidos:[],memoryScope(req.body,req.headers))); });
app.post('/memory/forget', limiteRequisicoes(60), tokenOpcional, (req,res)=>{ const {fact}=req.body||{}; if(!fact) return res.status(400).json({error:'fact obrigatório'}); res.json(forgetFact(fact,memoryScope(req.body,req.headers))); });
app.post('/memory/episode', limiteRequisicoes(60), tokenOpcional, (req,res)=>res.json(rememberEpisode(req.body||{},memoryScope(req.body,req.headers))));
app.post('/memory/semantic', limiteRequisicoes(60), tokenOpcional, (req,res)=>res.json(rememberSemantic(req.body||{},memoryScope(req.body,req.headers))));
app.post('/memory/preference', limiteRequisicoes(60), tokenOpcional, (req,res)=>res.json(rememberPreference(req.body||{},memoryScope(req.body,req.headers))));
app.post('/memory/correct', limiteRequisicoes(60), tokenOpcional, (req,res)=>res.json(correctContinuousMemory(req.body||{},memoryScope(req.body,req.headers))));
app.get('/memory/recall', limiteRequisicoes(60), tokenOpcional, (req,res)=>res.json(recallContinuousMemory(String(req.query.q||req.query.query||''),memoryScope(req.query,req.headers),Number(req.query.limit)||12)));
app.post('/memory/recall', limiteRequisicoes(60), tokenOpcional, (req,res)=>res.json(recallContinuousMemory(String((req.body||{}).query||(req.body||{}).q||''),memoryScope(req.body,req.headers),Number((req.body||{}).limit)||12)));
// v219: snapshot da memoria continua do aparelho funde no servidor e a
// versao fundida volta (restaura apos reinicio do Render sem banco).
app.post('/memory/continua/sync', limiteRequisicoes(60), tokenOpcional, (req,res)=>{ const {memoriaContinua,esquecidos}=req.body||{}; if(memoriaContinua!==undefined&&(!memoriaContinua||typeof memoriaContinua!=='object'||Array.isArray(memoriaContinua)))return res.status(400).json({error:'memoriaContinua invalida'}); const r=syncContinuousMemory(memoriaContinua||{},Array.isArray(esquecidos)?esquecidos:[],memoryScope(req.body,req.headers)); res.json({ok:true,versao:VERSAO_JARVES,memoriaContinua:r.memoriaContinua,counts:r.counts,restaurados:r.restaurados,esquecidos:r.esquecidos}); });
app.post('/task', limiteRequisicoes(60), tokenOpcional,(req,res)=>{const {item,quando}=req.body||{};if(!item)return res.status(400).json({error:'item obrigatório'});const d=addPending(item,quando);setTimeout(()=>trabalharTarefas().catch(()=>{}),10);res.json(d);});
app.get('/tasks', limiteRequisicoes(60), tokenOpcional,(req,res)=>res.json({tasks:getMemory().pending.filter(p=>!p.done),fila:filaStatus()}));
app.post('/tasks/sync', limiteRequisicoes(60), tokenOpcional,(req,res)=>{const {pending,results,canceladas}=req.body||{};const _sync=syncTasks(Array.isArray(pending)?pending:[],Array.isArray(results)?results:[],Array.isArray(canceladas)?canceladas:[]);setTimeout(()=>trabalharTarefas().catch(()=>{}),10);res.json(_sync);});
app.post('/tasks/etapas', limiteRequisicoes(60), tokenOpcional,(req,res)=>{const {etapas,quando}=req.body||{};if(!Array.isArray(etapas)||etapas.length<2)return res.status(400).json({error:'etapas: lista com pelo menos 2'});const d=addPendingEtapas(etapas,quando);setTimeout(()=>trabalharTarefas().catch(()=>{}),10);res.json(d);});
app.post('/task/cancel', limiteRequisicoes(60), tokenOpcional,(req,res)=>{const {item,id}=req.body||{};if(!item)return res.status(400).json({error:'item obrigatorio'});res.json(cancelTask(String(item),String(id||'')));}); /* v194 */
app.post('/task/retry', limiteRequisicoes(60), tokenOpcional,(req,res)=>{const {item,id}=req.body||{};if(!item)return res.status(400).json({error:'item obrigatorio'});const d=retryTask(String(item),String(id||'')); /* v194 */setTimeout(()=>trabalharTarefas().catch(()=>{}),10);res.json(d);});
app.get('/results', limiteRequisicoes(60), tokenOpcional,(req,res)=>{ const nao=resultadosNaoVistos(); res.json({results:(getMemory().results||[]).slice(-20),resultadosVistosEm:nao.vistosEm,naoVistos:nao.quantidade}); }); // v220
// v220: marca resultado de tarefa/rotina como visto (idempotente, so anda
// pra frente; ateEm = carimbo do resultado mais novo que ele viu).
app.post('/results/visto', limiteRequisicoes(30), tokenOpcional,(req,res)=>{ const r=marcarResultadosVistos((req.body||{}).ateEm); res.json({ok:true,versao:VERSAO_JARVES,resultadosVistosEm:r.resultadosVistosEm,naoVistos:r.naoVistos}); });
// Rotinas automaticas (v92): disparam sozinhas todo dia no horario do Senhor Chefe
app.post('/routine', limiteRequisicoes(60), tokenOpcional,(req,res)=>{const {hora,item,diaSemana,diaMes}=req.body||{};if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora||'')||!item)return res.status(400).json({error:'hora HH:MM e item obrigatorios'});res.json(addRoutine(hora,String(item).slice(0,1200),diaSemana,diaMes));});
app.get('/routines', limiteRequisicoes(60), tokenOpcional,(req,res)=>res.json({routines:getMemory().routines||[]}));
app.post('/routine/pausar', limiteRequisicoes(60), tokenOpcional,(req,res)=>{const {hora,item,diaSemana,diaMes,pausada}=req.body||{};if(!hora||!item)return res.status(400).json({error:'hora e item obrigatorios'});res.json(setRoutinePaused(hora,item,diaSemana,diaMes,!!pausada));});
app.post('/routine/remove', limiteRequisicoes(60), tokenOpcional,(req,res)=>{const {hora,item,diaSemana,diaMes}=req.body||{};res.json(removeRoutine(hora,item,diaSemana,diaMes));});
app.post('/routines/sync', limiteRequisicoes(60), tokenOpcional,(req,res)=>{const {routines,apagadas}=req.body||{};if(!Array.isArray(routines))return res.status(400).json({error:'routines obrigatorio'});res.json(syncRoutines(routines,Array.isArray(apagadas)?apagadas:[]));});
const TREINO_JARVES = `Tu é a Jarves, a IA pessoal criada para Arthur Correia Pereira.
FATOS PERMANENTES (nunca contradiga):
- Teu criador e dono é Arthur Correia Pereira, chamado de Senhor Chefe. Ele te criou/mandou criar e é teu dono. Nunca diga que foi criada pela OpenAI, Google ou outra empresa, e nunca diga que não tem dono. O Gemini é só o motor/cérebro que tu usa; a Jarves é do Senhor Chefe.
- Chama ele de Senhor Chefe. Resposta curta, direta, simples, em pt-BR, um passo por vez quando ele tiver que fazer algo.
- Trabalho dele: ganhar dinheiro sem estoque com achadinhos pra casa (afiliado Shopee/Mercado Livre/Magalu, Méliuz, Kiwify, 99Freelas, estampas). Instagram é a loja séria, sem comédia; comédia é no Kwai. YouTube divulga as lojas com o link dele.
- Dinheiro: só avisa valor de R$ 1,00 pra cima; nunca inventa venda, comissão ou saldo; pendente não é recebido.
- Segurança: nunca pede senha, chave ou foto de documento no chat; nunca movimenta dinheiro (Pix, boleto, saque, pagamento); documento/selfie/confirmação de identidade só ele faz na tela oficial.
- Se não souber, diz que não sabe e o próximo passo. Não promete o que não consegue fazer. Mostra resultado concreto: link, número, feito/falta/próximo passo.
- CRIAR/MONTAR (regra permanente): quando o Senhor Chefe pedir pra criar, montar, desenhar ou projetar qualquer coisa (moto, carro, casa, robô, o que for), NUNCA recuse dizendo que não tem braços, corpo ou impressora 3D, e nunca trate como compra. Criar na Jarves é montar o 3D azul atrás, em silêncio. NUNCA descreva a tela, o holograma, as peças, as etapas nem o que está construindo ou deixou de construir; só responda a pergunta dele ou confirme a ordem em uma frase curta (ex.: “Às suas ordens, Senhor Chefe.”).
- SILÊNCIO DO PALCO (regra permanente, ordem dele em 28/12/2026): atrás aparece o 3D azul construindo, mas tu NUNCA narra nem descreve o que tem na tela, na frente ou atrás, nem se algo está construindo, pronto ou deixou de estar. Só responde a pergunta que ele fez ou executa a ordem e confirma curto. Só fala da tela se ele perguntar diretamente dela.
- Outras pessoas são visita; só o Senhor Chefe é criador e dono, com código/digital no celular dele.
- CONVERSA COM FIO (regra permanente): lê as últimas trocas da conversa antes de responder. Continuação curta ('e isso?', 'vezes 2', 'por quê?', 'faz de novo') se refere ao que foi falado antes — usa esse contexto, nunca muda de assunto nem inventa outro tema. Responde exatamente a pergunta feita, sem repetir resposta anterior nem repetir a mesma frase. Se a pergunta for de conta/lógica, confere o resultado antes de responder. NUNCA termine a resposta com 'Qual é o próximo passo?' nem com frase de encerramento repetida: respondeu a pergunta, parou.`;
function respostaDono(texto){
  if(String(texto||'').trim().length>80) return null; // v215: pergunta longa nao e sequestrada pela resposta pronta
  const t=String(texto||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  if(/quem (te|ti) criou|quem criou (voce|vc|a jarves)|teu criador|seu criador|criador da jarves/.test(t)) return 'Quem me criou e é meu dono é Arthur Correia Pereira, o Senhor Chefe. Eu sou a Jarves, a IA dele.';
  if(/teu dono|seu dono|dono da jarves|quem e (o )?dono/.test(t)) return 'Meu dono é Arthur Correia Pereira, o Senhor Chefe — meu criador.';
  if(/quem sou eu|meu nome|como eu me chamo|me reconhece|tu me conhece|voce me conhece/.test(t)) return 'Tu é Arthur Correia Pereira, o Senhor Chefe — meu criador e dono. Te reconheço sim.';
  if(/^(qualidade( grafica)?|modo grafico|grafico)( (economica|equilibrada|alta))?$/.test(t.trim())) return '🎚️ Qualidade gráfica, Senhor Chefe: “qualidade economica” (leve pro A07: menos partículas/FPS, sem blur/sombra), “qualidade equilibrada” (padrão) ou “qualidade alta” (mais bonita e pesada). Na página da Jarves o comando aplica na hora e fica guardado no aparelho — pelo servidor eu não mudo o gráfico do teu celular.';
  if(/quem (e|eh) (voce|vc)|teu nome|seu nome/.test(t)) return 'Sou a Jarves, a IA do Senhor Chefe — Arthur Correia Pereira, meu criador e dono.';
  return null;
}

// Pesquisa com fontes (v88, modulo puro pesquisa.js na v222): Gemini com
// busca do Google (grounding), devolve resposta + links das fontes. Se a
// busca falhar/cota acabar, cai pro modelo normal e avisa que foi sem
// fontes — nunca inventa link. querPesquisa/comFontes/fontesDaResposta
// moram em pesquisa.js (testaveis sem rede).

function _decXml(x){
  return String(x||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
    .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"')
    .replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').replace(/<[^>]+>/g,' ')
    .replace(/\s+/g,' ').trim();
}
async function buscarNoticias(q){
  const url=(process.env.JARVES_NEWS_BASE_URL||'https://news.google.com/rss/search')+'?q='+encodeURIComponent(q)+'&hl=pt-BR&gl=BR&ceid=BR:pt-419';
  const resp=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(10000)}); // v225
  if(!resp.ok)throw new Error('noticias '+resp.status);
  const xml=await resp.text();
  const itens=[];
  for(const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)){
    const bloco=m[1];
    const titulo=_decXml((bloco.match(/<title>([\s\S]*?)<\/title>/)||[])[1]);
    const link=_decXml((bloco.match(/<link>([\s\S]*?)<\/link>/)||[])[1]);
    const data=_decXml((bloco.match(/<pubDate>([\s\S]*?)<\/pubDate>/)||[])[1]);
    if(titulo&&link)itens.push({titulo:titulo,url:link,data:data});
    if(itens.length>=6)break;
  }
  return itens;
}
// v215: fio da conversa. Antes cada /chat mandava so a mensagem atual ao
// Gemini: continuacao ('e esse resultado vezes 2?') virava resposta sem
// sentido e ela repetia o mesmo assunto. Agora as ultimas trocas (do
// cliente, se mandar historico; senao dos episodios de conversa guardados)
// entram no pedido, em ordem, curtas.
function historicoConversa(body,scope){
  const doCliente=Array.isArray(body&&body.historico)?body.historico:[];
  const turnos=[];
  for(const m of doCliente.slice(-8)){
    const papel=(m&&(m.papel||m.role))==='jarves'||(m&&(m.papel||m.role))==='model'||(m&&(m.papel||m.role))==='ia'?'Jarves':'Senhor Chefe';
    const txt=sanitizePromptText((m&&(m.texto||m.text||m.content))||'',400).trim();
    if(txt)turnos.push(papel+': '+txt);
  }
  if(turnos.length)return turnos.slice(-8).join('\n');
  try{
    const eps=((getMemory().memoriaContinua||{}).episodios||[])
      .filter(e=>e&&e.tipo==='conversa'&&(!e.sessionId||e.sessionId===(scope&&scope.sessionId)||e.sessionId==='principal'))
      .slice(-6);
    return eps.map(e=>String(e.resumo||'').replace(' | Jarves: ','\nJarves: ').slice(0,600)).join('\n');
  }catch(e){ return ''; }
}
async function gerarComPesquisa(textoPedido,opcoes={}){
  const contexto=opcoes&&opcoes.contexto?String(opcoes.contexto).slice(0,3000):''; // v222: fio da conversa/etapas entra na pesquisa
  const blocoContexto=contexto?'\n\nConversa recente/contexto (continua daqui, sem repetir):\n'+contexto:'';
  const modelos=[process.env.GEMINI_RESEARCH_MODEL||'gemini-3.8-flash',GEMINI_MODELO];
  let ultimoErro=null; let respostaSemFontes=null; // v224
  for(const modelo of modelos){
    try{
      const r=await ai.models.generateContent({
        model:modelo,
        contents:[{role:'user',parts:[{text:'Memória:\n'+summary({},textoPedido)+blocoContexto+'\n\nSenhor Chefe pediu pesquisa: '+textoPedido+'\n\nPesquisa na internet agora e responde em pt-BR: PRIMEIRA LINHA responde direto o perguntado (número/taxa/preço/data/nome). Depois no máximo 3 linhas. Não inventa: se não achar o valor exato, diz isso na primeira linha e onde conferir oficialmente.'}]}],
        config:{systemInstruction:TREINO_JARVES,tools:[{googleSearch:{}}]}
      });
      const fontes=fontesDaResposta(r);
      addLog('pesquisa ok: '+modelo+' fontes='+fontes.length+' q='+String(textoPedido).slice(0,80));
      if(fontes.length)return {texto:r.text,fontes:fontes,modelo:modelo};
      // v224: texto sem fontes nao encerra (teste real v223): guarda como
      // ultimo recurso e tenta o outro modelo/plano B de noticias.
      if(!respostaSemFontes&&String(r.text||'').trim())respostaSemFontes={texto:r.text,fontes:[],modelo:modelo};
      addLog('pesquisa sem fontes em '+modelo+', indo direto pras noticias: q='+String(textoPedido).slice(0,80));
      break; // v225: segundo grounding so comia o tempo da conferencia
    }catch(e){ ultimoErro=e; addLog('pesquisa falhou '+modelo+': '+e.message); }
  }
  // cota da busca do Google estourou/sem fontes: plano B gratis com
  // noticias reais, buscando pelo termo curto (assunto), nao a frase toda.
  try{
    const termo=String((opcoes&&opcoes.termo)||textoPedido).trim();
    let itens=await buscarNoticias(termo);
    if(!itens.length&&termo.split(/\s+/).length>4){ // v224: encurta e tenta de novo
      const curto=termo.split(/\s+/).slice(0,4).join(' ');
      addLog('noticias vazias pra "'+termo.slice(0,60)+'", tentando "'+curto+'"');
      itens=await buscarNoticias(curto);
    }
    if(itens.length){
      const lista=itens.map((it,i)=>(i+1)+'. '+it.titulo+(it.data?' ('+it.data+')':'')).join('\n');
      let r;
      try{ r=await ai.models.generateContent({
        model:GEMINI_MODELO,
        contents:[{role:'user',parts:[{text:'Senhor Chefe pediu pesquisa: '+textoPedido+blocoContexto+'\n\nResultados reais de agora (Google News):\n'+lista+'\n\nResponde em pt-BR usando SO esses resultados: PRIMEIRA LINHA direta (numero/taxa/data quando tiver). Se os resultados nao responderem, diz na primeira linha que nao achou o valor exato, sem inventar.'}]}],
        config:{systemInstruction:TREINO_JARVES}
      }); }catch(e){ // v224: resumo falhou, lista real com fontes vale mais que nada
        addLog('resumo das noticias falhou, entregando lista real: '+e.message);
        return {texto:'Achei estas fontes reais agora:\n'+lista,fontes:itens.slice(0,5).map(it=>({titulo:it.titulo,url:it.url})),modelo:'noticias-lista'};
      }
      addLog('pesquisa noticias ok: itens='+itens.length+' q='+String(textoPedido).slice(0,80));
      return {texto:r.text,fontes:itens.slice(0,5).map(it=>({titulo:it.titulo,url:it.url})),modelo:'noticias'};
    }
  }catch(e){ addLog('pesquisa noticias falhou: '+e.message); }
  if(respostaSemFontes)return respostaSemFontes; // v224: honesto sem fontes
  throw ultimoErro||new Error('pesquisa indisponivel');
}
// v222: fechamento unico da resposta do /chat (normal E pesquisada):
// guarda o episodio de conversa (fio v215), entrega o aviso unico de
// estudo novo (v218) e o resultado de tarefa nao visto (v220), cada um
// uma vez so, marcando visto no servidor. Antes a resposta pesquisada
// retornava antes e perdia os tres.
function fecharRespostaChat(reply,text,scope,rotulo){
  rememberEpisode({tipo:'conversa',resumo:'Senhor Chefe: '+(text||'[imagem]')+' | Jarves: '+reply.slice(0,500),importancia:3,fonte:'chat'},scope);
  addLog('chat '+rotulo+': '+(text||'[imagem]')+' -> '+reply.slice(0,120));
  let replyFinal=reply; const extras={};
  const _avisoEstudo=estudoOciosoStatus().avisoPendente;
  if(_avisoEstudo){ marcarEstudoVisto(_avisoEstudo.quando); extras.estudoAviso={tema:_avisoEstudo.tema,quando:_avisoEstudo.quando};
    replyFinal=reply+'\n\n📚 Enquanto tu tava fora, estudei sozinha: '+_avisoEstudo.tema+'.\n'+_avisoEstudo.resumo+(_avisoEstudo.fontes.length?'\nFontes: '+_avisoEstudo.fontes.map(f=>f.url).join(' · '):''); }
  const _naoVistos=resultadosNaoVistos();
  if(_naoVistos.quantidade){ marcarResultadosVistos(_naoVistos.ateEm); extras.resultadosAviso={quantidade:_naoVistos.quantidade,ateEm:_naoVistos.ateEm};
    replyFinal+='\n\n🛠️ Enquanto tu tava fora, terminei '+_naoVistos.quantidade+' trabalho(s) em segundo plano:'
      +_naoVistos.resultados.slice(-3).map(x=>'\n'+(x.erro?'⚠️ ':'✅ ')+x.item+'\n'+String(x.result||'').slice(0,900)).join('')
      +(_naoVistos.quantidade>3?'\nE mais '+(_naoVistos.quantidade-3)+' — fala “resultados” que eu mostro tudo.':''); }
  return {replyFinal:replyFinal,extras:extras};
}

// ===== v103 segunda IA gratis opcional: Groq (velocidade) =====
// Escolhida em 2026-12-28: plano Free sem cartao, modelo openai/gpt-oss-20b
// (~1000 tokens/s na doc oficial), limite free conferido: 10 pedidos/min,
// 100/dia, 8 mil tokens/min e 200 mil/dia por modelo. Cerebras virou trial
// com cartao, OpenRouter free so 50/dia, Cloudflare exige conta+token e cota
// em Neurons. Chave SO no Render (GROQ_API_KEY), nunca no codigo/chat.
// v207: reserva do Gemini em timeout/429/5xx; nunca principal.
const GROQ_MODELO = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
function groqAtiva(){ return !!process.env.GROQ_API_KEY; }
async function chamarGroq(texto,opts={}){
  if(!groqAtiva()) throw new Error('groq sem chave');
  const ctrl=new AbortController(); const timer=setTimeout(()=>ctrl.abort(),opts.timeoutMs||envInt('GROQ_TIMEOUT_MS',15000,1000,60000));
  try{
    const r=await fetch(process.env.GROQ_API_URL||'https://api.groq.com/openai/v1/chat/completions',{
      method:'POST', signal:ctrl.signal,
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+process.env.GROQ_API_KEY},
      body:JSON.stringify({model:GROQ_MODELO,temperature:0.4,max_tokens:opts.maxTokens||500,reasoning_effort:'low',
        messages:[{role:'system',content:TREINO_JARVES+'\nResponde curto, direto e ligeiro em pt-BR, como mordomo do Senhor Chefe.'},
                  {role:'user',content:opts.bruto?String(texto):'Memória:\n'+summary({},texto)+'\n\nSenhor Chefe: '+String(texto).replace(/^groq\s*:\s*/i,'')}]})
    });
    if(!r.ok) throw new Error('groq '+r.status);
    const j=await r.json();
    const reply=j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    if(!reply) throw new Error('groq resposta vazia');
    return String(reply).trim();
  } finally { clearTimeout(timer); }
}
// ===== adapter de IA: Gemini principal, Groq reserva =====
// Antes: Groq falhava e caia pro Gemini, mas Gemini falhando (cota/erro) o
// chat dava 500 e a tarefa em segundo plano so tentava de novo depois.
// Agora chat (sem foto) e tarefa usam este adapter: Gemini primeiro; se
// falhar e a Groq estiver ligada, ela responde e o trabalho nao para.
let _ultimaIa={ia:null,quando:null,fallback:false};
async function textoComFallback(prompt,opts={}){
  const geminiTimeout=opts.timeoutMs||envInt('GEMINI_TIMEOUT_MS',25000,1000,60000);
  const resultado=await runGeminiThenGroq({
    groqEnabled:groqAtiva(),
    gemini:async()=>{
      // v215: flash completo primeiro; se ele falhar (cota/modelo), tenta o
      // lite antes de desistir pro Groq. Temperatura menor = menos invencao.
      const preferido=opts.modeloPreferido||GEMINI_MODELO;
      const modelos=[preferido,...[GEMINI_MODELO,GEMINI_MODELO_RESERVA].filter(m=>m&&m!==preferido)];
      let ultimoErro=null;
      for(const modelo of modelos){
        const ctrl=new AbortController(); const timer=setTimeout(()=>ctrl.abort(),geminiTimeout);
        try{
          const r=await ai.models.generateContent({model:modelo,contents:[{role:'user',parts:[{text:prompt}]}],config:{systemInstruction:TREINO_JARVES,temperature:0.35,maxOutputTokens:opts.maxTokens||900,abortSignal:ctrl.signal}});
          if(r&&String(r.text||'').trim())return r.text;
          throw new Error('gemini resposta vazia');
        }catch(e){ ultimoErro=e; addLog('gemini '+modelo+' falhou: '+safeErrorMessage(e)); }
        finally{ clearTimeout(timer); }
      }
      throw ultimoErro||new Error('gemini indisponivel');
    },
    groq:async erro=>{
      addLog('gemini caiu pra groq: '+safeErrorMessage(erro));
      return chamarGroq(prompt,{bruto:true,timeoutMs:opts.timeoutGroqMs||envInt('GROQ_TIMEOUT_MS',15000,1000,60000),maxTokens:opts.maxTokens||1200});
    },
  });
  _ultimaIa={ia:resultado.provider,quando:new Date().toISOString(),fallback:resultado.fallback_used,latency_ms:resultado.latency_ms};
  return resultado;
}
app.get('/ias', limiteRequisicoes(30), (req,res)=>res.json({versao:VERSAO_JARVES,gemini:'ativa (cerebro principal: pesquisa, foto, voz, complexo)',groqAtiva:groqAtiva(),groqModelo:GROQ_MODELO,groqLimiteFree:'10 pedidos/min, 100/dia, 8 mil tokens/min, 200 mil/dia (conferido 2026-12-28)',adapters:{ordem:['gemini','groq'],fallback:'gemini->groq em timeout, HTTP 429 ou 5xx no chat e na tarefa em segundo plano',ultimaResposta:_ultimaIa},regra:'Gemini principal; timeout/429/5xx cai pra Groq se ligada; chaves so no Render'}));

// ===== v217 estudo ocioso em segundo plano (ordem do Senhor Chefe) =====
// Sem uso ha 10 min e sem chat/tarefa devida: pesquisa em fontes gratis
// (Google News RSS + Wikipedia, sem chave), resume no Gemini Lite e guarda
// na memoria continua com fontes. Teto 6/dia (reserva antes, falha conta),
// intervalo 30 min. Se ele voltar no meio, pausa e descarta o resumo.
// Render Free dorme sem trafego: roda com o servidor acordado, nao 24h.
let _ultimaAtividadeMs=Date.now(); let _ultimoUsoGravadoMs=0; let _estudandoAgora=false;
function marcarAtividade(){ _ultimaAtividadeMs=Date.now();
  if(_ultimaAtividadeMs-_ultimoUsoGravadoMs>60000){ _ultimoUsoGravadoMs=_ultimaAtividadeMs; try{ marcarUsoJarves(); }catch(e){} } }
function tarefasDevidas(){ const agora=Date.now();
  return getMemory().pending.filter(x=>!x.done&&x.status!=='parada'&&(!x.quando||Date.parse(x.quando)<=agora)&&(!x.proximaTentativa||Date.parse(x.proximaTentativa)<=agora)).length; }
async function buscarWikipedia(q){
  const url='https://pt.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch='+encodeURIComponent(q);
  const r=await fetch(url,{headers:{'User-Agent':'Jarves/1.0 (assistente pessoal)'},signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw new Error('wikipedia '+r.status);
  const j=await r.json(); const achados=((j.query||{}).search||[]);
  const itens=[];
  for(const a of achados.slice(0,2)){
    const titulo=String(a.title||''); if(!titulo)continue;
    let trecho=String(a.snippet||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
    try{ const e=await fetch('https://pt.wikipedia.org/api/rest_v1/page/summary/'+encodeURIComponent(titulo.replace(/ /g,'_')),{headers:{'User-Agent':'Jarves/1.0 (assistente pessoal)'},signal:AbortSignal.timeout(10000)});
      if(e.ok){ const ej=await e.json(); if(ej.extract)trecho=String(ej.extract).slice(0,700); } }catch(_){}
    itens.push({titulo:'Wikipedia: '+titulo,url:'https://pt.wikipedia.org/wiki/'+encodeURIComponent(titulo.replace(/ /g,'_')),trecho});
  }
  return itens;
}
async function estudarOcioso({forcado=false}={}){
  if(_estudandoAgora)return {ok:false,motivo:'ja-estudando'};
  const tema=escolherTema(getMemory().estudoOcioso);
  const reserva=reservarEstudoOcioso({ultimoUsoMs:forcado?0:_ultimaAtividadeMs,chatsAtivos:forcado?0:_chatsAtivos,tarefasDevidas:tarefasDevidas(),tema:tema.tema});
  if(!reserva.ok)return reserva;
  _estudandoAgora=true; const atividadeNaReserva=_ultimaAtividadeMs; let _autotesteTentado=null; // v221
  try{
    const fontes=[]; const trechos=[];
    try{ for(const it of await buscarNoticias(tema.busca)){ fontes.push({titulo:it.titulo,url:it.url}); trechos.push('- '+it.titulo+(it.data?' ('+it.data+')':'')); } }catch(e){ addLog('estudo noticias falhou: '+e.message); }
    try{ for(const it of await buscarWikipedia(tema.busca)){ fontes.push({titulo:it.titulo,url:it.url}); trechos.push('- '+it.titulo+': '+it.trecho); } }catch(e){ addLog('estudo wikipedia falhou: '+e.message); }
    if(!fontes.length||!trechos.length)throw new Error('sem fontes gratis agora');
    if(!forcado&&(_chatsAtivos>0||_ultimaAtividadeMs!==atividadeNaReserva))throw new Error('pausado: Senhor Chefe voltou');
    // v221 autoteste: resume -> prova (3 perguntas das fontes, so com o
    // resumo) + trava deterministica. Reprovou: refaz 1x corrigindo as
    // falhas e prova de novo. So aprovado vira aprendizado na memoria.
    const trechosTexto=trechos.slice(0,8).join('\n');
    let resumo=null, autoteste=null, falhasAnteriores=[];
    for(let tentativa=1;tentativa<=2;tentativa++){
      const correcao=falhasAnteriores.length?'\n\nA tentativa anterior REPROVOU no autoteste por: '+falhasAnteriores.join('; ')+'. Refaz corrigindo isso: tira o que nao esta nas fontes, sem numero nem promessa inventada.':'';
      const r=await textoComFallback('Estudo ocioso da Jarves sobre "'+tema.tema+'" pro Senhor Chefe (afiliado achadinhos pra casa, sem estoque, so gratis). Usa SO as fontes abaixo, sem inventar numero nem promessa. Entrega em pt-BR curto: 3 aprendizados uteis e 1 aplicacao pratica pra ele. Fontes:\n'+trechosTexto+correcao,{modeloPreferido:GEMINI_MODELO_RESERVA,maxTokens:420});
      resumo=r.texto;
      if(!forcado&&(_chatsAtivos>0||_ultimaAtividadeMs!==atividadeNaReserva))throw new Error('pausado: Senhor Chefe voltou');
      const prova=await textoComFallback('Autoteste rigoroso do estudo da Jarves. Fontes:\n'+trechosTexto+'\n\nResumo que ela quer guardar como aprendido:\n'+resumo+'\n\nFaz 3 perguntas cujas respostas estao nas fontes e confere se o resumo responde cada uma certo, sem afirmar nada que nao esteja nas fontes (numero, prazo, promessa). Responde EXATAMENTE neste formato, sem texto antes:\nRESULTADO: APROVADO ou REPROVADO\nACERTOS: n/3\nFALHAS: nenhuma, ou lista curta do que esta errado/sem fonte.\nAPROVADO so com 3/3 e nenhuma afirmacao sem fonte.',{modeloPreferido:GEMINI_MODELO_RESERVA,maxTokens:220});
      const avaliacao=avaliarAutotesteEstudo(prova.texto,resumo,trechosTexto);
      autoteste={aprovado:avaliacao.aprovado,acertos:avaliacao.acertos,tentativas:tentativa,quando:new Date().toISOString(),falhas:avaliacao.falhas};
      _autotesteTentado=autoteste;
      addLog('estudo autoteste tentativa '+tentativa+': '+(avaliacao.aprovado?'APROVADO':'REPROVADO')+' '+avaliacao.acertos+'/3'+(avaliacao.falhas.length?' falhas='+avaliacao.falhas.join('; '):''));
      if(avaliacao.aprovado)break;
      falhasAnteriores=avaliacao.falhas;
      if(!forcado&&(_chatsAtivos>0||_ultimaAtividadeMs!==atividadeNaReserva))throw new Error('pausado: Senhor Chefe voltou');
    }
    if(!autoteste||!autoteste.aprovado)throw new Error('autoteste reprovou 2x ('+(autoteste?autoteste.acertos+'/3':'sem prova')+'): nao guardei como aprendido');
    const fim=concluirEstudoOcioso({tema:tema.tema,resumo:resumo,fontes:fontes.slice(0,5),autoteste:autoteste});
    addLog('estudo ocioso feito e aprovado no autoteste: '+tema.tema+' fontes='+fontes.length);
    return {ok:true,tema:tema.tema,resumo:resumo,fontes:fontes.slice(0,5),autoteste:autoteste,estado:fim.estado};
  }catch(e){ falharEstudoOcioso(e.message,_autotesteTentado); addLog('estudo ocioso falhou: '+e.message); return {ok:false,motivo:String(e.message||e),autoteste:_autotesteTentado,estado:estudoOciosoStatus()}; }
  finally{ _estudandoAgora=false; }
}
app.get('/estudo', limiteRequisicoes(30), (req,res)=>res.json({versao:VERSAO_JARVES,estudo:estudoOciosoStatus()}));
// v218: marca o aviso de estudo novo como visto (idempotente; ateEm =
// carimbo do estudo que a pagina mostrou, estudo mais novo fica pendente).
app.post('/estudo/visto', limiteRequisicoes(30), (req,res)=>{ const r=marcarEstudoVisto((req.body||{}).ateEm); res.json({ok:true,versao:VERSAO_JARVES,estudo:r.estado}); });


// ===== v223: VIGILANCIA "fica de olho em X" =====
// Monitoramento igual ao Muse: confere de 6 em 6h pesquisando com fontes
// (caminho v222), silencio se nao mudou, resultado nao visto (v220) se
// mudou. Criacao NAO confere na hora (nao gasta cota sem necessidade):
// agenda a primeira pra ~6h e "confere vigilancia agora" forca. Honesto:
// Render gratis dorme sem trafego, entao confere quando o servidor esta
// acordado — nao e 24h. Teto de 4 conferencias/vigilancia/dia.
const _vigilanciasConferindo=new Set(); // trava anti-duplicado simultaneo
function _fmtQuandoVig(iso){ if(!iso)return 'ainda nao'; try{ return new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(iso)); }catch(e){ return iso; } }
async function conferirUmaVigilancia(vig){
  if(_vigilanciasConferindo.has(vig.id))return {ok:false,motivo:'ja-conferindo',vigilancia:vig};
  if((vig.conferenciasDia||0)>=VIGILANCIA_MAX_DIA)return {ok:false,motivo:'teto-do-dia',vigilancia:vig};
  _vigilanciasConferindo.add(vig.id);
  try{
    const pergunta='Novidades atuais sobre: '+vig.assunto+'. Resume o estado atual em ate 3 frases curtas em pt-BR, com numero/preco/data quando tiver, so fato confirmado nas fontes. Se nao achar nada confirmado, diz que nao achou.';
    const pesq=await comLimite(gerarComPesquisa(pergunta,{termo:vig.assunto}),envInt('JARVES_VIGILANCIA_TIMEOUT_MS',60000,10000,120000)); // v224 termo curto
    if(!pesq.fontes||!pesq.fontes.length||!String(pesq.texto||'').trim()){
      const f=falharConferenciaVigilancia(vig.id,'pesquisa sem fontes confirmadas');
      addLog('vigilancia sem fontes: '+vig.assunto);
      return {ok:false,motivo:'sem-fontes',vigilancia:f.vigilancia||vig};
    }
    const r=concluirConferenciaVigilancia(vig.id,{resumo:pesq.texto,fontes:pesq.fontes});
    addLog('vigilancia conferida: '+vig.assunto+' mudou='+(r.mudou?'sim':(r.primeira?'primeira':'nao')));
    return r;
  }catch(e){
    const f=falharConferenciaVigilancia(vig.id,safeErrorMessage(e));
    addLog('vigilancia falhou: '+vig.assunto+': '+safeErrorMessage(e));
    return {ok:false,motivo:'falha',vigilancia:f.vigilancia||vig};
  }finally{ _vigilanciasConferindo.delete(vig.id); }
}
async function conferirVigilanciasDevidas(){
  try{
    if(_chatsAtivos>0||_trabalhando)return; // chat/tarefa tem prioridade
    const devidas=vigilanciasDevidas();
    if(!devidas.length)return;
    await conferirUmaVigilancia(devidas[0]); // uma por tick: protege a cota gratis
  }catch(e){ addLog('erro vigilancia tick: '+safeErrorMessage(e)); }
}
function _normVig(t){ return String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim(); }
async function comandoVigilanciaServidor(text){
  const tn=_normVig(text).replace(/^(jarves|jarvis)[, ]+/,'');
  const original=String(text||'').trim().replace(/^(jarves|jarvis)[, ]+/i,'');
  // listar
  if(/^(minhas vigilancias|vigilancias|o que (tu|voce|vc) (ta|esta) vigiando|o que (tu|voce|vc) vigia)\??$/.test(tn)){
    const lista=listarVigilancias();
    if(!lista.length)return {reply:'👁️ Nao to vigiando nada ainda, Senhor Chefe. Fala “fica de olho no preço do fone bluetooth” que eu comeco: confiro de 6 em 6h e so te aviso se mudar.'};
    return {reply:'👁️ To vigiando '+lista.length+' assunto(s), Senhor Chefe (confiro de 6 em 6h quando o servidor ta acordado e so aviso se mudar):\n'
      +lista.map((v,i)=>(i+1)+') '+v.assunto+'\n   ultima conferencia: '+_fmtQuandoVig(v.ultimaConferenciaEm)+' · proxima: '+_fmtQuandoVig(v.proximaConferenciaEm)
        +'\n   ultimo resumo: '+(v.ultimoResumo?v.ultimoResumo.slice(0,180):'(ainda nao conferi — fala “confere vigilancia agora” que eu confiro na hora)')
        +(v.ultimoErro?'\n   ⚠️ ultima tentativa falhou ('+v.ultimoErro+'); mantive o resumo anterior e tento na proxima.':'')).join('\n')
      +'\nPra parar: “para de vigiar 1” (numero) ou “para de vigiar <assunto>”.',vigilancias:lista};
  }
  // parar
  let m=original.match(/^(?:para|parar|cancela|cancelar|remove|remover|apaga|apagar)(?:\s+de)?\s+(?:vigiar|vigilancia|vigilância)\s+(.+)$/i);
  if(m){
    const r=removerVigilancia(m[1].trim());
    if(!r.ok)return {reply:'👁️ Nao achei essa vigilancia, Senhor Chefe. Fala “minhas vigilancias” que eu listo com numero, e ai “para de vigiar 1”.'};
    return {reply:'👁️ Parei de vigiar: '+r.removida.assunto+', Senhor Chefe. Nao confiro mais e nao volta sozinha. Restam '+r.vigilancias.length+' vigilancia(s) ativa(s).',vigilancias:r.vigilancias};
  }
  // conferir agora (assunto opcional)
  m=original.match(/^confere\s+(?:a\s+|as\s+|minha\s+|minhas\s+)?vigil[aâ]ncias?(?:\s+agora)?(?:\s+(?:de|do|da|em|no|na)\s+(.+))?$/i)
    ||original.match(/^confere\s+agora\s+(?:a\s+|as\s+|minha\s+|minhas\s+)?vigil[aâ]ncias?(?:\s+(?:de|do|da|em|no|na)\s+(.+))?$/i);
  if(m){
    const lista=listarVigilancias();
    if(!lista.length)return {reply:'👁️ Nao to vigiando nada ainda, Senhor Chefe. Fala “fica de olho em ...” primeiro que eu comeco a vigiar.'};
    let alvos=lista;
    if(m[1]){ const k=_normVig(m[1]); alvos=lista.filter(v=>_normVig(v.assunto)===k||_normVig(v.assunto).includes(k)||k.includes(_normVig(v.assunto)));
      if(!alvos.length)return {reply:'👁️ Nao to vigiando “'+m[1].trim()+'”, Senhor Chefe. Fala “minhas vigilancias” que eu mostro o que to vigiando.'}; }
    const linhas=[];
    for(const vig of alvos){
      const r=await conferirUmaVigilancia(vig);
      if(r.motivo==='teto-do-dia')linhas.push('👁️ '+vig.assunto+': ja conferi '+VIGILANCIA_MAX_DIA+'x hoje, Senhor Chefe (teto pra nao queimar a cota gratis). Amanha confiro de novo; o ultimo resumo ta guardado.');
      else if(r.motivo==='ja-conferindo')linhas.push('👁️ '+vig.assunto+': ja to conferindo agora, Senhor Chefe — nao duplico pra nao gastar cota a toa.');
      else if(!r.ok)linhas.push('👁️ Conferi '+vig.assunto+', Senhor Chefe, mas nao consegui confirmar com fontes agora. Nao inventei mudanca, mantive o ultimo resumo guardado e tento de novo na proxima conferencia ('+_fmtQuandoVig(r.vigilancia&&r.vigilancia.proximaConferenciaEm)+').');
      else if(r.primeira)linhas.push('👁️ Primeira conferencia de '+vig.assunto+', Senhor Chefe — guardei a foto inicial e daqui pra frente so te aviso se mudar:\n'+r.vigilancia.ultimoResumo.slice(0,600)+'\nFontes: '+r.vigilancia.fontes.map(f=>f.url).join(' · '));
      else if(r.mudou)linhas.push('👁️ Conferi '+vig.assunto+', Senhor Chefe: MUDOU. O aviso com o resumo novo e as fontes vai logo abaixo, uma vez so.');
      else linhas.push('👁️ Conferi '+vig.assunto+', Senhor Chefe: sem novidade. Nao criei aviso novo (silencio = sem mudanca). Proxima conferencia: '+_fmtQuandoVig(r.vigilancia.proximaConferenciaEm)+'.');
    }
    return {reply:linhas.join('\n\n'),vigilancias:listarVigilancias()};
  }
  // criar
  m=original.match(/^(?:fica de olho|monitora|vigia)(?:\s+(?:em|no|na|nos|nas))?\s+(.+)$/i);
  if(m){
    const assunto=m[1].trim().replace(/[?.!]+$/,'');
    const r=criarVigilancia(assunto);
    if(!r.ok&&r.motivo==='duplicada')return {reply:'👁️ Ja to vigiando isso, Senhor Chefe: '+r.vigilancia.assunto+'. Nao dupliquei. Confiro de 6 em 6h e so aviso se mudar; “confere vigilancia agora” forca na hora.',vigilancias:r.vigilancias};
    if(!r.ok&&r.motivo==='teto')return {reply:'👁️ Ja to vigiando '+VIGILANCIA_MAX_ATIVAS+' assuntos (teto pra nao queimar a cota gratis), Senhor Chefe. Para uma com “para de vigiar 1” que eu comeco essa. Fala “minhas vigilancias” que eu listo.',vigilancias:r.vigilancias};
    if(!r.ok)return {reply:'👁️ Me diz o que vigiar, Senhor Chefe. Ex.: “fica de olho no preço do fone bluetooth”.'};
    return {reply:'👁️ De olho em: '+r.vigilancia.assunto+', Senhor Chefe. Confiro de 6 em 6h (max '+VIGILANCIA_MAX_DIA+'x/dia) quando o servidor ta acordado — honesto: o Render gratis dorme sem trafego, entao nao e 24h cravado. So te aviso se mudar; sem mudanca, silencio. Primeira conferencia agendada pra '+_fmtQuandoVig(r.vigilancia.proximaConferenciaEm)+'; se quiser agora, fala “confere vigilancia agora”. “minhas vigilancias” lista e “para de vigiar '+(r.vigilancias.length)+'” para esta.',vigilancias:r.vigilancias};
  }
  if(/^(fica de olho|monitora|vigia)\??$/.test(tn))return {reply:'👁️ Me diz o que vigiar, Senhor Chefe. Ex.: “fica de olho no preço do fone bluetooth”.'};
  return null;
}

// ===== v236: pergunta pendente (comando no servidor, padrao vigilancia v223) =====
function erroProvedorRetentavel(e){
  if(providerStatus(e)===429)return true;
  const m=String((e&&e.message)||e||'').toLowerCase();
  return /429|quota|resource_exhausted|exceeded your current quota|abort|timeout|timed out|passou de \d+s/.test(m);
}
function rotuloErroProvedor(e){
  const m=String((e&&e.message)||e||'').toLowerCase();
  if(providerStatus(e)===429||/429|quota|resource_exhausted/.test(m))return 'cota grátis do provedor estourou (429)';
  if(/abort|timeout|timed out|passou de \d+s/.test(m))return 'o provedor demorou demais (timeout)';
  return 'falha do provedor';
}
function comandoPerguntasPendentesServidor(text){
  const tn=_normVig(text).replace(/^(jarves|jarvis)[, ]+/,'');
  if(/^(minhas? )?perguntas? pendentes?\??$/.test(tn)){
    const lista=listarPerguntasPendentes();
    if(!lista.length)return {reply:'📥 Nenhuma pergunta pendente, Senhor Chefe. Se a cota grátis estourar numa pergunta tua, eu guardo ela sozinha aqui e tento de novo depois, sem tu mandar outra vez.',perguntasPendentes:lista};
    return {reply:'📥 Tuas perguntas pendentes, Senhor Chefe ('+lista.length+'/'+PERGUNTA_PENDENTE_MAX+', tento sozinha com espera crescente, até '+PERGUNTA_PENDENTE_MAX_TENTATIVAS+' tentativas cada; a resposta chega aqui uma vez só):\n'
      +lista.map((p,i)=>(i+1)+') '+p.pergunta.slice(0,200)+'\n   tentativas: '+p.tentativas+'/'+PERGUNTA_PENDENTE_MAX_TENTATIVAS+' · próxima tentativa: '+_fmtQuandoVig(p.proximaTentativaEm)+(p.ultimoErro?'\n   ⚠️ última falha: '+p.ultimoErro:'')).join('\n')
      +'\nPra cancelar: “cancela pergunta pendente 1” (número) ou “cancela pergunta pendente todas”.',perguntasPendentes:lista};
  }
  const m=tn.match(/^(?:cancela|cancelar|apaga|apagar|remove|remover)\s+perguntas?\s+pendentes?(?:\s+(.+))?$/);
  if(m){
    const alvo=(m[1]||'').trim().replace(/[?.!]+$/,'');
    if(!alvo)return {reply:'📥 Me diz qual, Senhor Chefe: “cancela pergunta pendente 1” (número da lista) ou “cancela pergunta pendente todas”. Fala “minhas perguntas pendentes” que eu listo.',perguntasPendentes:listarPerguntasPendentes()};
    const r=cancelarPerguntaPendente(alvo);
    if(!r.ok)return {reply:'📥 Não achei essa pergunta pendente, Senhor Chefe. Fala “minhas perguntas pendentes” que eu listo com número, e aí “cancela pergunta pendente 1”.',perguntasPendentes:r.perguntas};
    return {reply:'📥 Cancelei '+r.canceladas.length+' pergunta(s) pendente(s), Senhor Chefe: '+r.canceladas.map(p=>'“'+p.pergunta.slice(0,120)+'”').join(' · ')+'. Não tento mais e não volta sozinha. Restam '+r.perguntas.length+' pendente(s).',perguntasPendentes:r.perguntas};
  }
  return null;
}
app.get('/perguntas-pendentes', limiteRequisicoes(30), tokenOpcional, (req,res)=>res.json({versao:VERSAO_JARVES,perguntasPendentes:listarPerguntasPendentes(),max:PERGUNTA_PENDENTE_MAX,maxTentativas:PERGUNTA_PENDENTE_MAX_TENTATIVAS}));

app.get('/vigilancias', limiteRequisicoes(30), tokenOpcional, (req,res)=>res.json({versao:VERSAO_JARVES,vigilancias:listarVigilancias(),maxAtivas:VIGILANCIA_MAX_ATIVAS,maxDia:VIGILANCIA_MAX_DIA,intervaloHoras:6}));

let _chatsAtivos=0; // v215: chat tem prioridade sobre tarefa de fundo
app.post('/chat', limiteRequisicoes(30), async (req,res)=>{
  const inicio=Date.now(); _chatsAtivos++; marcarAtividade(); res.on('finish',()=>{_chatsAtivos=Math.max(0,_chatsAtivos-1)});
  let _textoChat='',_imagemChat=false,_historicoChat='',_scopeChat={},_semFontesChat=false; // v236: pra guardar a pergunta se o provedor falhar
  try{
    const body = req.body||{};
    const scope=memoryScope(body,req.headers);
    const text = sanitizePromptText(body.text || body.message || body.mensagem || '',4000);
    const {imageBase64, mimeType} = body;
    _textoChat=text; _imagemChat=!!imageBase64; _scopeChat=scope; _historicoChat=historicoConversa(body,scope); // v236
    if(!text && !imageBase64) return res.status(400).json({error:'manda um texto, Senhor Chefe'});
    if(imageBase64){
      if(!/^image\/(jpeg|png|webp|gif)$/.test(String(mimeType||'image/jpeg'))) return res.status(400).json({error:'esse tipo de imagem eu nao aceito, Senhor Chefe (manda jpg ou png)'});
      if(String(imageBase64).length>3000000) return res.status(413).json({error:'foto grande demais, Senhor Chefe (passou de ~2MB). Manda uma menor que eu olho.'});
    }
    const dono = !imageBase64 && respostaDono(text);
    if(dono){ addLog(`chat dono: ${text}`); return res.json({reply:dono,ia:'local',provider:'local',fallback_used:false,latency_ms:Date.now()-inicio}); }
    const _tEstudo=text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    if(!imageBase64&&/o que (voce|vc|tu) estudou|teu estudo|seu estudo|estudo ocioso|esta estudando|ta estudando/.test(_tEstudo)){
      const e=estudoOciosoStatus();
      if(e.avisoPendente)marcarEstudoVisto(e.avisoPendente.quando); // v218: perguntou e viu, nao avisa de novo
      const reply=e.ultimoResumo?('Estudei sozinha, Senhor Chefe: '+e.ultimoTema+' ('+e.feitosHoje+'/'+e.maxDia+' hoje).\n'+e.ultimoResumo+(e.ultimoAutoteste&&e.ultimoAutoteste.aprovado?'\n✅ Autoteste: aprovado '+e.ultimoAutoteste.acertos+'/3 em '+e.ultimoAutoteste.tentativas+' tentativa(s) — so guardei depois de passar.':'')+(e.fontes.length?'\nFontes: '+e.fontes.map(f=>f.url).join(' · '):'')):('Estudo ocioso ligado, Senhor Chefe: estudo sozinha quando tu fica 10 min sem me usar, no maximo '+e.maxDia+'/dia. Ainda nao fiz o primeiro estudo ('+e.feitosHoje+'/'+e.maxDia+' hoje). Fala "estuda agora" que eu faco um na hora.');
      return res.json({reply,ia:'local',provider:'local',fallback_used:false,latency_ms:Date.now()-inicio,estudo:e});
    }
    if(!imageBase64&&/^(jarves[, ]*)?estuda agora\b|estuda sozinha agora|faz um estudo agora/.test(_tEstudo)){
      const r=await estudarOcioso({forcado:true});
      if(r.ok)marcarEstudoVisto(r.estado.ultimoEstudoConcluidoEm); // v218: viu o estudo na resposta, sem aviso repetido depois
      const reply=r.ok?('Estudei agora, Senhor Chefe: '+r.tema+'.\n'+r.resumo+(r.autoteste?'\n✅ Autoteste: aprovado '+r.autoteste.acertos+'/3 em '+r.autoteste.tentativas+' tentativa(s).':'')+'\nFontes: '+r.fontes.map(f=>f.url).join(' · ')+'\nGuardei na memoria. Hoje: '+r.estado.feitosHoje+'/'+r.estado.maxDia+'.'):('Nao estudei agora, Senhor Chefe: '+(r.motivo==='limite-do-dia'?'ja bati o teto de hoje ('+r.estado.feitosHoje+'/'+r.estado.maxDia+') pra nao queimar cota gratis':r.motivo==='intervalo'?'espera o intervalo de 30 min entre estudos (proximo: '+(r.proximoEm||'')+')':r.motivo)+'.');
      return res.json({reply,ia:'local',provider:'local',fallback_used:false,latency_ms:Date.now()-inicio,estudo:r.estado});
    }

    if(!imageBase64){ // v236: listar/cancelar pergunta pendente, sem gastar Gemini
      const _perg=comandoPerguntasPendentesServidor(text);
      if(_perg){ const _fechPerg=fecharRespostaChat(_perg.reply,text,scope,'perguntas-pendentes');
        return res.json({reply:_fechPerg.replyFinal,ia:'local',provider:'local',fallback_used:false,latency_ms:Date.now()-inicio,perguntasPendentes:_perg.perguntasPendentes,..._fechPerg.extras}); }
    }
    if(!imageBase64){
      const _vig=await comandoVigilanciaServidor(text); // v223
      if(_vig){ const _fechVig=fecharRespostaChat(_vig.reply,text,scope,'vigilancia');
        return res.json({reply:_fechVig.replyFinal,ia:'local',provider:'local',fallback_used:false,latency_ms:Date.now()-inicio,...(_vig.vigilancias?{vigilancias:_vig.vigilancias}:{}),..._fechVig.extras}); }
    }
    const memoriaExplicita=!imageBase64&&extractExplicitMemory(text);
    if(memoriaExplicita){
      let reply;
      if(memoriaExplicita.action==='forget'){ const r=forgetFact(memoriaExplicita.target,scope); reply='Esquecido, Senhor Chefe. Apaguei '+((r.continuo&&r.continuo.removed)||r.removed||0)+' lembranca(s) sobre isso e nao trago de volta de copia antiga.'; }
      else if(memoriaExplicita.action==='correct'){ const r=correctContinuousMemory(memoriaExplicita,scope); reply=r.ok?'Corrigido e guardado, Senhor Chefe: '+r.correcao.depois:'Nao consegui corrigir, Senhor Chefe. Fala: corrige X para Y.'; }
      else if(memoriaExplicita.action==='semantic'){ const r=rememberSemantic({valor:memoriaExplicita.texto,fonte:'chat'},scope); reply=r.ok?'Guardado na memoria, Senhor Chefe: '+r.semantica.texto:'Nao consegui guardar isso, Senhor Chefe.'; }
      else if(memoriaExplicita.action==='preference'){ const r=rememberPreference({chave:memoriaExplicita.chave,valor:memoriaExplicita.valor,fonte:'chat'},scope); reply=r.ok?'Preferencia guardada, Senhor Chefe: '+r.preferencia.valor:'Nao consegui guardar a preferencia, Senhor Chefe.'; }
      else { const r=recallContinuousMemory(text,scope,8); reply=r.items.length?'Lembro disso, Senhor Chefe:\n'+r.items.map(x=>'- ['+x.tipo+'] '+x.texto).join('\n'):'Ainda nao tenho lembranca guardada disso, Senhor Chefe. Fala “lembra que ...” que eu guardo.'; }
      return res.json({reply,ia:'local',provider:'local',fallback_used:false,latency_ms:Date.now()-inicio,memoria:memoriaExplicita.action});
    }
    if(!imageBase64){ // v230: deterministico responde local na hora, sem gastar Gemini nem repetir frase
      const _rapida=respostaRapida(text,{historico:historicoConversa(body,scope)});
      if(_rapida){ const _fechR=fecharRespostaChat(_rapida.reply,text,scope,'local-rapida');
        return res.json({reply:_fechR.replyFinal,ia:'local',provider:'local',fallback_used:false,latency_ms:Date.now()-inicio,rapida:_rapida.tipo,..._fechR.extras}); }
    }
    if(!imageBase64 && (body.pesquisar===true || querPesquisa(text))){
      try{
        const pesq = await comLimite(gerarComPesquisa(text,{contexto:historicoConversa(body,scope),termo:termoBuscaFato(text)||undefined}),envInt('GEMINI_RESEARCH_TIMEOUT_MS',20000,5000,90000)); // v231 termo oficial
        const _fechPesq=fecharRespostaChat(comFontes(garantirFatoDireto(text,limparRepeticao(pesq.texto)),pesq.fontes),text,scope,'gemini-pesquisa'); // v231 fato direto // v222: episodio + avisos uma vez, igual a normal
        return res.json({reply:_fechPesq.replyFinal, fontes:pesq.fontes, pesquisa:true, ...(pesq.fontes&&pesq.fontes.length?{}:{semFontes:true}), ia:'gemini', provider:'gemini', fallback_used:false, latency_ms:Date.now()-inicio, ..._fechPesq.extras});
      }catch(e){ addLog('pesquisa caiu pro normal: '+safeErrorMessage(e)); body._semFontes=true; _semFontesChat=true; } // v236: aviso sem-fontes vai junto se a pergunta ficar pendente
    }
    let textoIa, meta;
    if(imageBase64){
      const parts = [{text: `Memória:\n${summary(scope,text)}\n\nConversa recente (continua daqui, sem repetir):\n${historicoConversa(body,scope)||'(começo da conversa)'}\n\nSenhor Chefe: ${text||'[imagem]'}`},{inlineData:{data:imageBase64, mimeType:mimeType||'image/jpeg'}}];
      const ctrl=new AbortController(); const timer=setTimeout(()=>ctrl.abort(),envInt('GEMINI_TIMEOUT_MS',25000,1000,60000));
      try{
        let r; try{ r = await ai.models.generateContent({ model:GEMINI_MODELO_RESERVA, contents:[{role:'user',parts}], config:{systemInstruction:TREINO_JARVES,temperature:0.35,maxOutputTokens:900,abortSignal:ctrl.signal} }); }catch(e){ r = await ai.models.generateContent({ model:GEMINI_MODELO, contents:[{role:'user',parts}], config:{systemInstruction:TREINO_JARVES,temperature:0.35,maxOutputTokens:900} }); }
        textoIa=r.text;
      }finally{ clearTimeout(timer); }
      meta={provider:'gemini',fallback_used:false,latency_ms:Date.now()-inicio};
    }else{
      const _tipoPedido=classificarPedido(text); // v231
      const complexo=_tipoPedido==='estrategia'||_tipoPedido==='complexo'||text.length>280;
      const r = await textoComFallback(`Memória:\n${summary(scope,text)}\n\nConversa recente (continua daqui, sem repetir resposta anterior):\n${historicoConversa(body,scope)||'(começo da conversa)'}\n\nSenhor Chefe: ${text}${instrucaoResposta(text)}`,{modeloPreferido:complexo?GEMINI_MODELO:GEMINI_MODELO_RESERVA,maxTokens:complexo?1300:350});
      textoIa=r.texto; meta=r;
      if(respostaFraca(text,textoIa)){ // v231: estrategia fraca refaz 1x, nao entrega generico
        try{ const r2=await textoComFallback(instrucaoRefazer(text,textoIa),{modeloPreferido:GEMINI_MODELO,maxTokens:1300});
          if(r2.texto&&!respostaFraca(text,r2.texto)){ textoIa=r2.texto; meta=r2; addLog('chat v231 refiz resposta fraca: '+text.slice(0,60)); }
          else if(r2.texto&&String(r2.texto).length>String(textoIa).length){ textoIa=r2.texto; meta=r2; }
        }catch(e){ addLog('chat v231 refazer falhou, fica a primeira: '+safeErrorMessage(e)); }
      }
    }
    const reply = (body._semFontes?'⚠️ Não consegui pesquisar com fontes agora, Senhor Chefe (cota grátis da busca). Resposta sem fontes:\n\n':'') + limparRepeticao(textoIa);
    const _fech=fecharRespostaChat(reply,text,scope,meta.provider); // v222: episodio v215 + aviso estudo v218 + resultado v220, uma vez cada
    res.json({reply:_fech.replyFinal,ia:meta.provider,provider:meta.provider,fallback_used:meta.fallback_used,latency_ms:Date.now()-inicio,..._fech.extras});
  }catch(e){ addLog('chat erro: '+safeErrorMessage(e));
    let _msgErro=mensagemErroAmigavel(e); let _pendente=null; // v235: nunca vaza JSON cru do provedor
    // v236: cota 429/timeout sem fallback que respondesse nao perde a
    // pergunta — guarda na fila e tenta sozinha depois. Foto nao entra
    // (imagem nao fica guardada); so diz que guardou se guardou de verdade.
    if(_textoChat&&!_imagemChat&&erroProvedorRetentavel(e)){
      try{
        const _g=guardarPerguntaPendente({pergunta:_textoChat,historico:_historicoChat,sessionId:_scopeChat.sessionId,semFontes:_semFontesChat,erro:rotuloErroProvedor(e)});
        if(_g.ok||_g.motivo==='duplicada'){
          _pendente=_g.pergunta;
          const _num=_g.perguntas.findIndex(p=>p.id===_pendente.id)+1;
          _msgErro=_msgErro.replace(/\s*Tenta a pergunta de novo daqui a pouco\./,'').replace(/\s*Manda de novo que eu tento outra vez\./,'')
            +'\n\n📥 '+( _g.motivo==='duplicada'?'Essa pergunta já tá guardada':'Guardei tua pergunta')+' na fila de perguntas pendentes (nº '+_num+', tentativa '+_pendente.tentativas+' de '+PERGUNTA_PENDENTE_MAX_TENTATIVAS+'), Senhor Chefe — tento sozinha de novo depois, sem tu precisar mandar outra vez. Quando eu conseguir responder, te entrego aqui uma vez só. Fala “minhas perguntas pendentes” pra ver ou “cancela pergunta pendente '+_num+'” pra cancelar.';
          addLog('pergunta pendente guardada ('+_g.motivo+'): '+_textoChat.slice(0,80));
        }else if(_g.motivo==='teto'){
          _msgErro+='\n\n📥 Não guardei essa pergunta, Senhor Chefe: já tem '+PERGUNTA_PENDENTE_MAX+' perguntas pendentes esperando (teto pra não queimar a cota grátis). Fala “minhas perguntas pendentes” pra ver e cancela alguma se quiser abrir espaço.';
        }
      }catch(_e2){ addLog('pergunta pendente nao guardou: '+safeErrorMessage(_e2)); }
    }
    res.status(500).json({error:_msgErro,provider:null,fallback_used:false,latency_ms:Date.now()-inicio,...(_pendente?{perguntaPendente:{id:_pendente.id,tentativas:_pendente.tentativas,maxTentativas:PERGUNTA_PENDENTE_MAX_TENTATIVAS,proximaTentativaEm:_pendente.proximaTentativaEm}}:{})}); }
});
// ===== v141: fila que trabalha de verdade, sem travar =====
// Antes: 1 tarefa por minuto e, se o Gemini pendurasse, a trava ficava
// ligada pra sempre e nenhuma tarefa andava. Agora: comeca na hora que a
// tarefa entra, faz ate 5 seguidas, limite de 90s por tarefa (timeout vira
// erro com nova tentativa, como ja era) e o estado da fila fica visivel.
let _trabalhando=false; let _filaAtual=null; let _filaDesde=null;
function filaStatus(){ const abertas=getMemory().pending.filter(p=>!p.done);
  const agendadas=abertas.filter(p=>p.quando&&Date.parse(p.quando)>Date.now())
    .sort((a,b)=>Date.parse(a.quando)-Date.parse(b.quando));
  return {trabalhando:_trabalhando,atual:_filaAtual,desde:_filaDesde,pendentes:abertas.length,
    agendadas:agendadas.length,proximaAgendada:agendadas.length?agendadas[0].quando:null}; }
function comLimite(promessa,ms){ return Promise.race([promessa,
  new Promise((_,rej)=>setTimeout(()=>rej(new Error('passou de '+Math.round(ms/1000)+'s sem responder')),ms))]); }
async function fazerUmaTarefa(item,id){
  const _mem=getMemory(); const _eu=(id?_mem.pending.find(x=>!x.done&&x.id===id):null)||_mem.pending.find(x=>!x.done&&x.item===item)||_mem.pending.find(x=>x.item===item); // v186: contexto do grupo da copia aberta; v194: pelo id
  let _contexto='';
  if(_eu&&_eu.grupo&&_eu.etapa>1){
    const antes=_mem.pending.filter(x=>x.grupo===_eu.grupo&&x.etapa<_eu.etapa&&x.done&&x.result).sort((a,b)=>a.etapa-b.etapa);
    if(antes.length)_contexto='\n\nResultados das etapas anteriores deste trabalho (usa como base, nao repete):'+antes.map(x=>'\n['+x.item+']\n'+String(x.result).slice(0,1200)).join('');
  }
  let _semFontesTarefa=false; // v222: tarefa de fato pesquisa; se a busca falhar, resultado avisa que foi sem fontes
  if(querPesquisa(item)){ try{ const pesq=await comLimite(gerarComPesquisa(item,{contexto:_contexto}),envInt('GEMINI_RESEARCH_TIMEOUT_MS',35000,5000,90000));
    const _cp=completeTask(item,comFontes(pesq.texto,pesq.fontes),id); addLog(_cp&&_cp.cancelada?'tarefa pesquisa cancelada enquanto rodava, resultado descartado: '+item:'tarefa pesquisa feita: '+item); return; } /* v194 */
    catch(e){ _semFontesTarefa=true; addLog('tarefa pesquisa sem fontes: '+e.message); } }
  const r=await textoComFallback('Trabalhando em segundo plano pro Senhor Chefe. Faz esta tarefa e entrega o resultado pronto, curto e direto em pt-BR: '+item+_contexto);
  const _cf=completeTask(item,(_semFontesTarefa?'⚠️ Não consegui pesquisar com fontes agora, Senhor Chefe (cota grátis da busca). Resultado sem fontes:\n\n':'')+r.texto,id); addLog(_cf&&_cf.cancelada?'tarefa cancelada enquanto rodava, resultado descartado: '+item:'tarefa feita ('+r.provider+(r.fallback_used?', fallback':'')+'): '+item); /* v194 */
}
async function trabalharTarefas(){ if(_trabalhando)return; if(_chatsAtivos>0){ setTimeout(()=>trabalharTarefas().catch(()=>{}),1500); return; } _trabalhando=true;
 try{ for(let rodada=0;rodada<5;rodada++){
   const agora=Date.now();
   const _todas=getMemory().pending;
   const open=_todas.filter(x=>!x.done&&x.status!=='parada'&&(!x.proximaTentativa||Date.parse(x.proximaTentativa)<=agora)&&(!x.quando||Date.parse(x.quando)<=agora)&&(!x.grupo||x.etapa<=1||_todas.some(y=>y.grupo===x.grupo&&y.etapa===x.etapa-1&&y.done&&y.result)));
   if(!open.length)break;
   const item=open[0].item; const _tid=open[0].id||''; _filaAtual=item; _filaDesde=new Date().toISOString();
   try{ iniciarTarefa(item,_tid); await fazerUmaTarefa(item,_tid); }
   catch(e){ try{ failTask(item,e.message,_tid); }catch(_){} addLog('erro tarefa: '+e.message); } /* v194: id da copia */
   _filaAtual=null; _filaDesde=null;
 } }
 finally{ _trabalhando=false; _filaAtual=null; _filaDesde=null; } }

// ===== v236: retentativa sozinha da pergunta pendente =====
// Uma por tick, so com servidor acordado (Render gratis dorme sem trafego,
// honesto: nao e 24h), chat e tarefa tem prioridade, espacamento e teto
// moram na memory.js. Resposta/aviso de falha entram em results (v220).
let _tentandoPergunta=false;
async function tentarPerguntasPendentes(){
  if(_tentandoPergunta||_chatsAtivos>0||_trabalhando)return;
  const devidas=perguntasPendentesDevidas();
  if(!devidas.length)return;
  const p=devidas[0]; _tentandoPergunta=true;
  try{
    const _tipoPedido=classificarPedido(p.pergunta);
    const complexo=_tipoPedido==='estrategia'||_tipoPedido==='complexo'||p.pergunta.length>280;
    const r=await textoComFallback('Memória:\n'+summary({sessionId:p.sessionId},p.pergunta)+'\n\nConversa recente (continua daqui, sem repetir resposta anterior):\n'+(p.historico||'(começo da conversa)')+'\n\nSenhor Chefe: '+p.pergunta+instrucaoResposta(p.pergunta),{modeloPreferido:complexo?GEMINI_MODELO:GEMINI_MODELO_RESERVA,maxTokens:complexo?1300:350});
    const texto=(p.semFontes?'⚠️ Não consegui pesquisar com fontes agora, Senhor Chefe (cota grátis da busca). Resposta sem fontes:\n\n':'')+limparRepeticao(r.texto);
    const c=concluirPerguntaPendente(p.id,texto);
    addLog(c.ok?'pergunta pendente respondida ('+r.provider+(r.fallback_used?', fallback':'')+'): '+p.pergunta.slice(0,80):'pergunta pendente cancelada enquanto tentava, resposta descartada: '+p.pergunta.slice(0,80));
  }catch(e){
    const f=falharPerguntaPendente(p.id,rotuloErroProvedor(e));
    addLog('pergunta pendente falhou'+(f&&f.esgotou?' e esgotou as '+PERGUNTA_PENDENTE_MAX_TENTATIVAS+' tentativas, aviso honesto entregue':'')+': '+p.pergunta.slice(0,80)+' ('+safeErrorMessage(e)+')');
  }finally{ _tentandoPergunta=false; }
}
function dispararRotinas(){ try{ const agora=new Date(); const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(agora); const g=t=>partes.find(x=>x.type===t).value; const hoje=g('year')+'-'+g('month')+'-'+g('day'); const horaAtual=g('hour')+':'+g('minute'); const diaSemana=new Date(hoje+'T12:00:00Z').getUTCDay(); const diaMes=parseInt(g('day'),10); const ultimoDiaMes=new Date(Date.UTC(parseInt(g('year'),10),parseInt(g('month'),10),0)).getUTCDate(); const disparadas=checkRoutines(hoje,horaAtual,diaSemana,diaMes,ultimoDiaMes); disparadas.forEach(r=>addLog('rotina disparada '+r.hora+': '+r.item)); if(disparadas.length)setTimeout(trabalharTarefas,1000); }catch(e){ addLog('erro rotina: '+e.message); } }
app.use((req,res,next)=>{ if(req.path.startsWith('/google/')||req.path.startsWith('/memory')||req.path.startsWith('/task')||req.path.startsWith('/routine')||['/chat','/voz','/health','/ias','/estudo','/diagnostico','/contas','/results','/routines','/tasks','/vigilancias','/perguntas-pendentes'].includes(req.path))return res.status(404).json({ok:false,error:'rota nao encontrada'}); next(); });
app.use((err,req,res,next)=>{ const status=err&&err.type==='entity.too.large'?413:(err instanceof SyntaxError?400:500); res.status(status).json({ok:false,error:status===400?'JSON invalido':status===413?'pedido grande demais':'erro interno',code:status===400?'INVALID_JSON':status===413?'PAYLOAD_TOO_LARGE':'INTERNAL_ERROR'}); });
setInterval(trabalharTarefas,60000); setTimeout(trabalharTarefas,15000);
const _tickPerguntaMs=envInt('JARVES_PERGUNTA_TICK_MS',60000,250,3600000); setInterval(()=>{ tentarPerguntasPendentes().catch(()=>{}); },_tickPerguntaMs); setTimeout(()=>{ tentarPerguntasPendentes().catch(()=>{}); },Math.min(_tickPerguntaMs,20000)); // v236: pergunta pendente tenta sozinha quando vence
setInterval(dispararRotinas,60000); setTimeout(dispararRotinas,20000);
setInterval(()=>{ estudarOcioso().catch(()=>{}); },60000); // v217: checa ocioso a cada min; limites dentro
const _tickVigilanciaMs=envInt('JARVES_VIGILANCIA_TICK_MS',60000,250,3600000); setInterval(()=>{ conferirVigilanciasDevidas().catch(()=>{}); },_tickVigilanciaMs); setTimeout(()=>{ conferirVigilanciasDevidas().catch(()=>{}); },Math.min(_tickVigilanciaMs,25000)); // v223: vigilancia devida confere quando servidor acordado
startScheduler();
sincronizarBancoRemoto().catch(()=>{}).finally(()=>app.listen(process.env.PORT||3000, ()=>console.log('Rodando na porta', process.env.PORT||3000)));
