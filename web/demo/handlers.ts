// Serves the demo data from a service worker so the console runs with no server.
// Loaded only in `vite --mode demo`; the production bundle never imports it.
import { http as untyped, HttpResponse } from "msw";
import { setupWorker } from "msw/browser";
import { createOpenApiHttp } from "openapi-msw";
import type { paths } from "@/api/schema";
import { audit, detailFor, events, findings, me, services, targets } from "./data";

const http = createOpenApiHttp<paths>({ baseUrl: `${window.location.origin}/api/v1` });

const handlers = [
  http.get("/me", ({ response }) => response(200).json(me)),
  http.get("/targets", ({ response }) => response(200).json(targets)),
  http.get("/services", ({ query, response }) => {
    const target = query.get("target");
    const provider = query.get("provider");
    const status = query.get("status");
    const q = query.get("q")?.toLowerCase();
    return response(200).json(
      services.filter(
        (s) =>
          (!target || s.ref.target === target) &&
          (!provider || s.provider === provider) &&
          (!status || s.status === status) &&
          (!q || `${s.ref.target}/${s.ref.scope}/${s.ref.name}`.toLowerCase().includes(q)),
      ),
    );
  }),
  http.get("/services/{target}/{scope}/{service}", ({ params, response }) => {
    const detail = detailFor({ target: params.target, scope: params.scope, name: params.service });
    return detail ? response(200).json(detail) : response(404).json({ error: { code: "not_found", message: "service not found" } });
  }),
  http.get("/services/{target}/{scope}/{service}/events", ({ response }) => response(200).json(events)),
  http.get("/audit", ({ response }) => response(200).json({ entries: audit })),
  http.get("/findings", ({ query, response }) => {
    if (query.get("state") === "resolved") return response(200).json([]);
    const target = query.get("target");
    return response(200).json(target ? findings.filter((f) => f.services.some((r) => r.target === target)) : findings);
  }),
  untyped.post(`${window.location.origin}/auth/logout`, () => HttpResponse.json({ redirect: "/" })),
];

export const worker = setupWorker(...handlers);
