/**
 * The MCP server must cover the API, route for route.
 *
 * This is what enforces "when the API changes, the MCP server changes with
 * it": a route added without a tool, or a tool left pointing at a route that
 * was renamed or removed, fails here. Fix it by updating the tool in
 * `src/mcp/tools/`, not by growing `ignore`.
 */

import { describe, expect, it, vi } from "vitest";
import {
  assertRouteCoverage,
  checkRouteCoverage,
  listAppRoutes,
} from "@sudobility/mcp_service/testing";

// The route modules ask for the database handle when they are imported
// (`src/lib/entity-helpers.ts`). This test only reads the route table, so the
// database module is replaced outright: nothing here can open a connection,
// whatever DATABASE_URL a local `.env` holds.
vi.mock("../src/db/index.ts", () => {
  const refuse = () => {
    throw new Error("The MCP coverage test must not touch the database");
  };
  const handle = new Proxy({}, { get: () => refuse });
  return {
    getDb: () => handle,
    getSql: () => handle,
    initDatabase: refuse,
  };
});

const { app } = await import("../src/app.ts");
const { mcpTools } = await import("../src/mcp/index.ts");

describe("MCP route coverage", () => {
  it("has a tool for every route, and no tool for a route that is gone", () => {
    // Guard against a vacuous pass if route listing ever stops working.
    expect(listAppRoutes(app).length).toBeGreaterThan(60);
    // Every route is callable with JSON, so nothing is ignored. An entry here
    // needs a comment saying why no tool is sensible for that route.
    assertRouteCoverage(app, mcpTools, { ignore: [] });
    expect(checkRouteCoverage(app, mcpTools)).toEqual({
      missing: [],
      stale: [],
    });
  });

  it("has exactly one tool per route", () => {
    const declared = mcpTools.routes();
    expect(new Set(declared).size).toBe(declared.length);
    expect(mcpTools.list().length).toBe(declared.length);
  });

  it("describes every tool and every input field", () => {
    for (const tool of mcpTools.list()) {
      expect(tool.description.length, tool.name).toBeGreaterThan(20);
      for (const [field, schema] of Object.entries(tool.input ?? {})) {
        expect(
          (schema as { description?: string }).description,
          `${tool.name}.${field}`
        ).toBeTruthy();
      }
    }
  });

  it("mounts the MCP endpoints", () => {
    const paths = new Set(listAppRoutes(app));
    for (const route of [
      "POST /mcp",
      "GET /mcp/info",
      "GET /mcp/plugin.zip",
      "GET /.well-known/oauth-authorization-server",
      "POST /oauth/token",
    ]) {
      expect(paths.has(route), route).toBe(true);
    }
  });

  it("sends users to the web app to approve a connection", async () => {
    const meta = await app.request("/.well-known/oauth-authorization-server");
    expect(meta.status).toBe(200);
    expect((await meta.json()).authorization_endpoint).toMatch(
      /\/oauth\/authorize$/
    );
    const unauthenticated = await app.request("/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.headers.get("www-authenticate")).toContain(
      "/.well-known/oauth-protected-resource/mcp"
    );
  });
});
