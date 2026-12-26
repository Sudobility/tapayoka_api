/**
 * @fileoverview Tapayoka API entry point
 * @description Starts the app assembled in `src/app.ts` (CORS, logging, health
 * check, routes, MCP server): initializes the database on startup and exports
 * the Bun server configuration.
 */

import { initDatabase } from "./db/index.ts";
import { app } from "./app.ts";
import { getEnv } from "./lib/env-helper.ts";

// Initialize database and start server
const port = parseInt(getEnv("PORT", "3000")!);

initDatabase()
  .then(() => {
    console.log(`Tapayoka API running on http://localhost:${port}`);
  })
  .catch(err => {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  });

export default {
  port,
  fetch: app.fetch,
};

// Export app for testing
export { app };
