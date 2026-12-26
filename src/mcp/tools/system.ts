/**
 * @fileoverview Health and metadata tools (`src/app.ts`, `src/routes/public/health.ts`).
 * KEEP IN SYNC with the routes.
 */

import type { ToolSpec } from "@sudobility/mcp_service";
import { API } from "./common.ts";

export const systemTools: ToolSpec[] = [
  {
    name: "get_api_info",
    description:
      "Get the API's root metadata (GET /): { name, version, status }. Public; useful only to confirm the server is reachable.",
    route: "GET /",
  },
  {
    name: "check_health",
    description:
      "Liveness check used by the container health probe (GET /health): { status, version }. Public. Does not touch the database.",
    route: "GET /health",
  },
  {
    name: "check_api_health",
    description:
      "Versioned health check (GET /api/v1/health): { status, version } where version is the deployed package version. Public. Does not touch the database.",
    route: `GET ${API}/health`,
  },
];
