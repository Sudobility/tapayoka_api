/**
 * The MCP tools that replace the default handler (`run`): each must call the
 * route it declares, with the body that route's schema accepts, and must keep
 * the signed `pi` command the default unwrapping would drop.
 */

import { describe, expect, it } from "vitest";
import { createInProcessApi } from "@sudobility/mcp_service";
import { tools } from "../src/mcp/tools/index.ts";
import {
  createAuthorizationSchema,
  deviceTestCommandSchema,
  processPaymentSchema,
} from "../src/schemas/index.ts";

const ORDER = "7b0d6c1e-3a52-4c0f-9d2b-6f1f6f0a9e11";
const WALLET = "0x00000000000000000000000000000000000000aA";
const PI = { command: "EXECUTE", data: {}, signing: {} };

interface Seen {
  method: string;
  path: string;
  body: unknown;
}

/** An API that records the request and answers like the route would. */
function fakeApi(answer: unknown) {
  const seen: Seen[] = [];
  const api = createInProcessApi({
    baseUrl: "http://localhost",
    headers: {},
    fetch: async request => {
      const text = await request.text();
      seen.push({
        method: request.method,
        path: new URL(request.url).pathname,
        body: text ? JSON.parse(text) : undefined,
      });
      return Response.json(answer);
    },
  });
  return { api, seen };
}

const ctx = {
  authMethod: "oauth" as const,
  userId: "u",
  userEmail: null,
  header: () => undefined,
};

function tool(name: string) {
  const spec = tools.find(t => t.name === name);
  if (!spec?.run) throw new Error(`${name} has no run handler`);
  return spec;
}

/** `:param` segments of the declared route filled in, for comparison. */
function declaredPath(name: string, params: Record<string, string>) {
  const route = [tool(name).route!].flat()[0]!;
  const [method, path] = route.split(" ");
  return {
    method,
    path: path!.replace(/:([A-Za-z]+)/g, (_m, key: string) => params[key]!),
  };
}

describe("MCP tools with their own handler", () => {
  it("pay_order sends the order id in the body too, and returns the pi command", async () => {
    const { api, seen } = fakeApi({
      success: true,
      data: { id: ORDER },
      pi: PI,
    });
    const result = await tool("pay_order").run!(
      { id: ORDER, paymentMethodId: "pm_1" },
      api,
      ctx
    );
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject(declaredPath("pay_order", { id: ORDER }));
    expect(processPaymentSchema.safeParse(seen[0]!.body).success).toBe(true);
    expect(result).toEqual({ data: { id: ORDER }, pi: PI });
  });

  it("create_authorization and get_authorization keep the pi command", async () => {
    const created = fakeApi({ success: true, data: { id: ORDER }, pi: PI });
    const result = await tool("create_authorization").run!(
      { orderId: ORDER },
      created.api,
      ctx
    );
    expect(created.seen[0]).toMatchObject(
      declaredPath("create_authorization", {})
    );
    expect(
      createAuthorizationSchema.safeParse(created.seen[0]!.body).success
    ).toBe(true);
    expect(result).toEqual({ data: { id: ORDER }, pi: PI });

    const fetched = fakeApi({ success: true, data: { id: ORDER }, pi: PI });
    expect(
      await tool("get_authorization").run!({ orderId: ORDER }, fetched.api, ctx)
    ).toEqual({ data: { id: ORDER }, pi: PI });
    expect(fetched.seen[0]).toMatchObject(
      declaredPath("get_authorization", { orderId: ORDER })
    );
    expect(fetched.seen[0]!.body).toBeUndefined();
  });

  it("create_device_test_command posts pin and state, and keeps the pi command", async () => {
    const { api, seen } = fakeApi({ success: true, data: {}, pi: PI });
    const result = await tool("create_device_test_command").run!(
      { entitySlug: "acme", walletAddress: WALLET, pinNumber: 3, state: "on" },
      api,
      ctx
    );
    expect(seen[0]).toMatchObject(
      declaredPath("create_device_test_command", {
        entitySlug: "acme",
        walletAddress: WALLET,
      })
    );
    expect(deviceTestCommandSchema.safeParse(seen[0]!.body).success).toBe(true);
    expect(result).toEqual({ data: {}, pi: PI });
  });

  it("update_entity renames the slug through the body's entitySlug", async () => {
    const { api, seen } = fakeApi({
      success: true,
      data: { entitySlug: "new" },
    });
    const result = await tool("update_entity").run!(
      { entitySlug: "old", newEntitySlug: "new", displayName: "Acme" },
      api,
      ctx
    );
    expect(seen[0]).toMatchObject(
      declaredPath("update_entity", { entitySlug: "old" })
    );
    expect(seen[0]!.body).toEqual({ displayName: "Acme", entitySlug: "new" });
    expect(result).toEqual({ entitySlug: "new" });

    const unchanged = fakeApi({ success: true, data: {} });
    await tool("update_entity").run!(
      { entitySlug: "old", description: "d" },
      unchanged.api,
      ctx
    );
    expect(unchanged.seen[0]!.body).toEqual({ description: "d" });
  });

  it("a route's refusal surfaces as an error", async () => {
    const { api } = fakeApi({ success: false, error: "Order not found" });
    await expect(
      tool("get_authorization").run!({ orderId: ORDER }, api, ctx)
    ).rejects.toThrow("Order not found");
  });
});
