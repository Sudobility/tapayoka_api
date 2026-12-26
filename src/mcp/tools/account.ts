/**
 * @fileoverview Current-user tools (`src/routes/me.ts`, `src/routes/invitations.ts`).
 * KEEP IN SYNC with the routes.
 */

import { z } from "zod";
import type { ToolSpec } from "@sudobility/mcp_service";
import { API } from "./common.ts";

const invitationTokenArg = z
  .string()
  .min(1)
  .describe(
    "The invitation's `token` (from list_my_invitations, or the invitation link), not its id"
  );

export const accountTools: ToolSpec[] = [
  {
    name: "get_current_user",
    description:
      "Get the signed-in user's profile (GET /api/v1/me): id, firebaseUid, email, displayName, role ('buyer' or 'vendor') and tosAcceptedAt. " +
      "A user starts as a buyer; role becomes 'vendor' after create_entity. Vendor tools return 403 until then. Call this first to confirm the account.",
    route: `GET ${API}/me`,
  },
  {
    name: "list_my_invitations",
    description:
      "List pending invitations addressed to the signed-in user's email (GET /api/v1/invitations). " +
      "Each has id, entityId, email, role, status, token, expiresAt. Returns [] when the account has no email.",
    route: `GET ${API}/invitations`,
  },
  {
    name: "accept_invitation",
    description:
      "Accept an invitation to join an organization (POST /api/v1/invitations/:token/accept). The signed-in user becomes a member with the invited role. Returns { accepted: true }. " +
      "Note: accepting does not by itself grant the account-level 'vendor' role that the entity-scoped vendor tools require.",
    route: `POST ${API}/invitations/:token/accept`,
    input: { token: invitationTokenArg },
  },
  {
    name: "decline_invitation",
    description:
      "Decline an invitation (POST /api/v1/invitations/:token/decline). Returns { declined: true }. The inviter would have to send a new one.",
    route: `POST ${API}/invitations/:token/decline`,
    input: { token: invitationTokenArg },
  },
];
