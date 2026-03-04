import { z } from "zod"

export const VideoSourceSchema = z.object({
  type: z.enum(["url", "file"]),
  value: z.string().min(1),
})
export type VideoSource = z.infer<typeof VideoSourceSchema>

export const Platform = z.enum([
  "youtube",
  "tiktok",
  "twitter",
  "instagram",
  "other",
  "local",
])
export type Platform = z.infer<typeof Platform>

export const VideoMetadataSchema = z.object({
  title: z.string(),
  duration: z.number().nonnegative(),
  platform: Platform,
  resolution: z.string().optional(),
  url: z.string().optional(),
})
export type VideoMetadata = z.infer<typeof VideoMetadataSchema>

export const VideoFileSchema = z.object({
  path: z.string().min(1),
  metadata: VideoMetadataSchema,
})
export type VideoFile = z.infer<typeof VideoFileSchema>
