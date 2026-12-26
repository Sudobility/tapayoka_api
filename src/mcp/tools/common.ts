/**
 * @fileoverview Arguments and helpers shared by the MCP tool files.
 *
 * Tool inputs reuse the field schemas of `src/schemas/index.ts` (the ones the
 * routes validate with) wherever a route has one, so a tool can never accept
 * something its route would reject for shape. KEEP IN SYNC with the routes.
 */

import { z } from "zod";
import type { InProcessApi } from "@sudobility/mcp_service";
import { ethAddressSchema, uuidSchema } from "../../schemas/index.ts";

export const API = "/api/v1";
export const ENTITY = `${API}/entities/:entitySlug`;

export const entitySlugArg = z
  .string()
  .min(1)
  .describe("Organization (entity) slug, from list_entities");

/** A device is identified everywhere by its Ethereum wallet address. */
export const walletAddressArg = ethAddressSchema.describe(
  "The device's Ethereum wallet address (0x + 40 hex chars); this is the device's id (from list_devices, or read from the device's QR code / BLE advertisement)"
);

export const uuidArg = (what: string) => uuidSchema.describe(what);

/** Wording reused in descriptions. */
export const VENDOR_VIEW =
  "Requires the vendor role and membership of the entity (any entity role).";
export const VENDOR_EDIT =
  "Requires the vendor role and the owner or manager role in the entity (members are read-only).";

/**
 * Routes that answer `{ success, data, pi }` carry a server-signed device
 * command next to the data. The default handler would unwrap `data` and drop
 * `pi`, so these tools call the route raw and return both.
 */
export async function withPiCommand(
  api: InProcessApi,
  method: "GET" | "POST",
  path: string,
  body?: unknown
): Promise<{ data: unknown; pi: unknown }> {
  const res = await api.request<{ data: unknown; pi: unknown }>(method, path, {
    body,
    raw: true,
  });
  return { data: res.data, pi: res.pi };
}

export const PI_COMMAND_NOTE =
  "The returned `pi` is a server-signed command ({ command, data, signing }) that an app must relay to the device over BLE or WebSocket; " +
  "this server cannot reach a device, so calling the tool alone never actuates anything.";
