import type { AgentPlugin, AgentRegistry } from "./types";

export function createAgentRegistry(): AgentRegistry {
  const plugins = new Map<string, AgentPlugin>();

  return {
    register(plugin: AgentPlugin): void {
      if (plugins.has(plugin.slug)) {
        throw new Error(`Agent slug "${plugin.slug}" is already registered.`);
      }
      plugins.set(plugin.slug, plugin);
    },

    get(slug: string): AgentPlugin | undefined {
      return plugins.get(slug);
    },

    list(): readonly AgentPlugin[] {
      return Array.from(plugins.values());
    },
  };
}
