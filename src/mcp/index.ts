/**
 * @fileoverview Tapayoka's MCP server
 * @description Served by this API at `/mcp` (@sudobility/mcp_service). Every
 * tool wraps one route and calls it in-process with the caller's credential,
 * so the MCP surface is the REST API, nothing more.
 *
 * KEEP THE TOOLS IN SYNC WITH THE ROUTES: `tests/mcp-coverage.test.ts` fails
 * when a route has no tool or a tool names a route that is gone.
 *
 * Sign-in is OAuth: the MCP client sends the user to the web app
 * (`APP_URL/oauth/authorize`) to approve, and then acts as that user, with the
 * same reach as a Firebase ID token. The API has no keys of its own, so there
 * is no other way in.
 */

import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import {
  createMcpService,
  createPgOAuthStore,
  createToolRegistry,
  drizzleRunner,
  type AppFetch,
} from "@sudobility/mcp_service";
import pkg from "../../package.json" with { type: "json" };
import { getDb } from "../db/index.ts";
import { MCP_OAUTH_SCHEMA } from "../db/mcp-oauth.ts";
import { getEnv } from "../lib/env-helper.ts";
import { verifyFirebaseIdToken } from "../services/firebase.ts";
import { tools } from "./tools/index.ts";

export const mcpTools = createToolRegistry("Tapayoka API").addAll(tools);

let appFetch: AppFetch | undefined;

/** Called once by `src/app.ts` with the root app's fetch. */
export function setMcpAppFetch(fetch: AppFetch): void {
  appFetch = fetch;
}

/**
 * Where the user approves a connection: the vendor web app, since most of the
 * API is vendor management. Only one origin can be configured.
 */
const APP_URL = (getEnv("APP_URL") ?? "https://tapayoka.com").replace(
  /\/+$/,
  ""
);

export const mcp = createMcpService({
  name: "tapayoka",
  title: "Tapayoka",
  version: pkg.version,
  description:
    "Tapayoka is a QR-to-device cashless payment system: buyers scan a machine's QR code, pay by card, and the machine runs. " +
    "These tools let a vendor manage their organization, locations, device models, offerings and prices, devices and slots, and read orders and revenue; and let a buyer see their orders and saved cards.",
  instructions:
    "Start with get_current_user (role 'vendor' or 'buyer') and list_entities to find the organization (entitySlug) to work in. " +
    "Vendor hierarchy: entity -> locations and models -> offering (one model at one location, with its pricing tiers) -> devices -> slots. " +
    "A device's id is its Ethereum wallet address. Registering a device, and making a device run, need the physical device and the mobile app: " +
    "tools that return a signed `pi` command cannot deliver it. pay_order charges a real card; never call it without the user's explicit request.",
  fetch: () => {
    if (!appFetch) throw new Error("MCP: app fetch not set");
    return appFetch;
  },
  tools: mcpTools,
  publicUrl: getEnv("API_URL"),
  auth: {
    oauth: {
      store: createPgOAuthStore({
        // Resolved per statement: building the service must not open (or
        // require) a database connection.
        run: (strings, values) => drizzleRunner(getDb(), sql)(strings, values),
        schema: MCP_OAUTH_SCHEMA,
      }),
      // The original verifier: approving a connection takes a real login.
      verifyIdToken: token => verifyFirebaseIdToken(token),
      consentUrl: `${APP_URL}/oauth/authorize`,
    },
  },
  plugin: {
    description:
      "Tapayoka cashless device payments: manage locations, offerings, prices, devices and slots, and review orders and revenue from Claude.",
    author: { name: "Sudobility", email: "support@sudobility.com" },
    homepage: "https://tapayoka.com",
    license: pkg.license,
    skillsDir: resolve(process.cwd(), "skills"),
  },
});
