import { z } from "zod"
import type { Platform, VideoSource } from "../types/index.js"

const UrlDetectInputSchema = z.string().min(1)

const PLATFORM_PATTERNS: { platform: Platform; patterns: RegExp[] }[] = [
  { platform: "youtube", patterns: [/youtube\.com/, /youtu\.be/] },
  { platform: "tiktok", patterns: [/tiktok\.com/, /vm\.tiktok\.com/] },
  { platform: "twitter", patterns: [/x\.com/, /twitter\.com/] },
  { platform: "instagram", patterns: [/instagram\.com/] },
]

export function detectPlatform(url: string): Platform {
  const parsed = UrlDetectInputSchema.parse(url)
  for (const { platform, patterns } of PLATFORM_PATTERNS) {
    if (patterns.some((p) => p.test(parsed))) {
      return platform
    }
  }
  return "other"
}

export function detectSource(input: string): VideoSource {
  const parsed = UrlDetectInputSchema.parse(input)

  if (parsed.startsWith("http://") || parsed.startsWith("https://")) {
    return { type: "url", value: parsed }
  }

  return { type: "file", value: parsed }
}
