# Jarves Android (próxima etapa)
App Android que abre https://jarves-ia.onrender.com e adiciona:
- bolinha flutuante sobre outros apps (permissão do Senhor Chefe)
- ler tela em tempo real (permissão de acessibilidade/captura)
- pesquisar aparelhos no Wi-Fi e pedir permissão por aparelho
- assistente padrão do celular
- alarme, ligar, abrir apps de verdade

## Escuta "Jarves" sempre ligada (pedido 2026-12-27)
Na página/PWA (v78) a escuta funciona com a Jarves aberta: "ativar escuta" ->
falar "Jarves" -> bolinha acende -> "O que manda, Senhor Chefe?" -> comando
executado; "ler minha tela" pede permissão de compartilhamento na hora.
Com o app fechado / sobre outros apps, o Android exige app de verdade:
1. Foreground service com microfone (permissão RECORD_AUDIO + notificação fixa
   visível "Jarves escutando" + botão desligar) detectando a palavra Jarves.
2. Sobreposição (SYSTEM_ALERT_WINDOW) pra bolinha sobre outros apps.
3. MediaProjection (permissão na hora) ou acessibilidade pra ler tela de
   outros apps; assistente padrão via VoiceInteractionService.
Próximo passo exato: compilar este scaffold num APK instalável com o
foreground service de escuta e a bolinha, testar no celular do Senhor Chefe
com as permissões dele, um passo por vez.
