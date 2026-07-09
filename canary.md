# Canary Gatekeeper

A reverse proxy that safely rolls out a new backend version by sending it a small slice of live traffic, watching its error rate in real time, and automatically reverting to the stable version if it gets worse — no human in the loop.

## The idea

Deploying a new version to production is risky. Instead of an all-or-nothing switch, Canary Gatekeeper sends 95% of traffic to the known-good `stable` backend and 5% to the new `canary` backend. A decision engine tracks the rolling error rate of both. If canary's error rate crosses a threshold relative to stable's, the gatekeeper automatically routes 100% of traffic back to stable and logs why.

Every feature exists in service of this one idea — there's nothing decorative in the design.

## Architecture

- **Proxy / routing core** — forwards requests, splits traffic 95/5, exposes `/status`
- **Decision engine** — tracks rolling error rate per backend, compares canary vs stable, triggers revert
- The two communicate through one clean interface (e.g. `ShouldRevert() bool`), so each half can be built and tested independently

## Team split

- **Person A — Proxy/routing core**: traffic splitting, request forwarding, `/status` endpoint, reacting to revert signals
- **Person B — Decision engine**: rolling error-rate tracking, threshold comparison logic, firing the revert signal, logging the reason

Agree on the interface between the two halves *before* writing code — that's what determines whether the merge goes cleanly.

## Build plan

### Phase 0 — Align (30 min, together)
- Confirm with your manager: line budget per-person or shared, solo-attributable or joint
- Agree on the interface boundary and on `/status` and health-check JSON shapes
- Set up demo backends: a `stable` stub that always returns 200, a `canary` stub you can make fail on command
- Set up the repo: shared `main` entrypoint, separate files per person, branch naming

### Phase 1 — Build in parallel

**Person A**
1. Basic reverse proxy forwarding to one hardcoded backend
2. Add 95/5 traffic split logic
3. Wire in the interface to check "should I still send traffic to canary?"
4. Build `/status` (current split + active backends)
5. Handle the revert case — route 100% to stable when told

**Person B**
1. Rolling error-rate tracker (last N requests → % failed), with unit tests, built in isolation
2. Track per-backend (stable vs canary)
3. Comparison logic + threshold for "too bad"
4. Implement the trigger side of the interface
5. Log line explaining *why* it reverted

### Phase 2 — Integrate (together)
1. Wire the decision engine into the proxy via the agreed interface
2. Confirm normal 95/5 split and `/status` work end to end
3. Break canary → confirm auto-revert is visible in `/status` and logs
4. Fix integration seams; trim scope here rather than in Phase 1

### Phase 3 — Polish for review
1. Short README: the idea, how to run it, how to demo the failover (this file)
2. Explicit error handling — no bare exceptions bubbling into 500s
3. Mutual code review before merging
4. Rehearse the demo: start proxy → healthy split → break canary → live auto-revert

### Phase 4 — Optional stretch
- Configurable split percentage instead of hardcoded 95/5
- Re-promote canary once it's healthy again, not just one-way revert
- Small dashboard instead of raw JSON for `/status`

## After completion

1. Self-review on a clean clone — does it run first try, following this README?
2. Clean commit history, final PR with real review comments from both of you
3. Rehearse the demo sequence 2-3 times, keep it to 2-3 minutes
4. Present: demo first, then explain; be ready to name what you'd add with more time
5. Ask directly for feedback on what was missing — that's what calibrates the next task

## Stack

Go (preferred — `net/http/httputil.ReverseProxy` makes the proxy nearly free, goroutines + a ticker map cleanly onto proxy vs decision engine) or Node.js (fine if your teammate is more comfortable there — `http-proxy` or raw `http`, single-threaded event loop simplifies shared-state updates for error tracking).

## What this demonstrates

Concurrency safety, real failure handling (not just the happy path), a clean interface boundary between two independently-built halves, and comfort reasoning about a system rather than just wiring up endpoints.
