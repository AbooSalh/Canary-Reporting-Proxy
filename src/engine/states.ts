/**
 * Rolling-window state storage — TypeScript port of errorTracker/states.js.
 *
 * Each backend ("stable", "canary") gets a fixed-size array that holds
 * the most recent request outcomes ("success" | "fail").  Once the array
 * exceeds windowSize, the oldest entry is shifted out.
 */

export class States {
  private history: Map<string, string[]> = new Map();
  private windowSize: number;

  constructor(windowSize: number) {
    this.windowSize = windowSize;
  }

  /** Record one outcome for the given backend. */
  push(backend: string, outcome: string): void {
    let arr = this.history.get(backend);
    if (!arr) {
      arr = [];
      this.history.set(backend, arr);
    }
    arr.push(outcome);
    if (arr.length > this.windowSize) {
      arr.shift();
    }
  }

  /** Return the current window for the given backend. */
  get(backend: string): string[] {
    return this.history.get(backend) ?? [];
  }

  /** Clear all stored history. */
  reset(): void {
    this.history.clear();
  }
}
