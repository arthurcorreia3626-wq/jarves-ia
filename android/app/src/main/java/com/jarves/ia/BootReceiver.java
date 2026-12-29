package com.jarves.ia;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

// Se o celular reiniciar, os alarmes marcados na Jarves voltam sozinhos
// pro AlarmManager (v84) — o Senhor Chefe nao perde alarme por reiniciar.
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context ctx, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            PonteAlarme.reagendarTodos(ctx);
            AvisoTarefasReceiver.agendar(ctx);
        }
    }
}
