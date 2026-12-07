import fs from "node:fs"
import path from "node:path"
import { app } from "electron"

/**
 * "Start when I log in" on Linux: a desktop entry in ~/.config/autostart (the XDG autostart spec,
 * read by GNOME, KDE and the rest). Electron's setLoginItemSettings only covers Mac and Windows.
 */

export const MINIMIZED_FLAG = "--minimized"

function entryPath() {
  const config = process.env.XDG_CONFIG_HOME || path.join(app.getPath("home"), ".config")
  return path.join(config, "autostart", "flux.desktop")
}

/** Only the installed app has a stable command to start; a dev run would autostart Electron itself. */
export function autostartAvailable() {
  return app.isPackaged
}

export function getAutostart() {
  return { enabled: fs.existsSync(entryPath()), available: autostartAvailable() }
}

export function setAutostart(enabled: boolean) {
  const file = entryPath()
  if (!enabled) {
    fs.rmSync(file, { force: true })
  } else if (autostartAvailable()) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    // APPIMAGE would point at the AppImage; the RPM installs /usr/bin/flux, a link to the executable.
    const command = process.env.APPIMAGE || process.execPath
    fs.writeFileSync(
      file,
      [
        "[Desktop Entry]",
        "Type=Application",
        "Name=Flux",
        "Comment=Boards, notes and canvases",
        `Exec="${command}" ${MINIMIZED_FLAG}`,
        "Icon=flux",
        "Terminal=false",
        "X-GNOME-Autostart-enabled=true",
        "",
      ].join("\n"),
    )
  }
  return getAutostart()
}
