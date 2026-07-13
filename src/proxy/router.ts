/**
 * Decides which backend should receive each incoming request.
 *
 * Checks the decision engine first for a revert signal.
 * When not reverted, selects randomly according to the configured split ratio.
 */

import type { IDecisionEngine, SplitInfo } from "../shared/types";

export interface RouteTarget {
  /** "stable" or "canary" */
  backend: string;
  /** Full URL of the chosen backend, e.g. "http://localhost:3001" */
  url: string;
}

export class Router {
  private engine: IDecisionEngine;
  private stableUrl: string;
  private canaryUrl: string;

  /** Percentage of traffic that should go to stable (0 – 100) */
  private stableShare: number;

  constructor(
    engine: IDecisionEngine,
    stableUrl: string,
    canaryUrl: string,
    initialSplit: number = 50,
  ) {
    this.engine = engine;
    this.stableUrl = stableUrl;
    this.canaryUrl = canaryUrl;
    this.stableShare = initialSplit;
  }

  /**
   * Pick a backend for the next request.
   *
   * - If the engine says revert → 100 % stable
   * - Otherwise → random weighted by the current split ratio
   */
  selectBackend(): RouteTarget {
    if (this.engine.shouldRevert()) {
      return { backend: "stable", url: this.stableUrl };
    }

    const roll = Math.random() * 100;
    if (roll < this.stableShare) {
      return { backend: "stable", url: this.stableUrl };
    }
    return { backend: "canary", url: this.canaryUrl };
  }

  /** Read the current routing state for /status */
  getSplit(): SplitInfo {
    const reverted = this.engine.shouldRevert();
    return {
      stable: reverted ? 100 : this.stableShare,
      canary: reverted ? 0 : 100 - this.stableShare,
      reverted,
    };
  }
}
