import fs from 'fs';
import { OWNER_ID, redactSecrets, sanitizePromptText, sanitizeSessionId } from './backend.js';
import { addEpisode, continuousCounts, continuousItemKeys, contextFromMemory, correctMemory, ensureContinuousMemory, forgetContinuous, mergeContinuousMemory, recallMemory, sanitizeContinuousSnapshot, upsertPreference, upsertSemantic } from './memoria-continua.js';
import { configEstudo, normalizarEstadoEstudo, podeEstudar, statusEstudo } from './estudo-ocioso.js';
const FILE = process.env.JARVES_MEMORY_FILE || new URL('./memory.json', import.meta.url).pathname;
// v98: gravacao atomica (tmp + rename) pra nunca corromper a
// memoria se o servidor cair no meio; backup .bak validado antes de trocar;
// leitura cai pro backup se o principal estiver quebrado. Escrita sincrona =
// fila natural (uma gravacao por vez, sem sobrescrever a outra).
function _lerValido(caminho){ try{ const d=JSON.parse(fs.readFileSync(caminho,'utf8')); return (d&&typeof d==='object'&&Array.isArray(d.facts))?d:null; }catch(e){ return null; } }
const CACHE_TTL_MS=Math.min(60000,Math.max(0,Number(process.env.JARVES_MEMORY_CACHE_TTL_MS)||2000));
let _cache=null,_cacheAte=0;
function maiorAtResultado(d){ let maior=''; for(const r of (d.results||[])){ const at=String((r&&r.at)||''); if(at>maior)maior=at; } return maior; } // v220
function load(){
  if(_cache&&Date.now()<_cacheAte)return structuredClone(_cache);
  let d = fs.existsSync(FILE) ? _lerValido(FILE) : null;
  if(!d && fs.existsSync(FILE+'.bak')) d = _lerValido(FILE+'.bak');
  if(!d){ d={facts:[],pending:[],logs:[],versaoMemoria:0,resultadosVistosEm:''}; save(d); return structuredClone(d); }
  if(!Array.isArray(d.pending))d.pending=[]; if(!Array.isArray(d.logs))d.logs=[];
  if(d.resultadosVistosEm===undefined){ d.resultadosVistosEm=maiorAtResultado(d); save(d); } // v220: base da migracao
  _cache=structuredClone(d); _cacheAte=Date.now()+CACHE_TTL_MS;
  return structuredClone(d);
}
function save(d){
  d.versaoMemoria=(d.versaoMemoria||0)+1;
  const tmp=FILE+'.tmp';
  fs.writeFileSync(tmp, JSON.stringify(d,null,2));
  if(_lerValido(tmp)){ // so troca se o novo arquivo estiver integro
    if(fs.existsSync(FILE)&&_lerValido(FILE)) fs.copyFileSync(FILE, FILE+'.bak');
    fs.renameSync(tmp, FILE);
  } else { try{fs.unlinkSync(tmp);}catch(e){} }
  _cache=structuredClone(d); _cacheAte=Date.now()+CACHE_TTL_MS;
  agendarEnvioRemoto(d);
}
export function getMemory(){ return load(); }
// v188: lapide do esquecimento — fato esquecido nao volta de copia antiga
// (outro aparelho, banco permanente, servidor que estava fora do ar).
function chaveFato(x){ return String(x||'').toLowerCase().trim().replace(/\s+/g,' '); }
function registrarEsquecido(d,alvo,at){ if(!Array.isArray(d.esquecidos))d.esquecidos=[];
  const k=chaveFato(alvo).slice(0,500);
  const ex=k?d.esquecidos.find(e=>e&&e.chave===k):null;
  if(k&&!ex)d.esquecidos.push({chave:k,at:at||new Date().toISOString()});
  else if(ex){ const novo=Date.parse(at||''), velho=Date.parse(ex.at||'');
    if(Number.isFinite(novo)&&(!Number.isFinite(velho)||novo>velho))ex.at=at; } // v211: carimbo mais novo vence
  if(d.esquecidos.length>200)d.esquecidos=d.esquecidos.slice(-200); }
// v211: reaprender vence lapide antiga. Antes, fato esquecido e guardado de
// novo sumia na sincronizacao seguinte: a lapide antiga (copia de outro
// aparelho, ou a local que o "guarda ..." sem "que" nao limpava) chegava na
// sync e apagava o fato reaprendido do servidor e do aparelho. Agora guardar
// de novo registra reaprendido com carimbo; lapide sem carimbo ou anterior
// ao reaprendizado nao apaga; esquecer de novo (carimbo mais novo) apaga.
function registrarReaprendido(d,alvo,at){ if(!Array.isArray(d.reaprendidos))d.reaprendidos=[];
  const k=chaveFato(alvo).slice(0,500); if(!k)return;
  const quando=at||new Date().toISOString();
  const ex=d.reaprendidos.find(e=>e&&e.chave===k);
  if(!ex)d.reaprendidos.push({chave:k,at:quando});
  else if(Date.parse(quando)>Date.parse(ex.at||''))ex.at=quando;
  if(d.reaprendidos.length>200)d.reaprendidos=d.reaprendidos.slice(-200); }
function casaReaprendido(e,k){ return !!(e&&e.chave&&(k===e.chave||e.chave.includes(k)||k.includes(e.chave))); }
function reaprendidoVence(d,chave,at){ const k=chaveFato(chave); const ms=Date.parse(at||'');
  return (d.reaprendidos||[]).some(e=>casaReaprendido(e,k)&&!(Number.isFinite(ms)&&ms>Date.parse(e.at||''))); }
function limparReaprendido(d,alvo){ const k=chaveFato(alvo);
  if(Array.isArray(d.reaprendidos))d.reaprendidos=d.reaprendidos.filter(e=>!casaReaprendido(e,k)); }
function fatoEsquecido(d,fact){ const k=chaveFato(fact);
  return (d.esquecidos||[]).some(e=>e&&e.chave&&(k===e.chave||k.includes(e.chave))); }
// v189: lapide de rotina apagada e tarefa cancelada — copia antiga de outro
// aparelho (sync) e o merge do banco nao ressuscitam o que ele mandou apagar.
// Pedido novo explicito limpa a lapide; instancia mais nova que a lapide
// (rotina que disparou de novo no dia seguinte) nao e barrada.
function registrarLapide(d,campo,chave,extra,at){ if(!Array.isArray(d[campo]))d[campo]=[];
  const k=String(chave||'').slice(0,600); if(!k)return;
  const g=(extra&&extra.grupo)||'';
  const tid=idTarefaOk(extra&&extra.id); // v195: lapide de tarefa guarda o id da copia cancelada
  const _exLap=d[campo].find(e=>e&&e.chave===k&&(e.grupo||'')===g&&(e.id||'')===tid);
  if(!_exLap)
    d[campo].push({chave:k,...(g?{grupo:g}:{}),...(tid?{id:tid}:{}),at:at||new Date().toISOString()});
  else if(at&&(!_exLap.at||at>_exLap.at))_exLap.at=at; // v214: apagar de novo atualiza o carimbo (antes a lapide velha deixava copia recriada entre os dois apagamentos entrar)
  if(d[campo].length>200)d[campo]=d[campo].slice(-200); }
function lapideRotina(d,chave,at){ return (d.rotinasApagadas||[]).some(e=>e&&e.chave===chave&&(!at||!e.at||e.at>=at)); }
// v215: carimbo de vida da tarefa = mais novo entre criacao (at) e refaz
// (refeitaEm). Tarefa cancelada num aparelho e refeita depois (retryTask
// mantem o id e marca refeitaEm) sumia quando o outro aparelho sincronizava
// a lapide antiga do cancelamento: o sync removia pelo id sem olhar
// refeitaEm, esta checagem comparava so o at antigo e o merge do banco
// filtrava pelo at. Lapide anterior ao carimbo de vida nao apaga nem barra
// a refeita e sai da lista; cancelar de novo com carimbo mais novo continua
// cancelando e copia velha de antes da lapide continua barrada.
function tarefaVivaEm(x){ return [x&&x.at,x&&x.refeitaEm].map(carimboOk).filter(Boolean).sort().pop()||''; }
function lapideTarefaCasa(e,k,grupo,tid){ if(!e||!e.chave)return false;
  if(e.id)return tid?e.id===tid:(e.chave===k&&(e.grupo||'')===(grupo||''));
  return e.chave===k&&(e.grupo||'')===(grupo||''); }
function limparLapidesTarefaVencidas(d){ if(!Array.isArray(d.tarefasCanceladas))return;
  d.tarefasCanceladas=d.tarefasCanceladas.filter(e=>{ if(!e||!e.at)return true;
    return !(d.pending||[]).some(x=>!x.done&&tarefaVivaEm(x)>e.at&&lapideTarefaCasa(e,chaveFato(x.item),x.grupo||'',idTarefaOk(x.id))); }); }
function lapideTarefa(d,item,grupo,at,id){ const k=chaveFato(item); const tid=idTarefaOk(id);
  // v195: lapide com id barra SO aquela copia — antes era so texto+grupo e
  // cancelar uma copia do mesmo trabalho matava a copia igual na sync/merge.
  // Lapide antiga sem id mantem o comportamento texto+grupo (compatibilidade).
  // v203: a copia que a pagina guarda de tarefa unica nao tem id (o servidor
  // cria com id), entao cancelar pelo id nao removia a copia do aparelho e
  // ela ressuscitava na sync seguinte. Copia sem id, mesmo texto+grupo e
  // criada antes do cancelamento (checagem de at acima) e a propria
  // cancelada; copia igual COM id diferente continua viva, e pedido novo
  // depois do cancelamento (at maior) entra.
  return (d.tarefasCanceladas||[]).some(e=>{ if(!e||!e.chave)return false;
    if(at&&e.at&&e.at<at)return false; // v215: at aqui e o carimbo de vida (criacao ou refaz, o mais novo)
    return lapideTarefaCasa(e,k,grupo,tid); }); }
function limparLapideTarefa(d,item){ const k=chaveFato(item);
  // v195: pedir de novo limpa so lapide antiga (sem id); a com id continua
  // barrando a copia cancelada, sem barrar o pedido novo (id novo).
  if(Array.isArray(d.tarefasCanceladas))d.tarefasCanceladas=d.tarefasCanceladas.filter(e=>!(e&&e.chave===k&&!e.id)); }
export function addFact(fact,scope={}){ const d=load(); const limpo=sanitizePromptText(fact,500).trim(); const k=chaveFato(limpo); const sessionId=sanitizeSessionId(scope.sessionId); const _reaprendendo=!!(limpo&&Array.isArray(d.esquecidos)&&d.esquecidos.some(e=>e&&e.chave&&(k===e.chave||k.includes(e.chave)))); if(Array.isArray(d.esquecidos))d.esquecidos=d.esquecidos.filter(e=>!(e&&e.chave&&(k===e.chave||k.includes(e.chave)))); if(_reaprendendo)registrarReaprendido(d,limpo); /* v211 */ if(limpo&&!d.facts.some(f=>String(f.fact).toLowerCase().trim().replace(/\s+/g,' ')===k&&(f.sessionId||'principal')===sessionId)) d.facts.push({fact:limpo,ownerId:OWNER_ID,sessionId,at:new Date().toISOString()}); if(limpo)upsertSemantic(d,{valor:limpo,fonte:'fact'},scope); save(d); return d; }
export function forgetFact(fact,scope={}){ const d=load(); const k=chaveFato(fact); const antes=d.facts.length;
  const removidos=d.facts.filter(f=>chaveFato(f.fact).includes(k));
  limparReaprendido(d,fact); removidos.forEach(f=>limparReaprendido(d,f.fact)); // v211: esquecer de novo vale
  const continuo=forgetContinuous(d,fact,scope);
  if(k.length>=3)registrarEsquecido(d,k); // v188: alvo curto demais nao vira lapide generica
  removidos.forEach(f=>registrarEsquecido(d,f.fact));
  save(d); return {removed:antes-d.facts.length,continuo,facts:d.facts,esquecidos:(d.esquecidos||[]).map(e=>e.chave)}; }
// v168: "em etapas: A; B; C" dentro de tarefa agendada/rotina vira etapas
// encadeadas de verdade (grupo/etapa/total), nao um prompt unico.
function etapasDoTexto(item){ const m=String(item||'').trim().match(/^(?:trabalha|trabalho|faz)?\s*(?:em|por)\s+etapas?\s*:?\s*(.+)$/i); if(!m)return null;
  const lista=m[1].split(';').map(x=>x.trim().slice(0,400)).filter(x=>x.length>=3).slice(0,5);
  return lista.length>=2?lista:null; }
