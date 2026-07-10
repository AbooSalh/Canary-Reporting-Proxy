# Architecture

## System Overview

```
┌─────────┐     request      ┌──────────────────────────────────────┐     proxy      ┌──────────────┐
│  Client  │ ──────────────> │         Canary Reporting Proxy       │ ─────────────> │ Backend A    │
└─────────┘                  │                                      │                │ (stable)     │
                             │  50/50 split ──> canary errors?      │                └──────────────┘
                             │  ┌─ yes ──> revert to 100% stable    │                ┌──────────────┐
                             │  └─ no  ──> keep splitting            │ ─────────────> │ Backend B    │
                             │                                      │                │ (canary)     │
                             │  GET /status ──> live snapshot       │                └──────────────┘
                             └──────────────────────────────────────┘
```

## Class Diagram

```mermaid
classDiagram
    class Server {
        +start(port: number): void
        +stop(): void
        -handleRequest(req, res): void
    }

    class Router {
        -reverted: boolean
        -decisionEngine: DecisionEngine
        +selectBackend(): string
        +isReverted(): boolean
        +getSplit(): SplitInfo
    }

    class Forwarder {
        +forward(backend: string, req, res): Promise~void~
    }

    class DecisionEngine {
        -trackers: Map~string, ErrorTracker~
        -config: EngineConfig
        -reverted: boolean
        -revertReason: string
        +record(backend: string, success: boolean): void
        +shouldRevert(): boolean
        +getRevertReason(): string
        +getStats(): BackendStats[]
    }

    class ErrorTracker {
        -window: boolean[]
        -maxSize: number
        +record(success: boolean): void
        +getErrorRate(): number
        +getTotalRequests(): number
    }

    class EngineConfig {
        +rollingWindowSize: number
        +errorRateThreshold: number
        +stableLabel: string
        +canaryLabel: string
    }

    class BackendStats {
        +backend: string
        +errorRate: number
        +totalRequests: number
        +windowSize: number
    }

    class StatusHandler {
        +handle(req, res): void
    }

    Server *-- Router : uses
    Router *-- DecisionEngine : queries
    Router *-- Forwarder : delegates
    DecisionEngine *-- ErrorTracker : contains (per backend)
    DecisionEngine *-- EngineConfig : configured by
    StatusHandler ..> DecisionEngine : reads stats
    StatusHandler ..> Router : reads split
```

## Sequence Diagrams

### Happy path — request forwarded to canary or stable

```mermaid
sequenceDiagram
    participant Client
    participant Server
    participant Router
    participant DecisionEngine
    participant Forwarder
    participant Backend

    Client->>Server: HTTP request
    Server->>Router: handle(request)
    Router->>DecisionEngine: shouldRevert()
    DecisionEngine-->>Router: false
    Router->>Router: pick backend (e.g. canary)
    Router->>Forwarder: forward(request, backend)
    Forwarder->>Backend: proxy request
    Backend-->>Forwarder: 200 OK
    Forwarder-->>Router: response
    Router->>DecisionEngine: record(backend, success=true)
    Router-->>Server: response
    Server-->>Client: 200 OK
```

### Canary fails — revert to 100% stable

```mermaid
sequenceDiagram
    participant Client
    participant Server
    participant Router
    participant DecisionEngine
    participant Forwarder
    participant Stable
    participant Canary

    Client->>Server: HTTP request
    Server->>Router: handle(request)
    Router->>DecisionEngine: shouldRevert()
    DecisionEngine-->>Router: false
    Router->>Forwarder: forward(request, canary)
    Forwarder->>Canary: proxy request
    Canary-->>Forwarder: 500 error
    Forwarder-->>Router: error response
    Router->>DecisionEngine: record(backend="canary", success=false)
    DecisionEngine->>DecisionEngine: evaluate canary vs stable error rates
    Note over DecisionEngine: canary error rate - stable error rate > threshold

    Client->>Server: next HTTP request
    Server->>Router: handle(request)
    Router->>DecisionEngine: shouldRevert()
    DecisionEngine-->>Router: true
    Note over Router: revert=true → send all to stable
    Router->>Forwarder: forward(request, stable)
    Forwarder->>Stable: proxy request
    Stable-->>Forwarder: 200 OK
    Forwarder-->>Router: response
    Router-->>Server: response
    Server-->>Client: 200 OK
```

### Health check via /status

```mermaid
sequenceDiagram
    participant Admin
    participant Server
    participant StatusHandler
    participant DecisionEngine
    participant Router

    Admin->>Server: GET /status
    Server->>StatusHandler: handle(req, res)
    StatusHandler->>DecisionEngine: getStats()
    DecisionEngine-->>StatusHandler: [{ backend: "stable", errorRate: 0.02 }, { backend: "canary", errorRate: 0.15 }]
    StatusHandler->>DecisionEngine: shouldRevert()
    DecisionEngine-->>StatusHandler: true
    StatusHandler->>DecisionEngine: getRevertReason()
    DecisionEngine-->>StatusHandler: "canary error rate 0.15 exceeds stable 0.02 by 0.13 (threshold: 0.05)"
    StatusHandler->>Router: getSplit()
    Router-->>StatusHandler: { stable: 100, canary: 0, reverted: true }
    StatusHandler-->>Server: JSON response
    Server-->>Admin: { ... }
```

### Startup flow

```mermaid
sequenceDiagram
    participant Main
    participant Server
    participant Router
    participant DecisionEngine
    participant Forwarder

    Main->>DecisionEngine: new(config)
    Main->>Forwarder: new()
    Main->>Router: new(decisionEngine, forwarder, initialSplit=50)
    Main->>Server: new(router, statusHandler)
    Server->>Server: listen(port=3000)
    Note over Server: Ready to accept requests
```

## Configuration

| Setting | Default | Purpose |
|---------|---------|---------|
| rollingWindowSize | 50 | Number of recent requests to track per backend |
| errorRateThreshold | 0.05 | If canary error rate exceeds stable by >5%, revert |
| initialSplit | 50 | Start at 50/50 for development |
| stableLabel | "stable" | Name of the stable backend |
| canaryLabel | "canary" | Name of the canary backend |

## Algorithm

```
On every response (or timeout):
  1. Record success/failure in the backend's rolling window
  2. If not already reverted:
     a. canaryError = errorTracker("canary").getErrorRate()
     b. stableError = errorTracker("stable").getErrorRate()
     c. if canaryError - stableError > threshold:
        - set reverted = true
        - log: "REVERTED: canary error rate X% exceeds stable Y% by Z% (threshold: T%)"
        - router stops splitting — all traffic goes to stable
  3. If already reverted, keep sending everything to stable (one-way)
```

### Error rate calculation

```
errorRate = failedRequests / min(totalRequests, windowSize)
```

The rolling window is a fixed-size buffer. Once full, old entries are dropped as new ones arrive.
