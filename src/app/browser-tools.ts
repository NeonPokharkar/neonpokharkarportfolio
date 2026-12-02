import { Injectable, NgZone } from '@angular/core';

type ToolValue = string | Record<string, string>;
type ToolArguments = Record<string, ToolValue>;

interface ToolProperty {
  type: 'string' | 'object';
  description: string;
  enum?: readonly string[];
  additionalProperties?: { type: 'string' };
}

export interface BrowserTool {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, ToolProperty>;
    required?: string[];
    additionalProperties: false;
  };
  annotations?: { readOnlyHint?: boolean; consequentialHint?: boolean };
  execute: (input: ToolArguments) => unknown | Promise<unknown>;
}

interface ModelContext {
  registerTool(tool: BrowserTool, options: { signal: AbortSignal }): void | Promise<void>;
}

function modelContext(): ModelContext | undefined {
  if (typeof document === 'undefined' || !('modelContext' in document)) {
    return undefined;
  }
  const context: unknown = document.modelContext;
  if (context && typeof context === 'object' && 'registerTool' in context &&
      typeof context.registerTool === 'function') {
    return context as ModelContext;
  }
  return undefined;
}

export function validateToolInput(tool: BrowserTool, input: unknown): ToolArguments {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Tool arguments must be an object.');
  }
  const values = input as Record<string, unknown>;
  for (const required of tool.inputSchema.required ?? []) {
    if (!Object.hasOwn(values, required)) {
      throw new Error(`Missing tool argument: ${required}.`);
    }
  }
  const result: ToolArguments = {};
  for (const [key, value] of Object.entries(values)) {
    if (!Object.hasOwn(tool.inputSchema.properties, key)) {
      throw new Error(`Unknown tool argument: ${key}.`);
    }
    const property = tool.inputSchema.properties[key];
    if (property.type === 'string') {
      if (typeof value !== 'string' || value.length > 2000 ||
          (property.enum && !property.enum.includes(value))) {
        throw new Error(`Invalid tool argument: ${key}.`);
      }
      result[key] = value;
    } else {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`Invalid tool argument: ${key}.`);
      }
      const entries = Object.entries(value);
      if (entries.length > 25 || entries.some(([name, item]) =>
        name.length > 100 || typeof item !== 'string' || item.length > 2000)) {
        throw new Error(`Invalid tool argument: ${key}.`);
      }
      result[key] = Object.fromEntries(entries) as Record<string, string>;
    }
  }
  return result;
}

export function stringArgument(input: ToolArguments, name: string): string {
  const value = input[name];
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${name} must be a non-empty string.`);
  }
  return value.trim();
}

@Injectable({ providedIn: 'root' })
export class BrowserTools {
  private readonly tools = new Map<string, BrowserTool>();
  private readonly waiters = new Map<string, Set<() => void>>();

  constructor(private readonly zone: NgZone) {}

  register(tool: BrowserTool): () => void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Browser tool already registered: ${tool.name}.`);
    }
    const controller = new AbortController();
    const guarded: BrowserTool = {
      ...tool,
      execute: (input) => this.zone.run(() => tool.execute(validateToolInput(tool, input)))
    };
    this.tools.set(tool.name, guarded);
    this.waiters.get(tool.name)?.forEach(resolve => resolve());
    const context = modelContext();
    if (context) {
      try {
        Promise.resolve(context.registerTool(guarded, { signal: controller.signal }))
          .catch((error: unknown) => console.error(`Could not register browser tool ${tool.name}.`, error));
      } catch (error) {
        console.error(`Could not register browser tool ${tool.name}.`, error);
      }
    }
    return () => {
      controller.abort();
      this.tools.delete(tool.name);
    };
  }

  async execute(name: string, input: unknown): Promise<unknown> {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`Browser tool is unavailable: ${name}.`);
    }
    return tool.execute(validateToolInput(tool, input));
  }

  // MARKER: CHAT_TOOL_DISCOVERY - Advertise only tools registered in this document
  listNames(): string[] {
    return [...this.tools.keys()];
  }

  async waitFor(name: string): Promise<void> {
    if (this.tools.has(name)) {
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const callbacks = this.waiters.get(name) ?? new Set<() => void>();
      const cleanup = () => {
        callbacks.delete(onReady);
        if (!callbacks.size) {
          this.waiters.delete(name);
        }
        clearTimeout(timer);
      };
      const onReady = () => {
        cleanup();
        resolve();
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`Browser tool did not become available: ${name}.`));
      }, 5000);
      callbacks.add(onReady);
      this.waiters.set(name, callbacks);
    });
  }
}