let _seqGrupo=0;
// v185: id de grupo unico de verdade. So Date.now() colidia quando duas
// rotinas em etapas disparavam no mesmo milissegundo: os dois trabalhos
// viravam um grupo so, etapa de um rodava com a base do outro e cancelar
// ou falhar um mexia nos dois. Contador + aleatorio separa cada trabalho.
function novoGrupo(){ return 'etapas-'+Date.now().toString(36)+'-'+(++_seqGrupo).toString(36)+Math.random().toString(36).slice(2,7); }
// v194: cada tarefa tem id proprio. Antes a fila achava a tarefa so pelo
// texto: o mesmo trabalho pedido 2x (v186) fazia concluir/falhar/cancelar/
// refazer mexer na copia errada (ex.: fechar a etapa parada do outro grupo),
// e tarefa cancelada enquanto rodava ainda entregava resultado no fim.
// Com id, cada copia e uma tarefa; id que sumiu = cancelada, nao entrega.
let _seqTarefa=0;
function novoIdTarefa(){ return 't-'+Date.now().toString(36)+'-'+(++_seqTarefa).toString(36)+Math.random().toString(36).slice(2,7); }
function idTarefaOk(v){ const s=String(v||''); return /^[a-z0-9-]{6,60}$/i.test(s)?s:''; }
function acharTarefa(d,item,id){ const i=idTarefaOk(id);
  if(i)return d.pending.find(x=>!x.done&&x.id===i)||null;
  return d.pending.find(x=>!x.done&&x.item===item)||null; }
// v197: resultado igual de copia diferente NAO e duplicado. Antes a sync e
// o merge do banco comparavam so texto+comeco do resultado: a 2a copia do
// mesmo trabalho (rotina de hoje com a de ontem ainda aberta) sumia na
// restauracao, o resultado de uma copia fechava a outra aberta e o
// resultado igual da 2a era descartado. Com id dos dois lados, so e a
// mesma copia se o id for o mesmo; lado antigo sem id casa pelo texto.
function mesmoResultado(x,item,result,id,grupo){
  return chaveFato(x.item)===chaveFato(item)
    &&String(x.result||'').slice(0,120)===String(result||'').slice(0,120)
    &&(!x.id||!id||x.id===id)
    &&(!(x.grupo||'')||!(grupo||'')||x.grupo===grupo); }
function empurrarEtapas(d,lista,quandoOk,rotulo){
  const total=lista.length; const grupo=novoGrupo(); let criadas=0;
  // v186: dedupe era so pelo texto da etapa — pedir o mesmo trabalho de
  // novo (ou duas rotinas iguais) fazia a segunda copia nascer incompleta:
  // etapa igual a de outro grupo aberto era barrada e o grupo novo ficava
  // sem aquela etapa pra sempre. Grupo e unico (v185), entao cada pedido
  // entra completo; a fila roda uma copia por vez, na ordem.
  lista.forEach((texto,i)=>{ const item='Etapa '+(i+1)+'/'+total+(rotulo?' ('+rotulo+')':'')+': '+texto;
      d.pending.push({id:novoIdTarefa(),item,at:new Date().toISOString(),done:false,status:quandoOk?'agendada':'pendente',tentativas:0,grupo,etapa:i+1,total,...(quandoOk?{quando:quandoOk}:{})}); criadas++; });
  return criadas; }
export function addPending(item,quando){ const d=load(); const it=String(item).slice(0,2000); limparLapideTarefa(d,it); /* v189: pedir de novo vale */ const k=it.toLowerCase().trim().replace(/\s+/g,' ');
  // v144: tarefa agendada pra hora marcada (uma vez). So aceita horario
  // futuro de ate 30 dias; fora disso vira tarefa normal, sem travar.
  const q=Date.parse(quando||'');
  const quandoOk=(Number.isFinite(q)&&q>Date.now()&&q<Date.now()+30*24*3600*1000)?new Date(q).toISOString():'';
  const _etapas=etapasDoTexto(it);
  if(_etapas){ empurrarEtapas(d,_etapas,quandoOk,''); save(d); return d; }
  // v111: mesma tarefa aberta nao entra duas vezes (retry/toque repetido)
  if(!d.pending.some(x=>!x.done&&String(x.item).toLowerCase().trim().replace(/\s+/g,' ')===k&&(x.quando||'')===quandoOk))
    d.pending.push({id:novoIdTarefa(),item:it,at:new Date().toISOString(),done:false,status:quandoOk?'agendada':'pendente',tentativas:0,...(quandoOk?{quando:quandoOk}:{})});
  save(d); return d; }
// v111: erro nao vira loop infinito queimando cota — espera crescente e
// depois de 3 tentativas para e avisa no resultado, sem apagar a tarefa.
export function failTask(item,erro,id){ const d=load(); const p=acharTarefa(d,item,id); /* v194: cancelada enquanto rodava nao gera aviso */
  if(p){ p.tentativas=(p.tentativas||0)+1; p.ultimoErro=String(erro||'').slice(0,200);
    if(p.tentativas>=3){ p.done=true; p.status='erro'; p.doneAt=new Date().toISOString();
      if(!d.results)d.results=[];
      // v178: etapa que falha para o grupo inteiro sem perder nada: as
      // seguintes ficam 'parada' (visiveis em minhas tarefas, sem rodar
      // sem a base) e refaz numa delas religa a que falhou junto.
      const seguintes=p.grupo?d.pending.filter(x=>x.grupo===p.grupo&&!x.done&&x.etapa>p.etapa):[];
      seguintes.forEach(x=>{x.status='parada';});
      const aviso=seguintes.length
        ?'⚠️ Parei o trabalho em etapas na etapa '+p.etapa+'/'+p.total+', Senhor Chefe: tentei 3 vezes e não consegui ('+p.ultimoErro+'). As '+seguintes.length+' etapa(s) seguinte(s) ficaram paradas sem rodar sem base — nada se perdeu. Fala “minhas tarefas” e “refaz tarefa N” numa etapa parada que eu retomo da etapa que falhou.'
        :'⚠️ Tentei 3 vezes e não consegui terminar agora, Senhor Chefe ('+p.ultimoErro+'). Fala “trabalha nisso: '+item+'” de novo mais tarde que eu retomo.';
      d.results.push({item,result:aviso,at:new Date().toISOString(),erro:true,...(p.id?{id:p.id}:{}),...(p.grupo?{grupo:p.grupo,etapa:p.etapa,total:p.total}:{})}); /* v193: grupo no aviso; v194: id */
    } else { p.status='aguardando'; p.proximaTentativa=new Date(Date.now()+p.tentativas*5*60000).toISOString(); } }
  save(d); return d; }
// v111: aparelho guarda copia da fila+resultados e restaura o servidor se o
// Render reiniciar (disco gratis apaga). Junta sem duplicar; resultado
// pronto no aparelho fecha a pendente igual no servidor.
export function syncTasks(pendentes,resultados,canceladas){ const d=load(); if(!d.results)d.results=[];
  for(const bruto of (canceladas||[]).slice(-200)){ const item=String((bruto||{}).item||bruto||'').trim().slice(0,500); if(!item)continue;
    const grupo=String((bruto||{}).grupo||'').slice(0,40), at=String((bruto||{}).at||''), cid=idTarefaOk((bruto||{}).id);
    registrarLapide(d,'tarefasCanceladas',chaveFato(item),{grupo,id:cid},at||undefined);
    // v195: com id sai so a copia cancelada; sem id (lapide antiga) texto+grupo
    // v215: refeita depois do cancelamento (refeitaEm mais novo que a lapide)
    // nao sai — lapide antiga de outro aparelho nao desfaz o refaz.
    d.pending=d.pending.filter(x=>x.done||!(lapideTarefaCasa({chave:chaveFato(item),grupo,id:cid},chaveFato(x.item),x.grupo||'',idTarefaOk(x.id))&&(!at||tarefaVivaEm(x)<=at))); } // v189: cancelamento offline chega e tira da fila
  limparLapidesTarefaVencidas(d); // v215: lapide vencida pelo refaz sai e nao volta pra pagina
  const k=x=>String(x||'').toLowerCase().trim().replace(/\s+/g,' ');
  let added=0;
  for(const bruto of (resultados||[]).slice(-30)){ const item=String((bruto||{}).item||'').trim().slice(0,500); const result=String((bruto||{}).result||'').slice(0,4000); if(!item||!result)continue;
    const _rid=idTarefaOk((bruto||{}).id), _rgrupo=(bruto||{}).grupo?String(bruto.grupo).slice(0,40):'';
    if(!d.results.some(x=>mesmoResultado(x,item,result,_rid,_rgrupo))){ d.results.push({item,result,at:String(bruto.at||new Date().toISOString()),...(_rid?{id:_rid}:{}),...(_rgrupo?{grupo:_rgrupo}:{}),...((bruto||{}).erro?{erro:true}:{})}); added++; } /* v193: grupo/erro do resultado sobrevivem; v194: id; v197: resultado igual de outra copia fica */
    // v197: resultado com id so fecha a copia dele (ou copia antiga sem id);
    // antes caia no texto e fechava a copia igual aberta de outro trabalho.
    const p=(_rid?d.pending.find(x=>!x.done&&x.id===_rid):null)||d.pending.find(x=>!x.done&&(!_rid||!x.id)&&k(x.item)===k(item)&&(!_rgrupo||x.grupo===_rgrupo));
    // v204: resultado de ANTES do refaz nao fecha a tarefa refeita. A pagina
    // sincroniza a cada 45s mandando os resultados guardados no aparelho,
    // inclusive o aviso de erro antigo: ele fechava a tarefa que o Senhor
    // Chefe mandou refazer (como 'concluida' com o texto do erro) e o
    // resultado novo de verdade era descartado como cancelada. O aviso
    // antigo fica no historico; so resultado depois do refaz fecha.
    const _resAt=Date.parse((bruto||{}).at||''); const _refAt=p?Date.parse(p.refeitaEm||''):NaN;
    if(p&&!(Number.isFinite(_refAt)&&!(Number.isFinite(_resAt)&&_resAt>_refAt))){if(_rid&&!p.id)p.id=_rid; p.done=true;p.status='concluida';p.result=result;p.doneAt=new Date().toISOString();} } // v186: fecha a copia do grupo certo; v194: pelo id quando tem
  for(const bruto of (pendentes||[]).slice(-30)){ const item=String((bruto||{}).item||bruto||'').trim().slice(0,500); if(!item)continue;
    // v200: resultado velho do mesmo texto nao apaga pedido novo. Antes
    // qualquer pendente sem grupo com resultado guardado era descartada na
    // sync: ele pedia o mesmo trabalho de novo, o Render reiniciava e a
    // tarefa nova sumia na restauracao sem rodar. Agora so barra a copia
    // velha da tarefa ja concluida (mesmo id) ou, sem id dos dois lados,
    // pendente que nao e mais nova que o resultado; copia nova (id
    // diferente) e pedido novo no aparelho (at depois do resultado) entram.
    const _pid0=idTarefaOk((bruto||{}).id); const _pat=Date.parse((bruto||{}).at||'');
    if(!(bruto||{}).grupo&&d.results.some(x=>{ if(k(x.item)!==k(item)||x.erro)return false; const _xid=idTarefaOk(x.id); if(_xid&&_pid0)return _xid===_pid0; const _xat=Date.parse(x.at||''); return !(Number.isFinite(_pat)&&Number.isFinite(_xat)&&_pat>_xat); }))continue; // v186: etapa de grupo novo entra mesmo com resultado igual antigo
    const q=Date.parse((bruto||{}).quando||'');
    const quandoOk=(Number.isFinite(q)&&q>Date.now()&&q<Date.now()+30*24*3600*1000)?new Date(q).toISOString():'';
    /* v205: etapa concluida (ou em erro apos 3 tentativas) nao ressuscita
       da copia aberta antiga do aparelho. A tarefa unica ja tinha essa
       trava (v200), mas a de grupo passava direto: o aparelho sincroniza
       a cada 45s, a etapa concluida voltava aberta com id novo, rodava de
       novo queimando cota e duplicava o resultado (visto ao vivo: mesma
       etapa do mesmo grupo concluindo 4x). Grupo novo com mesmo texto
       entra (v186); copia refeita (refeitaEm depois do fechamento) entra;
       copia criada depois do resultado entra. */
    const _ref205=Date.parse((bruto||{}).refeitaEm||'');
    if(_pid0&&d.pending.some(x=>x.done&&x.id===_pid0&&!(Number.isFinite(_ref205)&&Number.isFinite(Date.parse(x.doneAt||''))&&_ref205>Date.parse(x.doneAt||''))))continue;
    if((bruto||{}).grupo&&d.results.some(x=>{ if(x.grupo!==String(bruto.grupo).slice(0,40)||k(x.item)!==k(item))return false; const _xat=Date.parse(x.at||''); if(Number.isFinite(_ref205)&&Number.isFinite(_xat)&&_ref205>_xat)return false; return !(Number.isFinite(_pat)&&Number.isFinite(_xat)&&_pat>_xat); }))continue;
    if(lapideTarefa(d,item,String((bruto||{}).grupo||'').slice(0,40),tarefaVivaEm(bruto||{}),idTarefaOk((bruto||{}).id)))continue; // v189: copia antiga nao ressuscita cancelada; v195: pelo id; v215: refeita depois da lapide entra
    /* v193: etapa parada/esperando nao volta como pendente comum e as
       tentativas nao zeram na restauracao (Render reinicia, aparelho
       restaura): antes a espera sumia, o erro tentava de novo na hora
       queimando cota e o contador de 3 tentativas recomecava pra sempre. */
    const _st=String((bruto||{}).status||'');
    const _tent=Math.max(0,Math.min(2,parseInt((bruto||{}).tentativas,10)||0));
    const _proxMs=Date.parse((bruto||{}).proximaTentativa||'');
    const _prox=(Number.isFinite(_proxMs)&&_proxMs>Date.now()&&_proxMs<Date.now()+3600000)?new Date(_proxMs).toISOString():'';
    const _status=_st==='parada'?'parada':(_st==='aguardando'&&_prox?'aguardando':(quandoOk?'agendada':'pendente'));
    const _bid=idTarefaOk((bruto||{}).id);
    const _existe=(_bid?d.pending.find(x=>!x.done&&x.id===_bid&&k(x.item)===k(item)):null) /* v194: id igual com texto diferente e copia quebrada, entra como tarefa nova */||d.pending.find(x=>!x.done&&(!_bid||!x.id)&&k(x.item)===k(item)&&(!(bruto||{}).grupo||x.grupo===String(bruto.grupo).slice(0,40))); /* v197: texto igual com id diferente e outra copia aberta, nao funde — antes a 2a copia sumia na restauracao */
    if(!_existe){ const gr=(bruto||{}).grupo?{grupo:String(bruto.grupo).slice(0,40),etapa:parseInt(bruto.etapa,10)||1,total:parseInt(bruto.total,10)||1}:{}; const _idNovo=(_bid&&!d.pending.some(x=>x.id===_bid))?_bid:novoIdTarefa(); d.pending.push({id:_idNovo,item,at:String((bruto||{}).at||new Date().toISOString()),...(carimboOk((bruto||{}).refeitaEm)?{refeitaEm:carimboOk(bruto.refeitaEm)}:{}),done:false,status:_status,tentativas:_tent,...(_status==='aguardando'?{proximaTentativa:_prox}:{}),...((bruto||{}).ultimoErro?{ultimoErro:String(bruto.ultimoErro).slice(0,200)}:{}),...(quandoOk?{quando:quandoOk}:{}),...gr}); added++; } /* v194: id da copia do aparelho sobrevive; id repetido de outra tarefa ganha id novo */
    else { if(_bid&&!_existe.id)_existe.id=_bid; /* v197: copia antiga sem id adota o id da copia do aparelho */
      const _refBruto=carimboOk((bruto||{}).refeitaEm); if(_refBruto&&_refBruto>carimboOk(_existe.refeitaEm))_existe.refeitaEm=_refBruto; /* v215: refaz feito no outro aparelho vale aqui, lapide antiga nao mata depois */
      if(_status==='parada'&&_existe.status!=='fazendo')_existe.status='parada';
      if(_status==='aguardando'&&_existe.status==='pendente'){ _existe.status='aguardando'; _existe.proximaTentativa=_prox; }
      if(_tent>(_existe.tentativas||0))_existe.tentativas=_tent; } }
  /* v193: cadeia de etapas nao trava apos reinicio. A copia do aparelho so
     guarda etapas abertas; a anterior ja concluida (ou que falhou) sumia
     do servidor e a seguinte nunca rodava nem com refaz. Recria a etapa
     anterior a partir do resultado guardado do mesmo grupo: concluida com
     resultado destrava a seguinte; erro recria como erro e para as
     seguintes, pra refaz religar da etapa que falhou. */
  for(let _volta=0;_volta<5;_volta++){ let _mexeu=false;
    for(const x of d.pending.filter(y=>!y.done&&y.grupo&&y.etapa>1)){
      if(d.pending.some(y=>y.grupo===x.grupo&&y.etapa===x.etapa-1))continue;
      const _pref='etapa '+(x.etapa-1)+'/'+x.total;
      const _res=d.results.find(r=>r.grupo===x.grupo&&k(r.item).startsWith(_pref));
      if(!_res)continue;
      if(_res.erro){ d.pending.push({id:novoIdTarefa(),item:_res.item,at:_res.at||new Date().toISOString(),done:true,status:'erro',tentativas:3,grupo:x.grupo,etapa:x.etapa-1,total:x.total,doneAt:_res.at||new Date().toISOString()});
        d.pending.filter(y=>y.grupo===x.grupo&&!y.done&&y.etapa>x.etapa-1).forEach(y=>{y.status='parada';}); }
      else d.pending.push({id:novoIdTarefa(),item:_res.item,at:_res.at||new Date().toISOString(),done:true,status:'concluida',tentativas:0,result:_res.result,grupo:x.grupo,etapa:x.etapa-1,total:x.total,doneAt:_res.at||new Date().toISOString()});
      _mexeu=true; }
    if(!_mexeu)break; }
  /* v205: copia ja ressuscitada antes desta versao (aberta no servidor
     com resultado do mesmo grupo+etapa mais novo que ela) sai da fila na
     sincronizacao, sem rodar de novo. Refeita de verdade (refeitaEm
     depois do resultado) e copia criada depois do resultado ficam. */
  d.pending=d.pending.filter(x=>{ if(x.done||!x.grupo)return true;
    const _xat=Date.parse(x.at||''), _xref=Date.parse(x.refeitaEm||'');
    return !d.results.some(r=>{ if(r.grupo!==x.grupo||k(r.item)!==k(x.item))return false;
      const _rat=Date.parse(r.at||'');
      if(Number.isFinite(_xref)&&Number.isFinite(_rat)&&_xref>_rat)return false;
      return !(Number.isFinite(_xat)&&Number.isFinite(_rat)&&_xat>_rat); }); });
  if(d.results.length>60)d.results=d.results.slice(-60);
  limparLapidesTarefaVencidas(d); // v215: refeita que entrou/adotou refeitaEm vence a lapide antiga
  save(d); return {added,tasks:d.pending.filter(x=>!x.done),results:d.results.slice(-20),resultadosVistosEm:String(d.resultadosVistosEm||''),canceladas:(d.tarefasCanceladas||[]).map(e=>({item:e.chave,grupo:e.grupo||'',...(e.id?{id:e.id}:{}),at:e.at})) /* v195: id na lapide */}; }
