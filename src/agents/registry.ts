// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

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
