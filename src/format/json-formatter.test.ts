import { describe, expect, it } from "vitest"
import { JsonFormatter } from "./json-formatter.js"
import type { AnalysisResult } from "../types/index.js"

describe("JsonFormatter", () => {
  const mockResult: AnalysisResult = {
    summary: "Test summary",
    details: "Test details",
    transcript: "Test transcript",
    metadata: {
      title: "Test Video",
      duration: 120,
      platform: "youtube",
      url: "https://youtube.com/watch?v=test",
      resolution: "1920x1080",
    },
    model: "gemini-2.0-flash",
    tokenUsage: {
      inputTokens: 100,
      outputTokens: 50,
      totalTokens: 150,
    },
  }

  it("formats result as valid JSON", () => {
    const formatter = new JsonFormatter()
    const output = formatter.format(mockResult)
    const parsed = JSON.parse(output)

    expect(parsed.video.title).toBe("Test Video")
    expect(parsed.video.duration).toBe(120)
    expect(parsed.analysis.summary).toBe("Test summary")
    expect(parsed.analysis.details).toBe("Test details")
    expect(parsed.transcript.fullText).toBe("Test transcript")
    expect(parsed.model.name).toBe("gemini-2.0-flash")
  })

  it("omits transcript when not present", () => {
    const formatter = new JsonFormatter()
    const result = { ...mockResult, transcript: undefined }
    const output = formatter.format(result)
    const parsed = JSON.parse(output)

    expect(parsed.transcript).toBeUndefined()
  })
})
