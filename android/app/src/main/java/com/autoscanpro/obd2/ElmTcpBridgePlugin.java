package com.autoscanpro.obd2;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Native Android TCP Socket Bridge for ELM327 Wi-Fi OBD-II Adapters.
 * Allows direct communication with adapters (e.g. 192.168.0.10:35000) over local Wi-Fi
 * even when the phone has no internet connection.
 */
@CapacitorPlugin(name = "ElmTcpBridge")
public class ElmTcpBridgePlugin extends Plugin {

    private final ExecutorService executor = Executors.newCachedThreadPool();

    @PluginMethod
    public void checkStatus(PluginCall call) {
        final String host = call.getString("host", "192.168.0.10");
        final int port = call.getInt("port", 35000);
        final int timeoutMs = call.getInt("timeoutMs", 2500);

        executor.execute(() -> {
            JSObject ret = new JSObject();
            try (Socket socket = new Socket()) {
                socket.connect(new InetSocketAddress(host, port), timeoutMs);
                ret.put("success", true);
                ret.put("message", "Connected to TCP socket at " + host + ":" + port);
                call.resolve(ret);
            } catch (Exception e) {
                ret.put("success", false);
                ret.put("error", e.getMessage() != null ? e.getMessage() : "TCP connection failed");
                call.resolve(ret);
            }
        });
    }

    @PluginMethod
    public void sendCommand(PluginCall call) {
        final String host = call.getString("host", "192.168.0.10");
        final int port = call.getInt("port", 35000);
        final String command = call.getString("command", "ATI");
        final int timeoutMs = call.getInt("timeoutMs", 3000);

        executor.execute(() -> {
            JSObject ret = new JSObject();
            try (Socket socket = new Socket()) {
                socket.connect(new InetSocketAddress(host, port), timeoutMs);
                socket.setSoTimeout(timeoutMs);

                OutputStream out = socket.getOutputStream();
                out.write((command + "\r").getBytes(StandardCharsets.US_ASCII));
                out.flush();

                InputStream in = socket.getInputStream();
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                byte[] chunk = new byte[1024];
                long deadline = System.currentTimeMillis() + timeoutMs;

                while (System.currentTimeMillis() < deadline) {
                    int read = in.read(chunk);
                    if (read == -1) {
                        break;
                    }
                    buffer.write(chunk, 0, read);
                    String current = buffer.toString(StandardCharsets.US_ASCII.name());
                    if (current.contains(">")) {
                        ret.put("success", true);
                        ret.put("response", current);
                        call.resolve(ret);
                        return;
                    }
                }

                String partial = buffer.toString(StandardCharsets.US_ASCII.name());
                if (!partial.isEmpty()) {
                    ret.put("success", true);
                    ret.put("response", partial.contains(">") ? partial : (partial + "\r\n>"));
                } else {
                    ret.put("success", false);
                    ret.put("error", "Timeout waiting for ELM327 prompt from " + host + ":" + port);
                }
                call.resolve(ret);
            } catch (Exception e) {
                ret.put("success", false);
                ret.put("error", e.getMessage() != null ? e.getMessage() : "TCP command failed");
                call.resolve(ret);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
