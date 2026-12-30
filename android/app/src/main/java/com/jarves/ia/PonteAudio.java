package com.jarves.ia;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import java.util.ArrayList;
import java.util.Locale;
import java.util.Set;

// Ponte de audio nativa (v130): o WebView do Android NAO tem
// webkitSpeechRecognition (so o Chrome tem), entao o botao "Audio" da
// pagina nao captava nada dentro do app. Aqui o reconhecimento e o
// SpeechRecognizer do proprio Android, com a permissao de microfone
// pedida na hora, e o resultado volta pra pagina por callback JS.
// Tambem tem voz nativa (TextToSpeech pt-BR) como reserva: se o audio
// do servidor nao tocar no WebView, a resposta sai pela voz do aparelho
// em vez de ficar muda.
public class PonteAudio {
    private final Context ctx;
    private final Activity activity; // pode ser null no painel da bolha
    private final WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private SpeechRecognizer reconhecedor;
    private TextToSpeech vozNativa;
    private boolean vozPronta = false;
    private String falaPendente;

    public PonteAudio(Context ctx, Activity activity, WebView web) {
        this.ctx = ctx.getApplicationContext();
        this.activity = activity;
        this.web = web;
    }

    private void js(final String codigo) {
        main.post(new Runnable() {
            public void run() {
                try { if (web != null) web.evaluateJavascript(codigo, null); }
                catch (Exception ignored) {}
            }
        });
    }

    private static String aspas(String s) {
        if (s == null) s = "";
        return "'" + s.replace("\\", "\\\\").replace("'", "\\'")
                .replace("\n", " ").replace("\r", " ") + "'";
    }

    @JavascriptInterface
    public String ouvirUmaVez() {
        if (ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            if (activity != null) {
                activity.requestPermissions(
                        new String[]{Manifest.permission.RECORD_AUDIO}, 7);
            }
            js("window.__jarvesAudioErro&&window.__jarvesAudioErro('permissao')");
            return "permissao";
        }
        if (!SpeechRecognizer.isRecognitionAvailable(ctx)) {
            js("window.__jarvesAudioErro&&window.__jarvesAudioErro('indisponivel')");
            return "indisponivel";
        }
        main.post(new Runnable() {
            public void run() {
                try {
                    if (reconhecedor != null) {
                        try { reconhecedor.destroy(); } catch (Exception ignored) {}
                    }
                    reconhecedor = SpeechRecognizer.createSpeechRecognizer(ctx);
                    reconhecedor.setRecognitionListener(new RecognitionListener() {
                        public void onReadyForSpeech(Bundle p) {
                            js("window.__jarvesAudioPronto&&window.__jarvesAudioPronto()");
                        }
                        public void onBeginningOfSpeech() {}
                        public void onRmsChanged(float rms) {}
                        public void onBufferReceived(byte[] b) {}
                        public void onEndOfSpeech() {}
                        public void onError(int erro) {
                            js("window.__jarvesAudioErro&&window.__jarvesAudioErro('"
                                    + erro + "')");
                        }
                        public void onResults(Bundle r) {
                            ArrayList<String> lista = r.getStringArrayList(
                                    SpeechRecognizer.RESULTS_RECOGNITION);
                            String frase = (lista != null && !lista.isEmpty())
                                    ? lista.get(0) : "";
                            js("window.__jarvesAudioResultado&&"
                                    + "window.__jarvesAudioResultado(" + aspas(frase) + ")");
                        }
                        public void onPartialResults(Bundle r) {
                            ArrayList<String> lista = r.getStringArrayList(
                                    SpeechRecognizer.RESULTS_RECOGNITION);
                            if (lista != null && !lista.isEmpty()) {
                                js("window.__jarvesAudioParcial&&"
                                        + "window.__jarvesAudioParcial("
                                        + aspas(lista.get(0)) + ")");
                            }
                        }
                        public void onEvent(int t, Bundle p) {}
                    });
                    Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                            RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
                    i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                    i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
                    reconhecedor.startListening(i);
                } catch (Exception e) {
                    js("window.__jarvesAudioErro&&window.__jarvesAudioErro('falha')");
                }
            }
        });
        return "ok";
    }

    @JavascriptInterface
    public String pararAudio() {
        main.post(new Runnable() {
            public void run() {
                try { if (reconhecedor != null) reconhecedor.stopListening(); }
                catch (Exception ignored) {}
                // v227: "parar" para tambem a voz nativa falando,
                // nao so o reconhecedor de voz.
                try { if (vozNativa != null) vozNativa.stop(); }
                catch (Exception ignored) {}
            }
        });
        return "ok";
    }

    @JavascriptInterface
    public String falarNativo(final String texto) {
        if (texto == null || texto.trim().length() == 0) return "vazio";
        main.post(new Runnable() {
            public void run() {
                try {
                    if (vozNativa == null) {
                        falaPendente = texto;
                        vozNativa = new TextToSpeech(ctx,
                                new TextToSpeech.OnInitListener() {
                            public void onInit(int status) {
                                if (status == TextToSpeech.SUCCESS) {
                                    vozPronta = true;
                                    try {
                                        vozNativa.setLanguage(new Locale("pt", "BR"));
                                        escolherVozMasculina();
                                        vozNativa.setPitch(0.82f);
                                        vozNativa.setSpeechRate(1.22f);
                                    } catch (Exception ignored) {}
                                    if (falaPendente != null) {
                                        falarAgora(falaPendente);
                                        falaPendente = null;
                                    }
                                }
                            }
                        });
                    } else if (vozPronta) {
                        falarAgora(texto);
                    } else {
                        falaPendente = texto;
                    }
                } catch (Exception ignored) {}
            }
        });
        return "ok";
    }

    private void falarAgora(String texto) {
        try {
            vozNativa.speak(texto, TextToSpeech.QUEUE_ADD, null,
                        "jarves-v227-" + System.currentTimeMillis());
        } catch (Exception ignored) {}
    }

    private void escolherVozMasculina() {
        try {
            Set<Voice> vozes = vozNativa.getVoices();
            if (vozes == null) return;
            Voice melhor = null;
            for (Voice v : vozes) {
                String nome = (v.getName() == null ? "" : v.getName()).toLowerCase();
                boolean pt = v.getLocale() != null
                        && "pt".equals(v.getLocale().getLanguage());
                if (!pt) continue;
                if (nome.contains("male") || nome.contains("masculin")
                        || nome.contains("-b") || nome.contains("-d")) {
                    melhor = v;
                    break;
                }
                if (melhor == null) melhor = v;
            }
            if (melhor != null) vozNativa.setVoice(melhor);
        } catch (Exception ignored) {}
    }
}
