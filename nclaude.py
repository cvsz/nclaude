import json
import subprocess  # nosec B404
import zipfile
from pathlib import Path

root = Path("/zdata/nclaude-installer")
(root / "config").mkdir(parents=True, exist_ok=True)
(root / "scripts").mkdir(parents=True, exist_ok=True)
(root / "scripts/providers").mkdir(parents=True, exist_ok=True)
(root / "tests").mkdir(parents=True, exist_ok=True)

models = [
    "nvidia/bigcode/starcoder2-15b",
    "nvidia/fastino/gliner2-pii",
    "nvidia/google/gemma-3-12b-it",
    "nvidia/google/gemma-3-4b-it",
    "nvidia/google/gemma-4-31b-it",
    "nvidia/meta/muse-glimmer-30b",
    "nvidia/minimaxai/minimax-m3.1-flash",
    "nvidia/mistralai/mistral-large-4-1t-a52b",
    "nvidia/moonshotai/kimi-k3.1-pro",
    "nvidia/nvidia/ai-synthetic-video-detector",
    "nvidia/nvidia/cosmos-reason2-8b",
    "nvidia/nvidia/embed-qa-4",
    "nvidia/nvidia/ising-calibration-1.5-31b",
    "nvidia/nvidia/llama-3.1-nemoguard-8b-topic-control",
    "nvidia/nvidia/llama-3.1-nemotron-safety-guard-8b-v3",
    "nvidia/nvidia/llama-3.2-nemoretriever-1b-vlm-embed-v1",
    "nvidia/nvidia/llama-3.2-nv-embedqa-1b-v1",
    "nvidia/nvidia/nemotron-3-embed-1b",
    "nvidia/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
    "nvidia/nvidia/nemotron-3-ultra-550b-a55b",
    "nvidia/nvidia/nemotron-3.5-bolt-e4b",
    "nvidia/nvidia/nemotron-3.5-content-safety",
    "nvidia/nvidia/nemotron-3.5-embed-1b",
    "nvidia/nvidia/nemotron-3.5-embed-8b",
    "nvidia/nvidia/nemotron-3.5-lightning-30b-a3b",
    "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b",
    "nvidia/nvidia/nv-embedqa-mistral-7b-v2",
    "nvidia/nvidia/nvclip",
    "nvidia/nvidia/riva-translate-4b-instruct-v2",
    "nvidia/poolside/laguna-xs-2.1",
    "nvidia/snowflake/arctic-embed-l",
    "nvidia/stepfun-ai/step-5-preview",
    "nvidia/z-ai/glm-5.3-flash",
]

(root / "config/models.json").write_text(
    json.dumps(
        {
            "schema_version": 1,
            "provider": "NVIDIA NIM",
            "normalization": "Remove exactly one leading legacy 'nvidia/' prefix before passing the ID to NVIDIA's API.",
            "models": [{"rank": i + 1, "legacy_id": m} for i, m in enumerate(models)],
        },
        indent=2,
    )
    + "\n",
    encoding="utf-8",
)

# Read maintained source files from the repository instead of embedding legacy
# copies. This guarantees the generated release always matches the fixed,
# reviewed standalone implementation and can never reintroduce regressions.
installer_root = Path(__file__).resolve().parent / "nclaude-installer"


def _read(rel: str) -> str:
    return (installer_root / rel).read_text(encoding="utf-8")


def _write(rel: str, content: str, executable: bool = False) -> None:
    dest = root / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(content, encoding="utf-8")
    if executable:
        dest.chmod(0o755)


# Core scripts
_write("scripts/nim_registry.py", _read("scripts/nim_registry.py"))
_write("scripts/probe_all.py", _read("scripts/probe_all.py"))
_write("scripts/update_models.py", _read("scripts/update_models.py"))

# Provider adaptors
_write("scripts/providers/__init__.py", _read("scripts/providers/__init__.py"))
_write("scripts/providers/base.py", _read("scripts/providers/base.py"))
_write("scripts/providers/registry.py", _read("scripts/providers/registry.py"))
_write("scripts/providers/nvidia_nim.py", _read("scripts/providers/nvidia_nim.py"))
_write("scripts/providers/gemini.py", _read("scripts/providers/gemini.py"))
_write("scripts/providers/openrouter.py", _read("scripts/providers/openrouter.py"))
_write("scripts/providers/anthropic.py", _read("scripts/providers/anthropic.py"))
_write("scripts/providers/opencode.py", _read("scripts/providers/opencode.py"))
_write("scripts/providers/codex.py", _read("scripts/providers/codex.py"))
_write("scripts/providers/kilocode.py", _read("scripts/providers/kilocode.py"))

# Config files
_write("config/models.json", _read("config/models.json"))
_write("config/gemini_models.json", _read("config/gemini_models.json"))
_write("config/openrouter_models.json", _read("config/openrouter_models.json"))
_write("config/anthropic_models.json", _read("config/anthropic_models.json"))
_write("config/opencode_models.json", _read("config/opencode_models.json"))
_write("config/codex_models.json", _read("config/codex_models.json"))
_write("config/kilocode_models.json", _read("config/kilocode_models.json"))

