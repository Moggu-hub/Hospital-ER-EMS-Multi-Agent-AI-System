export type PdpaLane = "LANE_A_STANDARD" | "LANE_B_STRICT_PHI";

export interface AgentPlugin {
  slug: string;
  name: string;
  description: string;
  defaultPdpaLane: PdpaLane;
  defaultModel: string;
  triageModel: string;
  triageCategories: readonly string[];
}

export interface AgentRegistry {
  register(plugin: AgentPlugin): void;
  get(slug: string): AgentPlugin | undefined;
  list(): readonly AgentPlugin[];
}
