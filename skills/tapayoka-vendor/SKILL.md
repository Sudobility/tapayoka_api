---
name: tapayoka-vendor
description: Use when setting up or managing a Tapayoka vendor account - the organization, its locations, device models, offerings and price menus, devices, slots, and team. Trigger on /tapayoka-vendor, "add a location to Tapayoka", "set up a new laundromat / parking lot / locker bank", "change the price of the washers", "add a pricing tier", "set opening hours", "create locker slots", "why can't buyers pay at this machine", "rename a device", "move a device to another offering", "invite someone to my Tapayoka organization", or "print the QR code for a device".
---

# Tapayoka Vendor Setup

Manage a vendor's Tapayoka account through the Tapayoka MCP server at
`{{MCP_URL}}`. Tapayoka is a QR-to-device cashless payment system: a buyer
scans the QR code on a machine (washer, dryer, parking bay, charger, locker,
vending column), pays by card, and the machine runs.

For reading orders and revenue, or a buyer's own orders and cards, use the
`tapayoka-orders` skill.

## Connecting

The MCP server is part of the Tapayoka API; nothing runs locally. On first use
the client opens a browser page where the user signs in to Tapayoka and
approves the connection. After that the tools act as that user, with exactly
that user's permissions.

If the tools are missing, the server is not connected: ask the user to enable
the Tapayoka plugin (or add `{{MCP_URL}}` as an HTTP MCP server) and stop.

Start every session with:

```
get_current_user   → role must be "vendor" (a new account is "buyer")
list_entities      → the entitySlug every vendor tool takes, and the user's role in it
```

A `403 Access denied. Required role: vendor` means the account has no
organization yet. `create_entity` makes one and turns the account into a
vendor, but it also records acceptance of the Terms of Service: ask the user
first, and pass `acceptTos: true` only after they agree.

## Object model

```
Entity (the vendor organization; entitySlug)
 ├─ Location      a physical site with an address
 ├─ Model         a kind of machine and how it behaves (not priced itself)
 └─ Offering      one Model at one Location: the price menu + opening hours
     └─ Device    one physical controller, identified by its wallet address
         └─ Slot  one sellable unit of the device (the whole machine, or one
                  bay / locker door / vending column)
```

- **Model** fields: `type` (Washer, Dryer, Parking, Charging, Locker, Vending,
  Tourist Binocular), `pricing` (fixed | variable), `slot` (single | multi1D |
  multi2D), `slotPricing` (Tiered | Unique), `action` (timed | sequence),
  `interruption` (stop | continue), `payment` (atStart | atEnd).
  `payment: atEnd` is defined but buyers cannot purchase from it yet.
- **Offering** holds `pricingTiers` (the price menu) and an optional
  `schedule`. A location has at most one live offering per model.
- **Pricing tier**: `{ id, name, currencyCode, type, ... }`.
  - `type: "fixed"`: `price` as a decimal string (`"2.50"`).
  - `type: "timed"`: `startPrice` buys `startDuration` + `startDurationUnit`;
    every further `marginalDuration` + `marginalDurationUnit` costs
    `marginalPrice`. Units: seconds, minutes, hours.
  - `id` is any string unique within the offering. Orders and slots refer to a
    tier by it, so keep ids stable when editing prices.
- **Slot price**: with `slotPricing: Tiered` a slot points at an offering tier
  (`pricingTierId`); with `Unique` it carries its own `pricingTier`. Never both.
- **Entity roles**: owner (everything, including team), manager (edit
  locations, models, offerings, devices, slots), member (read-only).

Tier prices are decimal strings; order amounts are integer cents.

## Workflow: set up a new site

```
list_locations / create_location     → the site (all address fields required)
list_models / create_model           → the kind of machine; reuse an existing one if it fits
create_offering                      → vendorLocationId + vendorModelId + name + pricingTiers (+ schedule)
(vendor mobile app)                  → register each physical device to the offering
list_devices                         → confirm the devices arrived
bulk_create_device_slots             → for multi-slot models: rows x columns, labels like A1, A2
update_device_slot                   → give each slot its pricingTierId (Tiered) or pricingTier (Unique)
get_device_qr                        → the text to print as each device's QR code
```

Example fixed tier and timed tier:

