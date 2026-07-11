/**
 * Forwards an incoming HTTP request to a backend server and pipes the
 * response back to the original client.
 */

import http from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";

export interface ForwardResult {
  /**
   * true when the backend returned a 2xx status, false otherwise
   * (also false on connection errors and timeouts).
   */
  success: boolean;
  /** The HTTP status code the backend returned (0 on network error) */
  statusCode: number;
  /** Which backend was targeted (for logging / recording) */
  backend: string;
}

/**
 * Forward a single client request to a backend URL.
 *
 * @param backendUrl  - e.g. "http://localhost:3001"
 * @param backendName - "stable" or "canary" (for the result record)
 * @param clientReq   - the incoming client request
 * @param clientRes   - the outgoing client response
 * @param timeout     - milliseconds before treating the request as failed
 */
export function forward(
  backendUrl: string,
  backendName: string,
  clientReq: IncomingMessage,
  clientRes: ServerResponse,
  timeout: number = 10_000,
): Promise<ForwardResult> {
  const url = new URL(backendUrl);

  return new Promise((resolve) => {
    const options: http.RequestOptions = {
      hostname: url.hostname,
      port: url.port,
      path: clientReq.url,
      method: clientReq.method,
      headers: { ...clientReq.headers },
      timeout,
    };

    const proxyReq = http.request(options, (proxyRes) => {
      const success = proxyRes.statusCode !== undefined && proxyRes.statusCode >= 200 && proxyRes.statusCode < 300;

      proxyRes.on("error", () => {
        clientRes.writeHead(502, { "content-type": "application/json" });
        clientRes.end(JSON.stringify({ error: "upstream error" }));
      });

      clientRes.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
      proxyRes.pipe(clientRes);

      resolve({
        success,
        statusCode: proxyRes.statusCode ?? 502,
        backend: backendName,
      });
    });

    proxyReq.on("error", () => {
      clientRes.writeHead(502, { "content-type": "application/json" });
      clientRes.end(JSON.stringify({ error: "upstream unreachable" }));
      resolve({ success: false, statusCode: 0, backend: backendName });
    });

    proxyReq.on("timeout", () => {
      proxyReq.destroy();
      clientRes.writeHead(504, { "content-type": "application/json" });
      clientRes.end(JSON.stringify({ error: "upstream timeout" }));
      resolve({ success: false, statusCode: 0, backend: backendName });
    });

    clientReq.pipe(proxyReq);
  });
}
