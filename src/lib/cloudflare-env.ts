// Helper to retrieve Cloudflare Worker environment and bindings safely
// across Cloudflare Workers (workerd runtime), Astro SSR, and unit test environments.

// biome-ignore lint/suspicious/noExplicitAny: bindings can come from multiple runtime contexts
function createKnowledgeFetcher(env: Record<string, any>): Fetcher {
  return {
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(input, init);
      const { handleKnowledgeRequest } = await import("./knowledge-agent");
      return handleKnowledgeRequest(req, env as any, { trustedInternal: true });
    },
  } as Fetcher;
}

// biome-ignore lint/suspicious/noExplicitAny: bindings can come from multiple runtime contexts
function withKnowledgeFetcher(baseEnv: Record<string, any>): Record<string, any> {
  if (baseEnv.KnowledgeAgent && !baseEnv.KNOWLEDGE_AGENT) {
    // Never mutate Cloudflare Workers' module-scoped env object or process.env in place.
    const wrapped = Object.create(baseEnv) as Record<string, any>;
    wrapped.KNOWLEDGE_AGENT = createKnowledgeFetcher(baseEnv);
    return wrapped;
  }
  return baseEnv;
}

// biome-ignore lint/suspicious/noExplicitAny: bindings can come from multiple runtime contexts
export async function getCloudflareEnv(locals?: any): Promise<Record<string, any>> {
  let envObj: Record<string, any> | undefined;

  if (locals && typeof locals === "object") {
    if (locals.env) envObj = locals.env;
    else {
      try {
        if (locals.runtime?.env) envObj = locals.runtime.env;
      } catch {
        // In Astro v6+, accessing locals.runtime throws - ignore and fall through
      }
    }
  }

  if (!envObj) {
    try {
      const mod = await import("cloudflare:workers");
      if (mod?.env) envObj = mod.env;
    } catch {
      // Not running inside workerd runtime (e.g. Bun test runner or Node)
    }
  }

  return withKnowledgeFetcher(envObj || ((process.env || {}) as Record<string, any>));
}

// biome-ignore lint/suspicious/noExplicitAny: bindings can come from multiple runtime contexts
export function getSyncCloudflareEnv(locals?: any): Record<string, any> {
  let envObj: Record<string, any> | undefined;

  if (locals && typeof locals === "object") {
    if (locals.env) envObj = locals.env;
    else {
      try {
        if (locals.runtime?.env) envObj = locals.runtime.env;
      } catch {
        // In Astro v6+, accessing locals.runtime throws - ignore and fall through
      }
    }
  }

  return withKnowledgeFetcher(envObj || ((process.env || {}) as Record<string, any>));
}
