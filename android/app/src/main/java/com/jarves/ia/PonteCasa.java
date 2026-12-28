package com.jarves.ia;

import android.content.Context;
import android.net.DhcpInfo;
import android.net.wifi.WifiManager;
import android.webkit.JavascriptInterface;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

// Ponte pagina -> Android (v94): descoberta de aparelhos no Wi-Fi de casa.
// A pagina chama JarvesCasa.descobrir() e depois le JarvesCasa.resultado()
// de tempos em tempos: "rodando" enquanto varre, ou um JSON com os aparelhos
// achados [{"ip":"192.168.0.10","portas":[80,8080],"roteador":false}].
// Varre a faixa /24 do proprio IP testando as portas comuns de painel/TV/
// camera. Nao guarda senha, nao comanda nada: quem decide a permissao por
// aparelho e o Senhor Chefe, na pagina (cada achado nasce bloqueado).
public class PonteCasa {
    private final Context ctx;
    private volatile String resultado = "";
    private volatile boolean rodando = false;

    private static final int[] PORTAS = {80, 8080, 443, 554, 8008, 8443, 9000, 7000};

    public PonteCasa(Context ctx) { this.ctx = ctx.getApplicationContext(); }

    @JavascriptInterface
    public String descobrir() {
        if (rodando) return "rodando";
        rodando = true;
        resultado = "rodando";
        new Thread(new Runnable() {
            public void run() {
                try {
                    resultado = varrer();
                } catch (Exception e) {
                    resultado = "erro";
                } finally {
                    rodando = false;
                }
            }
        }).start();
        return "iniciando";
    }

    @JavascriptInterface
    public String resultado() {
        return rodando ? "rodando" : resultado;
    }

    private String meuIp() {
        try {
            WifiManager wm = (WifiManager) ctx.getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                DhcpInfo d = wm.getDhcpInfo();
                if (d != null && d.ipAddress != 0) return intParaIp(d.ipAddress);
            }
        } catch (Exception ignored) {}
        try {
            List<NetworkInterface> ifs = Collections.list(NetworkInterface.getNetworkInterfaces());
            for (NetworkInterface ni : ifs) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) {
                        return a.getHostAddress();
                    }
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    private String ipRoteador() {
        try {
            WifiManager wm = (WifiManager) ctx.getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                DhcpInfo d = wm.getDhcpInfo();
                if (d != null && d.gateway != 0) return intParaIp(d.gateway);
            }
        } catch (Exception ignored) {}
        return null;
    }

    private static String intParaIp(int v) {
        return (v & 0xff) + "." + ((v >> 8) & 0xff) + "." + ((v >> 16) & 0xff) + "." + ((v >> 24) & 0xff);
    }

    private String varrer() throws Exception {
        String meu = meuIp();
        if (meu == null) return "sem-wifi";
        String prefixo = meu.substring(0, meu.lastIndexOf('.') + 1);
        final String roteador = ipRoteador();
        ExecutorService pool = Executors.newFixedThreadPool(64);
        List<Future<String>> futuros = new ArrayList<Future<String>>();
        for (int i = 1; i <= 254; i++) {
            final String ip = prefixo + i;
            if (ip.equals(meu)) continue;
            futuros.add(pool.submit(new java.util.concurrent.Callable<String>() {
                public String call() {
                    List<Integer> abertas = new ArrayList<Integer>();
                    for (int porta : PORTAS) {
                        Socket s = new Socket();
                        try {
                            s.connect(new InetSocketAddress(ip, porta), 300);
                            abertas.add(porta);
                        } catch (Exception ignored) {
                        } finally {
                            try { s.close(); } catch (Exception ignored) {}
                        }
                    }
                    boolean vivo = !abertas.isEmpty();
                    if (!vivo) {
                        try { vivo = InetAddress.getByName(ip).isReachable(300); }
                        catch (Exception ignored) {}
                    }
                    if (!vivo) return null;
                    StringBuilder sb = new StringBuilder();
                    sb.append("{\"ip\":\"").append(ip).append("\",\"portas\":[");
                    for (int j = 0; j < abertas.size(); j++) {
                        if (j > 0) sb.append(',');
                        sb.append(abertas.get(j));
                    }
                    sb.append("],\"roteador\":").append(ip.equals(roteador)).append('}');
                    return sb.toString();
                }
            }));
        }
        pool.shutdown();
        pool.awaitTermination(60, TimeUnit.SECONDS);
        StringBuilder out = new StringBuilder("[");
        boolean primeiro = true;
        for (Future<String> f : futuros) {
            String item = null;
            try { item = f.get(1, TimeUnit.SECONDS); } catch (Exception ignored) {}
            if (item == null) continue;
            if (!primeiro) out.append(',');
            primeiro = false;
            out.append(item);
        }
        out.append(']');
        return out.toString();
    }
}
