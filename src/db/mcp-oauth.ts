/**
 * @fileoverview DDL for the MCP server's OAuth tables
 * @description Three tables from @sudobility/mcp_service (registered clients,
 * authorization requests, issued tokens) in the tapayoka schema:
 * `tapayoka.mcp_oauth_{clients,requests,tokens}`. Created at the end of
 * `initDatabase()` like every other table. Idempotent.
 */

import type { Sql } from "postgres";
import { createPgOAuthStore, postgresJsRunner } from "@sudobility/mcp_service";

export const MCP_OAUTH_SCHEMA = "tapayoka";

export async function initMcpOAuth(client: Sql): Promise<void> {
  await createPgOAuthStore({
    run: postgresJsRunner(client),
    schema: MCP_OAUTH_SCHEMA,
  }).init();
}
