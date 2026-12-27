package com.jarves.ia;
import android.content.Intent;
import android.speech.RecognitionService;
import android.speech.SpeechRecognizer;
// v85: servico de reconhecimento exigido pelo papel de assistente.
// A escuta de verdade continua no EscutaService/pagina; aqui so responde erro limpo.
public class ReconhecimentoService extends RecognitionService {
    @Override protected void onStartListening(Intent recognizerIntent, Callback listener) {
        try { listener.error(SpeechRecognizer.ERROR_CLIENT); } catch (Exception ignored) {}
    }
    @Override protected void onCancel(Callback listener) {}
    @Override protected void onStopListening(Callback listener) {}
}
