/**
 * Stable backend stub — always responds 200 OK.
 *
 * Used during development to simulate a healthy production backend.
 * Person A and Person B both run this alongside the canary stub.
 */

import express from "express";
import type { Express } from "express";

/**
 * Create and configure the stable backend stub.
 *
 * @param port - Port to listen on (default 3001)
 * @returns The Express app instance (useful for tests or graceful shutdown)
 */
export function createStableStub(port: number = 3001): Express {
  const app: Express = express();

  /**
   * Catch-all route — responds 200 to every request.
   * Echoes back a JSON body with the request method and path for debugging.
   */
  app.all("*", (req, res) => {
    res.status(200).json({
      backend: "stable",
      status: "ok",
      method: req.method,
      path: req.path,
      timestamp: new Date().toISOString(),
    });
  });

  app.listen(port, () => {
    console.log(`[stable]  listening on http://localhost:${port}`);
  });

  return app;
}

// When this file is run directly (not imported), boot the server.
if (require.main === module) {
  createStableStub();
}
