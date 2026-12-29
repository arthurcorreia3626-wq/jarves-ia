package com.jarves.ia;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Locale;

// Escuta "Jarves" com o app fechado: servico em primeiro plano (notificacao
// fixa visivel + botao Desligar, como o Android exige) ouvindo em pt-BR.
// Ouviu "Jarves" -> vibra, pergunta "O que manda, Senhor Chefe?" e executa
// o comando falado em seguida (ou na mesma frase: "Jarves, que horas sao").
public class EscutaService extends Service implements RecognitionListener {
    public static final String ACAO_PARAR = "com.jarves.ia.PARAR_ESCUTA";
    // v101 modo seguranca (codigo do Manus revisado/adaptado): palavra-chave
    // configuravel pelo dono, escuta local no MESMO servico da palavra
    // "Jarves", notificacao visivel com Desligar. Ao ouvir: vibra, avisa,
    // registra o horario, faz so acoes autorizadas (aparelho permitido) e
    // abre a tela de emergencia com botao Ligar 190 — SEM ligacao automatica.
    public static final String ACAO_SEGURANCA_LIGAR = "com.jarves.ia.SEGURANCA_LIGAR";
    public static final String ACAO_SEGURANCA_DESLIGAR = "com.jarves.ia.SEGURANCA_DESLIGAR";
    public static final String ACAO_DESPROTEGER = "com.jarves.ia.DESPROTEGER";
    private long ultimoAlertaSeguranca = 0L;
    private int falhasSeguidas = 0;
    private SpeechRecognizer reconhecedor;
    private TextToSpeech voz;
    private Handler handler;
    private boolean aguardandoComando = false;
    private boolean falando = false;
    private boolean parado = false;

