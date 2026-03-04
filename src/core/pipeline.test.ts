import { describe, expect, it, vi, beforeEach } from "vitest"
import { analyze } from "./pipeline.js"
import { PluginNotFoundError } from "../types/index.js"

describe("pipeline", () => {
  beforeEach(() => {
    delete process.env["GEMINI_API_KEY"]
    delete process.env["ANTHROPIC_API_KEY"]
    delete process.env["OPENAI_API_KEY"]
    delete process.env["QWEN_API_KEY"]
  })

  it("throws PluginNotFoundError when no API keys are set", async () => {
    await expect(
      analyze("/tmp/test-video.mp4", "test prompt"),
    ).rejects.toThrow(PluginNotFoundError)
  })

  it("validates empty source", async () => {
    await expect(analyze("", "test")).rejects.toThrow()
  })

  it("validates empty prompt", async () => {
    await expect(analyze("/tmp/test-video.mp4", "")).rejects.toThrow()
  })
})
