/**
 * @fileoverview Vendor location tools (`src/routes/vendor/locations.ts`).
 * A location is a physical site (a laundromat, a parking lot) that offerings
 * are attached to. KEEP IN SYNC with the routes and `src/schemas/index.ts`.
 */

import type { ToolSpec } from "@sudobility/mcp_service";
import {
  vendorLocationCreateSchema,
  vendorLocationUpdateSchema,
} from "../../schemas/index.ts";
import {
  ENTITY,
  VENDOR_EDIT,
  VENDOR_VIEW,
  entitySlugArg,
  uuidArg,
} from "./common.ts";

const LOCATIONS = `${ENTITY}/locations`;
const create = vendorLocationCreateSchema.shape;
const update = vendorLocationUpdateSchema.shape;
const locationIdArg = uuidArg("Location UUID (`id` from list_locations)");

export const locationTools: ToolSpec[] = [
  {
    name: "list_locations",
    description:
      "List the organization's locations (GET /api/v1/entities/:entitySlug/locations), each with its address fields and `offeringCount` (non-deleted offerings at that location). Deleted locations are omitted. " +
      VENDOR_VIEW,
    route: `GET ${LOCATIONS}`,
    input: { entitySlug: entitySlugArg },
  },
  {
    name: "get_location",
    description:
      "Get one location by id (GET /api/v1/entities/:entitySlug/locations/:id). " +
      VENDOR_VIEW,
    route: `GET ${LOCATIONS}/:id`,
    input: { entitySlug: entitySlugArg, id: locationIdArg },
  },
  {
    name: "create_location",
    description:
      "Create a location (POST /api/v1/entities/:entitySlug/locations). All address fields are required. Returns the new location with its `id`. " +
      VENDOR_EDIT,
    route: `POST ${LOCATIONS}`,
    input: {
      entitySlug: entitySlugArg,
      name: create.name.describe("Location name shown to staff and buyers"),
      address: create.address.describe("Street address"),
      city: create.city.describe("City"),
      stateProvince: create.stateProvince.describe("State or province"),
      zipcode: create.zipcode.describe("ZIP or postal code"),
      country: create.country.describe("Country"),
    },
  },
  {
    name: "update_location",
    description:
      "Update a location (PUT /api/v1/entities/:entitySlug/locations/:id). Only the fields given change. Returns the updated location. " +
      VENDOR_EDIT,
    route: `PUT ${LOCATIONS}/:id`,
    input: {
      entitySlug: entitySlugArg,
      id: locationIdArg,
      name: update.name.describe("New name"),
      address: update.address.describe("New street address"),
      city: update.city.describe("New city"),
      stateProvince: update.stateProvince.describe("New state or province"),
      zipcode: update.zipcode.describe("New ZIP or postal code"),
      country: update.country.describe("New country"),
    },
  },
  {
    name: "delete_location",
    description:
      "Delete a location (DELETE /api/v1/entities/:entitySlug/locations/:id). A soft delete: the location disappears from every list and cannot be restored through the API. Its offerings are NOT deleted with it; delete or move them first (list_location_offerings). " +
      VENDOR_EDIT,
    route: `DELETE ${LOCATIONS}/:id`,
    input: { entitySlug: entitySlugArg, id: locationIdArg },
  },
  {
    name: "list_location_offerings",
    description:
      "List the offerings at one location (GET /api/v1/entities/:entitySlug/locations/:id/offerings), each with its model, pricing tiers, schedule and device count. " +
      VENDOR_VIEW,
    route: `GET ${LOCATIONS}/:id/offerings`,
    input: { entitySlug: entitySlugArg, id: locationIdArg },
  },
];
