/**
 * @fileoverview Buyer tools (`src/routes/buyer/*.ts`): looking up a device,
 * ordering, paying, and the server-signed authorization the device runs on.
 *
 * These routes move real money (Stripe) and produce commands for physical
 * machines. The buyer app normally drives them while standing at the device:
 * it reads a signed proof from the device over BLE, and relays the signed
 * authorization back to it. An MCP client can do neither, so the descriptions
 * say plainly what each call does and does not achieve on its own.
 *
 * KEEP IN SYNC with the routes and `src/schemas/index.ts`.
 */

import { z } from "zod";
import type { ToolSpec } from "@sudobility/mcp_service";
import {
  createAuthorizationSchema,
  createOrderSchema,
  deviceVerifySchema,
  telemetryEventSchema,
} from "../../schemas/index.ts";
import {
  API,
  PI_COMMAND_NOTE,
  uuidArg,
  walletAddressArg,
  withPiCommand,
} from "./common.ts";

const BUYER = `${API}/buyer`;
const verify = deviceVerifySchema.shape;
const order = createOrderSchema.shape;
const authorization = createAuthorizationSchema.shape;
const telemetry = telemetryEventSchema.shape;

const orderIdArg = uuidArg(
  "Order UUID (`id` from create_order or list_my_orders)"
);
const paymentMethodIdArg = z
  .string()
  .min(1)
  .describe(
    "Stripe payment method id (`id` from list_payment_methods, 'pm_...')"
  );