export function addLog(log){ const d=load(); d.logs.push({log:redactSecrets(log).slice(0,1000),at:new Date().toISOString()}); if(d.logs.length>200) d.logs=d.logs.slice(-200); save(d); }
export function summary(scope={},query=''){ const d=load(); return contextFromMemory(d,query,scope); }
// v208 memoria continua: wrappers com load/save (local + banco externo).
export function rememberEpisode(input,scope={}){ const d=load(); const episodio=addEpisode(d,input,scope); save(d); return {ok:!!episodio,episodio,memoriaContinua:ensureContinuousMemory(d)}; }
export function rememberSemantic(input,scope={}){ const d=load(); const semantica=upsertSemantic(d,input,scope); if(semantica)addEpisode(d,{tipo:'evento',resumo:'Aprendi: '+semantica.texto,importancia:4,fonte:'semantica'},scope); save(d); return {ok:!!semantica,semantica}; }
export function rememberPreference(input,scope={}){ const d=load(); const preferencia=upsertPreference(d,input,scope); if(preferencia)addEpisode(d,{tipo:'evento',resumo:'Preferencia do Senhor Chefe: '+preferencia.valor,importancia:5,fonte:'preferencia'},scope); save(d); return {ok:!!preferencia,preferencia}; }
export function correctContinuousMemory(input,scope={}){ const d=load(); const correcao=correctMemory(d,input,scope); save(d); return {ok:!!correcao,correcao}; }
export function recallContinuousMemory(query,scope={},limit=12){ return recallMemory(load(),query,scope,limit); }
// v219: memoria continua sobrevive ao reinicio do Render via aparelho.
// A pagina guarda snapshot (jarvesMemoriaContinua) e sincroniza ao abrir:
// episodios/semantica/preferencias/correcoes do aparelho fundem aqui com
// mergeContinuousMemory (lapide vence copia antiga; reaprendido com
// carimbo mais novo vence a lapide), e a resposta fundida volta pro
// aparelho. Sem banco permanente, deploy/reinicio nao apaga mais o que
// ela aprendeu (inclusive estudo ocioso) desde que ele abra a Jarves.
// restaurados = itens novos que o aparelho trouxe pro servidor.
export function syncContinuousMemory(snapshot,esquecidos,scope={}){
  const d=load();
  const limpo=sanitizeContinuousSnapshot(snapshot);
  for(const bruto of (Array.isArray(esquecidos)?esquecidos:[]).slice(0,200)){
    const alvo=String((bruto&&bruto.chave)||bruto||'');
    const k=chaveFato(alvo).slice(0,500);
    const at=String((bruto&&bruto.at)||'');
    if(k.length<3)continue;
    const atOk=carimboOk(at);
    if(reaprendidoVence(d,k,atOk))continue; // v211: lapide antiga nao apaga reaprendido
    registrarEsquecido(d,k,atOk||undefined); // esquecimento offline vale aqui tambem
  }
  const antes=continuousItemKeys(ensureContinuousMemory(d));
  mergeContinuousMemory(d,{memoriaContinua:limpo});
  const depois=continuousItemKeys(ensureContinuousMemory(d));
  const trazidos=continuousItemKeys(limpo);
  let restaurados=0;
  for(const campo of ['episodios','semantica','preferencias','correcoes'])
    for(const chave of trazidos[campo])
      if(!antes[campo].has(chave)&&depois[campo].has(chave))restaurados++;
  save(d);
  const memoriaContinua=ensureContinuousMemory(d);
  return {memoriaContinua,counts:continuousCounts(memoriaContinua),restaurados,
    esquecidos:(d.esquecidos||[]).map(e=>({chave:e.chave,...(e.at?{at:e.at}:{})}))};
}

// v217 estudo ocioso: estado persistente (local + banco externo via save).
// Reserva conta ANTES de pesquisar: falha/pausa tambem gasta a vaga do dia,
// entao o teto diario vale mesmo com reinicio no meio.
export function estudoOciosoStatus(){ return statusEstudo(load().estudoOcioso, configEstudo()); }
export function marcarUsoJarves(){ const d=load(); const e=normalizarEstadoEstudo(d.estudoOcioso); e.ultimoUsoEm=new Date().toISOString(); e.atualizadoEm=e.ultimoUsoEm; d.estudoOcioso=e; save(d); return e; }
export function reservarEstudoOcioso({ultimoUsoMs=0,chatsAtivos=0,tarefasDevidas=0,tema=null}={}){
  const d=load(); const cfg=configEstudo(); const agora=new Date();
  const e=normalizarEstadoEstudo(d.estudoOcioso,agora);
  const decisao=podeEstudar({estado:e,agora,ultimoUsoMs,chatsAtivos,tarefasDevidas,cfg});
  if(!decisao.pode){ d.estudoOcioso=e; save(d); return {ok:false,...decisao,estado:statusEstudo(e,cfg,agora)}; }
  e.estudando=true; e.feitosHoje+=1; e.total+=1; e.ultimoEstudoEm=agora.toISOString();
  e.proximoEm=new Date(agora.getTime()+cfg.intervaloMin*60000).toISOString();
  e.ultimoTema=tema?String(tema).slice(0,120):e.ultimoTema; e.ultimoErro=null; e.atualizadoEm=agora.toISOString();
  d.estudoOcioso=e; save(d);
  return {ok:true,motivo:'reservado',estado:statusEstudo(e,cfg,agora)};
}
export function concluirEstudoOcioso({tema,resumo,fontes,autoteste}={}){
  const d=load(); const agora=new Date(); const e=normalizarEstadoEstudo(d.estudoOcioso,agora);
  e.estudando=false; e.ultimoTema=String(tema||e.ultimoTema||'').slice(0,120);
  e.ultimoResumo=sanitizePromptText(resumo||'',1200).trim()||null;
  e.fontes=(Array.isArray(fontes)?fontes:[]).filter(f=>f&&f.url).slice(0,5)
    .map(f=>({titulo:sanitizePromptText(f.titulo||f.url,160),url:String(f.url).slice(0,500)}));
  e.ultimoErro=null; e.atualizadoEm=agora.toISOString();
  e.ultimoEstudoConcluidoEm=agora.toISOString(); // v218: estudo novo nasce nao visto (aviso pendente ate ele voltar)
  if(autoteste)e.ultimoAutoteste=autoteste; // v221: so chega aqui aprovado no autoteste
  d.estudoOcioso=e;
  if(e.ultimoResumo){
    upsertSemantic(d,{chave:'estudo ocioso '+e.ultimoTema,valor:'Estudei sozinha ('+e.ultimoTema+'): '+e.ultimoResumo,fonte:'estudo-ocioso',confianca:0.75});
    addEpisode(d,{tipo:'evento',resumo:'Estudo ocioso sobre '+e.ultimoTema+': '+e.ultimoResumo.slice(0,500),importancia:3,fonte:'estudo-ocioso',tags:['estudo','ocioso']});
  }
  save(d); return {ok:true,estado:statusEstudo(e,configEstudo(),agora)};
}
// v218: marca o estudo como visto/avisado (idempotente, so anda pra
// frente). ateEm = carimbo do estudo que ele viu; estudo mais novo que
// chegou depois continua pendente. Sem ateEm, marca o ultimo concluido.
// Nao mexe em atualizadoEm de proposito: a decisao tem carimbo proprio
// (estudoVistoDecididoEm) e o merge resolve pelo maior estudoVistoEm.
export function marcarEstudoVisto(ateEm){
  const d=load(); const agora=new Date(); const e=normalizarEstadoEstudo(d.estudoOcioso,agora);
  const concluido=String(e.ultimoEstudoConcluidoEm||'');
  let alvo=String(ateEm||concluido);
  if(concluido&&alvo>concluido)alvo=concluido; // nao marca visto estudo que ainda nao terminou
  if(alvo&&(!e.estudoVistoEm||alvo>String(e.estudoVistoEm))){
    e.estudoVistoEm=alvo; e.estudoVistoDecididoEm=agora.toISOString();
    d.estudoOcioso=e; save(d);
  }
  return {ok:true,estado:statusEstudo(e,configEstudo(),agora)};
}
// v220: resultado de tarefa/rotina com visto NO SERVIDOR (nucleo trabalho
// sozinha com resultado entregue). Antes o "ja avisei" morava so no
// localStorage do aparelho: aparelho novo/cache limpo reanunciava resultado
// velho como "enquanto tu tava fora", o comando "resultados" nao marcava
// nada e o chat nao entregava resultado pronto (so o estudo, v218). Agora
// resultadosVistosEm e carimbo unico: nao visto = at maior que ele;
// marcar so anda pra frente, nunca alem do resultado mais novo existente
// (resultado futuro nao nasce visto), idempotente. Falha (erro:true)
// tambem e resultado nao visto — ele precisa saber que nao deu.
export function resultadosNaoVistos(){
  const d=load(); const vistosEm=String(d.resultadosVistosEm||'');
  const resultados=(d.results||[]).filter(r=>r&&r.item&&String(r.at||'')>vistosEm)
    .sort((a,b)=>String(a.at||'').localeCompare(String(b.at||'')));
  return {resultados,quantidade:resultados.length,vistosEm,
    ateEm:resultados.length?String(resultados[resultados.length-1].at||''):vistosEm};
}
export function marcarResultadosVistos(ateEm){
  const d=load(); const maior=maiorAtResultado(d);
  let alvo=String(ateEm||maior);
  if(!Number.isFinite(Date.parse(alvo)))alvo=''; // carimbo invalido nao marca nada
  if(maior&&alvo>maior)alvo=maior; // nao marca visto resultado que ainda nao existe
  if(alvo&&alvo>String(d.resultadosVistosEm||'')){ d.resultadosVistosEm=alvo; save(d); }
  const nao=resultadosNaoVistos();
  return {ok:true,resultadosVistosEm:String(d.resultadosVistosEm||''),naoVistos:nao.quantidade};
}

