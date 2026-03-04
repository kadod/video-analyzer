import { describe, expect, it } from "vitest"
import { MarkdownFormatter } from "./markdown-formatter.js"
import type { AnalysisResult } from "../types/index.js"

describe("MarkdownFormatter", () => {
  const mockResult: AnalysisResult = {
    summary: "Test summary",
    details: "Test details",
    transcript: "Test transcript text",
    metadata: {
      title: "Test Video",
      duration: 120,
      platform: "youtube",
    },
    model: "gemini-2.0-flash",
    tokenUsage: {},
  }

  it("formats as markdown with headers", () => {
    const formatter = new MarkdownFormatter()
    const output = formatter.format(mockResult)

    expect(output).toContain("# Test Video")
    expect(output).toContain("## 概要")
    expect(output).toContain("Test summary")
    expect(output).toContain("## 詳細分析")
    expect(output).toContain("Test details")
    expect(output).toContain("## 文字起こし")
    expect(output).toContain("Test transcript text")
    expect(output).toContain("gemini-2.0-flash")
  })

  it("omits transcript section when not present", () => {
    const formatter = new MarkdownFormatter()
    const result = { ...mockResult, transcript: undefined }
    const output = formatter.format(result)

    expect(output).not.toContain("## 文字起こし")
  })
})
