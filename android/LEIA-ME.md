# Jarves Android — APK compilado (2026-12-27, v80)

App Android de verdade da Jarves, compilado e assinado (`jarves.apk`, 25 KB,
pacote `com.jarves.ia`, Android 8+). Código em Java puro (sem Gradle):
`./compilar-apk.sh saida.apk` com JDK 17 + SDK platform 34/build-tools 34.
O `MainActivity.kt` antigo foi substituído pelo `MainActivity.java`
(apagar o .kt do repo — o push por snapshot não deleta arquivo).

## O que já faz
- Abre a Jarves do Render (WebView com microfone liberado pra página).
- 🫧 Bolinha flutuante sobre outros apps (`BolhaService`, permissão de
  sobreposição): arrasta, toca pra abrir a Jarves, segura pra desligar.
- 👂 Escuta "Jarves" com o app fechado (`EscutaService`): serviço em
  primeiro plano com notificação fixa + botão Desligar, reconhecedor pt-BR
  em loop; ouviu "Jarves" -> vibra, pergunta "O que manda, Senhor Chefe?"
  e executa o comando falado (ou "Jarves, que horas são" numa frase só),
  abrindo a Jarves já com o comando digitado e enviado.

- 🖥️ Ler tela de outros apps (`LerTelaService`, acessibilidade): botão
  "Ler tela" no app; primeira vez abre Acessibilidade pra ele ligar a
  Jarves; depois lê o texto da tela e manda pra Jarves dizer o que fazer.
  Só lê quando ele toca, não grava tela sozinha.

## Instalação (passo do Senhor Chefe)
1. Abrir `jarves.apk`, tocar Instalar (permitir instalar deste app se pedir).
2. Abrir a Jarves, tocar "👂 Escuta Jarves" e permitir o microfone.
3. Tocar "🫧 Bolinha" e permitir "sobre outros apps".
4. Tocar "🖥️ Ler tela" e ligar a Jarves em Acessibilidade (apps instalados).
Ainda NÃO testado no celular dele — primeiro teste é com ele, um passo por vez.

## Falta (próximos degraus)
- Assistente padrão do celular (VoiceInteractionService).
- Casa/eletrodomésticos via Wi-Fi com permissão por aparelho.
- Ícone/adaptive icon e tela própria (hoje é a página do Render dentro do app).