// v223: VIGILANCIA ("fica de olho em X") — nucleo tarefas sozinha +
// resultado entregue, copiando o monitoramento do Muse: confere de 6 em
// 6h (max 4 conferencias/vigilancia/dia pra nao queimar cota gratis),
// SILENCIO se nao mudou (so carimbo), e se mudou cria resultado nao visto
// (mecanismo v220) pra avisar UMA vez quando ele voltar. Primeira
// conferencia guarda a "foto" inicial sem aviso. Falha/sem fontes nao
// inventa mudanca nem apaga o ultimo resumo. Removida ganha lapide com
// carimbo: merge do banco permanente nao ressuscita copia antiga; pedir
// de novo depois da lapide recria. Sem banco permanente e sem sync com o
// aparelho nesta fatia: reinicio do Render sem banco perde a vigilancia
// (limite honesto registrado; banco permanente preserva pelo merge).
export const VIGILANCIA_MAX_ATIVAS=5;
export const VIGILANCIA_INTERVALO_MS=6*3600*1000;
export const VIGILANCIA_MAX_DIA=4;
function chaveVigilancia(x){ return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim().slice(0,300); }
function diaSP(agora){ try{ return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(agora); }catch(e){ return agora.toISOString().slice(0,10); } }
function normalizarVigilancia(v,agora){
  if(!v||typeof v!=='object')return null;
  const assunto=String(v.assunto||'').trim().slice(0,300); if(!assunto)return null;
  const dia=diaSP(agora);
  return { id:String(v.id||('vig-'+chaveVigilancia(assunto).replace(/ /g,'-').slice(0,60))),
    assunto, chave:chaveVigilancia(assunto),
    criadaEm:carimboOk(v.criadaEm)||agora.toISOString(),
    atualizadaEm:carimboOk(v.atualizadaEm)||carimboOk(v.criadaEm)||agora.toISOString(),
    ultimaConferenciaEm:carimboOk(v.ultimaConferenciaEm)||null,
    proximaConferenciaEm:carimboOk(v.proximaConferenciaEm)||new Date(agora.getTime()+VIGILANCIA_INTERVALO_MS).toISOString(),
    ultimoResumo:String(v.ultimoResumo||'').slice(0,2000),
    fontes:(Array.isArray(v.fontes)?v.fontes:[]).filter(f=>f&&f.url).slice(0,5).map(f=>({titulo:String(f.titulo||'').slice(0,200),url:String(f.url).slice(0,500)})),
    diaConferencias:String(v.diaConferencias||''),
    conferenciasDia:(String(v.diaConferencias||'')===dia)?Math.max(0,Math.min(99,Number(v.conferenciasDia)||0)):0,
    ultimaFalhaEm:carimboOk(v.ultimaFalhaEm)||null,
    ultimoErro:String(v.ultimoErro||'').slice(0,240) };
}
function vigilanciasDe(d,agora){
  const lista=(Array.isArray(d.vigilancias)?d.vigilancias:[]).map(v=>normalizarVigilancia(v,agora)).filter(Boolean);
  const vistas=new Set(); const unicas=[];
  for(const v of lista){ if(vistas.has(v.chave))continue; vistas.add(v.chave); unicas.push(v); }
  return unicas.slice(0,VIGILANCIA_MAX_ATIVAS);
}
export function listarVigilancias(){ const agora=new Date(); return vigilanciasDe(load(),agora); }
export function criarVigilancia(assunto){
  const d=load(); const agora=new Date();
  const limpo=String(assunto||'').trim().replace(/\s+/g,' ').slice(0,300);
  if(limpo.length<3)return {ok:false,motivo:'assunto-curto',vigilancias:vigilanciasDe(d,agora)};
  const chave=chaveVigilancia(limpo);
  const lista=vigilanciasDe(d,agora);
  const existente=lista.find(v=>v.chave===chave);
  if(existente)return {ok:false,motivo:'duplicada',vigilancia:existente,vigilancias:lista};
  if(lista.length>=VIGILANCIA_MAX_ATIVAS)return {ok:false,motivo:'teto',vigilancias:lista};
  const nova=normalizarVigilancia({id:'vig-'+agora.getTime().toString(36)+Math.random().toString(36).slice(2,7),
    assunto:limpo,criadaEm:agora.toISOString(),atualizadaEm:agora.toISOString(),
    proximaConferenciaEm:new Date(agora.getTime()+VIGILANCIA_INTERVALO_MS).toISOString()},agora);
  lista.push(nova); d.vigilancias=lista;
  // pedir de novo vence lapide antiga da mesma vigilancia
  if(Array.isArray(d.vigilanciasApagadas))d.vigilanciasApagadas=d.vigilanciasApagadas.filter(e=>!(e&&e.chave===chave));
  save(d); return {ok:true,vigilancia:nova,vigilancias:lista};
}
export function removerVigilancia(alvo){
  const d=load(); const agora=new Date(); const lista=vigilanciasDe(d,agora);
  const texto=String(alvo||'').trim(); const num=/^\d+$/.test(texto)?parseInt(texto,10):0;
  let idx=-1;
  if(num>=1&&num<=lista.length)idx=num-1;
  else { const k=chaveVigilancia(texto);
    idx=lista.findIndex(v=>v.chave===k);
    if(idx<0&&k.length>=3)idx=lista.findIndex(v=>v.chave.includes(k)||k.includes(v.chave)); }
  if(idx<0)return {ok:false,motivo:'nao-achei',vigilancias:lista};
  const removida=lista[idx]; lista.splice(idx,1); d.vigilancias=lista;
  registrarLapide(d,'vigilanciasApagadas',removida.chave,{id:removida.id},agora.toISOString());
  save(d); return {ok:true,removida,vigilancias:lista};
}
// Comparacao relevante: normaliza caixa/acento/pontuacao/espacos e URL;
// numero/preco/data diferente = mudou (mesmo em texto parecido); texto
// reescrito com as mesmas palavras-chave/numero = sem novidade (silencio).
export function normalizarResumoVigilancia(x){
  return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/https?:\/\/\S+/g,' ').replace(/(\d),(\d)/g,'$1.$2')
    .replace(/[^a-z0-9.% ]/g,' ').replace(/(?<![0-9])\.|\.(?![0-9])/g,' ').replace(/\s+/g,' ').trim(); // ponto final nao finge mudanca; decimal fica
}
const _paradasVig=new Set('a o e de do da dos das em no na nos nas um uma uns umas que com por para pra se ao aos as os foi ser esta estao sao como mais muito ja hoje agora senhor chefe'.split(' '));
function tokensVig(x){ return new Set(normalizarResumoVigilancia(x).split(' ').filter(t=>t&&!_paradasVig.has(t))); }
function numerosVig(x){ return new Set((normalizarResumoVigilancia(x).match(/\d+(?:\.\d+)?%?/g)||[])); }
export function compararResumosVigilancia(anterior,novo){
  const a=normalizarResumoVigilancia(anterior), b=normalizarResumoVigilancia(novo);
  if(!a)return {mudou:false,primeira:true,similaridade:0};
  if(a===b)return {mudou:false,primeira:false,similaridade:1};
  const na=numerosVig(anterior), nb=numerosVig(novo);
  const numerosIguais=na.size===nb.size&&[...na].every(n=>nb.has(n));
  if((na.size||nb.size)&&!numerosIguais)return {mudou:true,primeira:false,similaridade:0,motivo:'numero-mudou'};
  const ta=tokensVig(anterior), tb=tokensVig(novo);
  if(!ta.size||!tb.size)return {mudou:a!==b,primeira:false,similaridade:0};
  const inter=[...ta].filter(t=>tb.has(t)).length;
  const similaridade=inter/Math.max(ta.size,tb.size);
  const contido=inter===Math.min(ta.size,tb.size);
  return {mudou:!(similaridade>=0.88||contido),primeira:false,similaridade};
}
function acharVigilancia(d,id,agora){ const lista=vigilanciasDe(d,agora); return {lista,alvo:lista.find(v=>v.id===id)||null}; }
export function concluirConferenciaVigilancia(id,{resumo,fontes}={}){
  const d=load(); const agora=new Date(); const {lista,alvo}=acharVigilancia(d,id,agora);
  if(!alvo)return {ok:false,motivo:'sumiu'};
  const texto=String(resumo||'').trim().slice(0,2000);
  const fontesOk=(Array.isArray(fontes)?fontes:[]).filter(f=>f&&f.url).slice(0,5)
    .map(f=>({titulo:String(f.titulo||'').slice(0,200),url:String(f.url).slice(0,500)}));
  if(!texto||!fontesOk.length)return falharConferenciaVigilancia(id,'pesquisa sem fontes confirmadas');
  const cmp=compararResumosVigilancia(alvo.ultimoResumo,texto);
  alvo.ultimaConferenciaEm=agora.toISOString(); alvo.atualizadaEm=agora.toISOString();
  alvo.proximaConferenciaEm=new Date(agora.getTime()+VIGILANCIA_INTERVALO_MS).toISOString();
  alvo.diaConferencias=diaSP(agora); alvo.conferenciasDia=(alvo.conferenciasDia||0)+1;
  alvo.ultimaFalhaEm=null; alvo.ultimoErro='';
  let resultadoAt=null;
  if(cmp.primeira||cmp.mudou){ alvo.ultimoResumo=texto; alvo.fontes=fontesOk; }
  if(cmp.mudou){
    if(!Array.isArray(d.results))d.results=[];
    // at sempre depois do visto atual: mudanca nova nunca nasce vista
    let atMs=agora.getTime(); const vistoMs=Date.parse(d.resultadosVistosEm||'');
    if(Number.isFinite(vistoMs)&&atMs<=vistoMs)atMs=vistoMs+1;
    resultadoAt=new Date(atMs).toISOString();
    d.results.push({item:'Vigilância: '+alvo.assunto,
      result:'👁️ Mudou em '+alvo.assunto+': '+texto+'\nFontes: '+fontesOk.map(f=>f.url).join(' · '),
      at:resultadoAt,id:'vig-'+alvo.id+'-'+atMs.toString(36)});
    if(d.results.length>60)d.results=d.results.slice(-60);
  }
  d.vigilancias=lista; save(d);
  return {ok:true,mudou:cmp.mudou,primeira:cmp.primeira,similaridade:cmp.similaridade,vigilancia:alvo,resultadoAt};
}
export function falharConferenciaVigilancia(id,erro){
  const d=load(); const agora=new Date(); const {lista,alvo}=acharVigilancia(d,id,agora);
  if(!alvo)return {ok:false,motivo:'sumiu'};
  alvo.ultimaConferenciaEm=agora.toISOString(); alvo.atualizadaEm=agora.toISOString();
  alvo.proximaConferenciaEm=new Date(agora.getTime()+VIGILANCIA_INTERVALO_MS).toISOString();
  alvo.diaConferencias=diaSP(agora); alvo.conferenciasDia=(alvo.conferenciasDia||0)+1;
  alvo.ultimaFalhaEm=agora.toISOString(); alvo.ultimoErro=sanitizePromptText(erro||'falhou',240);
  // ultimoResumo/fontes ficam intactos: falha nao inventa mudanca
  d.vigilancias=lista; save(d);
  return {ok:false,motivo:'falha',vigilancia:alvo};
}
export function vigilanciasDevidas(){
  const agora=new Date();
  return vigilanciasDe(load(),agora).filter(v=>Date.parse(v.proximaConferenciaEm||'')<=agora.getTime()
    &&(v.conferenciasDia||0)<VIGILANCIA_MAX_DIA);
}