export const buyerTools: ToolSpec[] = [
  // ---- devices -------------------------------------------------------------
  {
    name: "verify_device",
    description:
      "Verify a device's signed proof and get everything a buyer needs to order from it (POST /api/v1/buyer/devices/verify): the offering, model, pricing tiers, whether it is open now (`operating`, `operatingPeriod`), and each slot with its price and availability. Public (no sign-in needed). " +
      "`signedPayload` and `signature` come from the physical device (over BLE, or its QR/WebSocket handshake), are valid for 2 minutes and can be used once; they cannot be made up. Without them, use the buyer app at the device.",
    route: `POST ${BUYER}/devices/verify`,
    query: ["tz"],
    input: {
      deviceWalletAddress: verify.deviceWalletAddress.describe(
        "The device's Ethereum wallet address (0x + 40 hex chars)"
      ),
      signedPayload: verify.signedPayload.describe(
        "The exact JSON string the device signed. It contains walletAddress, a nonce, and signing_timestamp (ISO) or timestamp (unix seconds)"
      ),
      signature: verify.signature.describe(
        "The device's Ethereum signature of signedPayload"
      ),
      tz: z
        .string()
        .optional()
        .describe(
          "IANA time zone used to evaluate opening hours, e.g. 'America/Los_Angeles' (default UTC). Sent as a query parameter"
        ),
    },
  },

  // ---- orders --------------------------------------------------------------
  {
    name: "list_my_orders",
    description:
      "List the signed-in user's own orders as a buyer, newest first, at most 50 (GET /api/v1/buyer/orders). Each has id, deviceWalletAddress, pricingTierId, slotId, amountCents, authorizedSeconds, status (CREATED, PAID, AUTHORIZED, RUNNING, DONE, FAILED), createdAt.",
    route: `GET ${BUYER}/orders`,
  },
  {
    name: "create_order",
    description:
      "Create an order at a device (POST /api/v1/buyer/orders). No money moves yet: the order is CREATED and holds its slot for up to 10 minutes. " +
      "`amountCents` must be an amount the tier can produce: exactly the price for a fixed tier; the start price plus a whole number of marginal steps for a timed tier (max 1,000,000). " +
      "409 if the slot is in use; 400 for devices whose model takes payment at the end (not supported yet). Returns the order. Next: pay_order.",
    route: `POST ${BUYER}/orders`,
    input: {
      deviceWalletAddress: order.deviceWalletAddress.describe(
        "The device's Ethereum wallet address (0x + 40 hex chars); must be an active registered device"
      ),
      pricingTierId: order.pricingTierId.describe(
        "Id of the pricing tier being bought: one of the offering's tiers, or the slot's own tier (both from verify_device)"
      ),
      amountCents: order.amountCents.describe(
        "Amount to charge, in the tier currency's minor units (cents)"
      ),
      slotId: order.slotId.describe(
        "Slot UUID (from verify_device). Needed for multi-slot devices and for slots with their own price"
      ),
    },
  },
  {
    name: "get_my_order",
    description:
      "Get one of the signed-in user's own orders (GET /api/v1/buyer/orders/:id). 403 for another buyer's order.",
    route: `GET ${BUYER}/orders/:id`,
    input: { id: orderIdArg },
  },
  {
    name: "pay_order",
    description:
      "CHARGES THE USER'S CARD for a CREATED order (POST /api/v1/buyer/orders/:id/pay), then creates the device authorization. Real money, immediately; only call it when the user has explicitly asked to pay this order and amount. " +
      "On success returns { data: the PAID order, pi: the signed EXECUTE command }. " +
      PI_COMMAND_NOTE +
      " If the command cannot be delivered to the device, call cancel_order to refund. A failed charge marks the order FAILED.",
    route: `POST ${BUYER}/orders/:id/pay`,
    input: { id: orderIdArg, paymentMethodId: paymentMethodIdArg },
    // The route wants the order id in the body as well as the path, and
    // answers with a `pi` command next to `data`.
    run: ({ id, paymentMethodId }, api) =>
      withPiCommand(api, "POST", `${BUYER}/orders/${api.seg(id)}/pay`, {
        orderId: id,
        paymentMethodId,
      }),
  },
  {
    name: "cancel_order",
    description:
      "Cancel one of the user's own orders that has not started running (POST /api/v1/buyer/orders/:id/cancel): status CREATED, PAID or AUTHORIZED. Frees the slot at once and, if the card was charged, refunds the payment in full. " +
      "The order ends as FAILED and cannot be reopened. A RUNNING or finished order cannot be cancelled (400).",
    route: `POST ${BUYER}/orders/:id/cancel`,
    input: { id: orderIdArg },
  },

  // ---- authorizations ------------------------------------------------------
  {
    name: "create_authorization",
    description:
      "Create the server-signed authorization for a PAID order (POST /api/v1/buyer/authorizations) and mark the order AUTHORIZED. pay_order already does this on success, so this is only for an order that is PAID without one; 409 if one exists. " +
      "Returns { data: the order, pi: the signed EXECUTE command }, which expires 5 minutes after creation. " +
      PI_COMMAND_NOTE,
    route: `POST ${BUYER}/authorizations`,
    input: {
      orderId: authorization.orderId.describe("UUID of the PAID order"),
    },
    run: ({ orderId }, api) =>
      withPiCommand(api, "POST", `${BUYER}/authorizations`, { orderId }),
  },
  {
    name: "get_authorization",
    description:
      "Get the existing authorization for an order (GET /api/v1/buyer/authorizations/:orderId). Returns { data: the order, pi: the signed EXECUTE command } exactly as first issued (same nonce and expiry), for re-sending to the device. " +
      PI_COMMAND_NOTE,
    route: `GET ${BUYER}/authorizations/:orderId`,
    input: { orderId: orderIdArg },
    run: ({ orderId }, api) =>
      withPiCommand(api, "GET", `${BUYER}/authorizations/${api.seg(orderId)}`),
  },

  // ---- payment methods -----------------------------------------------------
  {
    name: "list_payment_methods",
    description:
      "List the user's saved cards (GET /api/v1/buyer/payment-methods): id, brand, last4, expMonth, expYear, isDefault. Creates the user's Stripe customer record on first use. Card numbers are never returned.",
    route: `GET ${BUYER}/payment-methods`,
  },
  {
    name: "create_setup_intent",
    description:
      "Start adding a card (POST /api/v1/buyer/payment-methods/setup-intent). Returns { clientSecret } for a Stripe SetupIntent. The card details themselves can only be entered in Stripe's own form in the buyer app or web app, never through this server: " +
      "to add a card, send the user to the app instead of calling this.",
    route: `POST ${BUYER}/payment-methods/setup-intent`,
  },
  {
    name: "delete_payment_method",
    description:
      "Remove one of the user's saved cards (DELETE /api/v1/buyer/payment-methods/:id). The card is detached in Stripe and must be entered again to be used. 404 if it is not this user's card.",
    route: `DELETE ${BUYER}/payment-methods/:id`,
    input: { id: paymentMethodIdArg },
  },
  {
    name: "set_default_payment_method",
    description:
      "Make one of the user's saved cards the default (PUT /api/v1/buyer/payment-methods/:id/default). 404 if it is not this user's card.",
    route: `PUT ${BUYER}/payment-methods/:id/default`,
    input: { id: paymentMethodIdArg },
  },

  // ---- telemetry -----------------------------------------------------------
  {
    name: "log_device_telemetry",
    description:
      "Append one event to a device's communication log (POST /api/v1/buyer/telemetry). The apps call it after each exchange with a device; it is a diagnostic record with no effect on orders. Returns the stored log row. The device must be registered.",
    route: `POST ${BUYER}/telemetry`,
    input: {
      deviceWalletAddress: walletAddressArg,
      direction: telemetry.direction.describe(
        "'PI_TO_SRV': a message from the device. 'SRV_TO_PI': a command sent to the device"
      ),
      ok: telemetry.ok.describe("Whether the exchange succeeded"),
      details: telemetry.details.describe("Free-text detail, e.g. the error"),
    },
  },
];
