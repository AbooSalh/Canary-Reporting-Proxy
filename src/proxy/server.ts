/**
 * The proxy HTTP server.
 *
 * Receives all client requests, delegates routing to the Router,
 * forwards to the chosen backend via the Forwarder, and feeds the
 * result back to the decision engine.
 */

import express from "express";
import type { Express, Request, Response } from "express";
import type { IDecisionEngine } from "../shared/types";
import type { Router } from "./router";
import { forward } from "./forwarder";

export class ProxyServer {
  private app: Express;
  private router: Router;
  private engine: IDecisionEngine;

  constructor(
    router: Router,
    engine: IDecisionEngine,
    statusHandler?: (req: Request, res: Response) => void,
  ) {
    this.router = router;
    this.engine = engine;

    this.app = express();

    // Status check — registered before the catch-all so it never gets proxied.
    if (statusHandler) {
      this.app.get("/status", statusHandler);
    }

    // Catch-all — route every incoming request to the chosen backend.
    this.app.all("*", (req: Request, res: Response) => {
      const target = this.router.selectBackend();

      forward(target.url, target.backend, req, res).then((result) => {
        this.engine.record(result.backend, result.success);
      });
    });
  }

  start(port: number): void {
    this.app.listen(port, () => {
      console.log(`[proxy]   listening on http://localhost:${port}`);
    });
  }
}
