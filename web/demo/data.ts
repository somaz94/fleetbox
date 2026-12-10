// Synthetic data for the demo console (`npm run demo`) and the README screenshots.
// Typed against the spec like the test fixtures, so a contract change breaks it at compile time.
// Every name and address is a placeholder: RFC 5737 addresses and example images.
import type { Schemas } from "@/lib/api";

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
// Deterministic hex that does not look like a repeated pattern on screen.
const digest = (seed: number) => {
  let x = seed;
  let hex = "";
  while (hex.length < 64) {
    x = (x * 1103515245 + 12345) % 2 ** 31;
    hex += (x >>> 8).toString(16).padStart(6, "0").slice(0, 6);
  }
  return `sha256:${hex.slice(0, 64)}`;
};

const ecsCaps: Schemas["Capabilities"] = { logs: true, followLogs: false, events: true, restart: true, scale: true };
const dockerCaps: Schemas["Capabilities"] = { logs: true, followLogs: true, events: true, restart: true, scale: false };

export const targets: Schemas["Target"][] = [
  {
    name: "prod-aws",
    provider: "ecs",
    env: "prod",
    readonly: true,
    capabilities: ecsCaps,
    refreshedAt: ago(0.5),
    attemptedAt: ago(0.5),
    stale: false,
    serviceCount: 5,
    instanceCount: 11,
    endpoint: [
      { name: "region", value: "ap-northeast-2" },
      { name: "clusters", value: "web, batch" },
    ],
  },
  {
    name: "dev-aws",
    provider: "ecs",
    env: "dev",
    readonly: false,
    capabilities: ecsCaps,
    refreshedAt: ago(0.3),
    attemptedAt: ago(0.3),
    stale: false,
    serviceCount: 3,
    instanceCount: 3,
    endpoint: [
      { name: "region", value: "ap-northeast-2" },
      { name: "clusters", value: "web" },
    ],
  },
  {
    name: "build-host-1",
    provider: "docker",
    readonly: false,
    capabilities: dockerCaps,
    refreshedAt: ago(0.4),
    attemptedAt: ago(0.4),
    stale: false,
    serviceCount: 3,
    instanceCount: 4,
    endpoint: [
      { name: "transport", value: "ssh" },
      { name: "host", value: "192.0.2.10:22" },
    ],
  },
  {
    name: "nas-1",
    provider: "docker",
    readonly: true,
    capabilities: dockerCaps,
    refreshedAt: ago(7),
    attemptedAt: ago(0.2),
    stale: true,
    error: "dial tcp 192.0.2.20:22: i/o timeout",
    serviceCount: 2,
    instanceCount: 1,
    endpoint: [
      { name: "transport", value: "ssh" },
      { name: "host", value: "192.0.2.20:22" },
    ],
  },
];

type Counts = Schemas["InstanceCounts"];
const counts = (running: number, extra: Partial<Counts> = {}): Counts => ({ running, pending: 0, stopped: 0, unhealthy: 0, ...extra });

const ecs = (target: string, scope: string, name: string, running: number, desired: number, revision: string,
  extra: Partial<Schemas["Service"]> = {}): Schemas["Service"] => ({
  ref: { target, scope, name },
  provider: "ecs",
  status: running < desired ? "degraded" : "healthy",
  desired,
  running,
  pending: 0,
  revision,
  labels: { "fleetbox.io/app": name },
  instances: counts(running),
  stale: false,
  ...extra,
});

const docker = (target: string, scope: string, name: string, extra: Partial<Schemas["Service"]>): Schemas["Service"] => ({
  ref: { target, scope, name },
  provider: "docker",
  status: "healthy",
  instances: counts(1),
  stale: target === "nas-1",
  ...extra,
});

export const services: Schemas["Service"][] = [
  ecs("prod-aws", "web", "api", 2, 3, "api:41", {
    rollout: { state: "IN_PROGRESS", startedAt: ago(42) },
    instances: counts(2, { stopped: 3 }),
  }),
  ecs("prod-aws", "web", "frontend", 4, 4, "frontend:88"),
  ecs("prod-aws", "web", "worker", 3, 3, "worker:19", { instances: counts(3, { unhealthy: 1 }) }),
  ecs("prod-aws", "batch", "report", 1, 1, "report:7"),
  ecs("prod-aws", "batch", "export", 0, 0, "export:12", { status: "idle" }),
  ecs("dev-aws", "web", "api", 1, 1, "api:44"),
  ecs("dev-aws", "web", "frontend", 1, 1, "frontend:91"),
  ecs("dev-aws", "web", "worker", 1, 1, "worker:20"),
  docker("build-host-1", "ci", "runner", { instances: counts(2) }),
  docker("build-host-1", "ci", "registry-cache", {}),
  docker("build-host-1", "_standalone", "old-builder", {
    status: "down",
    instances: counts(0, { stopped: 1 }),
    stoppedSince: ago(60 * 24 * 210),
  }),
  docker("nas-1", "backup", "restic", { status: "down", instances: counts(0, { stopped: 1 }), stoppedSince: ago(95) }),
  docker("nas-1", "monitoring", "grafana", {}),
];

