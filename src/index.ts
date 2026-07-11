/**
 * Canary Reporting Proxy — entry point.
 *
 * During development, this boots both stub backends (stable + canary)
 * so the proxy layer can be tested against live servers right away.
 *
 * Later, this file will also boot the proxy itself.
 */

import { createStableStub } from "./stubs/stable";
import { createCanaryStub } from "./stubs/canary";

const STABLE_PORT: number = parseInt(process.env.STABLE_PORT ?? "3001", 10);
const CANARY_PORT: number = parseInt(process.env.CANARY_PORT ?? "3002", 10);

/**
 * Start both stub backends.
 *
 * Each stub logs its own "listening on …" message to stdout.
 * The proxy (to be built by Person A) will eventually start here too.
 */
function main(): void {
  createStableStub(STABLE_PORT);
  createCanaryStub(CANARY_PORT);

  console.log("──────────────────────────────────────────────");
  console.log(`  stable → http://localhost:${STABLE_PORT}`);
  console.log(`  canary → http://localhost:${CANARY_PORT}`);
  console.log("──────────────────────────────────────────────");
  console.log("  POST /fail  on canary to trigger failures");
  console.log("  POST /heal  on canary to restore health");
  console.log("──────────────────────────────────────────────");
}

main();
