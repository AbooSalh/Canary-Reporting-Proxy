import { describe, it, beforeEach } from "node:test";
import assert from "node:assert";
import { ErrorTrackerEngine } from "./engine";
import type { EngineConfig } from "../shared/types";

const config: EngineConfig = {
  rollingWindowSize: 20,
  errorRateThreshold: 0.15,
  stableLabel: "stable",
  canaryLabel: "canary",
};

describe("ErrorTrackerEngine", () => {
  let engine: ErrorTrackerEngine;

  beforeEach(() => {
    engine = new ErrorTrackerEngine(config);
  });

  it("window caps at configured size", () => {
    for (let i = 0; i < 25; i++) engine.record("stable", true);
    const stats = engine.getStats().find((s) => s.backend === "stable")!;
    assert.strictEqual(stats.totalRequests, 20);
  });

  it("errorRate is 0 with no failures", () => {
    engine.record("stable", true);
    engine.record("stable", true);
    const stats = engine.getStats().find((s) => s.backend === "stable")!;
    assert.strictEqual(stats.errorRate, 0);
  });

  it("errorRate math is correct", () => {
    engine.record("canary", false);
    engine.record("canary", false);
    engine.record("canary", true);
    const stats = engine.getStats().find((s) => s.backend === "canary")!;
    assert.strictEqual(stats.errorRate, 2 / 3);
  });

  it("shouldRevert is false with too few canary samples", () => {
    engine.record("canary", false);
    engine.record("canary", false);
    assert.strictEqual(engine.shouldRevert(), false);
  });

  it("shouldRevert is true when canary is clearly worse", () => {
    for (let i = 0; i < 10; i++) engine.record("stable", true);
    for (let i = 0; i < 10; i++) engine.record("canary", false);
    assert.strictEqual(engine.shouldRevert(), true);
  });

  it("shouldRevert is false when both are equally healthy", () => {
    for (let i = 0; i < 10; i++) engine.record("stable", true);
    for (let i = 0; i < 10; i++) engine.record("canary", true);
    assert.strictEqual(engine.shouldRevert(), false);
  });
});
