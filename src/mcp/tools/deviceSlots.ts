/**
 * @fileoverview Vendor device-slot tools (`src/routes/vendor/deviceSlots.ts`).
 * A slot is one sellable unit of a device: the whole machine for single-slot
 * models, or one bay/locker for multi-slot ones.
 * KEEP IN SYNC with the routes and `src/schemas/index.ts`.
 */

import type { ToolSpec } from "@sudobility/mcp_service";
import {
  vendorDeviceSlotBulkCreateSchema,
  vendorDeviceSlotCreateSchema,
  vendorDeviceSlotUpdateSchema,
} from "../../schemas/index.ts";
import {
  ENTITY,
  VENDOR_EDIT,
  VENDOR_VIEW,
  entitySlugArg,
  uuidArg,
  walletAddressArg,
} from "./common.ts";

const SLOTS = `${ENTITY}/device-slots`;
// Both schemas carry a refinement ("not both pricing sources"), which the
// routes apply; the field schemas are on the inner object.
const create = vendorDeviceSlotCreateSchema.innerType().shape;
const update = vendorDeviceSlotUpdateSchema.innerType().shape;
const bulk = vendorDeviceSlotBulkCreateSchema.shape;
const slotIdArg = uuidArg("Slot UUID (`id` from list_device_slots)");

const TIER_ID =
  "Id of one of the offering's pricing tiers (for models with slotPricing 'Tiered'). Must exist in the device's offering. Do not combine with pricingTier";
const TIER =
  "The slot's own price, a full pricing tier object as in create_offering (for models with slotPricing 'Unique'). Do not combine with pricingTierId";
const ACTION =
  "Relay behaviour for this slot: { type: 'timed'|'sequence', start: [{ pinNumber 0-27, duration seconds }], end?: [...] }";

export const deviceSlotTools: ToolSpec[] = [
  {
    name: "list_device_slots",
    description:
      "List a device's slots in display order (GET /api/v1/entities/:entitySlug/device-slots/device/:walletAddress): id, label, row, column, sortOrder, pricingTierId, pricingTier, action, status. Deleted slots are omitted. " +
      VENDOR_VIEW,
    route: `GET ${SLOTS}/device/:walletAddress`,
    input: { entitySlug: entitySlugArg, walletAddress: walletAddressArg },
  },
  {
    name: "create_device_slot",
    description:
      "Add one slot to a device (POST /api/v1/entities/:entitySlug/device-slots/device/:walletAddress). Labels are unique per device: a live duplicate returns 409, a deleted one with the same label is reactivated. " +
      "Give at most one of pricingTierId and pricingTier. Returns the slot. " +
      VENDOR_EDIT,
    route: `POST ${SLOTS}/device/:walletAddress`,
    input: {
      entitySlug: entitySlugArg,
      walletAddress: walletAddressArg,
      label: create.label.describe("Slot label shown to buyers, e.g. 'A1'"),
      row: create.row.describe("Row name, for grid layouts"),
      column: create.column.describe("Column name, for grid layouts"),
      sortOrder: create.sortOrder.describe("Display position, 0 first"),
      pricingTierId: create.pricingTierId.describe(TIER_ID),
      pricingTier: create.pricingTier.describe(TIER),
      action: create.action.describe(ACTION),
    },
  },
  {
    name: "bulk_create_device_slots",
    description:
      "Create a grid of slots on a device (POST /api/v1/entities/:entitySlug/device-slots/device/:walletAddress/bulk): one slot per row x column, labelled row+column ('A1', 'A2', ... 'B1'), in row-major order. " +
      "Existing slots with the same label are kept and updated in place (position reset, reactivated if deleted); prices are not set here. Returns the slots. " +
      VENDOR_EDIT,
    route: `POST ${SLOTS}/device/:walletAddress/bulk`,
    input: {
      entitySlug: entitySlugArg,
      walletAddress: walletAddressArg,
      rows: bulk.rows.describe("Row names, e.g. ['A','B','C'] (1-26)"),
      columns: bulk.columns.describe("Column names, e.g. ['1','2','3'] (1-50)"),
    },
  },
  {
    name: "update_device_slot",
    description:
      "Update a slot (PUT /api/v1/entities/:entitySlug/device-slots/:slotId). Only the fields given change; null clears row, column, pricingTierId, pricingTier or action. Give at most one of pricingTierId and pricingTier. " +
      "A price change applies to the next buyer immediately. Returns the updated slot. " +
      VENDOR_EDIT,
    route: `PUT ${SLOTS}/:slotId`,
    input: {
      entitySlug: entitySlugArg,
      slotId: slotIdArg,
      label: update.label.describe("New label"),
      row: update.row.describe("New row name, or null to clear"),
      column: update.column.describe("New column name, or null to clear"),
      sortOrder: update.sortOrder.describe("New display position, 0 first"),
      pricingTierId: update.pricingTierId.describe(
        TIER_ID + ". null clears it"
      ),
      pricingTier: update.pricingTier.describe(TIER + ". null clears it"),
      action: update.action.describe(ACTION + ". null clears it"),
    },
  },
  {
    name: "delete_device_slot",
    description:
      "Delete one slot (DELETE /api/v1/entities/:entitySlug/device-slots/:slotId). A soft delete: buyers no longer see it. Creating a slot with the same label on the device brings it back. " +
      VENDOR_EDIT,
    route: `DELETE ${SLOTS}/:slotId`,
    input: { entitySlug: entitySlugArg, slotId: slotIdArg },
  },
  {
    name: "delete_all_device_slots",
    description:
      "Delete EVERY slot of a device (DELETE /api/v1/entities/:entitySlug/device-slots/device/:walletAddress). A soft delete, but the device has nothing to sell until slots are created again. Confirm with the user first. " +
      VENDOR_EDIT,
    route: `DELETE ${SLOTS}/device/:walletAddress`,
    input: { entitySlug: entitySlugArg, walletAddress: walletAddressArg },
  },
];
