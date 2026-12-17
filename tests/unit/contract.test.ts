import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const contract = readFileSync("docs/API_CONTRACT.md", "utf8");
const documented = [...contract.matchAll(/^### (GET|POST|PUT|PATCH|DELETE) (\S+)/gm)].map((m) => ({
  method: m[1]!,
  re: new RegExp(`^${m[2]!.replace(/:[A-Za-z]+/g, "[^/]+")}$`),
}));

describe("API contract", () => {
  it("documents every request the dashboard makes", async () => {
    const seen: { method: string; path: string }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname.replace("/api/v1", "");
      seen.push({ method: init.method!, path });
      return new Response("{}", { status: 418 });
    });
    const { api } = await import("../../src/lib/api/index.ts");

    let functions = 0;
    for (const group of Object.values(api)) {
      for (const fn of Object.values(group) as ((...a: any[]) => Promise<unknown>)[]) {
        functions++;
        // Every argument is a placeholder; only the method and path matter here.
        await fn("x", "x", "x", "x", "x").catch(() => undefined);
      }
    }
    vi.unstubAllGlobals();

    expect(seen).toHaveLength(functions);
    const undocumented = seen.filter((s) => !documented.some((d) => d.method === s.method && d.re.test(s.path)));
    expect(undocumented).toEqual([]);
  }, 30_000);
});
