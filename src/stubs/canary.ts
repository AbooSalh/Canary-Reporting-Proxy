/**
 * Canary backend stub — starts healthy but can be made to fail on command.
 *
 * Provides two control endpoints so you can demo the revert behaviour:
 *   POST /fail  — start returning 500 Internal Server Error
 *   POST /heal  — go back to returning 200 OK
 */
import express from "express";
import type { Express } from "express";

/**
 * Create and configure the canary backend stub.
 *
 * @param port - Port to listen on (default 3002)
 * @returns The Express app instance (useful for tests or graceful shutdown)
 */
export function createCanaryStub(port: number = 3002): Express {
  const app: Express = express();

  /** Internal flag — switches between healthy and failing state */
  let failing: boolean = false;

  /** Toggle the backend into failure mode — all requests return 500 */
  app.post("/fail", (_req, res) => {
    failing = true;
    console.log("[canary] FAIL mode activated");
    res.status(200).json({ backend: "canary", mode: "failing" });
  });

  /** Toggle the backend back to healthy mode — all requests return 200 */
  app.post("/heal", (_req, res) => {
    failing = false;
    console.log("[canary] HEAL mode activated");
    res.status(200).json({ backend: "canary", mode: "healthy" });
  });

  /**
   * Catch-all route — returns 200 when healthy, 500 when failing.
   * The error body mimics a real server failure so the proxy logs are readable.
   */
  app.all("*", (req, res) => {
    if (failing) {
      res.status(500).json({
        backend: "canary",
        status: "error",
        message: "Simulated internal server error",
        method: req.method,
        path: req.path,
        timestamp: new Date().toISOString(),
      });
    } else {
      res.status(200).json({
        backend: "canary",
        status: "ok",
        method: req.method,
        path: req.path,
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.listen(port, () => {
    console.log(`[canary] listening on http://localhost:${port}`);
  });

  return app;
}

// When this file is run directly (not imported), boot the server.
if (require.main === module) {
  createCanaryStub();
}
