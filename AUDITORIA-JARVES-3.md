# JARVES 3.0 — Etapa 1: Auditoria (2026-12-29, v169)
Aparelho: Samsung Galaxy A07, 4GB RAM. Grátis/open-source. Nada removido.

## Inventário
- index.js (~6.700 linhas): servidor Node ESM/Express, página, holograma, comandos, voz, casa, Google, tarefas/rotinas.
- memory.js: memória local atômica + backup + banco externo opcional (retry/merge).
- holo-assets.js / holo-obj-assets.js / public/holo: cenas e objetos fotorealistas.
- android/: bolinha, ler tela, assistente padrão, escuta, alarme, casa, segurança, diagnóstico. APK real v154.
- testes.mjs (11) + testes-memoria-remota.mjs (6).

## Defeito corrigido nesta etapa
Deriva de versão: /health v168, /diagnostico e /ias v167, cache SW v167, topo v168 — celular podia ficar em versão velha e a Jarves mentir a versão. Correção: fonte única VERSAO_JARVES no servidor (v169) usada em health/diagnostico/ias/auditoria, cache jarves-v169, topo v169. Nova rota GET /auditoria com inventário/checklist (sem segredo).

## Checklist
- FEITO: holograma fundo limpo/só objeto move; resposta direta; memória/tarefas/rotinas/etapas; voz masculina c/ fallback; casa guiada c/ permissão; Google OAuth c/ aprovação; segurança rate-limit/origem/headers.
- PARCIAL: memória permanente externa, Groq e Google aguardam valores só no Render; APK v154 atrás da página.
- PENDENTE: teste físico completo no A07; câmeras vinculadas de verdade; etapas 2-10 do Prompt Master.
- BLOQUEADO EXTERNO: registro câmera Mibo exige app oficial/QR/senha Wi-Fi dele.

## Testes
Executado/aprovado: node --check, npm test 11/11+6/6, local /health /auditoria /ias topo v169. Físico: pendente no A07 dele.
Próxima ação: etapa 2 core/IA (adapters) sem remover nada.
