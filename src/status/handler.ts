/**
 * GET /status – live snapshot of the proxy, its split ratio, and
 * per-backend health as reported by the decision engine.
 */

import type { Request, Response } from "express";
import type { Router } from "../proxy/router";
import type { IDecisionEngine } from "../shared/types";

export function statusHandler(router: Router, engine: IDecisionEngine) {
  return (_req: Request, res: Response): void => {
    res.json({
      split: router.getSplit(),
      revertReason: engine.getRevertReason(),
      backends: engine.getStats(),
    });
  };
}