const apiTask = (id: string, health: Schemas["Health"], startedMinutesAgo: number, zone: string, ip: string): Schemas["Instance"] => ({
  id,
  status: "running",
  health,
  revision: "api:41",
  startedAt: ago(startedMinutesAgo),
  createdAt: ago(startedMinutesAgo + 1),
  restarts: 0,
  cpu: 0.5,
  memoryMiB: 1024,
  launchType: "FARGATE",
  zone,
  addresses: [{ ip }],
  containers: [
    {
      name: "app",
      image: "example/api:2.14.0",
      digest: digest(41),
      status: "running",
      exitCode: 0,
      ports: [{ container: 8080, protocol: "tcp" }],
      imageCreated: ago(60 * 26),
      healthCheck: true,
    },
    { name: "log-router", image: "example/log-router:3", digest: digest(7), status: "running", healthCheck: false },
  ],
});

export function detailFor(ref: Schemas["ServiceRef"]): Schemas["ServiceDetail"] | undefined {
  const service = services.find((s) => s.ref.target === ref.target && s.ref.scope === ref.scope && s.ref.name === ref.name);
  if (!service) return undefined;
  if (service.ref.target === "prod-aws" && service.ref.name === "api") {
    return {
      service,
      instances: [
        apiTask("4f2a9c1e7b3d4a6f8e01", "healthy", 38, "ap-northeast-2a", "192.0.2.31"),
        apiTask("9d81e3b6c0a24f57b2c4", "healthy", 35, "ap-northeast-2c", "192.0.2.47"),
      ],
      stops: [
        { instanceId: "1c7e2d9a5b4f3e60a8d2", stoppedAt: ago(9), reason: "OutOfMemoryError: Container killed due to memory usage", exitCode: 137, image: "example/api:2.14.0" },
        { instanceId: "6a0b8f3c2e1d4b97c5e3", stoppedAt: ago(24), reason: "OutOfMemoryError: Container killed due to memory usage", exitCode: 137, image: "example/api:2.14.0" },
        { instanceId: "b3e5d7f9a1c24e68d0f4", stoppedAt: ago(41), reason: "Essential container in task exited", exitCode: 1, image: "example/api:2.14.0" },
      ],
    };
  }
  return { service, instances: [], stops: [] };
}

export const me: Schemas["Me"] = {
  user: "alice",
  groups: ["platform"],
  mode: "oidc",
  targets: targets.map((t) => ({ name: t.name, role: "operator" })),
};

const prodApi = { target: "prod-aws", scope: "web", name: "api" };
const devApi = { target: "dev-aws", scope: "web", name: "api" };

export const findings: Schemas["Finding"][] = [
  {
    id: 14,
    kind: "why",
    rule: "failed-stop",
    severity: "warning",
    summary: "3 failed stops in the last 1h",
    services: [prodApi],
    evidence: [
      { label: ago(9), value: "exit 137: OutOfMemoryError: Container killed due to memory usage (example/api:2.14.0)" },
      { label: ago(24), value: "exit 137: OutOfMemoryError: Container killed due to memory usage (example/api:2.14.0)" },
      { label: ago(41), value: "exit 1: Essential container in task exited (example/api:2.14.0)" },
    ],
    firstSeen: ago(41),
    lastSeen: ago(0.5),
    openedAt: ago(40),
  },
  {
    id: 13,
    kind: "stuck",
    rule: "below-desired",
    severity: "warning",
    summary: "runs 2 of 3 desired",
    services: [prodApi],
    evidence: [],
    firstSeen: ago(42),
    lastSeen: ago(0.5),
    openedAt: ago(12),
  },
  {
    id: 12,
    kind: "drift",
    rule: "digest",
    severity: "warning",
    summary: "api runs different images in dev, prod",
    services: [devApi, prodApi],
    evidence: [
      { label: "dev", value: digest(44), service: devApi },
      { label: "prod", value: digest(41), service: prodApi },
    ],
    firstSeen: ago(60 * 5),
    lastSeen: ago(0.5),
    openedAt: ago(60 * 5),
  },
  {
    id: 11,
    kind: "stuck",
    rule: "unhealthy",
    severity: "warning",
    summary: "1 running instance is unhealthy",
    services: [{ target: "prod-aws", scope: "web", name: "worker" }],
    evidence: [{ label: "instance", value: "e0c4a7f21b9d4c35a6b8" }],
    firstSeen: ago(18),
    lastSeen: ago(0.5),
    openedAt: ago(18),
  },
  {
    id: 10,
    kind: "hygiene",
    rule: "latest-tag",
    severity: "info",
    summary: "runs images tagged latest",
    services: [{ target: "build-host-1", scope: "ci", name: "runner" }],
    evidence: [{ label: "image", value: "example/runner:latest" }],
    firstSeen: ago(60 * 24 * 3),
    lastSeen: ago(0.4),
    openedAt: ago(60 * 24 * 3),
  },
];

export const audit: Schemas["AuditEntry"][] = [
  { id: 31, time: ago(14), user: "alice", service: prodApi, action: "scale", params: '{"desired":3}', result: "ok" },
  { id: 30, time: ago(52), user: "bob", service: devApi, action: "restart", result: "ok" },
  {
    id: 29,
    time: ago(70),
    user: "carol",
    service: prodApi,
    action: "restart",
    result: "denied",
    error: 'forbidden: restart needs the operator role on target "prod-aws"',
  },
];

export const events: Schemas["Event"][] = [
  { time: ago(9), severity: "warning", message: "service api has started 1 tasks: task 1c7e2d9a5b4f3e60a8d2" },
  { time: ago(14), severity: "info", message: "service api desired count changed to 3" },
];
