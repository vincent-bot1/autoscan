package com.autoscanpro.obd2;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Native Android TCP Socket Bridge for ELM327 Wi-Fi OBD-II Adapters.
 * - Binds sockets to the active Wi-Fi Network so Android 9+ routes traffic to
 *   offline adapters (e.g. 192.168.0.10:35000) instead of cellular data.
 * - Reuses a single synchronized persistent TCP socket for low-latency polling
 *   and automatically reconnects once if the adapter closes the socket.
 */
@CapacitorPlugin(name = "ElmTcpBridge")
public class ElmTcpBridgePlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Object socketLock = new Object();
    private Socket activeSocket = null;
    private String activeHost = null;
    private int activePort = -1;

    private boolean isValidEndpoint(String host, int port) {
        return host != null && !host.trim().isEmpty() && port >= 1 && port <= 65535;
    }

    private Network findWifiNetwork() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return null;
            for (Network network : cm.getAllNetworks()) {
                NetworkCapabilities caps = cm.getNetworkCapabilities(network);
                if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                    return network;
                }
            }
        } catch (Exception ignored) {
            // Fall back to default socket routing
        }
        return null;
    }

    private Socket openSocket(String host, int port, int timeoutMs) throws IOException {
        Socket socket = new Socket();
        try {
            Network wifi = findWifiNetwork();
            if (wifi != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    wifi.bindSocket(socket);
                } catch (IOException ignored) {
                    // Continue with system default route if Wi-Fi binding fails
                }
            }
            socket.setTcpNoDelay(true);
            socket.setKeepAlive(true);
            socket.connect(new InetSocketAddress(host, port), timeoutMs);
            socket.setSoTimeout(timeoutMs);
            return socket;
        } catch (IOException e) {
            closeQuietly(socket);
            throw e;
        }
    }

    private Socket ensureConnectedSocket(String host, int port, int timeoutMs) throws IOException {
        synchronized (socketLock) {
            boolean matches = host.equals(activeHost) && port == activePort;
            if (activeSocket != null && matches && activeSocket.isConnected() && !activeSocket.isClosed()) {
                activeSocket.setSoTimeout(timeoutMs);
                return activeSocket;
            }
            closeActiveSocketLocked();
            activeSocket = openSocket(host, port, timeoutMs);
            activeHost = host;
            activePort = port;
            return activeSocket;
        }
    }

    private void closeActiveSocketLocked() {
        if (activeSocket != null) {
            closeQuietly(activeSocket);
            activeSocket = null;
        }
        activeHost = null;
        activePort = -1;
    }

    private void closeQuietly(Socket socket) {
        if (socket != null) {
            try {
                socket.close();
            } catch (IOException ignored) {
                // Ignore close failure
            }
        }
    }

    private String exchangeCommand(Socket socket, String command, int timeoutMs) throws IOException {
        socket.setSoTimeout(timeoutMs);
        InputStream in = socket.getInputStream();

        // Flush any stale buffered bytes left by a prior timed-out command
        while (in.available() > 0) {
            long skipped = in.skip(in.available());
            if (skipped <= 0) break;
        }

        OutputStream out = socket.getOutputStream();
        out.write((command.trim() + "\r").getBytes(StandardCharsets.US_ASCII));
        out.flush();

        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[1024];
        long deadline = System.currentTimeMillis() + timeoutMs;

        while (System.currentTimeMillis() < deadline) {
            int read = in.read(chunk);
            if (read == -1) {
                throw new IOException("Adapter closed TCP socket");
            }
            buffer.write(chunk, 0, read);
            String current = buffer.toString(StandardCharsets.US_ASCII.name());
            if (current.contains(">")) {
                return current;
            }
        }

        String partial = buffer.toString(StandardCharsets.US_ASCII.name());
        if (!partial.isEmpty()) {
            return partial.contains(">") ? partial : (partial + "\r\n>");
        }
        throw new IOException("Timeout waiting for ELM327 prompt");
    }

    @PluginMethod
    public void checkStatus(PluginCall call) {
        final String host = call.getString("host", "192.168.0.10").trim();
        final int port = call.getInt("port", 35000);
        final int timeoutMs = Math.max(500, Math.min(10000, call.getInt("timeoutMs", 2500)));

        if (!isValidEndpoint(host, port)) {
            JSObject ret = new JSObject();
            ret.put("success", false);
            ret.put("error", "Invalid ELM327 host or port.");
            call.resolve(ret);
            return;
        }

        executor.execute(() -> {
            JSObject ret = new JSObject();
            try {
                ensureConnectedSocket(host, port, timeoutMs);
                ret.put("success", true);
                ret.put("message", "Connected to TCP socket at " + host + ":" + port);
            } catch (Exception e) {
                synchronized (socketLock) {
                    closeActiveSocketLocked();
                }
                ret.put("success", false);
                ret.put("error", e.getMessage() != null ? e.getMessage() : "TCP connection failed");
            }
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void sendCommand(PluginCall call) {
        final String host = call.getString("host", "192.168.0.10").trim();
        final int port = call.getInt("port", 35000);
        final String command = call.getString("command", "ATI");
        final int timeoutMs = Math.max(500, Math.min(10000, call.getInt("timeoutMs", 3000)));

        if (!isValidEndpoint(host, port)) {
            JSObject ret = new JSObject();
            ret.put("success", false);
            ret.put("error", "Invalid ELM327 host or port.");
            call.resolve(ret);
            return;
        }

        executor.execute(() -> {
            JSObject ret = new JSObject();
            try {
                Socket socket = ensureConnectedSocket(host, port, timeoutMs);
                String response;
                try {
                    response = exchangeCommand(socket, command, timeoutMs);
                } catch (IOException firstErr) {
                    // Retry once on a fresh socket in case adapter dropped the idle connection
                    synchronized (socketLock) {
                        closeActiveSocketLocked();
                    }
                    socket = ensureConnectedSocket(host, port, timeoutMs);
                    response = exchangeCommand(socket, command, timeoutMs);
                }
                ret.put("success", true);
                ret.put("response", response);
            } catch (Exception e) {
                synchronized (socketLock) {
                    closeActiveSocketLocked();
                }
                ret.put("success", false);
                ret.put("error", e.getMessage() != null ? e.getMessage() : "TCP command failed");
            }
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        executor.execute(() -> {
            synchronized (socketLock) {
                closeActiveSocketLocked();
            }
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        });
    }

    @Override
    protected void handleOnDestroy() {
        synchronized (socketLock) {
            closeActiveSocketLocked();
        }
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
