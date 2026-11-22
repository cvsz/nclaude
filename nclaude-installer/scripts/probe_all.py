#!/usr/bin/env python3
"""Unified multi-provider probe script for nclaude.

This script probes models from all configured providers or a specific provider.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from scripts.providers.registry import ProviderRegistry
from scripts.providers.base import ProviderAdaptor, ModelInfo, ProbeResult


DEFAULT_STATE_DIR = Path.home() / ".local" / "state" / "nclaude"
PROBE_HISTORY_DIR = DEFAULT_STATE_DIR / "probe-history"


def create_parser() -> argparse.ArgumentParser:
    """Create argument parser for probe_all."""
    parser = argparse.ArgumentParser(description="Probe models from all or specific providers")
    parser.add_argument(
        "--provider",
        default="all",
        help="Provider to probe (default: all). Use 'all' or provider name like 'gemini', 'openrouter', etc."
    )
    parser.add_argument(
        "--list-providers",
        action="store_true",
        help="List available providers and exit",
    )
    parser.add_argument(
        "--registry-dir",
        default=str(Path(__file__).parent.parent / "config"),
        help="Directory containing provider model registries",
    )
    parser.add_argument(
        "--output-dir",
        default=str(PROBE_HISTORY_DIR),
        help="Directory to write probe results",
    )
    parser.add_argument(
        "--max-tokens",
        type=int,
        default=512,
        help="Max tokens for probe request",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=90,
        help="Request timeout in seconds",
    )
    parser.add_argument(
        "--interval",
        type=float,
        default=1.0,
        help="Interval between probe requests in seconds",
    )
    parser.add_argument(
        "--base-url",
        help="Override base URL for the provider (optional)",
    )
    return parser


def request_json(url: str, payload: dict[str, Any], headers: dict[str, str],
                 timeout: int) -> tuple[int, dict[str, Any] | str]:
    """Make JSON HTTP request."""
    request = urllib.request.Request(
        url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST"
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:  # nosec B310
            raw = response.read(2_000_000).decode("utf-8", "replace")
            try:
                return response.status, json.loads(raw)
            except json.JSONDecodeError:
                return response.status, raw[:1000]
    except urllib.error.HTTPError as exc:
        raw = exc.read(2_000_000).decode("utf-8", "replace")
        try:
            body: dict[str, Any] | str = json.loads(raw)
        except json.JSONDecodeError:
            body = raw[:1000]
        return exc.code, body
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        return 0, str(exc)[:500]


def probe_provider(
    adaptor: ProviderAdaptor,
    args: argparse.Namespace,
    registry_path: Path,
    output_dir: Path,
) -> dict[str, Any] | None:
    """Probe all models for a single provider."""
    try:
        candidates = adaptor.load_models(registry_path)
    except Exception as e:
        print(f"[{adaptor.provider_name}] Failed to load registry: {e}", file=sys.stderr)
        return None

    if not candidates:
        print(f"[{adaptor.provider_name}] No models in registry", file=sys.stderr)
        return None

    # Load API keys
    try:
        keys = adaptor.load_api_keys()
    except SystemExit as e:
        print(f"[{adaptor.provider_name}] {e}", file=sys.stderr)
        return None

    base_url = args.base_url or adaptor.default_base_url
    url = adaptor.get_probe_endpoint(base_url)

    print(f"Probing {len(candidates)} {adaptor.display_name} candidates with {len(keys)} API key(s); max_tokens={args.max_tokens}.")

    results: list[ProbeResult] = []
    for key_index, api_key in enumerate(keys):
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "x-key-index": str(key_index),
        }
        for candidate in candidates:
            model_id = candidate.model_id
            payload = adaptor.build_probe_payload(model_id, args.max_tokens)
            start = time.perf_counter()
            status, body = request_json(url, payload, headers, args.timeout)
            elapsed = time.perf_counter() - start
            result = adaptor.parse_probe_response(
                model_id=model_id,
                legacy_id=candidate.legacy_id,
                status=status,
                body=body,
                latency=elapsed,
                key_index=str(key_index),
            )
            result.rank = candidate.rank
            results.append(result)
            print(f"[{result.state:13}] HTTP {status or 'N/A':>3}  {model_id}  (key {key_index})")
            if result.reason and result.state != "ACTIVE":
                print(f"               {result.reason}")
            time.sleep(args.interval)

        # Stop early if all candidates are already ACTIVE from earlier keys.
        active_count = sum(1 for r in results if r.state == "ACTIVE")
        if active_count >= len(candidates):
            break
        if key_index < len(keys) - 1:
            print(f"--- Switching to API key index {key_index + 1} ---")

    # Deduplicate: for each model_id, keep the first ACTIVE result, or the
    # last non-ACTIVE result if none were ACTIVE.
    best: dict[str, ProbeResult] = {}
    for result in results:
        mid = result.model_id
        existing = best.get(mid)
        if existing is None or (
            result.state == "ACTIVE" and existing.state != "ACTIVE"
        ):
            best[mid] = result
        elif result.state != "ACTIVE" and existing.state != "ACTIVE":
            best[mid] = result
    results = list(best.values())
    # Preserve original registry order.
    order = {c.model_id: i for i, c in enumerate(candidates)}
    results.sort(key=lambda r: order.get(r.model_id, 999))

    active_ids = [r.model_id for r in results if r.state == "ACTIVE"]
    print(f"\n{adaptor.provider_name} summary: {len(active_ids)} ACTIVE / {len(results)} checked using {len(keys)} key(s).")

    output = {
        "schema_version": 1,
        "provider": adaptor.provider_name,
        "checked_at_epoch": int(time.time()),
        "base_url": base_url,
        "probe_max_tokens": args.max_tokens,
        "api_key_count": len(keys),
        "results": [
            {
                "rank": r.rank,
                "legacy_id": r.legacy_id,
                "model_id": r.model_id,
                "status_code": r.status_code,
                "state": r.state,
                "reason": r.reason,
                "latency_seconds": r.latency_seconds,
                "key_index": r.key_index,
            }
            for r in results
        ],
        "active_model_ids": active_ids,
    }
    latencies = {
        r.model_id: r.latency_seconds
        for r in results
        if r.latency_seconds is not None
    }
    if latencies:
        output["model_latencies"] = dict(
            sorted(latencies.items(), key=lambda item: item[1])
        )

    # Write output
    output_dir.mkdir(parents=True, exist_ok=True)
    output_file = output_dir / f"probe-{adaptor.provider_name}-{int(time.time())}.json"
    output_file.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
    print(f"Results written to: {output_file}")

    return output


def main() -> int:
    parser = create_parser()
    args = parser.parse_args()

    registry = ProviderRegistry()
    providers = registry.get_all()

    if args.list_providers:
        print("Available providers:")
        for name, adaptor in providers.items():
            print(f"  {name}: {adaptor.display_name} ({adaptor.default_base_url})")
        return 0

    if args.provider != "all":
        if args.provider not in providers:
            print(f"Unknown provider: {args.provider}", file=sys.stderr)
            print(f"Available: {', '.join(providers.keys())}", file=sys.stderr)
            return 1
        providers = {args.provider: providers[args.provider]}

    registry_dir = Path(args.registry_dir)
    output_dir = Path(args.output_dir)

    all_results = {}
    for name, adaptor in providers.items():
        registry_path = registry_dir / f"{name}_models.json"
        if not registry_path.exists():
            # Try alternative naming
            registry_path = registry_dir / f"{name.replace('_', '-')}_models.json"
        if not registry_path.exists():
            print(f"[{name}] Registry not found: {registry_path}", file=sys.stderr)
            continue

        result = probe_provider(adaptor, args, registry_path, output_dir)
        if result:
            all_results[name] = result

    if not all_results:
        print("No providers were successfully probed.", file=sys.stderr)
        return 1

    # Write combined results
    combined_output = {
        "schema_version": 1,
        "checked_at_epoch": int(time.time()),
        "providers": all_results,
    }
    combined_file = output_dir / f"probe-combined-{int(time.time())}.json"
    combined_file.write_text(json.dumps(combined_output, indent=2) + "\n", encoding="utf-8")
    print(f"\nCombined results written to: {combined_file}")

    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, TypeError, KeyError, json.JSONDecodeError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise SystemExit(1)