// v236: PERGUNTA PENDENTE (nucleo tarefas sozinha / nao perder o pedido).
// Pergunta do /chat que falhou por cota 429/timeout do provedor (sem Groq
// que respondesse) nao se perde mais: fica guardada no MESMO documento de
// memoria das tarefas/resultados (mesmo save atomico, mesmo banco remoto),
// o servidor tenta de novo sozinho com espacamento crescente e teto de
// tentativas, e a resposta (ou o aviso honesto de falha) entra em
// d.results — entrega UMA vez pelo mecanismo v220, sem reanunciar.
// Cancelar registra lapide (perguntasCanceladas, padrao v189/v223): copia
// antiga do banco nao ressuscita a cancelada; pergunta igual mandada de
// novo depois ganha id novo e nao e barrada. Resultado ja entregue tambem
// barra a copia pendente antiga no merge (nao responde duas vezes).
export const PERGUNTA_PENDENTE_MAX=5;
export const PERGUNTA_PENDENTE_MAX_TENTATIVAS=6;
function esperaPerguntaPendenteMs(tentativas){
  // JARVES_PERGUNTA_ESPERA_MS so encurta a espera (teste local); sem a
  // variavel vale o espacamento de producao, crescente pra nao martelar
  // a cota gratis: 2, 5, 10, 20, 40 e 60 min.
  const base=Number(process.env.JARVES_PERGUNTA_ESPERA_MS);
  if(Number.isFinite(base)&&base>0)
    return Math.min(3600000,Math.max(250,Math.round(base)))*Math.max(1,tentativas);
  const mins=[2,5,10,20,40,60];
  return mins[Math.min(Math.max(1,tentativas),mins.length)-1]*60000;
}
function normalizarPerguntaPendente(x,agora){
  if(!x||typeof x!=='object')return null;
  const pergunta=String(x.pergunta||'').trim().slice(0,4000); if(!pergunta)return null;
  const id=idTarefaOk(x.id); if(!id)return null;
  return { id, pergunta,
    historico:String(x.historico||'').slice(0,3000),
    sessionId:sanitizeSessionId(x.sessionId),
    semFontes:!!x.semFontes,
    criadaEm:carimboOk(x.criadaEm)||agora.toISOString(),
    atualizadaEm:carimboOk(x.atualizadaEm)||carimboOk(x.criadaEm)||agora.toISOString(),
    tentativas:Math.max(1,Math.min(PERGUNTA_PENDENTE_MAX_TENTATIVAS,parseInt(x.tentativas,10)||1)),
    proximaTentativaEm:carimboOk(x.proximaTentativaEm)||new Date(agora.getTime()+esperaPerguntaPendenteMs(1)).toISOString(),
    ultimoErro:String(x.ultimoErro||'').slice(0,200) };
}
function perguntasPendentesDe(d,agora){
  const lista=(Array.isArray(d.perguntasPendentes)?d.perguntasPendentes:[])
    .map(x=>normalizarPerguntaPendente(x,agora)).filter(Boolean);
  const vistas=new Set(); const unicas=[];
  for(const p of lista){ if(vistas.has(p.id))continue; vistas.add(p.id); unicas.push(p); }
  const entregues=new Set((d.results||[]).map(r=>String((r&&r.id)||'')));
  return unicas
    .filter(p=>!entregues.has('perg-res-'+p.id)) // ja respondida/esgotada: copia antiga nao roda de novo
    .filter(p=>!(d.perguntasCanceladas||[]).some(e=>e&&(e.id===p.id||e.chave===p.id)&&(!e.at||e.at>=p.criadaEm))) // lapide vence copia antiga
    .sort((a,b)=>String(a.criadaEm).localeCompare(String(b.criadaEm)))
    .slice(0,20);
}
export function listarPerguntasPendentes(){ return perguntasPendentesDe(load(),new Date()); }
export function guardarPerguntaPendente({pergunta,historico,sessionId,semFontes,erro}={}){
  const d=load(); const agora=new Date();
  const limpa=sanitizePromptText(pergunta||'',4000).trim();
  const lista=perguntasPendentesDe(d,agora);
  if(limpa.length<2)return {ok:false,motivo:'curta',perguntas:lista};
  const k=chaveFato(limpa);
  const existente=lista.find(p=>chaveFato(p.pergunta)===k);
  if(existente)return {ok:false,motivo:'duplicada',pergunta:existente,perguntas:lista};
  if(lista.length>=PERGUNTA_PENDENTE_MAX)return {ok:false,motivo:'teto',perguntas:lista};
  const nova=normalizarPerguntaPendente({
    id:'perg-'+agora.getTime().toString(36)+Math.random().toString(36).slice(2,7),
    pergunta:limpa,historico:String(historico||'').slice(0,3000),
    sessionId,semFontes:!!semFontes,criadaEm:agora.toISOString(),
    atualizadaEm:agora.toISOString(),tentativas:1,
    proximaTentativaEm:new Date(agora.getTime()+esperaPerguntaPendenteMs(1)).toISOString(),
    ultimoErro:redactSecrets(erro||'').slice(0,200)},agora);
  lista.push(nova); d.perguntasPendentes=lista; save(d);
  return {ok:true,pergunta:nova,perguntas:lista};
}
export function perguntasPendentesDevidas(){
  const agora=new Date();
  return perguntasPendentesDe(load(),agora)
    .filter(p=>Date.parse(p.proximaTentativaEm||'')<=agora.getTime()
      &&p.tentativas<PERGUNTA_PENDENTE_MAX_TENTATIVAS);
}
function entregarResultadoPergunta(d,p,texto,erro){
  if(!Array.isArray(d.results))d.results=[];
  const id='perg-res-'+p.id;
  if(d.results.some(r=>r&&r.id===id))return null; // entregue uma vez so
  // at sempre depois do visto atual: resultado novo nunca nasce visto (v220)
  let atMs=Date.now(); const vistoMs=Date.parse(d.resultadosVistosEm||'');
  if(Number.isFinite(vistoMs)&&atMs<=vistoMs)atMs=vistoMs+1;
  const at=new Date(atMs).toISOString();
  d.results.push({item:'Pergunta que ficou pendente: '+p.pergunta.slice(0,300),
    result:texto,at,id,...(erro?{erro:true}:{})});
  if(d.results.length>60)d.results=d.results.slice(-60);
  return at;
}
export function concluirPerguntaPendente(id,resposta){
  const d=load(); const agora=new Date();
  const lista=perguntasPendentesDe(d,agora);
  const alvo=lista.find(p=>p.id===id);
  if(!alvo)return {ok:false,motivo:'sumiu'}; // cancelada enquanto tentava: nao entrega
  const texto=String(resposta||'').trim().slice(0,6000);
  if(!texto)return falharPerguntaPendente(id,'resposta vazia do provedor');
  d.perguntasPendentes=lista.filter(p=>p.id!==id);
  const resultadoAt=entregarResultadoPergunta(d,alvo,texto,false);
  addEpisode(d,{tipo:'conversa',resumo:'Senhor Chefe: '+alvo.pergunta.slice(0,300)+' | Jarves (pergunta pendente respondida): '+texto.slice(0,500),importancia:3,fonte:'chat'},{sessionId:alvo.sessionId});
  save(d); return {ok:true,pergunta:alvo,resultadoAt,perguntas:d.perguntasPendentes};
}
export function falharPerguntaPendente(id,erro){
  const d=load(); const agora=new Date();
  const lista=perguntasPendentesDe(d,agora);
  const alvo=lista.find(p=>p.id===id);
  if(!alvo)return {ok:false,motivo:'sumiu'};
  alvo.tentativas=Math.min(PERGUNTA_PENDENTE_MAX_TENTATIVAS,(alvo.tentativas||1)+1);
  alvo.ultimoErro=redactSecrets(erro||'falhou').slice(0,200);
  alvo.atualizadaEm=agora.toISOString();
  if(alvo.tentativas>=PERGUNTA_PENDENTE_MAX_TENTATIVAS){
    d.perguntasPendentes=lista.filter(p=>p.id!==id);
    const aviso='⚠️ Tentei '+PERGUNTA_PENDENTE_MAX_TENTATIVAS+' vezes responder tua pergunta guardada e nao consegui, Senhor Chefe ('+alvo.ultimoErro+'). Nao vou fingir resposta: manda a pergunta de novo mais tarde que eu tento na hora. Pergunta era: '+alvo.pergunta.slice(0,300);
    const resultadoAt=entregarResultadoPergunta(d,alvo,aviso,true); // falha rotulada, entregue uma vez (v220)
    save(d); return {ok:true,esgotou:true,pergunta:alvo,resultadoAt,perguntas:d.perguntasPendentes};
  }
  alvo.proximaTentativaEm=new Date(agora.getTime()+esperaPerguntaPendenteMs(alvo.tentativas)).toISOString();
  d.perguntasPendentes=lista; save(d);
  return {ok:true,esgotou:false,pergunta:alvo,perguntas:lista};
}
export function cancelarPerguntaPendente(alvoTexto){
  const d=load(); const agora=new Date();
  const lista=perguntasPendentesDe(d,agora);
  const texto=String(alvoTexto||'').trim();
  const tn=texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  let alvos=[];
  if(/^(todas|todos|tudo)$/.test(tn))alvos=lista.slice();
  else if(/^\d+$/.test(texto)){ const n=parseInt(texto,10); if(n>=1&&n<=lista.length)alvos=[lista[n-1]]; }
  else if(texto.length>=3){ const norm=x=>chaveFato(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    const k=norm(texto);
    alvos=lista.filter(p=>norm(p.pergunta)===k);
    if(!alvos.length)alvos=lista.filter(p=>norm(p.pergunta).includes(k)); }
  if(!alvos.length)return {ok:false,motivo:'nao-achei',perguntas:lista};
  const ids=new Set(alvos.map(p=>p.id));
  d.perguntasPendentes=lista.filter(p=>!ids.has(p.id));
  alvos.forEach(p=>registrarLapide(d,'perguntasCanceladas',p.id,{id:p.id},agora.toISOString())); // v236: cancelada nao volta de copia antiga
  save(d); return {ok:true,canceladas:alvos,perguntas:d.perguntasPendentes};
}

export function falharEstudoOcioso(erro,autoteste){
  const d=load(); const agora=new Date(); const e=normalizarEstadoEstudo(d.estudoOcioso,agora);
  e.estudando=false; e.ultimoErro=sanitizePromptText(erro||'falhou',240); e.atualizadoEm=agora.toISOString();
  if(autoteste)e.ultimoAutoteste=autoteste; // v221: reprovacao fica registrada, resumo velho nao e trocado
  d.estudoOcioso=e; save(d); return {ok:false,estado:statusEstudo(e,configEstudo(),agora)};
}

// v141: marca a tarefa que esta sendo feita agora (status visivel na fila)
export function iniciarTarefa(item,id){ const d=load(); const p=acharTarefa(d,item,id); /* v194 */
  if(p){ p.status='fazendo'; p.iniciadaEm=new Date().toISOString(); }
  save(d); return d; }
// v142: cancelar tarefa aberta e refazer tarefa que falhou/espera.
// Cancelar remove da fila (nao apaga resultado ja pronto); refazer zera
// tentativas e a espera, pra fila tentar na hora de novo.
export function cancelTask(item,id){ const d=load(); const antes=d.pending.length; /* v194: cancela a copia que ele escolheu na lista, nao a primeira com o mesmo texto */
  // v180: cancelar uma etapa cancela tambem as seguintes abertas do grupo.
  // Antes so ela saia e as seguintes ficavam abertas pra sempre sem rodar
  // (a fila exige a anterior concluida com resultado) e nem "refaz" nelas
  // destravava. Etapas anteriores ja concluidas e resultados ficam.
  const alvo=acharTarefa(d,item,id);
  const canceladas=[]; const canceladasDetalhe=[]; // v195: id de cada copia cancelada
  // v186: sai so o alvo (primeira copia aberta) e as seguintes do grupo
  // dele — antes x.item===item apagava tambem a copia igual de outro
  // trabalho, que o Senhor Chefe nao cancelou.
  d.pending=d.pending.filter(x=>{ if(x.done)return true;
    const sai=(x===alvo)||!!(alvo&&alvo.grupo&&x.grupo===alvo.grupo&&x.etapa>alvo.etapa);
    if(sai){canceladas.push(x.item);canceladasDetalhe.push({item:x.item,id:x.id||'',grupo:x.grupo||''});} return !sai; });
  const _agoraCancela=new Date().toISOString();
  canceladasDetalhe.forEach(c=>registrarLapide(d,'tarefasCanceladas',chaveFato(c.item),{grupo:c.grupo,id:c.id},_agoraCancela)); // v189; v195: lapide por id, copia igual fica; v215: cancelar de novo atualiza o carimbo (senao copia refeita entre os dois cancelamentos voltava)
  save(d); return {removed:antes-d.pending.length,canceladas,canceladasDetalhe,grupo:(alvo&&alvo.grupo)||null,tasks:d.pending.filter(x=>!x.done)}; }
export function retryTask(item,id){ const d=load(); limparLapideTarefa(d,item); /* v189: refazer vale */ const _rid=idTarefaOk(id); const p=(_rid?d.pending.find(x=>x.id===_rid):null)||d.pending.find(x=>!x.done&&x.item===item)||d.pending.find(x=>x.item===item); // v186: copia aberta primeiro; v194: pelo id quando tem
  // v204: refeitaEm marca o refaz — resultado/aviso anterior a ele (copia
  // do aparelho ou do banco) nao fecha a tarefa de novo na sync/merge.
  const _agoraRefaz=new Date().toISOString();
  const _refeitas=[];
  if(p&&p.grupo){ // v178: refaz numa etapa parada/erro religa o grupo da etapa que falhou em diante
    d.pending.filter(x=>x.grupo===p.grupo&&(x.status==='erro'||x.status==='parada'||x===p)).forEach(x=>{x.done=false;x.status='pendente';x.tentativas=0;x.refeitaEm=_agoraRefaz;delete x.proximaTentativa;delete x.ultimoErro;delete x.doneAt;delete x.result;_refeitas.push(x);});
  } else if(p){ p.done=false; p.status='pendente'; p.tentativas=0; p.refeitaEm=_agoraRefaz; delete p.proximaTentativa; delete p.ultimoErro; delete p.doneAt; delete p.result; _refeitas.push(p); }
  // v215: refazer limpa a lapide antiga daquela copia (pelo id) — antes ela
  // ficava registrada e o sync/merge derrubava a refeita pelo at antigo.
  if(_refeitas.length&&Array.isArray(d.tarefasCanceladas))d.tarefasCanceladas=d.tarefasCanceladas.filter(e=>!(e&&e.id&&_refeitas.some(x=>x.id===e.id)));
  else d.pending.push({id:novoIdTarefa(),item:String(item).slice(0,500),at:new Date().toISOString(),done:false,status:'pendente',tentativas:0});
  save(d); return {tasks:d.pending.filter(x=>!x.done)}; }
// v161: trabalho em etapas encadeadas. Cada etapa entra na fila na ordem,
// com grupo/etapa/total; a fila so roda a etapa seguinte depois que a
// anterior terminou, e ela recebe o resultado das anteriores como contexto.
// Item com prefixo "Etapa N/T:" pra nunca colidir com tarefa comum igual.
export function addPendingEtapas(etapas,quando){
  const lista=(Array.isArray(etapas)?etapas:[]).map(x=>String(x||'').trim().slice(0,400)).filter(x=>x.length>=3).slice(0,5);
  const d=load(); if(lista.length<2) return {erro:'preciso de pelo menos 2 etapas separadas por ;',tasks:d.pending.filter(p=>!p.done)};
  const q=Date.parse(quando||'');
  const quandoOk=(Number.isFinite(q)&&q>Date.now()&&q<Date.now()+30*24*3600*1000)?new Date(q).toISOString():'';
  const grupo=novoGrupo();
  const total=lista.length; const criadas=[];
  lista.forEach((texto,i)=>{
    const item='Etapa '+(i+1)+'/'+total+': '+texto;
    // v186: sem dedupe pelo texto (ver empurrarEtapas) — copia nova completa
    d.pending.push({id:novoIdTarefa(),item,at:new Date().toISOString(),done:false,status:quandoOk?'agendada':'pendente',tentativas:0,grupo,etapa:i+1,total,...(quandoOk?{quando:quandoOk}:{})});
    criadas.push(item);
  });
  save(d); return {grupo,total,criadas,quando:quandoOk||null,tasks:d.pending.filter(p=>!p.done)};
}
export function completeTask(item,result,id){ const d=load(); const p=acharTarefa(d,item,id);
  if(idTarefaOk(id)&&!p)return {cancelada:true}; /* v194: ele cancelou enquanto rodava — nao entrega resultado nem fecha a copia igual de outro trabalho */
  if(p){if(!p.id)p.id=novoIdTarefa(); p.done=true;p.status='concluida';p.result=result;p.doneAt=new Date().toISOString();} if(!d.results)d.results=[]; if(!d.results.some(x=>mesmoResultado(x,item,result,p&&p.id,p&&p.grupo)))d.results.push({item,result,at:new Date().toISOString(),...(p&&p.id?{id:p.id}:{}),...(p&&p.grupo?{grupo:p.grupo}:{})}); /* v197: resultado igual da outra copia nao some */ if(p&&p.grupo&&p.etapa===p.total){
    const doGrupo=d.pending.filter(x=>x.grupo===p.grupo).sort((a,b)=>a.etapa-b.etapa);
    if(doGrupo.every(x=>x.done&&x.result)){
      const junto='Trabalho em etapas pronto ('+p.total+'/'+p.total+'), Senhor Chefe:'+doGrupo.map(x=>'\n\n✅ '+x.item+'\n'+String(x.result).slice(0,1500)).join('');
      if(!d.results.some(x=>x.grupo===p.grupo&&x.item==='Trabalho em etapas ('+p.total+' etapas)'))
        d.results.push({item:'Trabalho em etapas ('+p.total+' etapas)',result:junto,at:new Date().toISOString(),grupo:p.grupo}); // v186: resumo por grupo
    }
  }
  addEpisode(d,{tipo:'tarefa',resumo:'Tarefa concluida: '+String(item).slice(0,300)+' -> '+String(result).slice(0,500),importancia:4,fonte:'tarefa'},{}); if(d.results.length>60)d.results=d.results.slice(-60); save(d); return d; }

// v131: conta Google conectada via OAuth oficial. Guarda so email/nome e o
// token de renovacao CIFRADO (quem cifra e o servidor); senha nunca entra.
export function contaGoogle(){ const d=load(); return (d.contas&&d.contas.google)||null; }
export function salvarContaGoogle(info){ const d=load(); if(!d.contas)d.contas={};
  delete d.contas.googleDesconectadoEm; // v213: reconectar limpa a lapide do desligamento
  d.contas.google={email:String(info.email||'').slice(0,200),nome:String(info.nome||'').slice(0,200),
    escopos:String(info.escopos||'').slice(0,500),tokenCifrado:String(info.tokenCifrado||''),
    conectadoEm:new Date().toISOString()}; save(d); return d.contas.google; }
// v213: desligar registra lapide com carimbo. Antes so apagava a conta local
// e o merge do banco permanente religava a copia antiga no reinicio seguinte
// (ele desligava, ela dizia desligada e voltava ligada sozinha). Agora a
// decisao mais nova vence: desligamento mais novo que a conexao barra a
// copia antiga; reconectar depois do desligamento continua valendo.
export function removerContaGoogle(){ const d=load(); if(!d.contas)d.contas={};
  delete d.contas.google; d.contas.googleDesconectadoEm=new Date().toISOString();
  save(d); return true; }
export function syncFacts(facts,esquecidos,scope={}){ const sessionId=sanitizeSessionId(scope.sessionId); const d=load(); const chave=chaveFato;
  const _fatosSync=(facts||[]).slice(0,200).map(b=>sanitizePromptText(b,500).trim()).filter(Boolean);
  for(const bruto of (esquecidos||[]).slice(0,200)){ const alvo=String((bruto&&bruto.chave)||bruto||''); const k=chave(alvo).slice(0,500); const at=String((bruto&&bruto.at)||''); if(k.length<3)continue;
    // v211: fato presente no mesmo pacote que a lapide dele = guardado de
    // novo depois de esquecer (o "guarda ..." antigo nao limpava a lapide
    // local); reaprender vence e a lapide sai dos dois lados.
    const _reap=_fatosSync.find(f=>{ const fk=chave(f); return fk===k||fk.includes(k); });
    if(_reap){ const _fk=chave(_reap); if(Array.isArray(d.esquecidos))d.esquecidos=d.esquecidos.filter(e=>!(e&&e.chave&&(_fk===e.chave||_fk.includes(e.chave)))); registrarReaprendido(d,_reap); continue; } // limpa tambem a lapide do fato inteiro
    if(reaprendidoVence(d,k,at))continue; // v211: lapide antiga nao apaga reaprendido
    limparReaprendido(d,k); registrarEsquecido(d,k,at||undefined); forgetContinuous(d,k,scope); } // v188: esquecimento feito offline chega no servidor
  const vistos=new Set(d.facts.map(f=>chave(f.fact))); let added=0;
  for(const fact of _fatosSync){ const k=chave(fact);
    if(fact&&!vistos.has(k)&&!fatoEsquecido(d,fact)){ vistos.add(k); d.facts.push({fact,ownerId:OWNER_ID,sessionId,at:new Date().toISOString()}); upsertSemantic(d,{valor:fact,fonte:'sync'},scope); added++; } }
  save(d); return {added,facts:d.facts,esquecidos:(d.esquecidos||[]).map(e=>e.chave)}; }

// Rotinas automaticas (v92): todo dia no horario, viram tarefa em segundo plano
function diaSemanaOk(v){ const n=Number(v); return (v!==null&&v!==undefined&&v!==''&&Number.isInteger(n)&&n>=0&&n<=6)?n:null; }
function diaMesOk(v){ const n=Number(v); return (v!==null&&v!==undefined&&v!==''&&Number.isInteger(n)&&n>=1&&n<=31)?n:null; }
function ultimaExecucaoOk(v){ return /^\d{4}-\d{2}-\d{2}$/.test(String(v||''))?String(v):''; } // v187: so data valida entra
// v190: pausar/retomar rotina com carimbo de hora. Antes, copia antiga de
// outro aparelho (ativa, sem carimbo) despausava no sync a rotina que ele
// tinha pausado, e o merge do banco ignorava a pausa — rotina pausada
// disparava de novo. Agora a decisao mais nova vence dos dois lados:
// pausadaEm/retomadaEm; copia velha sem carimbo nunca despausa.
function carimboOk(v){ const s=String(v||''); return Number.isFinite(Date.parse(s))?s:''; }
function decisaoPausa(r){ const em=carimboOk(r&&r.pausada?r.pausadaEm:(r&&r.retomadaEm));
  return {pausada:!!(r&&r.pausada),em}; }
function aplicarDecisaoPausa(alvo,fonte){ const a=decisaoPausa(alvo), f=decisaoPausa(fonte);
  const fonteVence=(f.em&&f.em>a.em)||(!f.em&&!a.em&&f.pausada&&!a.pausada);
  if(!fonteVence)return false;
  if(f.pausada){ alvo.pausada=true; if(f.em)alvo.pausadaEm=f.em; delete alvo.retomadaEm; }
  else { delete alvo.pausada; delete alvo.pausadaEm; if(f.em)alvo.retomadaEm=f.em; }
  return true; }
// v214: carimbo mais novo de vida da rotina (criacao/recriacao, retomada ou
// pausa). Rotina recriada/retomada depois de apagada nao pode sumir quando a
// lapide antiga de outro aparelho sincroniza depois — antes o syncRoutines
// registrava a lapide velha e apagava a rotina recriada do servidor, e a
// pagina derrubava a copia dela e guardava a lapide vencida pra sempre.
function rotinaVivaEm(r){ return [r&&r.at,r&&r.retomadaEm,r&&r.pausadaEm].map(carimboOk).filter(Boolean).sort().pop()||''; }
function chaveRotina(r){ const dm=diaMesOk(r.diaMes); return (dm!==null?'mes-'+dm:(diaSemanaOk(r.diaSemana)===null?'todo-dia':diaSemanaOk(r.diaSemana)))+'|'+r.hora+'|'+String(r.item||'').toLowerCase().trim().replace(/\s+/g,' '); }
export function addRoutine(hora,item,diaSemana,diaMes){ const d=load(); if(!d.routines)d.routines=[]; const dia=diaSemanaOk(diaSemana); const dm=diaMesOk(diaMes); const nova={hora,item:String(item).trim(),diaSemana:dia,diaMes:dm}; if(Array.isArray(d.rotinasApagadas))d.rotinasApagadas=d.rotinasApagadas.filter(e=>!(e&&e.chave===chaveRotina(nova))); // v189: marcar de novo vale
 const _ex=d.routines.find(r=>chaveRotina(r)===chaveRotina(nova));
 if(!_ex) d.routines.push({hora:nova.hora,item:nova.item,...(dm!==null?{diaMes:dm}:(dia===null?{}:{diaSemana:dia})),ultimaExecucao:'',at:new Date().toISOString()});
 else if(_ex.pausada){ delete _ex.pausada; delete _ex.pausadaEm; _ex.retomadaEm=new Date().toISOString(); } /* v190: marcar de novo retoma */
 save(d); return {routines:d.routines}; }
export function removeRoutine(hora,item,diaSemana,diaMes){ const d=load(); const antes=(d.routines||[]).length; const k=chaveRotina({hora,item,diaSemana,diaMes}); d.routines=(d.routines||[]).filter(r=>chaveRotina(r)!==k); registrarLapide(d,'rotinasApagadas',k,null,new Date().toISOString()); save(d); return {removed:antes-d.routines.length,routines:d.routines}; } // v189: lapide
// v148: pausar/retomar rotina sem apagar — pausada nao dispara, retomar volta no proximo horario
export function setRoutinePaused(hora,item,diaSemana,diaMes,pausada){ const d=load(); const k=chaveRotina({hora,item,diaSemana,diaMes}); const alvo=(d.routines||[]).find(r=>chaveRotina(r)===k); if(alvo){ if(pausada){ alvo.pausada=true; alvo.pausadaEm=new Date().toISOString(); delete alvo.retomadaEm; } else { delete alvo.pausada; delete alvo.pausadaEm; alvo.retomadaEm=new Date().toISOString(); } save(d); } return {found:!!alvo,pausada:!!pausada,routines:d.routines||[]}; } // v190: carimbo da decisao
// v210: carimbo de criacao/retomada da rotina vale de verdade. Antes a
// pagina nao guardava o at e o servidor gravava a hora da restauracao no
// lugar: rotina marcada depois do horario dela (ex.: "todo dia as 7h"
// marcada as 20h) disparava na hora no mesmo dia queimando cota, e
// retomar pausada depois do horario tambem disparava na hora, contra o
// "proximo horario" prometido. Agora at atravessa pagina->sync->servidor
// e checkRoutines pula hoje quando a rotina nasceu/voltou hoje depois do
// horario (primeiro disparo = proxima ocorrencia). Rotina antiga com o
// servidor dormindo continua disparando atrasada no mesmo dia (v92), e
// copia sem carimbo (antiga) mantem o comportamento de antes.
function dataHoraSP(iso){ const ms=Date.parse(iso||''); if(!Number.isFinite(ms))return null;
  const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms));
  const g=t=>partes.find(x=>x.type===t).value;
  return {data:g('year')+'-'+g('month')+'-'+g('day'),hora:g('hour')+':'+g('minute')}; }
