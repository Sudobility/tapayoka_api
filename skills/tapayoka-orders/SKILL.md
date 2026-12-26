---
name: tapayoka-orders
description: Use when reviewing Tapayoka orders, revenue and device activity for a vendor, or a buyer's own Tapayoka orders and saved cards. Trigger on /tapayoka-orders, "how much did we make today / this week on Tapayoka", "show recent orders", "which machines are failing", "what is our success rate", "why did this order fail", "show my Tapayoka purchases", "cancel / refund my order", "remove my saved card", or "set my default card".
---

# Tapayoka Orders & Payments

Read orders and revenue, and manage a buyer's own orders and cards, through the
Tapayoka MCP server at `{{MCP_URL}}`. Tapayoka is a QR-to-device cashless
payment system: a buyer scans a machine's QR code, pays by card, and the
machine runs.

For setting up locations, prices, devices and team, use the `tapayoka-vendor`
skill.

## Connecting

The MCP server is part of the Tapayoka API; nothing runs locally. On first use
the client opens a browser page where the user signs in to Tapayoka and
approves the connection. The tools then act as that user. If the tools are
missing, ask the user to enable the Tapayoka plugin (or add `{{MCP_URL}}` as
an HTTP MCP server) and stop.

Call `get_current_user` first. Its `role` says which half of this skill
applies: `vendor` accounts can use both; `buyer` accounts only the buyer
tools.

## Order lifecycle

```
CREATED ──pay──▶ PAID ──authorize──▶ AUTHORIZED ──device starts──▶ RUNNING ──▶ DONE
   │               │                     │
   └───────────────┴─────────────────────┴──▶ FAILED  (payment failed, or cancelled before running)
```

- `amountCents` is integer minor units of the tier's currency;
  `authorizedSeconds` is the run time bought.
- A CREATED / PAID / AUTHORIZED order holds its slot for up to 10 minutes,
  then stops blocking it.
- The payment flow moves an order as far as AUTHORIZED. RUNNING and DONE are
  defined for the machine's own progress and may never be set.
- An **authorization** is the server-signed command the machine runs on. It is
  created when payment succeeds and expires after 5 minutes. The buyer's app
  relays it to the machine over Bluetooth or WebSocket.

## Vendor: orders and revenue

```
list_entities             → the entitySlug
get_entity_order_stats    → totalDevices, activeDevices, totalOrders, activeOrders,
                            revenueTodayCents, revenueThisWeekCents, successRate
list_entity_orders        → recent orders, newest first (limit, default 50)
list_devices              → map a deviceWalletAddress to its label, location and model
```

What the numbers mean:

- Revenue counts **DONE** orders only, in cents, summed across currencies
  without conversion. Say so if the vendor prices in more than one currency.
- `successRate` is DONE / (DONE + FAILED), from 0 to 1; 1 when there are none.
- `activeOrders` is orders RUNNING right now.
- There is no date filter or paging. For anything beyond today/this week,
  fetch with a larger `limit` and aggregate `createdAt` yourself; say how far
  back the data you fetched reaches rather than implying it is complete.

Read the results with care, and tell the user what you see rather than
drawing a conclusion the data cannot carry:

- A paid order normally rests at **AUTHORIZED**: that is the last status the
  payment flow itself sets. If the stats show zero revenue while
  `totalOrders` is not zero, the orders have simply not been marked DONE; do
  not report "no revenue". Say that completed-order revenue reads zero and
  offer the sum of `amountCents` over PAID/AUTHORIZED orders instead, labelled
  as "paid orders".
- `list_entity_orders` can return fewer orders than `totalOrders` counts (it
  only includes orders that carry an offering record). If the two disagree,
  say so; do not present the list as complete.
- FAILED means the charge failed or the buyer cancelled before the machine
  ran (a cancelled paid order was refunded).

Finding a problem machine: `list_entity_orders` with a generous `limit`,
group by `deviceLabel`, and compare FAILED with the rest. A device with many
FAILED orders is where buyers are giving up or being refunded: check its
power, Bluetooth range and wiring with the vendor.

Vendors cannot refund or cancel a buyer's order through this API.

## Buyer: my orders and cards

```
list_my_orders / get_my_order   → the user's own purchases
cancel_order                    → only before it runs; refunds the card if it was charged
list_payment_methods            → saved cards: brand, last4, expiry, isDefault
set_default_payment_method      → pick the default card
delete_payment_method           → remove a card
```

- `cancel_order` works for CREATED, PAID and AUTHORIZED orders. It refunds in
  full if the card was charged and marks the order FAILED. A RUNNING or DONE
  order cannot be cancelled here; point the user to the vendor or
  support@tapayoka.com.
- **Adding a card** is done in the Tapayoka app, where Stripe's own form takes
  the card details. Never ask for a card number, and do not call
  `create_setup_intent` to "add a card": it only returns a secret for that
  form.

## Buying from here: usually the wrong tool

Paying at a machine needs the phone next to it: the app reads a signed proof
from the machine (`verify_device`) and afterwards delivers the signed
authorization to it. From an MCP client the charge would go through and the
machine would not start. So:

- Do not call `pay_order` unless the user explicitly asks to pay a specific
  order and understands the machine must still be started from the app. It
  charges a real card immediately.
- If a charge was made and the machine did not start, `cancel_order` (while
  the order is PAID or AUTHORIZED) refunds it.
- `verify_device`, `create_order`, `create_authorization`,
  `get_authorization` and `log_device_telemetry` exist because the apps use
  them; they are for diagnosis, not for shopping.

## Rules

- **Money moves on `pay_order` and `cancel_order` only.** Confirm the order id
  and amount with the user before either.
- **Report amounts in currency, not cents**, and name the period and the
  status filter you used ("DONE orders today").
- **Do not show another person's data.** Buyer tools return only the signed-in
  user's orders and cards; vendor tools only that organization's orders.
- **Errors.** `401`: sign in again. `403`: a vendor tool on a buyer account,
  or an order that belongs to someone else. `404`: wrong id. `409`: the slot
  is in use, or an authorization already exists.

## Tools

| Group | Tools |
|---|---|
| Account | `get_current_user`, `list_entities` |
| Vendor reporting | `get_entity_order_stats`, `list_entity_orders`, `list_devices` |
| Buyer orders | `list_my_orders`, `get_my_order`, `cancel_order`, `create_order`, `pay_order` |
| Buyer cards | `list_payment_methods`, `set_default_payment_method`, `delete_payment_method`, `create_setup_intent` |
| Device flow (apps) | `verify_device`, `create_authorization`, `get_authorization`, `log_device_telemetry` |

## MCP server used

`{{SERVER_NAME}}` at `{{MCP_URL}}` (HTTP). It is served by the Tapayoka API
itself. The user signs in through the browser on first use; no key or local
setup is needed.
