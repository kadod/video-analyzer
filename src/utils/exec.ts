import { exec as cpExec } from "node:child_process"
import { promisify } from "node:util"
import { z } from "zod"

const execAsync = promisify(cpExec)

const DEFAULT_TIMEOUT = 300_000 // 5 minutes

const ExecOptionsSchema = z.object({
  timeout: z.number().positive().default(DEFAULT_TIMEOUT),
  maxBuffer: z.number().positive().optional(),
})

export async function execCommand(
  command: string,
  options?: { timeout?: number; maxBuffer?: number },
): Promise<{ stdout: string; stderr: string }> {
  const parsed = ExecOptionsSchema.parse(options ?? {})
  return execAsync(command, {
    timeout: parsed.timeout,
    maxBuffer: parsed.maxBuffer ?? 1024 * 1024 * 50, // 50MB
  })
}

export async function commandExists(command: string): Promise<boolean> {
  try {
    await execAsync(`which ${command}`, { timeout: 5000 })
    return true
  } catch {
    return false
  }
}