export function syncRoutines(routines,apagadas){ const d=load(); if(!d.routines)d.routines=[];
  for(const bruto of (apagadas||[]).slice(-200)){ const chave=String((bruto||{}).chave||bruto||'').slice(0,600); if(!chave)continue;
    const _lapAt=carimboOk((bruto||{}).at);
    const _viva=d.routines.find(r=>chaveRotina(r)===chave);
    if(_viva&&_lapAt&&rotinaVivaEm(_viva)>_lapAt){ // v214: lapide antiga de outro aparelho nao apaga a recriada
      if(Array.isArray(d.rotinasApagadas))d.rotinasApagadas=d.rotinasApagadas.filter(e=>!(e&&e.chave===chave&&e.at&&e.at<rotinaVivaEm(_viva)));
      continue; }
    registrarLapide(d,'rotinasApagadas',chave,null,_lapAt||undefined);
    d.routines=d.routines.filter(r=>chaveRotina(r)!==chave); } /* v189: apagada offline sai */ const vistos=new Set(d.routines.map(chaveRotina)); let added=0; for(const bruto of (routines||[]).slice(0,50)){ const hora=String((bruto||{}).hora||''); const item=String((bruto||{}).item||'').trim().slice(0,1200); if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)||!item)continue; const dia=diaSemanaOk((bruto||{}).diaSemana); const dm=diaMesOk((bruto||{}).diaMes); const k=chaveRotina({hora,item,diaSemana:dia,diaMes:dm}); const _at=carimboOk((bruto||{}).at); const _vivaEm=rotinaVivaEm(bruto||{}); if(lapideRotina(d,k,_vivaEm||undefined))continue; /* v210: recriada depois de apagada entra; copia velha de antes da lapide segue barrada; v214: retomada/pausa mais nova que a lapide tambem vale */ if(_vivaEm&&Array.isArray(d.rotinasApagadas))d.rotinasApagadas=d.rotinasApagadas.filter(e=>!(e&&e.chave===k&&e.at&&e.at<_vivaEm)); /* v210: lapide vencida sai, senao a pagina apaga a copia local na volta */ if(!vistos.has(k)){ vistos.add(k); const _dec=decisaoPausa(bruto||{}); d.routines.push({hora,item,...(dm!==null?{diaMes:dm}:(dia===null?{}:{diaSemana:dia})),...(_dec.pausada?{pausada:true,...(_dec.em?{pausadaEm:_dec.em}:{})}:(_dec.em?{retomadaEm:_dec.em}:{})),ultimaExecucao:ultimaExecucaoOk((bruto||{}).ultimaExecucao),at:_at}); added++; /* v210: at e o da criacao no aparelho, nao o da restauracao; sem carimbo fica vazio */ } else { const ex=d.routines.find(r=>chaveRotina(r)===k); if(ex){ aplicarDecisaoPausa(ex,bruto||{}); const ue=ultimaExecucaoOk((bruto||{}).ultimaExecucao); if(ue>ultimaExecucaoOk(ex.ultimaExecucao))ex.ultimaExecucao=ue; if(_at&&(!ex.at||_at>ex.at))ex.at=_at; } } /* v210: copia do servidor sem carimbo adota o do aparelho; v214: at mais novo e a recriacao, adota pra lapide antiga nao matar depois */ /* v190: copia antiga nao despausa */ /* v187: data mais nova vence, rotina de hoje nao repete */ } save(d); return {added,routines:d.routines,apagadas:(d.rotinasApagadas||[]).map(e=>({chave:e.chave,at:e.at}))}; }
