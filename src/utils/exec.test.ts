import { describe, expect, it } from "vitest"
import { commandExists, execCommand } from "./exec.js"

describe("execCommand", () => {
  it("executes a simple command", async () => {
    const { stdout } = await execCommand("echo hello")
    expect(stdout.trim()).toBe("hello")
  })

  it("respects timeout", async () => {
    await expect(execCommand("sleep 10", { timeout: 100 })).rejects.toThrow()
  })
})

describe("commandExists", () => {
  it("returns true for existing command", async () => {
    expect(await commandExists("echo")).toBe(true)
  })

  it("returns false for non-existing command", async () => {
    expect(await commandExists("nonexistent_cmd_12345")).toBe(false)
  })
})
