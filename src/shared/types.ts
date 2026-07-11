// ---------------------------------------------------------------------------
// Shared types — the contract between Person A (proxy) and Person B (engine)
//
// Person B implements IDecisionEngine.
// Person A calls IDecisionEngine methods — nothing more, nothing less.
// ---------------------------------------------------------------------------

/**
 * Snapshot of one backend's health.
 * Returned by the decision engine so the proxy can expose it via /status.
 */
export interface BackendStats {
  /** Backend identifier — e.g. "stable" or "canary" */
  backend: string

  /** Rolling error rate in the range 0.0 (0 %) to 1.0 (100 %) */
  errorRate: number

  /** Total requests currently held in the rolling window */
  totalRequests: number

  /** Maximum capacity of the rolling window */
  windowSize: number
}

/**
 * Tuning knobs that the proxy passes into the decision engine at startup.
 */
export interface EngineConfig {
  /** How many recent requests to remember per backend (default 50) */
  rollingWindowSize: number

  /**
   * If the canary's error rate exceeds the stable's error rate by this
   * amount (0.0 – 1.0), the engine fires the revert signal. Default 0.05.
   */
  errorRateThreshold: number

  /** Label for the stable backend — used as a key in internal tracking */
  stableLabel: string

  /** Label for the canary backend — used as a key in internal tracking */
  canaryLabel: string
}

/**
 * Current routing state exposed by the decision engine.
 */
export interface SplitInfo {
  /** Percentage of traffic routed to the stable backend (0 – 100) */
  stable: number

  /** Percentage of traffic routed to the canary backend (0 – 100) */
  canary: number

  /** True once the canary has been deemed too unhealthy */
  reverted: boolean
}

/**
 * The boundary between the two halves of the system.
 *
 * Person B writes a class that implements this interface.
 * Person A's router calls these methods — and nothing else — to stay
 * decoupled from the error-tracking internals.
 */
export interface IDecisionEngine {
  /**
   * Feed one request result into the rolling tracker for the given backend.
   * Called by the proxy after every response (or timeout).
   *
   * @param backend - "stable" or "canary"
   * @param success - true if the backend returned a 2xx status
   */
  record(backend: string, success: boolean): void

  /**
   * Called **before** routing each request.
   * Returns true when the canary's error rate has crossed the threshold
   * relative to the stable backend — the proxy must send 100 % traffic to stable.
   */
  shouldRevert(): boolean

  /**
   * Human-readable explanation of why the revert was triggered.
   * Empty string when the system has not reverted.
   */
  getRevertReason(): string

  /**
   * Per-backend health snapshots for the /status endpoint.
   */
  getStats(): BackendStats[]
}
