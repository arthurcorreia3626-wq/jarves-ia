package com.jarves.ia;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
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
                    voz.setPitch(0.9f);
                    voz.setSpeechRate(0.98f);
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

    private void tratarFala(String falaOriginal) {
        String fala = normalizar(falaOriginal);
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
        ArrayList<String> lista = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (lista != null && !lista.isEmpty()) {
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
        long espera = (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY
                || error == SpeechRecognizer.ERROR_CLIENT) ? 1200 : 500;
        handler.postDelayed(ouvir, espera);
    }

    public void onReadyForSpeech(Bundle params) { }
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
        return b.setContentTitle("Jarves escutando")
                .setContentText("Fala “Jarves” que eu acordo, Senhor Chefe.")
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
