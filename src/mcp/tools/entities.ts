/**
 * @fileoverview Organization (entity), member and invitation tools
 * (`src/routes/entities.ts`). Entity roles: owner > manager > member.
 * KEEP IN SYNC with the routes.
 */

import { z } from "zod";
import { compact, type ToolSpec } from "@sudobility/mcp_service";
import { API, ENTITY, entitySlugArg } from "./common.ts";

const assignableRoleArg = z
  .enum(["manager", "member"])
  .describe(
    "Entity role: 'manager' can edit locations, models, offerings, devices and slots; 'member' is read-only. Ownership cannot be assigned here."
  );

const memberIdArg = z
  .string()
  .min(1)
  .describe("The member's user id (`userId` from list_entity_members)");

const invitationIdArg = z
  .string()
  .min(1)
  .describe("Invitation id (`id` from list_entity_invitations)");

export const entityTools: ToolSpec[] = [
  {
    name: "list_entities",
    description:
      "List the organizations (entities) the signed-in user belongs to, each with the user's role in it (GET /api/v1/entities). " +
      "Each has id, entitySlug, displayName, entityType, userRole. The `entitySlug` is the first argument of every vendor tool.",
    route: `GET ${API}/entities`,
  },
  {
    name: "create_entity",
    description:
      "Create the user's organization and make the account a vendor (POST /api/v1/entities). Records acceptance of the Terms of Service (tosAcceptedAt) and sets the account role to 'vendor'; neither can be undone through the API. " +
      "If the user already has an entity, that one is returned instead. Only call this when the user has explicitly agreed to the Terms of Service.",
    route: `POST ${API}/entities`,
    input: {
      displayName: z
        .string()
        .optional()
        .describe(
          "Organization name. Defaults to the user's display name or the local part of their email."
        ),
      acceptTos: z
        .literal(true)
        .describe(
          "Must be true: the user accepts the Tapayoka Terms of Service. Ask the user; never assume."
        ),
    },
  },
  {
    name: "get_entity",
    description:
      "Get one organization by slug, with the signed-in user's role in it (GET /api/v1/entities/:entitySlug). Members only.",
    route: `GET ${ENTITY}`,
    input: { entitySlug: entitySlugArg },
  },
  {
    name: "update_entity",
    description:
      "Update an organization's details (PUT /api/v1/entities/:entitySlug). Owner or manager. Returns the updated entity. " +
      "Setting `newEntitySlug` renames the slug that every other tool and the web app's URLs use; the old slug stops working at once.",
    route: `PUT ${ENTITY}`,
    input: {
      entitySlug: entitySlugArg,
      displayName: z.string().optional().describe("New display name"),
      newEntitySlug: z
        .string()
        .min(1)
        .optional()
        .describe(
          "New slug (sent as `entitySlug` in the body). Must be unique. Omit to keep the current slug."
        ),
      description: z.string().optional().describe("New description"),
      avatarUrl: z.string().optional().describe("New avatar image URL"),
    },
    // The body field that renames the slug has the same name as the path
    // parameter, so the default handler cannot express it.
    run: ({ entitySlug, newEntitySlug, ...rest }, api) =>
      api.put(`${API}/entities/${api.seg(entitySlug)}`, {
        body: compact({ ...rest, entitySlug: newEntitySlug }),
      }),
  },
  {
    name: "delete_entity",
    description:
      "Delete an organization (DELETE /api/v1/entities/:entitySlug). Owner only; personal entities cannot be deleted. IRREVERSIBLE: its locations, models, offerings and devices become unreachable. Confirm with the user first.",
    route: `DELETE ${ENTITY}`,
    input: { entitySlug: entitySlugArg },
  },
  {
    name: "list_entity_members",
    description:
      "List an organization's members (GET /api/v1/entities/:entitySlug/members): userId, role, isActive, joinedAt and basic user info. Any member can call it.",
    route: `GET ${ENTITY}/members`,
    input: { entitySlug: entitySlugArg },
  },
  {
    name: "update_member_role",
    description:
      "Change a member's role (PUT /api/v1/entities/:entitySlug/members/:memberId). Owner only. The owner's role cannot be changed and nobody can be made owner.",
    route: `PUT ${ENTITY}/members/:memberId`,
    input: {
      entitySlug: entitySlugArg,
      memberId: memberIdArg,
      role: assignableRoleArg,
    },
  },
  {
    name: "remove_entity_member",
    description:
      "Remove a member from an organization (DELETE /api/v1/entities/:entitySlug/members/:memberId). Owner only. The person loses access immediately; they need a new invitation to return.",
    route: `DELETE ${ENTITY}/members/:memberId`,
    input: { entitySlug: entitySlugArg, memberId: memberIdArg },
  },
  {
    name: "list_entity_invitations",
    description:
      "List an organization's invitations (GET /api/v1/entities/:entitySlug/invitations): id, email, role, status, token, expiresAt. Owner only.",
    route: `GET ${ENTITY}/invitations`,
    input: { entitySlug: entitySlugArg },
  },
  {
    name: "invite_member",
    description:
      "Invite a person by email to join an organization (POST /api/v1/entities/:entitySlug/invitations). Owner only; personal entities cannot invite. Returns the invitation including its `token`. " +
      "This API does not send an email: give the invitee the token or have them sign in with that email and use list_my_invitations.",
    route: `POST ${ENTITY}/invitations`,
    input: {
      entitySlug: entitySlugArg,
      email: z
        .string()
        .email()
        .describe("Email address of the person to invite"),
      role: assignableRoleArg,
    },
  },
  {
    name: "renew_invitation",
    description:
      "Extend a pending invitation's expiry (PUT /api/v1/entities/:entitySlug/invitations/:invitationId). Owner only. Returns the renewed invitation.",
    route: `PUT ${ENTITY}/invitations/:invitationId`,
    input: { entitySlug: entitySlugArg, invitationId: invitationIdArg },
  },
  {
    name: "cancel_invitation",
    description:
      "Cancel a pending invitation (DELETE /api/v1/entities/:entitySlug/invitations/:invitationId). Owner only. Its token stops working.",
    route: `DELETE ${ENTITY}/invitations/:invitationId`,
    input: { entitySlug: entitySlugArg, invitationId: invitationIdArg },
  },
];