# Installer scripts
_write("install.sh", _read("install.sh"), executable=True)
_write("uninstall.sh", _read("uninstall.sh"), executable=True)
_write("Makefile", _read("Makefile"))

# Tests
_write("tests/test_registry.py", _read("tests/test_registry.py"))
_write("tests/test_providers_base.py", _read("tests/test_providers_base.py"))
_write("tests/test_nvidia_nim_adaptor.py", _read("tests/test_nvidia_nim_adaptor.py"))
_write("tests/test_gemini_adaptor.py", _read("tests/test_gemini_adaptor.py"))
_write("tests/test_openrouter_adaptor.py", _read("tests/test_openrouter_adaptor.py"))
_write("tests/test_anthropic_adaptor.py", _read("tests/test_anthropic_adaptor.py"))
_write("tests/test_opencode_adaptor.py", _read("tests/test_opencode_adaptor.py"))
_write("tests/test_codex_adaptor.py", _read("tests/test_codex_adaptor.py"))
_write("tests/test_kilocode_adaptor.py", _read("tests/test_kilocode_adaptor.py"))
_write("tests/test_probe_all.py", _read("tests/test_probe_all.py"))
_write("tests/test_providers_base.py", _read("tests/test_providers_base.py"))

# Documentation
_write("README.md", _read("README.md"))
_write(".gitignore", _read(".gitignore"))
_write("LICENSE", _read("LICENSE"))

# Copy the release generator itself so ruff/bandit can reference it from the Makefile.
nclaude_py_path = root.parent / "nclaude.py"
nclaude_py_path.write_text(Path(__file__).read_text(encoding="utf-8"), encoding="utf-8")

# Run static checks and tests before packaging.
checks = [
    ["bash", "-n", str(root / "install.sh")],
    ["bash", "-n", str(root / "uninstall.sh")],
    [
        "python3",
        "-m",
        "py_compile",
        str(root / "scripts/nim_registry.py"),
        str(root / "scripts/probe_all.py"),
        str(root / "scripts/update_models.py"),
        str(root / "scripts/providers/__init__.py"),
        str(root / "scripts/providers/base.py"),
        str(root / "scripts/providers/registry.py"),
        str(root / "scripts/providers/nvidia_nim.py"),
        str(root / "scripts/providers/gemini.py"),
        str(root / "scripts/providers/openrouter.py"),
        str(root / "scripts/providers/anthropic.py"),
        str(root / "scripts/providers/opencode.py"),
        str(root / "scripts/providers/codex.py"),
        str(root / "scripts/providers/kilocode.py"),
        str(root / "tests/test_registry.py"),
        str(root / "tests/test_providers_base.py"),
        str(root / "tests/test_nvidia_nim_adaptor.py"),
        str(root / "tests/test_gemini_adaptor.py"),
        str(root / "tests/test_openrouter_adaptor.py"),
        str(root / "tests/test_anthropic_adaptor.py"),
        str(root / "tests/test_opencode_adaptor.py"),
        str(root / "tests/test_codex_adaptor.py"),
        str(root / "tests/test_kilocode_adaptor.py"),
        str(root / "tests/test_probe_all.py"),
    ],
    [
        "python3",
        "-m",
        "json.tool",
        str(root / "config/models.json"),
        str(root / "config/gemini_models.json"),
        str(root / "config/openrouter_models.json"),
        str(root / "config/anthropic_models.json"),
        str(root / "config/opencode_models.json"),
        str(root / "config/codex_models.json"),
        str(root / "config/kilocode_models.json"),
    ],
    ["make", "-C", str(root), "all"],
]
for cmd in checks:
    proc = subprocess.run(cmd, check=False, text=True, capture_output=True)  # nosec B603
    if proc.returncode != 0:
        raise RuntimeError(
            f"Validation failed: {' '.join(cmd)}\nSTDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}"
        )

# Remove bytecode caches from release.
import shutil

for p in root.rglob("__pycache__"):
    shutil.rmtree(p)

zip_path = Path("/zdata/nclaude-installer.zip")
with zipfile.ZipFile(
    zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9
) as zf:
    for p in sorted(root.rglob("*")):
        if p.is_file():
            zf.write(p, p.relative_to(root.parent))
    # Include the release generator at the root of the zip so ../nclaude.py works in Makefile.
    if nclaude_py_path.exists():
        zf.write(nclaude_py_path, "nclaude.py")
print("Created:", zip_path)
print("Size:", zip_path.stat().st_size, "bytes")
print("Files:")
for p in sorted(root.rglob("*")):
    if p.is_file():
        print("-", p.relative_to(root))
if nclaude_py_path.exists():
    print("- nclaude.py")
