/**
 * @fileoverview The Tapayoka Hono app
 * @description Middleware, health checks, the `/api/v1` route tree, and the
 * MCP server (`/mcp`, `/oauth/*`, `/.well-known/oauth-*`). Building the app
 * opens no database connection and starts no listener; `src/index.ts` does
 * that. Tests import the app from here.
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import routes from "./routes/index.ts";
import {
  successResponse,
  type ApiInfoResponse,
  type HealthCheckData,
} from "@sudobility/types";
import { mcp, setMcpAppFetch } from "./mcp/index.ts";

const app = new Hono();

// Middleware
app.use("*", logger());
app.use("*", cors());

// Request/response body logging
app.use("/api/*", async (c, next) => {
  if (c.req.method === "POST" || c.req.method === "PUT") {
    const body = await c.req.json().catch(() => null);
    if (body) {
      console.log(
        `[API →] ${c.req.method} ${c.req.path}`,
        JSON.stringify(body)
      );
      // Re-inject body so downstream handlers can read it
      c.req.raw = new Request(c.req.raw, { body: JSON.stringify(body) });
    }
  }
  await next();
  const contentType = c.res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const resBody = await c.res
      .clone()
      .json()
      .catch(() => null);
    if (resBody) {
      console.log(
        `[API ←] ${c.req.method} ${c.req.path}`,
        JSON.stringify(resBody)
      );
    }
  }
});

// Root API metadata
app.get("/", c => {
  const info: ApiInfoResponse = {
    name: "Tapayoka API",
    version: "0.0.1",
    status: "healthy",
  };
  return c.json(successResponse(info));
});

// Health endpoint (public, no auth)
app.get("/health", c => {
  const health: HealthCheckData = {
    status: "healthy",
    version: "0.0.1",
  };
  return c.json(successResponse(health));
});

// API routes
app.route("/api/v1", routes);

// The MCP server: /mcp, its OAuth endpoints, and the plugin download. Tools
// call back into this same app. None of these paths is under /api, so the
// body logging above never sees OAuth codes or tokens.
app.route("/", mcp.router);
setMcpAppFetch((request, ...rest) => app.fetch(request, ...rest));

export { app };
