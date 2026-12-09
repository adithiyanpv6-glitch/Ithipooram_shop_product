package com.ithipooram.pos;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;
import fi.iki.elonen.NanoHTTPD;
import java.io.IOException;
import java.io.InputStream;

public class PosServerService extends Service {
    private static final String CHANNEL_ID = "IthiPooramPosServerChannel";
    private LocalPosHttpServer server;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("IthiPooram POS Server Running")
                .setContentText("Waiters & TVs can connect on port 8080")
                .setSmallIcon(android.R.drawable.ic_menu_share)
                .setOngoing(true)
                .build();

        startForeground(101, notification);

        server = new LocalPosHttpServer(this, 8080);
        try {
            server.start(NanoHTTPD.SOCKET_READ_TIMEOUT, false);
        } catch (IOException e) {
            e.printStackTrace();
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        if (server != null) {
            server.stop();
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel serviceChannel = new NotificationChannel(
                    CHANNEL_ID,
                    "IthiPooram POS Server",
                    NotificationManager.IMPORTANCE_LOW
            );
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(serviceChannel);
            }
        }
    }

    private static class LocalPosHttpServer extends NanoHTTPD {
        private final Context context;

        public LocalPosHttpServer(Context context, int port) {
            super(port);
            this.context = context;
        }

        private String getMimeType(String path) {
            if (path.endsWith(".html")) return "text/html";
            if (path.endsWith(".js")) return "application/javascript";
            if (path.endsWith(".css")) return "text/css";
            if (path.endsWith(".json")) return "application/json";
            if (path.endsWith(".png")) return "image/png";
            if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
            if (path.endsWith(".svg")) return "image/svg+xml";
            if (path.endsWith(".woff2")) return "font/woff2";
            return "application/octet-stream";
        }

        private String getDeviceIpAddress() {
            try {
                java.util.Enumeration<java.net.NetworkInterface> interfaces = java.net.NetworkInterface.getNetworkInterfaces();
                while (interfaces.hasMoreElements()) {
                    java.net.NetworkInterface iface = interfaces.nextElement();
                    if (iface.isLoopback() || !iface.isUp()) continue;
                    java.util.Enumeration<java.net.InetAddress> addresses = iface.getInetAddresses();
                    while (addresses.hasMoreElements()) {
                        java.net.InetAddress addr = addresses.nextElement();
                        if (addr instanceof java.net.Inet4Address) {
                            String ip = addr.getHostAddress();
                            if (ip != null && ip.startsWith("192.168.")) {
                                return ip;
                            }
                        }
                    }
                }
            } catch (Exception ignored) {}
            return "192.168.43.1";
        }

        @Override
        public Response serve(IHTTPSession session) {
            String uri = session.getUri();
            if ("/api/health".equals(uri)) {
                Response res = newFixedLengthResponse(
                        Response.Status.OK,
                        "application/json",
                        "{\"status\":\"ok\",\"service\":\"ithipooram-admin-pos\",\"ip\":\"" + getDeviceIpAddress() + "\"}"
                );
                res.addHeader("Access-Control-Allow-Origin", "*");
                return res;
            }

            String assetPath = "public" + (uri.equals("/") ? "/index.html" : uri);
            try {
                InputStream is = context.getAssets().open(assetPath);
                return newChunkedResponse(Response.Status.OK, getMimeType(assetPath), is);
            } catch (IOException e) {
                // Try .html extension for Next.js static routes (e.g. /waiter -> public/waiter.html)
                if (!uri.contains(".")) {
                    try {
                        String htmlPath = "public" + uri + ".html";
                        InputStream is = context.getAssets().open(htmlPath);
                        return newChunkedResponse(Response.Status.OK, "text/html", is);
                    } catch (IOException ignored) {
                        try {
                            String indexPath = "public" + uri + "/index.html";
                            InputStream is = context.getAssets().open(indexPath);
                            return newChunkedResponse(Response.Status.OK, "text/html", is);
                        } catch (IOException ignored2) {}
                    }
                }
            }

            return newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Not Found: " + uri);
        }
    }
}
