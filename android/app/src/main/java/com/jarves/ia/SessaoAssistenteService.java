package com.jarves.ia;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.service.voice.VoiceInteractionSession;
import android.service.voice.VoiceInteractionSessionService;
// v85: quando o Senhor Chefe chama o assistente (gesto/botao), abre a Jarves.
public class SessaoAssistenteService extends VoiceInteractionSessionService {
    @Override public VoiceInteractionSession onNewSession(Bundle args) {
        return new VoiceInteractionSession(this) {
            @Override public void onShow(Bundle a, int flags) {
                super.onShow(a, flags);
                Context ctx = getContext();
                Intent i = new Intent(ctx, MainActivity.class);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                i.putExtra("assistente", true);
                ctx.startActivity(i);
                finish();
            }
        };
    }
}
