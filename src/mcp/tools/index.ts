/**
 * @fileoverview Every MCP tool, one per API route, grouped by route file.
 *
 * KEEP IN SYNC with `src/routes/`: `tests/mcp-coverage.test.ts` fails when a
 * route has no tool or a tool names a route that is gone.
 */

import type { ToolSpec } from "@sudobility/mcp_service";
import { accountTools } from "./account.ts";
import { buyerTools } from "./buyer.ts";
import { deviceSlotTools } from "./deviceSlots.ts";
import { deviceTools } from "./devices.ts";
import { entityTools } from "./entities.ts";
import { locationTools } from "./locations.ts";
import { modelTools } from "./models.ts";
import { offeringTools } from "./offerings.ts";
import { systemTools } from "./system.ts";
import { vendorOrderTools } from "./vendorOrders.ts";

export const tools: ToolSpec[] = [
  ...accountTools,
  ...entityTools,
  ...locationTools,
  ...modelTools,
  ...offeringTools,
  ...deviceTools,
  ...deviceSlotTools,
  ...vendorOrderTools,
  ...buyerTools,
  ...systemTools,
];
