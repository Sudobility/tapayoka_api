/**
 * @fileoverview Vendor model tools (`src/routes/vendor/models.ts`).
 * A model describes a kind of machine (a washer, a locker bank) and how it
 * behaves: slots, pricing style, relay action, when payment is taken.
 * KEEP IN SYNC with the routes and `src/schemas/index.ts`.
 */

import type { ToolSpec } from "@sudobility/mcp_service";
import {
  vendorModelCreateSchema,
  vendorModelUpdateSchema,
} from "../../schemas/index.ts";
import {
  ENTITY,
  VENDOR_EDIT,
  VENDOR_VIEW,
  entitySlugArg,
  uuidArg,
} from "./common.ts";

const MODELS = `${ENTITY}/models`;
const create = vendorModelCreateSchema.shape;
const update = vendorModelUpdateSchema.shape;
const modelIdArg = uuidArg("Model UUID (`id` from list_models)");

const TYPE = "Kind of machine";
const PRICING =
  "'fixed': a flat price per use. 'variable': a start price plus a price per extra block of time";
const SLOT =
  "'single': the machine is one unit. 'multi1D': a row of slots (e.g. parking bays). 'multi2D': a grid of slots (e.g. lockers)";
const SLOT_PRICING =
  "For multi-slot models. 'Tiered': each slot points at one of the offering's pricing tiers. 'Unique': each slot carries its own price";
const ACTION =
  "'timed': hold a relay on for the purchased time. 'sequence': fire a fixed sequence of relay pulses";
const INTERRUPTION =
  "What happens to a running order if the device loses power or connection: 'stop' or 'continue'";
const PAYMENT =
  "'atStart': charge before the device runs. 'atEnd' is defined but not purchasable yet: create_order rejects devices whose model uses it";

export const modelTools: ToolSpec[] = [
  {
    name: "list_models",
    description:
      "List the organization's device models (GET /api/v1/entities/:entitySlug/models), each with type, pricing, slot, slotPricing, action, interruption, payment and `offeringCount`. Deleted models are omitted. " +
      VENDOR_VIEW,
    route: `GET ${MODELS}`,
    input: { entitySlug: entitySlugArg },
  },
  {
    name: "get_model",
    description:
      "Get one device model by id (GET /api/v1/entities/:entitySlug/models/:id). " +
      VENDOR_VIEW,
    route: `GET ${MODELS}/:id`,
    input: { entitySlug: entitySlugArg, id: modelIdArg },
  },
  {
    name: "create_model",
    description:
      "Create a device model (POST /api/v1/entities/:entitySlug/models). Only `name` is required. Returns the new model with its `id`. " +
      "The model's `slot` setting decides whether registering a device auto-creates its single slot or leaves slots to be added. " +
      VENDOR_EDIT,
    route: `POST ${MODELS}`,
    input: {
      entitySlug: entitySlugArg,
      name: create.name.describe("Model name, e.g. 'Speed Queen 20lb washer'"),
      type: create.type.describe(TYPE),
      pricing: create.pricing.describe(PRICING),
      slot: create.slot.describe(SLOT),
      slotPricing: create.slotPricing.describe(SLOT_PRICING),
      action: create.action.describe(ACTION),
      interruption: create.interruption.describe(INTERRUPTION),
      payment: create.payment.describe(PAYMENT),
    },
  },
  {
    name: "update_model",
    description:
      "Update a device model (PUT /api/v1/entities/:entitySlug/models/:id). Only the fields given change. Returns the updated model. Changes apply to every offering and device that uses the model. " +
      VENDOR_EDIT,
    route: `PUT ${MODELS}/:id`,
    input: {
      entitySlug: entitySlugArg,
      id: modelIdArg,
      name: update.name.describe("New name"),
      type: update.type.describe(TYPE),
      pricing: update.pricing.describe(PRICING),
      slot: update.slot.describe(SLOT),
      slotPricing: update.slotPricing.describe(SLOT_PRICING),
      action: update.action.describe(ACTION),
      interruption: update.interruption.describe(INTERRUPTION),
      payment: update.payment.describe(PAYMENT),
    },
  },
  {
    name: "delete_model",
    description:
      "Delete a device model (DELETE /api/v1/entities/:entitySlug/models/:id). A soft delete: the model disappears from every list and cannot be restored through the API. Its offerings are NOT deleted with it; check list_model_offerings first. " +
      VENDOR_EDIT,
    route: `DELETE ${MODELS}/:id`,
    input: { entitySlug: entitySlugArg, id: modelIdArg },
  },
  {
    name: "list_model_offerings",
    description:
      "List the offerings that use one model (GET /api/v1/entities/:entitySlug/models/:id/offerings), each with locationName, pricingTiers, schedule and deviceCount. " +
      VENDOR_VIEW,
    route: `GET ${MODELS}/:id/offerings`,
    input: { entitySlug: entitySlugArg, id: modelIdArg },
  },
];
