import { ChildProcess, spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import fs from "node:fs"
import net from "node:net"
import path from "node:path"
import { app } from "electron"

export const PORT = 47800
export const ORIGIN = `http://127.0.0.1:${PORT}`

export class BackendError extends Error {}

/** The Django backend: the PyInstaller bundle when packaged, `uv run python desktop_main.py` in development. */
export class Backend {
  /** New every launch; the window sends it with every request (see main.ts). */
  readonly token = randomBytes(32).toString("hex")
  private process: ChildProcess | null = null
  private exited: Promise<void> | null = null

  constructor(
    readonly dataDir: string,
    private readonly environment: () => Record<string, string>
  ) {}

  get logFile() {
    return path.join(this.dataDir, "logs", "backend-output.log")
  }

  private command(): { file: string; args: string[]; cwd: string } {
    if (app.isPackaged) {
      const dir = path.join(process.resourcesPath, "backend")
      return { file: path.join(dir, "flux-backend"), args: [], cwd: dir }
    }
    const backendDir = path.resolve(__dirname, "../../backend")
    return { file: "uv", args: ["run", "--quiet", "python", "desktop_main.py"], cwd: backendDir }
  }

  async start() {
    await ensurePortFree()
    fs.mkdirSync(path.dirname(this.logFile), { recursive: true })
    const log = fs.createWriteStream(this.logFile, { flags: "a" })
    log.write(`\n--- ${new Date().toISOString()} starting\n`)

    const { file, args, cwd } = this.command()
    const child = spawn(file, args, {
      cwd,
      env: {
        ...process.env,
        ...this.environment(),
        FLUX_DATA_DIR: this.dataDir,
        FLUX_PORT: String(PORT),
        FLUX_DESKTOP_TOKEN: this.token,
        PYTHONUNBUFFERED: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    })
    child.stdout?.pipe(log)
    child.stderr?.pipe(log)
    this.process = child
    this.exited = new Promise((resolve) => child.once("exit", () => resolve()))

    const early = this.exited.then(() => {
      throw new BackendError(`The Flux backend stopped while starting. See ${this.logFile}`)
    })
    await Promise.race([this.waitUntilHealthy(), early])
  }

  private async waitUntilHealthy() {
    // The first start migrates a new database, so give it time.
    const deadline = Date.now() + 90_000
    while (Date.now() < deadline) {
      if (this.process?.exitCode !== null) return
      try {
        const response = await fetch(`${ORIGIN}/api/v1/health/`, { headers: { "X-Flux-Token": this.token } })
        if (response.ok) return
      } catch {
        // Not listening yet.
      }
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
    throw new BackendError(`The Flux backend didn't start in time. See ${this.logFile}`)
  }

  async stop() {
    const child = this.process
    if (!child || child.exitCode !== null) return
    child.kill("SIGTERM")
    const killed = setTimeout(() => child.kill("SIGKILL"), 5_000)
    await this.exited
    clearTimeout(killed)
    this.process = null
  }

  async restart() {
    await this.stop()
    await this.start()
  }
}

function ensurePortFree() {
  return new Promise<void>((resolve, reject) => {
    const probe = net.createServer()
    probe.once("error", () =>
      reject(new BackendError(`Port ${PORT} on 127.0.0.1 is already in use. Close the program using it and open Flux again.`))
    )
    probe.listen(PORT, "127.0.0.1", () => probe.close(() => resolve()))
  })
}
