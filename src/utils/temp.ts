import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { logger } from "./logger.js"

export async function createTempDir(prefix = "video-analyzer-"): Promise<string> {
  return mkdtemp(join(tmpdir(), prefix))
}

export async function cleanupTempDir(dirPath: string): Promise<void> {
  try {
    await rm(dirPath, { recursive: true, force: true })
    logger.debug(`Cleaned up temp dir: ${dirPath}`)
  } catch (error: unknown) {
    logger.warn(`Failed to cleanup temp dir ${dirPath}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

export async function withTempDir<T>(fn: (dir: string) => Promise<T>, prefix?: string): Promise<T> {
  const dir = await createTempDir(prefix)
  try {
    return await fn(dir)
  } finally {
    await cleanupTempDir(dir)
  }
}