export function checkRoutines(hoje,horaAtual,diaSemanaAtual,diaMesAtual,ultimoDiaMes){ const d=load(); const disparadas=[]; let _pulou=false; const nomes=['domingo','segunda','terca','quarta','quinta','sexta','sabado']; for(const r of (d.routines||[])){ if(r.pausada||lapideRotina(d,chaveRotina(r),rotinaVivaEm(r)))continue; /* v189; v214: recriada/retomada depois da lapide dispara */ const dia=diaSemanaOk(r.diaSemana); const dm=diaMesOk(r.diaMes); if(dm!==null){ const alvo=Math.min(dm,ultimoDiaMes||31); if(diaMesAtual!==alvo)continue; } else if(dia!==null&&dia!==diaSemanaAtual)continue; if(r.ultimaExecucao!==hoje && horaAtual>=r.hora){ const _nascidaHoje=[r.at,r.retomadaEm].some(c=>{ const dh=dataHoraSP(c); return dh&&dh.data===hoje&&dh.hora>r.hora; }); if(_nascidaHoje){ r.ultimaExecucao=hoje; _pulou=true; continue; } /* v210: criada/retomada hoje depois do horario so dispara na proxima ocorrencia */ r.ultimaExecucao=hoje; const rotulo='rotina '+(dm!==null?'mensal do dia '+dm+' as '+r.hora:(dia===null?'das '+r.hora:'de '+nomes[dia]+' as '+r.hora)); const _et=etapasDoTexto(r.item);
      if(_et){ empurrarEtapas(d,_et,'',rotulo); }
      else d.pending.push({id:novoIdTarefa(),item:'Rotina '+(dm!==null?'mensal do dia '+dm+' as '+r.hora:(dia===null?'das '+r.hora:'de '+nomes[dia]+' as '+r.hora))+': '+r.item,at:new Date().toISOString(),done:false,status:'pendente',tentativas:0});
      disparadas.push({hora:r.hora,item:r.item,...(dm!==null?{diaMes:dm}:(dia===null?{}:{diaSemana:dia}))}); } } if(disparadas.length||_pulou)save(d); return disparadas; }

// v207: registros de idempotencia sobrevivem a restart/cold start no
// arquivo local e, quando configurado, no banco externo gratuito.
export function getIdempotencyRecord(key){ const d=load(); const now=Date.now(); return (d.idempotency||[]).find(r=>r&&r.key===key&&Date.parse(r.expiresAt||'')>now)||null; }
export function putIdempotencyRecord(record){ const d=load(); const now=Date.now(); d.idempotency=(d.idempotency||[]).filter(r=>r&&r.key!==record.key&&Date.parse(r.expiresAt||'')>now); d.idempotency.push(record); if(d.idempotency.length>200)d.idempotency=d.idempotency.slice(-200); save(d); return record; }

