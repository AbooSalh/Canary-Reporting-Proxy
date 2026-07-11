/**
 * Mock decision engine — a stand-in for Person B's real engine.
 *
 * Tracks request results per-backend so the proxy can exercise its full
 * flow during development.  Lets you manually toggle the revert signal
 * to test the router's failover behaviour before the real engine exists.
 */

import type { BackendStats, IDecisionEngine, EngineConfig } from "../shared/types";

export class MockDecisionEngine implements IDecisionEngine {
  /** Per-backend success/failure counts */
  private totals: Map<string, { ok: number; fail: number }> = new Map();

  /** Manually controlled revert flag */
  private reverted: boolean = false;

  private revertReason: string = "";

  private config: EngineConfig;

  constructor(config: EngineConfig) {
    this.config = config;
    this.totals.set(config.stableLabel, { ok: 0, fail: 0 });
    this.totals.set(config.canaryLabel, { ok: 0, fail: 0 });
  }

  /** Seed a failed backend so the proxy sees a non-zero error rate */
  setFailCount(backend: string, n: number): void {
    const t = this.totals.get(backend);
    if (t) t.fail = n;
  }

  /** Seed a successful backend */
  setOkCount(backend: string, n: number): void {
    const t = this.totals.get(backend);
    if (t) t.ok = n;
  }

  /** Manually trigger or clear a revert (for testing the router) */
  setRevert(reverted: boolean, reason?: string): void {
    this.reverted = reverted;
    this.revertReason = reason ?? (reverted ? "Manually triggered for testing" : "");
  }

  // -----------------------------------------------------------------------
  // IDecisionEngine implementation
  // -----------------------------------------------------------------------

  record(backend: string, success: boolean): void {
    const t = this.totals.get(backend);
    if (!t) return;
    if (success) t.ok++;
    else t.fail++;
  }

  shouldRevert(): boolean {
    return this.reverted;
  }

  getRevertReason(): string {
    return this.revertReason;
  }

  getStats(): BackendStats[] {
    const out: BackendStats[] = [];
    for (const [backend, t] of this.totals) {
      const total = t.ok + t.fail;
      out.push({
        backend,
        errorRate: total === 0 ? 0 : t.fail / total,
        totalRequests: total,
        windowSize: this.config.rollingWindowSize,
      });
    }
    return out;
  }
}
