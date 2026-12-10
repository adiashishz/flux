# PyInstaller recipe for the desktop app's backend: uv run --group desktop pyinstaller flux-backend.spec
# Builds dist/flux-backend/ (the flux-backend executable plus its libraries), with the built frontend inside.
# Run `pnpm -C ../frontend build --mode desktop` first; `make desktop` does both. See docs/desktop-app.md.
import os
from pathlib import Path

from PyInstaller.utils.hooks import collect_all, collect_data_files, collect_submodules

frontend = Path("../frontend/dist").resolve()
if not (frontend / "index.html").exists():
    raise SystemExit("Build the frontend first: pnpm -C ../frontend build --mode desktop")

# PyInstaller's Django hook loads the settings to find apps and URLconfs; point their data folder at build/.
os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings.desktop"
os.environ["FLUX_DATA_DIR"] = str(Path("build/settings-data").resolve())

datas = [(str(frontend), "frontend")]
binaries = []
# Django finds apps, migrations, settings and management commands by import path at runtime,
# so PyInstaller can't see them by following imports.
hiddenimports = (
    collect_submodules("apps")
    + collect_submodules("config")
    + collect_submodules("uvicorn")
    # Celery stays importable (the tasks are Celery tasks) though the desktop app runs them on threads.
    + collect_submodules("celery")
    + collect_submodules("kombu")
    + collect_submodules("django.core.management.commands")
    # MIDDLEWARE names these by string too.
    + collect_submodules("whitenoise")
    + collect_submodules("corsheaders")
    # The MCP connector (apps/ai/mcp_server.py); the SDK imports parts of itself lazily.
    + collect_submodules("mcp.server")
    + collect_submodules("mcp.shared")
    + collect_submodules("mcp_types")
    # uvicorn picks its WebSocket protocol (live dictation, apps/ai/voice_socket.py) at runtime.
    + collect_submodules("websockets")
    + ["psycopg", "psycopg_binary"]
)

# Embeddings (fastembed on onnxruntime) and dictation (faster-whisper on CTranslate2, PyAV for the audio;
# faster_whisper ships its VAD model as a data file; live dictation is sherpa-onnx, with its own onnxruntime).
for package in (
    "fastembed", "onnxruntime", "tokenizers", "py_rust_stemmers", "faster_whisper", "ctranslate2", "av", "sherpa_onnx"
):
    pkg_datas, pkg_binaries, pkg_hidden = collect_all(package)
    datas += pkg_datas
    binaries += pkg_binaries
    hiddenimports += pkg_hidden

# Templates and other files Django, DRF and drf-spectacular load from disk (error pages, schema views).
for package in ("django", "rest_framework", "drf_spectacular"):
    datas += collect_data_files(package, excludes=["**/locale/**", "**/*.py"])

a = Analysis(
    ["desktop_main.py"],
    pathex=["."],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    excludes=["tkinter", "pytest", "factory", "IPython", "matplotlib"],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="flux-backend",
    console=True,
    strip=False,
    upx=False,
)
coll = COLLECT(exe, a.binaries, a.datas, strip=False, upx=False, name="flux-backend")
