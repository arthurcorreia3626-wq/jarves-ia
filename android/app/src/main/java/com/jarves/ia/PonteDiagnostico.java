package com.jarves.ia;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.role.RoleManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.speech.SpeechRecognizer;
import android.webkit.JavascriptInterface;

// v140: diagnostico somente leitura do celular. Nao pede permissao, nao abre
// microfone, nao liga bolinha/alarme e nao le tela; so informa o estado real
// das permissoes e servicos para o comando "testa celular" dar um passo unico.
public class PonteDiagnostico {
    private final Context ctx;

    public PonteDiagnostico(Context ctx) { this.ctx = ctx.getApplicationContext(); }

    private boolean permitido(String permissao) {
        return Build.VERSION.SDK_INT < 23
                || ctx.checkSelfPermission(permissao) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean acessibilidadeLigada() {
        if (LerTelaService.instancia != null) return true;
        try {
            String ligados = Settings.Secure.getString(ctx.getContentResolver(),
                    Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            if (ligados == null) return false;
            String esperado = new ComponentName(ctx, LerTelaService.class).flattenToString();
            String curto = ctx.getPackageName() + "/.LerTelaService";
            return ligados.contains(esperado) || ligados.contains(curto);
        } catch (Exception e) {
            return false;
        }
    }

    private boolean assistentePadrao() {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                RoleManager rm = (RoleManager) ctx.getSystemService(Context.ROLE_SERVICE);
                return rm != null && rm.isRoleHeld(RoleManager.ROLE_ASSISTANT);
            }
        } catch (Exception ignored) {}
        return false;
    }

    private String rede() {
        try {
            ConnectivityManager cm = (ConnectivityManager)
                    ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return "desconhecida";
            Network rede = cm.getActiveNetwork();
            if (rede == null) return "sem rede";
            NetworkCapabilities cap = cm.getNetworkCapabilities(rede);
            if (cap == null) return "desconhecida";
            if (cap.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) return "Wi-Fi";
            if (cap.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) return "dados moveis";
            if (cap.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) return "cabo";
            return "outra";
        } catch (Exception e) {
            return "desconhecida";
        }
    }

    @JavascriptInterface
    public String estadoCelular() {
        String versao = "v152";
        long codigo = 140;
        try {
            PackageInfo info = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            if (info.versionName != null) versao = info.versionName;
            codigo = Build.VERSION.SDK_INT >= 28
                    ? info.getLongVersionCode() : info.versionCode;
        } catch (Exception ignored) {}

        boolean notificacoes = true;
        try {
            NotificationManager nm = (NotificationManager)
                    ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            notificacoes = nm != null && nm.areNotificationsEnabled()
                    && (Build.VERSION.SDK_INT < 33
                    || permitido(Manifest.permission.POST_NOTIFICATIONS));
        } catch (Exception ignored) {}

        boolean alarmeExato = true;
        try {
            if (Build.VERSION.SDK_INT >= 31) {
                AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
                alarmeExato = am != null && am.canScheduleExactAlarms();
            }
        } catch (Exception ignored) {}

        boolean bateriaLivre = false;
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            bateriaLivre = pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        } catch (Exception ignored) {}

        return "{"
                + "\"versaoApp\":\"" + versao + "\","
                + "\"codigoApp\":" + codigo + ","
                + "\"android\":" + Build.VERSION.SDK_INT + ","
                + "\"rede\":\"" + rede() + "\","
                + "\"microfone\":" + permitido(Manifest.permission.RECORD_AUDIO) + ","
                + "\"notificacoes\":" + notificacoes + ","
                + "\"sobreposicao\":" + (Build.VERSION.SDK_INT < 23
                        || Settings.canDrawOverlays(ctx)) + ","
                + "\"acessibilidade\":" + acessibilidadeLigada() + ","
                + "\"reconhecimentoVoz\":" + SpeechRecognizer.isRecognitionAvailable(ctx) + ","
                + "\"alarmeExato\":" + alarmeExato + ","
                + "\"assistentePadrao\":" + assistentePadrao() + ","
                + "\"bateriaSemRestricao\":" + bateriaLivre
                + "}";
    }
}
