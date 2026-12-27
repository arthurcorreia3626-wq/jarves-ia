package com.jarves.ia;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Vibrator;

// Alarme da Jarves tocando (v84): mesmo com o app fechado, na hora marcada
// vibra, toca o som de despertador, mostra notificacao em tela cheia e
// abre a Jarves ja avisando. So le o rotulo que o Senhor Chefe marcou.
public class AlarmeReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context ctx, Intent intent) {
        long at = intent.getLongExtra("at", 0);
        String rotulo = intent.getStringExtra("rotulo");
        if (rotulo == null) rotulo = "";
        PonteAlarme.esquecer(ctx, at, rotulo);

        String texto = rotulo.length() > 0 ? rotulo : "Chegou a hora, Senhor Chefe.";

        try {
            Vibrator v = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null) v.vibrate(new long[]{0, 500, 200, 500, 200, 800}, -1);
        } catch (Exception ignored) { }

        try {
            Uri som = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (som == null) som = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            Ringtone toque = RingtoneManager.getRingtone(ctx, som);
            if (toque != null) {
                if (Build.VERSION.SDK_INT >= 28) {
                    toque.setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build());
                }
                toque.play();
            }
        } catch (Exception ignored) { }

        Intent abrir = new Intent(ctx, MainActivity.class);
        abrir.putExtra("cmd", "alarme tocou: " + texto);
        abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(ctx, 8402, abrir, flags);

        NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel canal = new NotificationChannel(
                    "jarves-alarmes", "Alarmes da Jarves",
                    NotificationManager.IMPORTANCE_HIGH);
            canal.setDescription("Alarmes que o Senhor Chefe marca na Jarves");
            canal.enableVibration(true);
            nm.createNotificationChannel(canal);
        }
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(ctx, "jarves-alarmes")
                : new Notification.Builder(ctx);
        b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("⏰ ALARME, Senhor Chefe!")
                .setContentText(texto)
                .setCategory(Notification.CATEGORY_ALARM)
                .setPriority(Notification.PRIORITY_MAX)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .setFullScreenIntent(pi, true);
        nm.notify(8403, b.build());
    }
}
