import { afterEach, expect, it, vi } from "vitest";
import {
  assertOutboundNetworkAllowed,
  isLoopbackHostname,
} from "@/config/network-policy";

afterEach(() => {
  vi.unstubAllEnvs();
});

it("restricts adapters to loopback only under the test policy", () => {
  const check = (target: string) => () =>
    assertOutboundNetworkAllowed(target, "Asset adapter");
  const cdn = check("https://cdn.steamstatic.com/example.png");

  vi.stubEnv("MEDOTA2_NETWORK_POLICY", "loopback-only");
  expect(isLoopbackHostname("::1")).toBe(true);
  for (const host of ["localhost", "127.0.0.1", "127.20.30.40", "[::1]"]) {
    expect.soft(check(`http://${host}:3100`), host).not.toThrow();
  }
  expect(cdn).toThrow(/loopback-only/u);

  vi.stubEnv("MEDOTA2_NETWORK_POLICY", "normal");
  expect(cdn).not.toThrow();
});
