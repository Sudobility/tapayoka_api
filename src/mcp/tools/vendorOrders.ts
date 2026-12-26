/**
 * @fileoverview Vendor order tools (`src/routes/vendor/orders.ts`): read-only
 * views of the orders placed at an organization's devices.
 * KEEP IN SYNC with the routes.
 */

import { z } from "zod";
import type { ToolSpec } from "@sudobility/mcp_service";
import { ENTITY, VENDOR_VIEW, entitySlugArg } from "./common.ts";

export const vendorOrderTools: ToolSpec[] = [
  {
    name: "list_entity_orders",
    description:
      "List the most recent orders placed at the organization's devices, newest first (GET /api/v1/entities/:entitySlug/orders). Each has id, deviceWalletAddress, deviceLabel, offeringName, offeringType, amountCents, authorizedSeconds, status (CREATED, PAID, AUTHORIZED, RUNNING, DONE, FAILED), createdAt. " +
      "There is no paging or date filter: raise `limit` to look further back. Only orders that carry an offering record (`offeringId`) are included, so the list can be shorter than the totalOrders that get_entity_order_stats counts. " +
      VENDOR_VIEW,
    route: `GET ${ENTITY}/orders`,
    input: {
      entitySlug: entitySlugArg,
      limit: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("How many orders to return (default 50)"),
    },
  },
  {
    name: "get_entity_order_stats",
    description:
      "Get the organization's dashboard numbers (GET /api/v1/entities/:entitySlug/orders/stats): totalDevices, activeDevices, totalOrders, activeOrders (RUNNING now), revenueTodayCents, revenueThisWeekCents (DONE orders only, in cents, currencies not separated) and successRate (DONE / (DONE + FAILED), 0-1; 1 when there are none). " +
      "Paid orders that were never marked DONE (the payment flow stops at AUTHORIZED) are not in the revenue figures. " +
      VENDOR_VIEW,
    route: `GET ${ENTITY}/orders/stats`,
    input: { entitySlug: entitySlugArg },
  },
];
