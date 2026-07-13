/**
 * Error-tracker decision engine — TypeScript port of errorTracker/engine.js.
 *
 * Implements IDecisionEngine so the proxy can swap in the real engine
 * while keeping the same contract Person A coded against.
 *
 * Person B's original logic is preserved:
 *   - Rolling window of "success" / "fail" strings per backend
 *   - Error rate = failures / window length
 *   - Revert when canary error rate exceeds stable by more than the threshold
 *   - Minimum sample requirement before revert can trigger
 */

import type { BackendStats, EngineConfig, IDecisionEngine } from "../shared/types";
import { States } from "./states";

export class ErrorTrackerEngine implements IDecisionEngine {
  private states: States;
  private config: EngineConfig;
  private reverted: boolean = false;
  private revertReason: string = "";

  /** Minimum requests needed before revert can trigger (Person B used 10 / 20 = 50%) */
  private minRequests: number;

  constructor(config: EngineConfig) {
    this.config = config;
    this.states = new States(config.rollingWindowSize);
    this.minRequests = Math.ceil(config.rollingWindowSize / 2);
  }

  // -----------------------------------------------------------------------
  // IDecisionEngine
  // -----------------------------------------------------------------------

  record(backend: string, success: boolean): void {
    this.states.push(backend, success ? "success" : "fail");
  }

  shouldRevert(): boolean {
    const canaryArr = this.states.get(this.config.canaryLabel);
    if (canaryArr.length < this.minRequests) return false;

    const canaryRate = this.errorRate(this.config.canaryLabel);
    const stableRate = this.errorRate(this.config.stableLabel);
    const decision = canaryRate - stableRate > this.config.errorRateThreshold;

    if (decision && !this.reverted) {
      console.log(
        `REVERT: canary=${canaryRate.toFixed(2)} stable=${stableRate.toFixed(2)}`
      );
      this.revertReason = `canary error rate ${canaryRate.toFixed(2)} exceeds stable ${stableRate.toFixed(2)} by ${(canaryRate - stableRate).toFixed(2)} (threshold: ${this.config.errorRateThreshold})`;
    }
    this.reverted = decision;
    return this.reverted;
  }

  getRevertReason(): string {
    return this.revertReason;
  }

  getStats(): BackendStats[] {
    const out: BackendStats[] = [];
    for (const label of [this.config.stableLabel, this.config.canaryLabel]) {
      const arr = this.states.get(label);
      out.push({
        backend: label,
        errorRate: this.errorRate(label),
        totalRequests: arr.length,
        windowSize: this.config.rollingWindowSize,
      });
    }
    return out;
  }

  // -----------------------------------------------------------------------
  // Internal helpers (Person B's original API)
  // -----------------------------------------------------------------------

  /** Error rate for a single backend — fail count / total. */
  private errorRate(backend: string): number {
    const arr = this.states.get(backend);
    if (arr.length === 0) return 0;
    const fails = arr.filter((r) => r === "fail").length;
    return fails / arr.length;
  }
}
