/**
 * @fileoverview Vendor offering tools (`src/routes/vendor/vendorOfferings.ts`).
 * An offering is one model sold at one location: its price menu (pricing
 * tiers) and opening hours. Devices are registered to an offering. There is
 * no flat list route: offerings are listed per location or per model.
 * KEEP IN SYNC with the routes and `src/schemas/index.ts`.
 */

import type { ToolSpec } from "@sudobility/mcp_service";
import {
  vendorOfferingCreateSchema,
  vendorOfferingUpdateSchema,
} from "../../schemas/index.ts";
import {
  ENTITY,
  VENDOR_EDIT,
  VENDOR_VIEW,
  entitySlugArg,
  uuidArg,
} from "./common.ts";

const OFFERINGS = `${ENTITY}/offerings`;
const create = vendorOfferingCreateSchema.shape;
const update = vendorOfferingUpdateSchema.shape;
const offeringIdArg = uuidArg(
  "Offering UUID (`id` from list_location_offerings or list_model_offerings)"
);

const TIERS =
  "The price menu. Each tier has a unique `id` (any string, unique within the offering; orders and slots refer to tiers by it), `name`, 3-letter `currencyCode`, and `type`. " +
  "type 'fixed': `price` as a decimal string ('2.50'). " +
  "type 'timed': `startPrice` buys `startDuration` `startDurationUnit` (seconds|minutes|hours), and each further `marginalDuration` `marginalDurationUnit` costs `marginalPrice`. " +
  "Optional `action` ({ type: 'timed'|'sequence', start: [{ pinNumber 0-27, duration seconds }], end?: [...] }) sets the relay behaviour for single-slot models";
const SCHEDULE =
  "Opening hours: one entry per open day, { dayOfWeek: 'Monday'..'Sunday', startTime: 'HH:MM', endTime: 'HH:MM' } in the location's local time. Omit for always open";

export const offeringTools: ToolSpec[] = [
  {
    name: "get_offering",
    description:
      "Get one offering by id (GET /api/v1/entities/:entitySlug/offerings/:id): vendorLocationId, vendorModelId, name, pricingTiers, schedule, status. " +
      VENDOR_VIEW,
    route: `GET ${OFFERINGS}/:id`,
    input: { entitySlug: entitySlugArg, id: offeringIdArg },
  },
  {
    name: "create_offering",
    description:
      "Create an offering: a model sold at a location, with its price menu (POST /api/v1/entities/:entitySlug/offerings). The location and model must belong to this organization. " +
      "A location can have only one live offering per model: a second one returns 409, and creating over a deleted one reactivates it with the new data. Returns the offering with its `id`. " +
      VENDOR_EDIT,
    route: `POST ${OFFERINGS}`,
    input: {
      entitySlug: entitySlugArg,
      vendorLocationId: create.vendorLocationId.describe(
        "Location UUID (from list_locations)"
      ),
      vendorModelId: create.vendorModelId.describe(
        "Model UUID (from list_models)"
      ),
      name: create.name.describe("Offering name shown to buyers"),
      pricingTiers: create.pricingTiers.describe(TIERS),
      schedule: create.schedule.describe(SCHEDULE),
    },
  },
  {
    name: "update_offering",
    description:
      "Update an offering (PUT /api/v1/entities/:entitySlug/offerings/:id). Only the fields given change, but `pricingTiers` and `schedule` are replaced whole when given: send the full list. " +
      "Prices change for buyers immediately. Removing a tier that a device slot still references is refused with 409: re-point those slots first (update_device_slot). Returns the updated offering. " +
      VENDOR_EDIT,
    route: `PUT ${OFFERINGS}/:id`,
    input: {
      entitySlug: entitySlugArg,
      id: offeringIdArg,
      vendorLocationId: update.vendorLocationId.describe(
        "Move the offering to this location UUID"
      ),
      vendorModelId: update.vendorModelId.describe(
        "Switch the offering to this model UUID"
      ),
      name: update.name.describe("New name"),
      pricingTiers: update.pricingTiers.describe(
        TIERS + ". Replaces the whole menu"
      ),
      schedule: update.schedule.describe(
        SCHEDULE + ". Replaces the whole schedule; null clears it (always open)"
      ),
    },
  },
  {
    name: "delete_offering",
    description:
      "Delete an offering (DELETE /api/v1/entities/:entitySlug/offerings/:id). A soft delete: it disappears from lists and its devices can no longer be bought from; the devices themselves are not deleted. " +
      "Creating the same location + model offering again reactivates it. " +
      VENDOR_EDIT,
    route: `DELETE ${OFFERINGS}/:id`,
    input: { entitySlug: entitySlugArg, id: offeringIdArg },
  },
];