```json
[
  { "type": "fixed", "id": "wash", "name": "Wash", "currencyCode": "USD", "price": "3.50" },
  { "type": "timed", "id": "dry", "name": "Dry", "currencyCode": "USD",
    "startPrice": "1.00", "startDuration": 10, "startDurationUnit": "minutes",
    "marginalPrice": "0.25", "marginalDuration": 5, "marginalDurationUnit": "minutes" }
]
```

## Workflow: change a price

```
list_location_offerings (or list_model_offerings)  → find the offering and read its pricingTiers
update_offering                                    → send the WHOLE pricingTiers array with the change
```

`pricingTiers` and `schedule` are replaced whole on update: read, edit, send
everything back. Keep each tier's `id`. Removing a tier that a slot still uses
is refused (409): re-point those slots with `update_device_slot` first. For a
`Unique`-priced slot, change the slot's own `pricingTier` instead.

## Workflow: team

```
list_entity_members                       → who is in the organization
invite_member (email, role)               → owner only; returns the invitation and its token
list_entity_invitations / renew_invitation / cancel_invitation
update_member_role / remove_entity_member → owner only
```

The API does not email the invitee. They sign in with that email and see the
invitation in the app (or `list_my_invitations` → `accept_invitation`).

## What needs the physical device

- **Registering a device** (`register_device`) needs a proof the device signed
  with its own key in the last 5 minutes. Only the vendor mobile app can get
  it, over Bluetooth during setup. Do not try to construct one: send the user
  to the app, then continue here once `list_devices` shows the device.
  `lookup_device` tells whether a wallet address is free, already theirs, or
  taken by another organization.
- **Test commands** (`create_device_test_command`) and
  `get_server_setup_payload` return a server-signed command. This server cannot
  deliver it to a device; the app relays it. Calling them from here actuates
  nothing.

## Rules

- **Read before you write.** List first; reuse an existing location or model
  rather than creating a near-duplicate.
- **Price and offering changes are live at once.** The next buyer who scans
  sees them. State the old and new price and get a clear yes before
  `update_offering`, `update_device_slot`, or moving a device with
  `update_device`.
- **Deletes are soft but not restorable from here.** `delete_location` and
  `delete_model` do not delete the offerings under them: check
  `list_location_offerings` / `list_model_offerings` and deal with those first.
  `delete_device` means registering again at the machine.
  `delete_all_device_slots` leaves a device with nothing to sell.
  `delete_entity` is permanent. Confirm each with the user.
- **Buyers cannot pay at a machine?** Check, in order: the device is in
  `list_devices` and Active; its offering still exists and has pricing tiers;
  the model's `payment` is `atStart`; the offering's `schedule` covers now;
  `list_device_slots` shows slots, each with a price for multi-slot models.
- **Errors.** `401`: sign in again. `403`: not a vendor, not a member of that
  entity, or the entity role is too low (members are read-only). `404`: wrong
  slug or id, or the object belongs to another organization. `409`: a
  duplicate, or something still in use.

## Tools

| Group | Tools |
|---|---|
| Account | `get_current_user`, `list_my_invitations`, `accept_invitation`, `decline_invitation` |
| Organization | `list_entities`, `create_entity`, `get_entity`, `update_entity`, `delete_entity` |
| Team | `list_entity_members`, `update_member_role`, `remove_entity_member`, `list_entity_invitations`, `invite_member`, `renew_invitation`, `cancel_invitation` |
| Locations | `list_locations`, `get_location`, `create_location`, `update_location`, `delete_location`, `list_location_offerings` |
| Models | `list_models`, `get_model`, `create_model`, `update_model`, `delete_model`, `list_model_offerings` |
| Offerings | `get_offering`, `create_offering`, `update_offering`, `delete_offering` |
| Devices | `list_devices`, `list_offering_devices`, `lookup_device`, `register_device`, `update_device`, `delete_device`, `get_device_qr`, `create_device_test_command`, `get_server_setup_payload` |
| Slots | `list_device_slots`, `create_device_slot`, `bulk_create_device_slots`, `update_device_slot`, `delete_device_slot`, `delete_all_device_slots` |
| Diagnostics | `check_api_health`, `check_health`, `get_api_info` |

## MCP server used

`{{SERVER_NAME}}` at `{{MCP_URL}}` (HTTP). It is served by the Tapayoka API
itself. The user signs in through the browser on first use; no key or local
setup is needed.
