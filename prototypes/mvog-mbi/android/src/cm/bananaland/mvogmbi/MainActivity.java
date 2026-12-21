package cm.bananaland.mvogmbi;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

/** Banana Land – Mvog-Mbi : le prototype web (three.js) dans une WebView.
 *  Les fichiers du jeu sont dans assets/www et servis par un mini serveur HTTP local
 *  (les modules ES et le chargement des modèles .glb ne marchent pas en file://). */
public class MainActivity extends Activity {
    private WebView web;
    private ServerSocket server;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        int port = startServer();
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebChromeClient(new WebChromeClient());
        setContentView(web);
        hideBars();
        web.loadUrl("http://127.0.0.1:" + port + "/index.html");
    }

    private void hideBars() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if (focus) hideBars(); }
    @Override protected void onPause() { super.onPause(); web.onPause(); web.pauseTimers(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); web.resumeTimers(); }
    @Override protected void onDestroy() { try { server.close(); } catch (Exception e) { } web.destroy(); super.onDestroy(); }

    private int startServer() {
        try {
            server = new ServerSocket(0, 32, InetAddress.getByName("127.0.0.1"));
        } catch (Exception e) { throw new RuntimeException(e); }
        Thread t = new Thread(new Runnable() { public void run() {
            while (!server.isClosed()) {
                try {
                    final Socket c = server.accept();
                    new Thread(new Runnable() { public void run() { serve(c); } }).start();
                } catch (Exception e) { }
            }
        } });
        t.setDaemon(true);
        t.start();
        return server.getLocalPort();
    }

    private void serve(Socket c) {
        try { Socket sock = c; InputStream in = sock.getInputStream(); OutputStream out = sock.getOutputStream(); try {
            StringBuilder line = new StringBuilder();
            int ch;
            while ((ch = in.read()) != -1 && ch != '\n') line.append((char) ch);
            String[] parts = line.toString().trim().split(" ");
            String path = parts.length > 1 ? parts[1] : "/";
            int q = path.indexOf('?'); if (q >= 0) path = path.substring(0, q);
            q = path.indexOf('#'); if (q >= 0) path = path.substring(0, q);
            path = java.net.URLDecoder.decode(path, "UTF-8");
            if (path.equals("/") || path.isEmpty()) path = "/index.html";
            if (path.contains("..")) path = "/index.html";
            byte[] body;
            try (InputStream a = getAssets().open("www" + path)) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] b = new byte[65536]; int n;
                while ((n = a.read(b)) > 0) buf.write(b, 0, n);
                body = buf.toByteArray();
            } catch (Exception e) {
                out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
                return;
            }
            String head = "HTTP/1.1 200 OK\r\nContent-Type: " + type(path) + "\r\nContent-Length: " + body.length
                + "\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n";
            out.write(head.getBytes(StandardCharsets.US_ASCII));
            out.write(body);
            out.flush();
            } finally { try { sock.close(); } catch (Exception e) { } }
        } catch (Exception e) { }
    }

    private static String type(String p) {
        if (p.endsWith(".html")) return "text/html; charset=utf-8";
        if (p.endsWith(".js")) return "text/javascript; charset=utf-8";
        if (p.endsWith(".glb")) return "model/gltf-binary";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }
}
