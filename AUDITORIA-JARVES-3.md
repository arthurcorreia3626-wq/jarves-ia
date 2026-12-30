# JARVES 3.0 — Auditoria atualizada (2026-12-30, v230: velocidade + não repetir)

Aparelho: Samsung Galaxy A07, 4GB RAM. Só grátis/open-source. Nada removido,
nada fingido, sem senha/chave/pagamento/movimentar dinheiro.
Base conferida ao vivo em 2026-12-30 ~19:05–19:15 (America/Sao_Paulo):
local estava v224 e `/health` ao vivo v224; no meio da rodada outra frente
subiu a local pra v225 (conferência da vigilância sem estourar o tempo) sem
ainda ir ao ar — esta fatia entrou como **v226 levando a v225 junto**, sem
apagar nada. Percentual honesto: **~46/100** (sem inflar; esta fatia é
desempenho/auditoria, não fecha o núcleo).

## Tabela Área | Estado | Problema | Correção

| Área | Estado (fato v224/v225/v226) | Problema | Correção |
|---|---|---|---|
| Inteligência | Gemini ativo (`gemini-3.5-flash` no `/health`); pesquisa com fontes antes de responder fato (v222), conferência da vigilância confirmando fontes (v224) e sem estourar o tempo (v225); estudo ocioso máx. 6/dia (v217); fio de conversa e anti-repetição (v215). Groq **não** configurado (`groq:false` no health). | Sem fallback Groq; resposta ainda pode repetir/errar no uso real dele; estudo não é 24h (Render grátis dorme sem tráfego). | Groq só com a chave dele no Render (nunca no chat). Manter pesquisa-com-fontes e não inventar fonte/mudança. Testar lógica/repetição no aparelho dele antes de anunciar. |
| Interface | Página única (~637 KB servidos, ~0,92s no teste de 30/12), robô em cima/objeto embaixo, fundo parado, atalhos, ajuda; versão da página injetada pelo servidor (página=servidor). | Página pesada pra celular fraco; sem controle de qualidade visual até a v225. | **v226:** modos Econômica/Equilibrada/Alta reais (abaixo), atalho 🎚️ Qualidade, ajuda atualizada. Layout intacto. |
| 3D / Holograma | Canvas 2D + modelos/peças reais nomeadas, explodir/montar, giro com volume, foto fotorealista em cenas; pausa com `document.hidden`; antes FPS fixo ~20 parado/60 no toque, 42 partículas do palco + 26 do projetor, `shadowBlur` em 9 pontos, canvas sempre 1x. | Custo fixo no A07 4GB; sombra/blur caros; sem modo leve nem modo bonito. | **v226:** comando `qualidade economica/equilibrada/alta` (padrão Equilibrada = comportamento anterior), guardado no aparelho e aplicado na hora: partículas 10/42/80 (projetor 8/26/48), FPS parado 10/20/30 e no toque 30/60/60, resolução do canvas 0,66x/1x/até 1,5x, `shadowBlur` zerado na Econômica e 1,6x na Alta, blur/sombras CSS desligados na Econômica e reforçados na Alta. Falta ele confirmar no A07. |
| Voz | Voz masculina neural pt-BR Antonio no servidor (msedge-tts) + fallback voz do aparelho; escuta "Jarves" com a página aberta. | Ele disse não ouvir áudio nenhum no aparelho (29/12); frase nova sem cache espera segundos e a rota grátis às vezes falha. | Não anunciar voz pronta sem ele ouvir no A07. Manter fallback e medir tempo real; APK/permissões dependem do teste dele. |
| Memória | Memória contínua (episódios/preferências/correções) com sync aparelho↔servidor e restauração após restart do Render (v219); resultado entregue uma vez (v220); lápides que não ressuscitam (v211–v216). Persistência externa **não** configurada: health `local-degradado`. | Sem banco permanente, restart do Render apaga o servidor e depende da cópia do aparelho sincronizar ao abrir. | Banco só com `JARVES_DB_URL`/`JARVES_DB_TOKEN` dele no Render. Até lá, dizer o limite sem fingir permanência. |
| Android | APK real **v227** baixável em `/jarves.apk` (bolinha, ler tela, assistente, escuta, alarme, casa, segurança); PWA instalada no aparelho dele. `/auditoria` dizia "APK v173" (velho). | APK v227 alinhado com a página (v228) e **sem teste/instalação confirmados no A07**; bolinha sobre outros apps/ler tela dependem de permissões dele. | **v228:** APK recompilado v227 (versionCode 227, assinado/verificado), versões internas reais, pararAudio para a voz nativa, textos v173→v227. Falta ele instalar/testar o APK v227 com permissões e "testa celular". |
| Backend | Node ESM/Express, `index.js` ~7.475 linhas; rate-limit, mesma origem, bloqueio financeiro e confirmação Google no servidor; vigilâncias máx. 5 ativas/4 conferências-dia (v223–v225); health/auditoria/diagnóstico sem segredo. Google aguardando client no Render; câmeras Mibo sem vínculo real. | Monolito grande; Google/Groq/banco aguardando valores só no Render; câmera exige app oficial/QR/senha Wi-Fi dele. | Nada de senha/chave no chat: valores só no Render/tela oficial. Câmeras só pelo Mibo oficial. Etapas restantes do Master por fatias testadas. |

## O que entrou nesta fatia (v226)

- Modos de qualidade gráfica reais (tabela 3D acima), comando no chat da
  página + atalho + ajuda; `qualidade` sozinha mostra o modo atual.
- Servidor responde o comando com honestidade: quem muda o gráfico é a
  página no aparelho (pelo servidor não muda o celular dele).
- `/auditoria` atualizado (etapas 1+3, APK v176, Groq/banco aguardando).
- v225 da rodada concorrente preservada e subida junto, testada.

## Falta honesto (decisão: NÃO PRONTO)

APK v227 instalado/testado no A07 (permissões, "testa celular"); voz ouvida
no aparelho; qualidade/holograma confirmados por ele no A07; banco
permanente, Groq e Google com valores só no Render; câmeras vinculadas no
Mibo oficial; etapas restantes do Prompt Master. Percentual ~46/100.


## v230 (2026-12-30 noite): velocidade + não repetir

Medido ao vivo na v229: saudação/conta iam ao Gemini (1,5–3,7s) e
voltavam terminando “Qual é o próximo passo?” quase sempre; fato
histórico estável disparava pesquisa e travou 38,9s; continuação
“e isso vezes 2?” respondeu errado. Correção: `resposta-rapida.js`
local determinístico (saudação/agradecimento/despedida/hora/data/conta
falada e continuação pelo último resultado) responde na hora;
`limparRepeticao` corta a frase-muleta final e sentença duplicada;
`pesquisa.js` não pesquisa fato histórico estável sem pedido explícito
ou sinal recente; timeout de pesquisa 35s→20s; teto menor de tokens em
pergunta simples; `latency_ms` honesto do pedido inteiro. Percentual
segue ~46/100 (ganho de núcleo em velocidade/lógica, mas voz/APK/casa/
contas continuam abertos — não inflar).