    @Override public void onCreate() {
        super.onCreate();
        handler = new Handler(Looper.getMainLooper());
        criarCanal();
        startForeground(1, notificacao());
        voz = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
            public void onInit(int status) {
                if (status == TextToSpeech.SUCCESS) {
                    voz.setLanguage(new Locale("pt", "BR"));
                    escolherVozMasculina();
                    voz.setPitch(0.82f);
                    voz.setSpeechRate(1.22f);
                }
            }
        });
        voz.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            public void onStart(String id) { falando = true; }
            public void onDone(String id) { falando = false; handler.postDelayed(ouvir, 300); }
            public void onError(String id) { falando = false; handler.postDelayed(ouvir, 300); }
        });
        reconhecedor = SpeechRecognizer.createSpeechRecognizer(this);
        reconhecedor.setRecognitionListener(this);
        handler.postDelayed(ouvir, 600);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACAO_DESPROTEGER.equals(intent.getAction())) {
            desproteger();
            return START_STICKY;
        }
        if (intent != null && (ACAO_SEGURANCA_LIGAR.equals(intent.getAction())
                || ACAO_SEGURANCA_DESLIGAR.equals(intent.getAction()))) {
            atualizarNotificacao();
            if (!parado && !falando) handler.postDelayed(ouvir, 300);
            return START_STICKY;
        }
        if (intent != null && ACAO_PARAR.equals(intent.getAction())) {
            parado = true;
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    private final Runnable ouvir = new Runnable() {
        public void run() {
            if (parado || falando || reconhecedor == null) return;
            try {
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
                i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
                i.putExtra("android.speech.extra.PREFER_OFFLINE", true);
                i.putExtra("android.speech.extra.SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS", 900);
                i.putExtra("android.speech.extra.SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS", 700);
                i.putExtra("android.speech.extra.SPEECH_INPUT_MINIMUM_LENGTH_MILLIS", 400);
                reconhecedor.startListening(i);
            } catch (Exception e) {
                handler.postDelayed(ouvir, 1500);
            }
        }
    };

    private static String normalizar(String s) {
        String n = Normalizer.normalize(s == null ? "" : s, Normalizer.Form.NFD);
        return n.replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).trim();
    }

    private SharedPreferences prefsSeguranca() {
        return getSharedPreferences("jarves-seguranca", MODE_PRIVATE);
    }

    private boolean segurancaAtiva() {
        return prefsSeguranca().getBoolean("ativa", false);
    }

    private String palavraSeguranca() {
        String p = prefsSeguranca().getString("palavra", "proteja o celeiro");
        return (p == null || p.trim().length() < 3) ? "proteja o celeiro" : p.trim();
    }

    // Variantes comuns do reconhecimento pra palavra padrao; palavra trocada
    // pelo dono vale do jeito que ele escreveu (normalizada, sem acento).
    private boolean contemPalavraChave(String falaNorm) {
        if (!segurancaAtiva()) return false;
        String palavra = normalizar(palavraSeguranca());
        if (falaNorm.contains(palavra)) return true;
        if (palavra.equals("proteja o celeiro")) {
            return falaNorm.contains("protege o celeiro")
                    || falaNorm.contains("proteger o celeiro")
                    || falaNorm.contains("proteja celeiro");
        }
        return false;
    }

    private void ativarProtecao() {
        long agora = System.currentTimeMillis();
        if (agora - ultimoAlertaSeguranca < 10000L) {
            handler.postDelayed(ouvir, 500);
            return;
        }
        ultimoAlertaSeguranca = agora;
        aguardandoComando = false;
        SharedPreferences p = prefsSeguranca();
        String hora = new java.text.SimpleDateFormat("dd/MM/yyyy HH:mm:ss",
                new Locale("pt", "BR")).format(new java.util.Date(agora));
        String historico = p.getString("historico", "");
        String[] linhas = historico.isEmpty() ? new String[0] : historico.split("\n");
        StringBuilder novo = new StringBuilder(hora + " — palavra-chave ouvida");
        for (int i = 0; i < linhas.length && i < 19; i++) novo.append("\n").append(linhas[i]);
        p.edit().putBoolean("protecao", true).putLong("ultimo", agora)
                .putString("historico", novo.toString()).apply();
        vibrarPadrao();
        notificacaoProtecao(agora);
        executarAcoesAutorizadas();
        try {
            Intent tela = new Intent(this, EmergenciaActivity.class);
            tela.putExtra("palavra", palavraSeguranca());
            tela.putExtra("quando", agora);
            tela.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(tela);
        } catch (Exception ignored) { }
        falar("Modo segurança ativado, Senhor Chefe. Tela de emergência aberta. "
                + "Toca em Ligar 190 se precisar da polícia.");
    }

    private void desproteger() {
        prefsSeguranca().edit().putBoolean("protecao", false).apply();
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(101);
        falar("Proteção desligada, Senhor Chefe.");
    }

    // So aparelhos que o dono autorizou na pagina (ja permitidos la):
    // acoes = [{"nome":"luz da sala","endereco":"192.168.0.20","acao":"ligar"}]
    private void executarAcoesAutorizadas() {
        final String bruto = prefsSeguranca().getString("acoes", "[]");
        if (bruto == null || bruto.length() < 10) return;
        new Thread(new Runnable() {
            public void run() {
                try {
                    org.json.JSONArray arr = new org.json.JSONArray(bruto);
                    for (int i = 0; i < arr.length(); i++) {
                        org.json.JSONObject o = arr.optJSONObject(i);
                        if (o == null) continue;
                        String endereco = o.optString("endereco", "");
                        boolean ligar = !"desligar".equals(o.optString("acao", "ligar"));
                        if (!endereco.isEmpty()) PonteCasa.executarEstatico(endereco, ligar);
                    }
                } catch (Exception ignored) { }
            }
        }).start();
    }

    private void vibrarPadrao() {
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v != null) {
                if (Build.VERSION.SDK_INT >= 26)
                    v.vibrate(VibrationEffect.createWaveform(
                            new long[]{0, 300, 150, 300, 150, 500}, -1));
                else v.vibrate(new long[]{0, 300, 150, 300, 150, 500}, -1);
            }
        } catch (Exception ignored) { }
    }

    private void notificacaoProtecao(long quando) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel canal = new NotificationChannel(
                    "alertas", "Alertas de segurança da Jarves",
                    NotificationManager.IMPORTANCE_HIGH);
            canal.setDescription("Modo segurança da casa ativado pela palavra-chave");
            NotificationManager nm0 = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm0 != null) nm0.createNotificationChannel(canal);
        }
        Intent discar = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:190"));
        PendingIntent piDiscar = PendingIntent.getActivity(this, 20, discar,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent desproteger = new Intent(this, EscutaService.class);
        desproteger.setAction(ACAO_DESPROTEGER);
        PendingIntent piDesproteger = PendingIntent.getService(this, 21, desproteger,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent abrir = new Intent(this, EmergenciaActivity.class);
        abrir.putExtra("palavra", palavraSeguranca());
        abrir.putExtra("quando", quando);
        PendingIntent piAbrir = PendingIntent.getActivity(this, 22, abrir,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, "alertas")
                : new Notification.Builder(this);
        Notification n = b.setContentTitle("🛡️ Modo segurança ativado")
                .setContentText("Ouvi a palavra-chave. Toca pra abrir a tela de emergência.")
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setContentIntent(piAbrir)
                .addAction(android.R.drawable.ic_menu_call, "Ligar 190", piDiscar)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel,
                        "Desligar proteção", piDesproteger)
                .setCategory(Notification.CATEGORY_ALARM)
                .setPriority(Notification.PRIORITY_HIGH)
                .setAutoCancel(true)
                .build();
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(101, n);
    }

    private void atualizarNotificacao() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(1, notificacao());
        } catch (Exception ignored) { }
    }

    private void tratarFala(String falaOriginal) {
        String fala = normalizar(falaOriginal);
        // Palavra-chave de seguranca ganha de tudo (so resultado FINAL,
        // nunca parcial: parcial dispara falso alarme facil).
        if (contemPalavraChave(fala)) { ativarProtecao(); return; }
        if (aguardandoComando) {
            aguardandoComando = false;
            if (!fala.isEmpty()) executar(falaOriginal.trim());
            else handler.postDelayed(ouvir, 300);
            return;
        }
        int pos = Math.max(fala.indexOf("jarves"), fala.indexOf("jarvis"));
        if (pos < 0) { handler.postDelayed(ouvir, 300); return; }
        vibrar();
        String resto = fala.substring(pos + 6).replaceAll("^[\\s,.:;!?-]+", "").trim();
        if (resto.length() >= 3) {
            executar(resto);
        } else {
            aguardandoComando = true;
            falar("O que manda, Senhor Chefe?");
            handler.postDelayed(new Runnable() {
                public void run() {
                    if (aguardandoComando) { aguardandoComando = false; handler.postDelayed(ouvir, 200); }
                }
            }, 12000);
        }
    }

    private void executar(String comando) {
        // v83: se a bolinha tem permissao, o comando abre o painel por cima
        // da tela atual, sem interromper o que o Senhor Chefe esta fazendo.
        if (Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this)) {
            Intent i = new Intent(this, BolhaService.class);
            i.putExtra("cmd", comando);
            startService(i);
        } else {
            Intent i = new Intent(this, MainActivity.class);
            i.putExtra("cmd", comando);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(i);
        }
        handler.postDelayed(ouvir, 2500);
    }

    // Voz de mordomo: prefere voz masculina pt-BR do aparelho; feminina vai pro fim.
    private void escolherVozMasculina() {
        try {
            Voice melhor = null;
            int melhorPontos = Integer.MIN_VALUE;
            for (Voice v : voz.getVoices()) {
                Locale loc = v.getLocale();
                if (loc == null || !"pt".equals(loc.getLanguage())) continue;
                String nome = normalizar(v.getName());
                int pontos = 0;
                if ("BR".equals(loc.getCountry())) pontos += 50;
                if (nome.matches(".*(^|[^a-z])(male|masculin[oa]|homem)([^a-z]|$).*")
                        || nome.matches(".*(antonio|donato|fabio|humberto|julio|nicolau|valerio|felipe|rafael|daniel|ricardo|bruno|carlos|paulo|lucas|thiago|gabriel|miguel|pedro|joao|marcos|andre|fernando|rodrigo|diego|leandro|vinicius|eduardo|gustavo|henrique|alexandre|roberto|sergio|jorge|luiz|francisco|manuel).*"))
                    pontos += 600;
                else if (nome.matches(".*(^|[^a-z])(female|feminin[oa]|mulher)([^a-z]|$).*")
                        || nome.matches(".*(francisca|thalita|brenda|elza|giovanna|leila|leticia|manuela|yara|luciana|camila|vitoria|fernanda|maria|julia|beatriz|larissa|amanda|patricia|aline|carla|renata|tatiane|vanessa|priscila|debora|raquel|simone|adriana|cristina|fabiana|mariana|gabriela|natalia|ines|joana|marta|rita|sofia|helena|alice|laura|clara).*"))
                    pontos -= 600;
                if (nome.contains("natural") || nome.contains("neural")) pontos += 60;
                if (nome.contains("google")) pontos += 40;
                if (!v.isNetworkConnectionRequired()) pontos += 10;
                if (pontos > melhorPontos) { melhorPontos = pontos; melhor = v; }
            }
            if (melhor != null) voz.setVoice(melhor);
        } catch (Exception ignored) { }
    }

    private void falar(String texto) {
        if (voz != null) voz.speak(texto, TextToSpeech.QUEUE_FLUSH, null, "jarves");
        else handler.postDelayed(ouvir, 300);
    }

    private void vibrar() {
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v != null) {
                if (Build.VERSION.SDK_INT >= 26)
                    v.vibrate(VibrationEffect.createOneShot(180, VibrationEffect.DEFAULT_AMPLITUDE));
                else v.vibrate(180);
            }
        } catch (Exception ignored) { }
    }

    public void onResults(Bundle results) {
        falhasSeguidas = 0;
        ArrayList<String> lista = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (lista != null && !lista.isEmpty()) {
            for (String alt : lista) {
                if (contemPalavraChave(normalizar(alt))) { ativarProtecao(); return; }
            }
            String escolhida = lista.get(0);
            for (String alt : lista) {
                String n = normalizar(alt);
                if ((n.contains("jarves") || n.contains("jarvis")) && !normalizar(escolhida).contains("jarv")) escolhida = alt;
            }
            tratarFala(escolhida);
        }
        else handler.postDelayed(ouvir, 300);
    }

    public void onError(int error) {
        if (parado) return;
        long espera;
        if (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY
                || error == SpeechRecognizer.ERROR_CLIENT) {
            espera = 2000;
        } else if (error == SpeechRecognizer.ERROR_NO_MATCH
                || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
            espera = 400;
        } else {
            falhasSeguidas++;
            int expoente = Math.min(falhasSeguidas, 5);
            espera = Math.min(30000L, 1000L * (1L << expoente));
        }
        handler.postDelayed(ouvir, espera);
    }

    public void onReadyForSpeech(Bundle params) { falhasSeguidas = 0; }
    public void onBeginningOfSpeech() { }
    public void onRmsChanged(float rmsdB) { }
    public void onBufferReceived(byte[] buffer) { }
    public void onEndOfSpeech() { }
    public void onPartialResults(Bundle partialResults) {
        // v96: parcial acorda mais cedo (vibra) sem executar frase cortada;
        // o comando só roda no resultado final, que chega mais rápido com
        // o silêncio de fechamento menor configurado no ouvir.
        try {
            ArrayList<String> lista = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (lista != null && !lista.isEmpty()) {
                String fala = normalizar(lista.get(0));
                if (!aguardandoComando && (fala.contains("jarves") || fala.contains("jarvis"))) vibrar();
            }
        } catch (Exception ignored) { }
    }
    public void onEvent(int eventType, Bundle params) { }

    private void criarCanal() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel canal = new NotificationChannel(
                    "escuta", "Escuta Jarves", NotificationManager.IMPORTANCE_LOW);
            canal.setDescription("Jarves escutando a palavra de ativação");
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(canal);
        }
    }

    private Notification notificacao() {
        Intent parar = new Intent(this, EscutaService.class);
        parar.setAction(ACAO_PARAR);
        PendingIntent piParar = PendingIntent.getService(this, 2, parar,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent abrir = new Intent(this, MainActivity.class);
        PendingIntent piAbrir = PendingIntent.getActivity(this, 3, abrir,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, "escuta")
                : new Notification.Builder(this);
        return b.setContentTitle(segurancaAtiva()
                        ? "Jarves escutando + modo segurança" : "Jarves escutando")
                .setContentText(segurancaAtiva()
                        ? "Escuta local ligada: palavra “Jarves” e tua palavra-chave de segurança. Nada é gravado nem enviado."
                        : "Fala “Jarves” que eu acordo, Senhor Chefe.")
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentIntent(piAbrir)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Desligar escuta", piParar)
                .setOngoing(true)
                .build();
    }

    @Override public void onDestroy() {
        parado = true;
        if (reconhecedor != null) { reconhecedor.destroy(); reconhecedor = null; }
        if (voz != null) { voz.shutdown(); voz = null; }
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
