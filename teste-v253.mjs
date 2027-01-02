// v253: autonomia no servidor com fila real, sem inventar.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { comandoNucleoServidor } from './sistemas.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v253',fonte.includes("const VERSAO_JARVES='v253'"));
confere('package 1.0.253',pkg.version==='1.0.253');
confere('um robo so intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
const aut={pendentes:2,trabalhando:true,atual:'pesquisar preco',agendadas:1,proximaAgendada:'2027-01-02T10:00:00.000Z',
  tarefas:['pesquisar preco','resumo do dia'],rotinas:[{hora:'07:00',item:'resumo',pausada:false}],rotinasTotal:1,
  resultadosNaoVistos:1,vigilancias:2,perguntasPendentes:0,estudo:{feitosHoje:1,maxDia:6,estudando:false}};
const est={versao:'v253',geminiAtivo:true,groqAtiva:false,bancoPermanente:false,googleConfigurado:false,googleConectado:false,apkVersao:'v227',autonomia:aut};
const t=comandoNucleoServidor('minhas tarefas',est);
confere('tarefas reais',t.tipo==='autonomia-tarefas'&&t.reply.includes('2 pendente')&&t.reply.includes('pesquisar preco')&&t.reply.includes('1 resultado'));
confere('resultados reais',comandoNucleoServidor('resultados',est).reply.includes('1 resultado'));
confere('rotinas reais',comandoNucleoServidor('minhas rotinas',est).reply.includes('07:00'));
const r=comandoNucleoServidor('o que tu faz sozinha',est);
confere('resumo autonomia',r.tipo==='autonomia-resumo'&&r.reply.includes('vigilâncias ativas: 2')&&r.reply.includes('1/6'));
confere('sem fila nao inventa',comandoNucleoServidor('minhas tarefas',{...est,autonomia:null}).reply.includes('Não vou inventar'));
confere('fila vazia honesta',comandoNucleoServidor('minhas rotinas',{...est,autonomia:{...aut,rotinas:[],rotinasTotal:0}}).reply.includes('Nenhuma rotina'));
confere('pergunta normal nao sequestra',comandoNucleoServidor('qual a capital do Japão',est)===null);
confere('generico nao sequestra',comandoNucleoServidor('o que e uma tarefa',est)===null);
confere('nucleo anterior intacto',comandoNucleoServidor('meus emails',est)?.tipo==='google-leitura'&&comandoNucleoServidor('ajuda',est)?.tipo==='ajuda');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v253-'));const porta=18756;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:'',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let k=0;k<40&&!health;k++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v253',!!health&&health.versao==='v253',health&&health.versao);
  for(const m of ['minhas tarefas','resultados','minhas rotinas','o que tu faz sozinha']){
    const chat=await (await fetch('http://127.0.0.1:'+porta+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:m})})).json();
    confere('chat local: '+m,chat.provider==='local',String(chat.reply).slice(0,80));
  }
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina v253',pagina.includes('v253'));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;console.log(e.message);}
  confere('script pagina sintaxe',ok);
}finally{filho.kill('SIGKILL');}
console.log(total+' testes, '+falhas+' falhas');
process.exit(falhas?1:0);