// ===== v128: memoria permanente no servidor (banco externo gratuito) =====
// O Render gratis apaga o disco ao reiniciar. Com JARVES_DB_URL +
// JARVES_DB_TOKEN no Render (banco Redis REST gratuito, ex.: Upstash),
// toda gravacao sobe pro banco e, ao ligar, o servidor baixa e junta com
// o arquivo local — memoria/tarefas/resultados/rotinas sobrevivem sem
// depender de abrir no celular. Sem as variaveis, nada muda. Token so no
// Render, nunca no chat nem no codigo.
const DB_URL=(process.env.JARVES_DB_URL||'').replace(/\/+$/,'');
const DB_TOKEN=process.env.JARVES_DB_TOKEN||'';
let _dbUltimoEnvio='',_dbUltimaLeitura='',_dbUltimoErro='',_dbTimer=null,_dbEnviando=false;
let _dbPendente=null,_dbTentativas=0,_dbProximaTentativa='';
function bancoConfigurado(){ return !!(DB_URL&&DB_TOKEN); }
export function bancoRemotoStatus(){
  return {configurado:bancoConfigurado(),modo:bancoConfigurado()?'externo-gratuito':'local-degradado',
    degradado:!bancoConfigurado()||!!_dbUltimoErro,cacheTtlMs:CACHE_TTL_MS,
    ultimoEnvio:_dbUltimoEnvio||null,
    ultimaLeitura:_dbUltimaLeitura||null,ultimoErro:_dbUltimoErro?redactSecrets(_dbUltimoErro):null,
    pendente:!!_dbPendente||_dbEnviando,tentativas:_dbTentativas,
    proximaTentativa:_dbProximaTentativa||null};
}
function agendarEnvioRemoto(d,esperaMs=1200){
  if(!bancoConfigurado())return;
  // v140: guarda sempre a gravacao mais nova. Se um envio estiver em curso,
  // ele termina e o proximo leva esta versao, sem perder a ultima alteracao.
  _dbPendente=JSON.parse(JSON.stringify(d));
  if(_dbEnviando)return;
  clearTimeout(_dbTimer);
  _dbProximaTentativa=new Date(Date.now()+esperaMs).toISOString();
  _dbTimer=setTimeout(()=>{ enviarBancoRemoto().catch(()=>{}); },esperaMs);
}
async function enviarBancoRemoto(){
  if(!bancoConfigurado()||_dbEnviando||!_dbPendente)return;
  const d=_dbPendente; _dbPendente=null; _dbEnviando=true;
  _dbProximaTentativa='';
  try{
    const r=await fetch(DB_URL+'/set/jarves-memoria',{method:'POST',
      headers:{Authorization:'Bearer '+DB_TOKEN,'Content-Type':'text/plain'},
      body:JSON.stringify(d),signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw new Error('HTTP '+r.status);
    _dbUltimoEnvio=new Date().toISOString(); _dbUltimoErro=''; _dbTentativas=0;
  }catch(e){
    _dbUltimoErro=String((e&&e.message)||e).slice(0,120);
    _dbTentativas++;
    // Nao descarta: se nada mais novo chegou, tenta esta mesma gravacao.
    if(!_dbPendente)_dbPendente=d;
    const espera=Math.min(60000,1000*Math.pow(2,Math.min(_dbTentativas-1,6)));
    _dbProximaTentativa=new Date(Date.now()+espera).toISOString();
    clearTimeout(_dbTimer);
    _dbTimer=setTimeout(()=>{ enviarBancoRemoto().catch(()=>{}); },espera);
  }
  finally{
    _dbEnviando=false;
    if(_dbPendente&&!_dbUltimoErro)agendarEnvioRemoto(_dbPendente,250);
  }
}
function juntarMemoria(local,remota){
  const k=x=>String(x||'').toLowerCase().trim().replace(/\s+/g,' ');
  const d=local;
  if(!Array.isArray(d.results))d.results=[];
  if(!Array.isArray(d.routines))d.routines=[];
  for(const e of (remota.reaprendidos||[])){ if(e&&e.chave)registrarReaprendido(d,e.chave,e.at); } // v211
  if(Array.isArray(d.esquecidos))d.esquecidos=d.esquecidos.filter(e=>!(e&&reaprendidoVence(d,e.chave,e.at))); // v211: reaprendido do banco limpa lapide local antiga
  for(const e of (remota.esquecidos||[])){ if(e&&e.chave&&!reaprendidoVence(d,e.chave,e.at)){ limparReaprendido(d,e.chave); registrarEsquecido(d,e.chave,e.at); } } // v188: lapide do banco vale aqui; v211: antiga nao apaga reaprendido
  d.facts=d.facts.filter(f=>!fatoEsquecido(d,f.fact));
  for(const f of (remota.facts||[])){
    if(f&&f.fact&&!fatoEsquecido(d,f.fact)&&!d.facts.some(x=>k(x.fact)===k(f.fact)))d.facts.push(f);
  }
  mergeContinuousMemory(d,remota);
  for(const e of (remota.rotinasApagadas||[])){ if(e&&e.chave)registrarLapide(d,'rotinasApagadas',e.chave,null,e.at); } // v189
  for(const e of (remota.tarefasCanceladas||[])){ if(e&&e.chave)registrarLapide(d,'tarefasCanceladas',e.chave,{grupo:e.grupo||'',id:e.id},e.at); } // v195: id sobrevive ao merge
  d.routines=d.routines.filter(r=>!lapideRotina(d,chaveRotina(r),rotinaVivaEm(r))); /* v214 */
  d.pending=d.pending.filter(x=>x.done||!lapideTarefa(d,x.item,x.grupo||'',tarefaVivaEm(x),x.id)); // v195; v215: refeita depois da lapide do banco fica
  for(const p of (remota.pending||[])){
    if(!p||!p.item||lapideTarefa(d,p.item,p.grupo||'',tarefaVivaEm(p),p.id))continue; // v195; v215: refeita do banco entra
    const _pid=idTarefaOk(p.id);
    const ex=(_pid?d.pending.find(x=>x.id===_pid):null)||d.pending.find(x=>(!_pid||!x.id)&&k(x.item)===k(p.item)&&(!p.grupo||x.grupo===p.grupo)); // v186: copia de outro grupo nao funde; v194: pelo id quando tem; v197: texto igual com id diferente e outra copia — merge nao funde nem fecha a igual aberta
    if(!ex){ if(!_pid||d.pending.some(x=>x.id===_pid))p.id=novoIdTarefa(); d.pending.push(p); }
    else { if(_pid&&!ex.id)ex.id=_pid;
      // v204: mesmo cuidado do sync no merge do banco — copia fechada de
      // antes do refaz nao fecha a refeita, e refaz mais novo que o
      // fechamento local reabre (o refaz sobrevive ao reinicio).
      const _exRef=Date.parse(ex.refeitaEm||''), _pRef=Date.parse(p.refeitaEm||''), _pDone=Date.parse(p.doneAt||''), _exDone=Date.parse(ex.doneAt||'');
      if(p.done&&!ex.done&&!(Number.isFinite(_exRef)&&!(Number.isFinite(_pDone)&&_pDone>_exRef))){ ex.done=true; ex.status=p.status||'concluida'; ex.doneAt=p.doneAt||ex.doneAt; if(p.result)ex.result=p.result; }
      else if(!p.done&&ex.done&&Number.isFinite(_pRef)&&!(Number.isFinite(_exDone)&&_exDone>_pRef)){ ex.done=false; ex.status='pendente'; ex.tentativas=0; ex.refeitaEm=p.refeitaEm; delete ex.doneAt; delete ex.result; delete ex.proximaTentativa; }
      else if(!p.done&&!ex.done&&Number.isFinite(_pRef)&&!(Number.isFinite(_exRef)&&_exRef>=_pRef))ex.refeitaEm=p.refeitaEm; } // v215: refaz mais novo do banco vale na copia local aberta
  }
  limparLapidesTarefaVencidas(d); // v215: lapide antiga do banco nao fica pra derrubar a refeita na pagina
  for(const r of (remota.results||[])){
    if(r&&r.item&&r.result&&!d.results.some(x=>mesmoResultado(x,r.item,r.result,r.id,r.grupo)))d.results.push(r); // v197: resultado igual de outra copia fica
  }
  for(const r of (remota.routines||[])){
    if(!r||!r.hora||!r.item||lapideRotina(d,chaveRotina(r),rotinaVivaEm(r)))continue; /* v214 */
    const exR=d.routines.find(x=>chaveRotina(x)===chaveRotina(r));
    if(!exR)d.routines.push(r);
    else { aplicarDecisaoPausa(exR,r); const ue=ultimaExecucaoOk(r.ultimaExecucao); if(ue>ultimaExecucaoOk(exR.ultimaExecucao))exR.ultimaExecucao=ue; if(r.at&&(!exR.at||r.at>exR.at))exR.at=r.at; } const _vivaMerge=rotinaVivaEm(exR||r); if(_vivaMerge&&Array.isArray(d.rotinasApagadas))d.rotinasApagadas=d.rotinasApagadas.filter(e=>!(e&&e.chave===chaveRotina(r)&&e.at&&e.at<_vivaMerge)); // v210: lapide vencida sai no merge tambem; v214: pelo carimbo de vida mais novo (recriada local nao perde pra lapide antiga do banco); v187+v190: banco nao ressuscita rotina feita hoje nem despausa a pausada
  }
  // v214: lapide vencida pela rotina local recriada/retomada sai no merge
  // mesmo sem copia remota da rotina (antes ficava e a pagina derrubava a
  // copia do aparelho na sincronizacao seguinte).
  if(Array.isArray(d.rotinasApagadas))d.rotinasApagadas=d.rotinasApagadas.filter(e=>!(e&&e.at&&d.routines.some(r=>chaveRotina(r)===e.chave&&rotinaVivaEm(r)>e.at)));
  // v131: conta conectada sobrevive ao reinicio via banco permanente.
  // v213: mas desligamento (lapide com carimbo, local ou do banco) mais novo
  // que a conexao vence — copia antiga ligada nao religa o que ele desligou,
  // e desligamento vindo do banco desliga a copia local antiga. Reconexao
  // depois do desligamento (conectadoEm mais novo) continua ligada.
  const cgR=remota.contas&&remota.contas.google, cgL=d.contas&&d.contas.google;
  const _deslL=String((d.contas&&d.contas.googleDesconectadoEm)||'');
  const _deslR=String((remota.contas&&remota.contas.googleDesconectadoEm)||'');
  const _desl=_deslR>_deslL?_deslR:_deslL;
  const _cg=(cgR&&(!cgL||String(cgR.conectadoEm||'')>String(cgL.conectadoEm||'')))?cgR:cgL;
  if(!d.contas)d.contas={};
  if(_cg&&(!_desl||String(_cg.conectadoEm||'')>_desl)){
    d.contas.google=_cg; delete d.contas.googleDesconectadoEm; }
  else { delete d.contas.google; if(_desl)d.contas.googleDesconectadoEm=_desl; }
  if(Array.isArray(remota.idempotency)){
    const porChave=new Map((d.idempotency||[]).map(r=>[r.key,r]));
    for(const r of remota.idempotency){ if(r&&r.key&&Date.parse(r.expiresAt||'')>Date.now()){ const ex=porChave.get(r.key); if(!ex||String(r.createdAt||'')>String(ex.createdAt||''))porChave.set(r.key,r); } }
    d.idempotency=[...porChave.values()].slice(-200);
  }
  // v217: estudo ocioso do banco nao volta pra tras (teto do dia nao reseta
  // no reinicio): fica o estado mais novo e, no mesmo dia, o maior feitosHoje.
  if(remota.estudoOcioso){
    const el=normalizarEstadoEstudo(d.estudoOcioso), er=normalizarEstadoEstudo(remota.estudoOcioso);
    const base=String(er.atualizadoEm||'')>String(el.atualizadoEm||'')?er:el;
    if(el.dia===er.dia)base.feitosHoje=Math.max(el.feitosHoje,er.feitosHoje);
    base.total=Math.max(el.total,er.total); base.estudando=false; // processo novo: ninguem esta estudando
    // v218 aviso unico: estudo concluido mais novo vence dos dois lados
    // (copia antiga nao apaga aviso pendente mais novo — ex.: uso local
    // depois do estudo do banco nao esconde o estudo) e estudoVistoEm e
    // o maior dos dois (copia antiga nao ressuscita aviso ja visto;
    // decisao mais nova de visto cobre o estudo mais novo).
    const _concL=String(el.ultimoEstudoConcluidoEm||''), _concR=String(er.ultimoEstudoConcluidoEm||'');
    const _donoEstudo=_concR>_concL?er:el;
    if(_donoEstudo!==base&&_donoEstudo.ultimoResumo){
      base.ultimoTema=_donoEstudo.ultimoTema; base.ultimoResumo=_donoEstudo.ultimoResumo;
      base.fontes=_donoEstudo.fontes; base.ultimoEstudoConcluidoEm=_donoEstudo.ultimoEstudoConcluidoEm;
      base.ultimoAutoteste=_donoEstudo.ultimoAutoteste||base.ultimoAutoteste; // v221
    }
    if(String(er.ultimoEstudoEm||'')>String(base.ultimoEstudoEm||''))base.ultimoEstudoEm=er.ultimoEstudoEm;
    const _atL=String((el.ultimoAutoteste||{}).quando||''), _atR=String((er.ultimoAutoteste||{}).quando||'');
    if(_atR>_atL)base.ultimoAutoteste=er.ultimoAutoteste; else if(_atL>_atR)base.ultimoAutoteste=el.ultimoAutoteste; // v221: autoteste mais novo vence
    const _vistoL=String(el.estudoVistoEm||''), _vistoR=String(er.estudoVistoEm||'');
    base.estudoVistoEm=(_vistoR>_vistoL?_vistoR:_vistoL)||null;
    const _decL=String(el.estudoVistoDecididoEm||''), _decR=String(er.estudoVistoDecididoEm||'');
    base.estudoVistoDecididoEm=(_decR>_decL?_decR:_decL)||null;
    d.estudoOcioso=base;
  }

  // v223: vigilancias do banco: lapide mais nova que a copia vence
  // (removida nao ressuscita), copia mais nova por chave vence, recriada
  // depois da lapide fica e a lapide vencida sai. Teto de 5 ativas.
  for(const e of (remota.vigilanciasApagadas||[])){ if(e&&e.chave)registrarLapide(d,'vigilanciasApagadas',e.chave,{id:e.id},e.at); }
  { const _agoraMerge=new Date();
    let _vigs=vigilanciasDe(d,_agoraMerge);
    for(const bruto of (remota.vigilancias||[])){
      const rv=normalizarVigilancia(bruto,_agoraMerge); if(!rv)continue;
      const ex=_vigs.find(v=>v.chave===rv.chave);
      if(!ex)_vigs.push(rv);
      else if(String(rv.atualizadaEm||'')>String(ex.atualizadaEm||''))_vigs[_vigs.indexOf(ex)]=rv;
    }
    _vigs=_vigs.filter(v=>!(d.vigilanciasApagadas||[]).some(e=>e&&e.chave===v.chave&&e.at&&e.at>=String(v.atualizadaEm||v.criadaEm||'')));
    if(Array.isArray(d.vigilanciasApagadas))d.vigilanciasApagadas=d.vigilanciasApagadas.filter(e=>!(e&&e.at&&_vigs.some(v=>v.chave===e.chave&&String(v.atualizadaEm||v.criadaEm||'')>e.at)));
    d.vigilancias=_vigs.slice(0,VIGILANCIA_MAX_ATIVAS);
  }
  // v236: perguntas pendentes do banco: lapide de cancelamento mais nova
  // que a copia vence (cancelada nao ressuscita), copia mais nova por id
  // vence, e pergunta ja entregue (resultado perg-res-*) nao volta pra fila.
  for(const e of (remota.perguntasCanceladas||[])){ if(e&&e.chave)registrarLapide(d,'perguntasCanceladas',e.chave,{id:e.id},e.at); }
  { const _agoraMergeP=new Date();
    let _pergs=perguntasPendentesDe(d,_agoraMergeP);
    for(const bruto of (remota.perguntasPendentes||[])){
      const rp=normalizarPerguntaPendente(bruto,_agoraMergeP); if(!rp)continue;
      const ex=_pergs.find(p=>p.id===rp.id);
      if(!ex)_pergs.push(rp);
      else if(String(rp.atualizadaEm||'')>String(ex.atualizadaEm||''))_pergs[_pergs.indexOf(ex)]=rp;
    }
    d.perguntasPendentes=_pergs;
    d.perguntasPendentes=perguntasPendentesDe(d,_agoraMergeP); // reaplica lapide/entregue sobre o junto
  }
  // v220: visto de resultado e o maior dos dois lados — copia antiga do
  // banco nao ressuscita aviso ja visto nem apaga visto mais novo local.
  const _resVistoL=String(d.resultadosVistosEm||''), _resVistoR=String(remota.resultadosVistosEm||'');
  if(_resVistoR>_resVistoL)d.resultadosVistosEm=_resVistoR;
  // v140: campo novo que so existe no banco nao some no merge (casa, contas,
  // preferencias futuras). Campo local existente nunca e sobrescrito as cegas.
  for(const chave of Object.keys(remota)){
    if(d[chave]===undefined&&chave!=='versaoMemoria')d[chave]=remota[chave];
  }
  if(Array.isArray(remota.logs)){
    if(!Array.isArray(d.logs))d.logs=[];
    const vistos=new Set(d.logs.map(x=>JSON.stringify(x)));
    for(const log of remota.logs){
      const chave=JSON.stringify(log);
      if(!vistos.has(chave)){ vistos.add(chave); d.logs.push(log); }
    }
    if(d.logs.length>200)d.logs=d.logs.slice(-200);
  }
  d.versaoMemoria=Math.max(d.versaoMemoria||0,remota.versaoMemoria||0);
  return d;
}
export async function sincronizarBancoRemoto(){
  if(!bancoConfigurado())return bancoRemotoStatus();
  try{
    const r=await fetch(DB_URL+'/get/jarves-memoria',{
      headers:{Authorization:'Bearer '+DB_TOKEN},signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw new Error('HTTP '+r.status);
    const j=await r.json();
    _dbUltimaLeitura=new Date().toISOString(); _dbUltimoErro='';
    let remota=null;
    if(j&&j.result){ try{ remota=JSON.parse(j.result); }catch(e){ remota=null; } }
    if(remota&&Array.isArray(remota.facts))save(juntarMemoria(load(),remota));
    else agendarEnvioRemoto(load());
  }catch(e){ _dbUltimoErro=String((e&&e.message)||e).slice(0,120); }
  return bancoRemotoStatus();
}
