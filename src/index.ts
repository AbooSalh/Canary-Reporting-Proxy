/**
 * Canary Reporting Proxy — entry point.
 *
 * Boots the two stub backends, the proxy server, and the /status endpoint.
 * Person A's proxy uses a mock decision engine until Person B's real
 * engine is ready.
 */

import { createStableStub } from "./stubs/stable";
import { createCanaryStub } from "./stubs/canary";
import { MockDecisionEngine } from "./proxy/mock-engine";
import { Router } from "./proxy/router";
import { ProxyServer } from "./proxy/server";
import { statusHandler } from "./status/handler";
import type { EngineConfig } from "./shared/types";

const STABLE_PORT: number = parseInt(process.env.STABLE_PORT ?? "3001", 10);
const CANARY_PORT: number = parseInt(process.env.CANARY_PORT ?? "3002", 10);
const PROXY_PORT: number = parseInt(process.env.PROXY_PORT ?? "3000", 10);

function main(): void {
  // Boot the stub backends
  createStableStub(STABLE_PORT);
  createCanaryStub(CANARY_PORT);

  // Shared configuration (Person B will use the same shape)
  const config: EngineConfig = {
    rollingWindowSize: 50,
    errorRateThreshold: 0.05,
    stableLabel: "stable",
    canaryLabel: "canary",
  };

  // Stand-in engine — swap for Person B's real implementation later
  const engine = new MockDecisionEngine(config);

  // Router + forwarder + server
  const router = new Router(
    engine,
    `http://localhost:${STABLE_PORT}`,
    `http://localhost:${CANARY_PORT}`,
    50,
  );

  const proxy = new ProxyServer(router, engine, statusHandler(router, engine));
  proxy.start(PROXY_PORT);

  console.log("──────────────────────────────────────────────");
  console.log(`  proxy   → http://localhost:${PROXY_PORT}`);
  console.log(`  stable  → http://localhost:${STABLE_PORT}`);
  console.log(`  canary  → http://localhost:${CANARY_PORT}`);
  console.log("──────────────────────────────────────────────");
  console.log("  POST /fail  on canary to trigger failures");
  console.log("  POST /heal  on canary to restore health");
  console.log("  GET  /status  to see proxy state");
  console.log("──────────────────────────────────────────────");
}

main();
