import { describe, expect, it } from "vitest"
import { detectPlatform, detectSource } from "./url-detector.js"

describe("detectPlatform", () => {
  it("detects YouTube", () => {
    expect(detectPlatform("https://www.youtube.com/watch?v=abc")).toBe("youtube")
    expect(detectPlatform("https://youtu.be/abc")).toBe("youtube")
  })

  it("detects TikTok", () => {
    expect(detectPlatform("https://www.tiktok.com/@user/video/123")).toBe("tiktok")
    expect(detectPlatform("https://vm.tiktok.com/abc")).toBe("tiktok")
  })

  it("detects Twitter/X", () => {
    expect(detectPlatform("https://x.com/user/status/123")).toBe("twitter")
    expect(detectPlatform("https://twitter.com/user/status/123")).toBe("twitter")
  })

  it("detects Instagram", () => {
    expect(detectPlatform("https://www.instagram.com/reel/abc")).toBe("instagram")
  })

  it("returns other for unknown URLs", () => {
    expect(detectPlatform("https://example.com/video.mp4")).toBe("other")
  })
})

describe("detectSource", () => {
  it("detects URL", () => {
    const source = detectSource("https://youtube.com/watch?v=abc")
    expect(source.type).toBe("url")
    expect(source.value).toBe("https://youtube.com/watch?v=abc")
  })

  it("detects file path", () => {
    const source = detectSource("/path/to/video.mp4")
    expect(source.type).toBe("file")
    expect(source.value).toBe("/path/to/video.mp4")
  })

  it("throws on empty input", () => {
    expect(() => detectSource("")).toThrow()
  })
})
