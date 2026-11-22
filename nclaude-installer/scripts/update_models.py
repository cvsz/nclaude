#!/usr/bin/env python3
"""Update models list for various providers and regenerate config files."""
from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

# Add scripts directory to path for provider imports
sys.path.insert(0, str(Path(__file__).parent))

from scripts.providers.registry import ProviderRegistry
from scripts.providers.base import ProviderAdaptor


def read_nclaude_py(path: Path) -> tuple[list[str], int, int]:
    """Read nclaude.py and extract the models list with line numbers."""
    content = path.read_text(encoding="utf-8")
    lines = content.splitlines()

    # Find the models list
    start_line = -1
    end_line = -1
    models = []

    for i, line in enumerate(lines):
        stripped = line.strip()
        if stripped == "models = [":
            start_line = i
        elif start_line != -1 and stripped == "]":
            end_line = i
            break
        elif start_line != -1 and stripped and not stripped.startswith("#"):
            # Extract model string from line like '    "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b",'
            if stripped.startswith('"') and stripped.endswith('",'):
                model = stripped[1:-2]  # Remove quotes and comma
                models.append(model)

    if start_line == -1 or end_line == -1:
        raise ValueError("Could not find models list in nclaude.py")

    return models, start_line, end_line


def write_nclaude_py(path: Path, models: list[str], start_line: int, end_line: int) -> None:
    """Write updated models list back to nclaude.py."""
    content = path.read_text(encoding="utf-8")
    lines = content.splitlines()

    # Build new models list lines
    new_lines = lines[: start_line + 1]
    for model in models:
        new_lines.append(f'    "{model}",')
    new_lines.extend(lines[end_line:])

    path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")


def regenerate_models_json(models: list[str], output_path: Path, provider: ProviderAdaptor) -> None:
    """Regenerate config/models.json from the models list."""
    data = {
        "schema_version": 1,
        "provider": provider.display_name,
        "normalization": provider._get_normalization_doc(),
        "models": [{"rank": i + 1, "legacy_id": m} for i, m in enumerate(models)],
    }
    output_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def fetch_from_provider_api(adaptor: ProviderAdaptor, base_url: str) -> list[str] | None:
    """Try to fetch models from provider's /models endpoint."""
    url = base_url.rstrip("/") + "/models"
    try:
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=30) as response:  # nosec B310
            data = json.loads(response.read().decode("utf-8"))
            # OpenAI-compatible /models returns {"data": [{"id": "model-id"}, ...]}
            if isinstance(data, dict) and "data" in data:
                models = []
                for item in data["data"]:
                    if isinstance(item, dict) and "id" in item:
                        model_id = item["id"]
                        # Only keep models with publisher namespace (contains "/")
                        if "/" in model_id:
                            # Convert to legacy format: prepend provider prefix
                            legacy_id = f"{adaptor.provider_name}/{model_id}"
                            models.append(legacy_id)
                        else:
                            print(f"Skipping model without publisher namespace: {model_id}")
                return models
    except (urllib.error.URLError, urllib.error.HTTPError, json.JSONDecodeError, TimeoutError):
        pass
    return None


def main() -> int:
    registry = ProviderRegistry()
    providers = registry.get_all()

    parser = argparse.ArgumentParser(description="Update models list for providers")
    parser.add_argument(
        "--provider",
        default="nvidia_nim",
        choices=list(providers.keys()),
        help="Provider to update (default: nvidia_nim)",
    )
    parser.add_argument(
        "--nclaude-py",
        default="../nclaude.py",
        help="Path to nclaude.py (source of truth for NVIDIA NIM models list)",
    )
    parser.add_argument(
        "--models-json",
        help="Path to config/models.json (output). Default: config/<provider>_models.json",
    )
    parser.add_argument(
        "--fetch-api",
        action="store_true",
        help="Try to fetch models from provider API /models endpoint",
    )
    parser.add_argument(
        "--base-url",
        help="Override provider API base URL",
    )
    parser.add_argument(
        "--add",
        action="append",
        default=[],
        help="Add a model to the list (can be used multiple times)",
    )
    parser.add_argument(
        "--remove",
        action="append",
        default=[],
        help="Remove a model from the list (can be used multiple times)",
    )
    parser.add_argument(
        "--list",
        action="store_true",
        help="List current models and exit",
    )
    parser.add_argument(
        "--list-providers",
        action="store_true",
        help="List available providers and exit",
    )
    args = parser.parse_args()

    if args.list_providers:
        print("Available providers:")
        for name, adaptor in providers.items():
            print(f"  {name}: {adaptor.display_name}")
        return 0

    if args.provider not in providers:
        print(f"Unknown provider: {args.provider}", file=sys.stderr)
        return 1

    adaptor = providers[args.provider]

    # Determine models_json path
    if args.models_json:
        models_json = Path(args.models_json).resolve()
    else:
        models_json = Path(__file__).parent.parent / "config" / f"{args.provider}_models.json"
        models_json = models_json.resolve()

    # Determine nclaude.py path (only used for nvidia_nim)
    nclaude_py = Path(args.nclaude_py).resolve()

    base_url = args.base_url or adaptor.default_base_url

    # Load current models
    if args.provider == "nvidia_nim" and nclaude_py.exists():
        models, start_line, end_line = read_nclaude_py(nclaude_py)
    elif models_json.exists():
        data = json.loads(models_json.read_text(encoding="utf-8"))
        models = [m["legacy_id"] for m in data.get("models", [])]
        start_line = -1
        end_line = -1
    else:
        print(f"No existing models found for {args.provider}")
        models = []
        start_line = -1
        end_line = -1

    if args.list:
        print(f"Current {adaptor.display_name} models:")
        for i, model in enumerate(models, 1):
            print(f"  {i}. {model}")
        return 0

    # Try to fetch from API if requested
    if args.fetch_api:
        print(f"Fetching models from {base_url}/models ...")
        fetched = fetch_from_provider_api(adaptor, base_url)
        if fetched:
            print(f"Fetched {len(fetched)} models from API")
            models = fetched
        else:
            print("Failed to fetch from API, keeping current list")

    # Apply additions
    for model in args.add:
        if model not in models:
            models.append(model)
            print(f"Added: {model}")
        else:
            print(f"Already exists: {model}")

    # Apply removals
    for model in args.remove:
        if model in models:
            models.remove(model)
            print(f"Removed: {model}")
        else:
            print(f"Not found: {model}")

    # Write updated nclaude.py (only for nvidia_nim)
    if args.provider == "nvidia_nim" and start_line != -1:
        write_nclaude_py(nclaude_py, models, start_line, end_line)
        print(f"Updated {nclaude_py}")

    # Regenerate config/models.json
    regenerate_models_json(models, models_json, adaptor)
    print(f"Regenerated {models_json}")

    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, TypeError, KeyError, json.JSONDecodeError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise SystemExit(1)