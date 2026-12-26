/**
 * @fileoverview Vendor device tools (`src/routes/vendor/devices.ts`,
 * `deviceSetup.ts`, `qr.ts`). A device is a Tapayoka controller (Raspberry Pi)
 * wired to a machine; its Ethereum wallet address is its id, and it belongs
 * to one offering. KEEP IN SYNC with the routes and `src/schemas/index.ts`.
 */

import type { ToolSpec } from "@sudobility/mcp_service";
import {
  deviceTestCommandSchema,
  vendorDeviceCreateSchema,
  vendorDeviceUpdateSchema,
} from "../../schemas/index.ts";
import {
  API,
  ENTITY,
  PI_COMMAND_NOTE,
  VENDOR_EDIT,
  VENDOR_VIEW,
  entitySlugArg,
  uuidArg,
  walletAddressArg,
  withPiCommand,
} from "./common.ts";

const DEVICES = `${ENTITY}/devices`;
const create = vendorDeviceCreateSchema.shape;
const update = vendorDeviceUpdateSchema.shape;
const test = deviceTestCommandSchema.shape;

export const deviceTools: ToolSpec[] = [
  {
    name: "list_devices",
    description:
      "List every device in the organization (GET /api/v1/entities/:entitySlug/devices), each with walletAddress, label, status, its offering, location and model names, and its slot count. Deleted devices are omitted. " +
      VENDOR_VIEW,
    route: `GET ${DEVICES}`,
    input: { entitySlug: entitySlugArg },
  },
  {
    name: "list_offering_devices",
    description:
      "List the devices registered to one offering (GET /api/v1/entities/:entitySlug/devices/service/:serviceId). " +
      VENDOR_VIEW,
    route: `GET ${DEVICES}/service/:serviceId`,
    input: {
      entitySlug: entitySlugArg,
      serviceId: uuidArg(
        "Offering UUID (the route calls it serviceId; from list_location_offerings or list_model_offerings)"
      ),
    },
  },
  {
    name: "lookup_device",
    description:
      "Check whether a device wallet address can be registered (GET /api/v1/entities/:entitySlug/devices/lookup/:walletAddress). Returns status 'available' (free to add), 'owned' (already this organization's, with its offeringId and label) or 'taken' (another organization's; no details). " +
      VENDOR_VIEW,
    route: `GET ${DEVICES}/lookup/:walletAddress`,
    input: { entitySlug: entitySlugArg, walletAddress: walletAddressArg },
  },
  {
    name: "register_device",
    description:
      "Register a device to an offering (POST /api/v1/entities/:entitySlug/devices). Needs `deviceProof`: a payload the physical device signed with its own key within the last 5 minutes, which only the vendor mobile app can obtain (over BLE, during setup). " +
      "It cannot be made up: without a fresh proof from the device this returns 400/401, so send the user to the vendor app to add a device. For a single-slot model the device's one slot is created automatically. " +
      "409 if the wallet address is already registered; a deleted device is reactivated. Returns the device. " +
      VENDOR_EDIT,
    route: `POST ${DEVICES}`,
    input: {
      entitySlug: entitySlugArg,
      deviceProof: create.deviceProof.describe(
        "The device's signed identity, exactly as the device returned it: { data: { walletAddress, ...}, signing: { walletAddress, message, signature } }. `signing.message` is the JSON of `data` plus a signing_timestamp"
      ),
      vendorOfferingId: create.vendorOfferingId.describe(
        "Offering UUID to attach the device to"
      ),
      label: create.label.describe(
        "Name for the device, e.g. 'Washer 3'. For single-slot models it is also the slot's label"
      ),
      connectionString: create.connectionString.describe(
        "Optional connection hint the apps use to reach the device (e.g. its WebSocket address)"
      ),
    },
  },
  {
    name: "update_device",
    description:
      "Rename a device or move it to another offering (PUT /api/v1/entities/:entitySlug/devices/:walletAddress). The target offering must belong to this organization. Moving changes the prices buyers see at that device immediately. Returns the updated device. " +
      VENDOR_EDIT,
    route: `PUT ${DEVICES}/:walletAddress`,
    input: {
      entitySlug: entitySlugArg,
      walletAddress: walletAddressArg,
      label: update.label.describe("New label"),
      vendorOfferingId: update.vendorOfferingId.describe(
        "Offering UUID to move the device to"
      ),
    },
  },
  {
    name: "delete_device",
    description:
      "Remove a device from the organization (DELETE /api/v1/entities/:entitySlug/devices/:walletAddress). A soft delete: buyers can no longer purchase at it, and getting it back means registering it again with a fresh proof from the physical device. Confirm with the user first. " +
      VENDOR_EDIT,
    route: `DELETE ${DEVICES}/:walletAddress`,
    input: { entitySlug: entitySlugArg, walletAddress: walletAddressArg },
  },
  {
    name: "create_device_test_command",
    description:
      "Mint a server-signed bench-test command that switches one relay pin of a device on or off (POST /api/v1/entities/:entitySlug/devices/:walletAddress/test-command). Returns { data: the device, pi: the signed command }. The command expires in about 60 seconds and is not tied to an order. " +
      PI_COMMAND_NOTE +
      " Relayed to the device it energizes real hardware: an 'on' must be followed by an 'off'. " +
      VENDOR_EDIT,
    route: `POST ${DEVICES}/:walletAddress/test-command`,
    input: {
      entitySlug: entitySlugArg,
      walletAddress: walletAddressArg,
      pinNumber: test.pinNumber.describe(
        "Logical pin number on the device (1-64), not a GPIO number"
      ),
      state: test.state.describe(
        "'on' holds the relay closed; 'off' releases it"
      ),
    },
    run: ({ entitySlug, walletAddress, pinNumber, state }, api) =>
      withPiCommand(
        api,
        "POST",
        `${API}/entities/${api.seg(entitySlug)}/devices/${api.seg(walletAddress)}/test-command`,
        { pinNumber, state }
      ),
  },
  {
    name: "get_server_setup_payload",
    description:
      "Get the server-signed SETUP_SERVER command that tells a new device which server wallet to trust (GET /api/v1/device-setup/server-wallet). Returns a command { command: 'SETUP_SERVER', data, signing }. " +
      "The vendor app relays it to the device during setup; from here it is only useful to read the server's wallet address. Requires the vendor role.",
    route: `GET ${API}/device-setup/server-wallet`,
  },
  {
    name: "get_device_qr",
    description:
      "Get the data to print as a device's QR code (GET /api/v1/entities/:entitySlug/qr/:walletAddress). Returns { deviceWalletAddress, qrData, format }: `qrData` is the text to encode (the wallet address); no image is generated. " +
      VENDOR_VIEW,
    route: `GET ${ENTITY}/qr/:walletAddress`,
    input: { entitySlug: entitySlugArg, walletAddress: walletAddressArg },
  },
];
