import { describe, expect, it } from "vitest";
import { createAgentRegistry } from "@/agents/registry";
import type { AgentPlugin } from "@/agents/types";

function makeEmsPlugin(): AgentPlugin {
  return {
    slug: "ems",
    name: "EMS Operations Agent",
    description: "Emergency medical dispatch and shift operations assistant",
    defaultPdpaLane: "LANE_A_STANDARD",
    defaultModel: "gemini-2.5-flash",
    triageModel: "gemini-2.5-flash-lite",
    triageCategories: [
      "OPERATION",
      "INCIDENT",
      "RESOURCE",
      "KNOWLEDGE",
      "NOISE",
    ],
  };
}

describe("Agent registry", () => {
  it("registers and retrieves an agent plugin by slug", () => {
    const registry = createAgentRegistry();
    const ems = makeEmsPlugin();

    registry.register(ems);

    expect(registry.get("ems")).toEqual(ems);
    expect(registry.list()).toEqual([ems]);
    expect(registry.get("unknown")).toBeUndefined();
  });

  it("rejects duplicate agent slug registrations", () => {
    const registry = createAgentRegistry();
    registry.register(makeEmsPlugin());

    expect(() => registry.register(makeEmsPlugin())).toThrow(/ems/);
  });
});
