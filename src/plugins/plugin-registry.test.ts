import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { PluginNotFoundError } from "../types/index.js"

describe("plugin-registry", () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    // Reset env
    delete process.env["GEMINI_API_KEY"]
    delete process.env["ANTHROPIC_API_KEY"]
    delete process.env["OPENAI_API_KEY"]
    delete process.env["QWEN_API_KEY"]
  })

  afterEach(() => {
    process.env = { ...originalEnv }
  })

  it("throws PluginNotFoundError when no API keys set", async () => {
    // Re-import to get fresh registry
    const { registry } = await import("./plugin-registry.js")
    expect(() => registry.resolve()).toThrow(PluginNotFoundError)
  })

  it("resolves gemini when GEMINI_API_KEY is set", async () => {
    process.env["GEMINI_API_KEY"] = "test-key"
    const { registry } = await import("./plugin-registry.js")
    const plugin = registry.resolve()
    expect(plugin.name).toBe("gemini")
  })

  it("resolves by name", async () => {
    process.env["ANTHROPIC_API_KEY"] = "test-key"
    const { registry } = await import("./plugin-registry.js")
    const plugin = registry.resolve("claude")
    expect(plugin.name).toBe("claude")
  })

  it("throws when specified model has no API key", async () => {
    const { registry } = await import("./plugin-registry.js")
    expect(() => registry.resolve("openai")).toThrow(PluginNotFoundError)
  })

  it("lists all models", async () => {
    const { registry } = await import("./plugin-registry.js")
    const models = registry.listAvailable()
    expect(models.length).toBeGreaterThan(0)
    const names = models.map((m) => m.name)
    expect(names).toContain("gemini")
    expect(names).toContain("claude")
    expect(names).toContain("openai")
    expect(names).toContain("qwen")
  })

  it("prefers native_video over frame_analysis", async () => {
    process.env["GEMINI_API_KEY"] = "test"
    process.env["OPENAI_API_KEY"] = "test"
    const { registry } = await import("./plugin-registry.js")
    const plugin = registry.resolve()
    expect(plugin.name).toBe("gemini")
  })
})
