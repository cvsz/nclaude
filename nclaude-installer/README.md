# nclaude-installer

A local-only LiteLLM gateway that exposes models from multiple AI providers (NVIDIA NIM, Google Gemini, OpenRouter, Anthropic, OpenCode, Codex, KiloCode) through Claude Code's Anthropic-compatible Messages API, with an ordered fallback chain.

## What changed in this release

- **Multi-provider support**: Probes candidates from 7 providers (NVIDIA NIM, Gemini, OpenRouter, Anthropic, OpenCode, Codex, KiloCode) against their real APIs before touching the existing installation.
- **Unified fallback chain**: Models from all providers are combined into a single ordered fallback chain, sorted by probe latency (fastest first) or registry rank.
- **Per-provider API key management**: Each provider uses its own environment variable pattern (`PROVIDER_API_KEY`, `PROVIDER_API_KEY_02`, etc.) with automatic rotation and failover.
- **Provider adaptors**: Pluggable architecture where each provider implements a common interface for model registry, probing, and LiteLLM config generation.
- **LiteLLM provider prefixes**: Each provider maps to its documented LiteLLM prefix (`nvidia_nim/`, `gemini/`, `openrouter/`, `anthropic/`, `opencode/`, `openai/`, `kilocode/`).
- Normalizes legacy model IDs by removing exactly one leading provider prefix (e.g., `nvidia/`, `gemini/`, `openrouter/`) before sending to APIs.
- Excludes `410 Gone` (EOL), `404`, authorization failures, rate-limited, network-failed, and inconclusive candidates from the active fallback chain.
- Keeps the original candidate order (or sorts by latency with `NCLAUDE_SORT_BY_LATENCY=1`). The first model that passes a real text-generation probe becomes `nclaude`; remaining passing models become sequential fallbacks.
- Preserves the existing LiteLLM master key on upgrades.
- Backs up existing files and restores them if service health or Claude Messages inference validation fails.
- Merges Claude Code settings instead of overwriting unrelated settings.
- Binds the proxy to `127.0.0.1` only.
- `make install` is an explicit target; it will not trigger Make's implicit copy rule.

## Requirements

- Linux with a systemd user manager
- Python 3.10+
- `curl`
- `pipx`
- API keys for selected providers (at least one required)
- `litellm[proxy]` (the installer installs it with pipx if absent)

## Install

```bash
unzip nclaude-installer.zip
cd nclaude-installer
make
make install
```

The installer interactively prompts for:
1. **Provider selection** - Choose which providers to include (NVIDIA NIM, Gemini, OpenRouter, Anthropic, OpenCode, Codex, KiloCode)
2. **API keys** - For each selected provider, prompts for the API key if not already available in environment variables (`PROVIDER_API_KEY`, `PROVIDER_API_KEY_02`, etc.). Can reuse keys from existing protected environment file.
3. **Probe mode** - For each provider, asks whether to probe all candidates or just the first. Each probe makes a real inference request and may consume API quota.

### Non-interactive controls

```bash
# NVIDIA NIM only
NVIDIA_NIM_API_KEY='...' \
NCLAUDE_PROBE_MODE=all \
NCLAUDE_PROBE_MAX_TOKENS=512 \
make install

# Multi-provider (set keys for each provider)
NVIDIA_NIM_API_KEY='...' \
GEMINI_API_KEY='...' \
OPENROUTER_API_KEY='...' \
NCLAUDE_PROBE_MODE=all \
NCLAUDE_PROBE_MAX_TOKENS=512 \
NCLAUDE_SORT_BY_LATENCY=1 \
make install
```

Do not place API keys directly in shell history in normal use. Prefer the interactive prompt or a protected secret manager.

- `NCLAUDE_PROBE_MODE=all|primary`
- `NCLAUDE_PROBE_MAX_TOKENS=512` (valid range: 128..4096)
- `NCLAUDE_PROVIDER_TIMEOUT=120`
- `NCLAUDE_PORT=4000` (loopback only; cannot bind to a public interface)
- `NCLAUDE_SORT_BY_LATENCY=1` (optional: sort fallbacks by probe latency, fastest first)

## Model ID mapping

Each provider normalizes legacy registry IDs by removing exactly one leading provider prefix:

| Provider | Legacy registry ID | API model ID | LiteLLM model |
|---|---|---|---|
| NVIDIA NIM | `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` | `nvidia/nemotron-3.5-lightning-30b-a3b` | `nvidia_nim/nvidia/nemotron-3.5-lightning-30b-a3b` |
| NVIDIA NIM | `nvidia/meta/llama-3.2-11b-vision-instruct` | `meta/llama-3.2-11b-vision-instruct` | `nvidia_nim/meta/llama-3.2-11b-vision-instruct` |
| NVIDIA NIM | `nvidia/z-ai/glm-5.3-flash` | `z-ai/glm-5.3-flash` | `nvidia_nim/z-ai/glm-5.3-flash` |
| Gemini | `gemini/gemini-1.5-pro` | `gemini-1.5-pro` | `gemini/gemini-1.5-pro` |
| OpenRouter | `openrouter/anthropic/claude-3.5-sonnet` | `anthropic/claude-3.5-sonnet` | `openrouter/anthropic/claude-3.5-sonnet` |
| Anthropic | `anthropic/claude-3-5-sonnet-20241022` | `claude-3-5-sonnet-20241022` | `anthropic/claude-3-5-sonnet-20241022` |
| Codex | `codex/codex-1` | `codex-1` | `openai/codex-1` |
| OpenCode | `opencode/opencode-coder` | `opencode-coder` | `opencode/opencode-coder` |
| KiloCode | `kilocode/kilocode-coder` | `kilocode-coder` | `kilocode/kilocode-coder` |

The installer still probes each model at install time instead of assuming availability.

## Validation and operation

```bash
make lint
make test
make status
make logs
```

### Multi-provider commands

```bash
# Probe all providers
python scripts/probe_all.py

# Probe specific provider
python scripts/probe_all.py --provider gemini

# List available providers
python scripts/probe_all.py --list-providers

# Update model registries
python scripts/update_models.py --provider nvidia_nim --fetch-api
python scripts/update_models.py --provider gemini --fetch-api
python scripts/update_models.py --provider openrouter --fetch-api

# List models for a provider
python scripts/update_models.py --provider gemini --list
```

Files:

- `~/.config/nclaude/litellm_config.yaml`
- `~/.config/nclaude/environment` (mode 0600)
- `~/.config/systemd/user/nclaude.service`
- `~/.local/state/nclaude/model-registry.json` (legacy single-provider)
- `~/.local/state/nclaude/probe-history/` (multi-provider probe results)
- `~/.local/state/nclaude/backups/`

The generated LiteLLM config is JSON, which is valid YAML. The registry report contains model IDs, probe statuses, and error summaries, but no credentials.

## Important behavior and limitations

- The model list is a candidate registry, not a claim that every model is currently available. Providers may retire or restrict models at any time.
- Probe results are point-in-time. A model may become unavailable after installation; LiteLLM then walks the configured fallback chain for request errors.
- A `410` EOL response is excluded. A `200` response with no assistant text is marked `INCONCLUSIVE` and is not activated.
- Probes use up to the configured `max_tokens` for each model. This is real inference traffic and may consume quota.
- Fallbacks can only transparently switch before a stream has delivered output. A failure after partial streaming output cannot be made invisible to an already-connected client.
- Vision-only and other modality-specific models may not pass a text-only probe; they are deliberately excluded from this text-generation fallback chain.
- This is a local development gateway, not a public multi-tenant service. Do not expose port 4000 to the network.
- **Provider availability varies**: Not all providers may be accessible from all networks/regions. OpenCode and KiloCode endpoints are placeholders and need configuration.
- **Anthropic uses Messages API**: Not OpenAI-compatible; the adaptor handles the different request/response format.
- **Codex uses OpenAI API**: LiteLLM prefix is `openai/` since it uses OpenAI's API.

## Rollback

The installer snapshots the existing LiteLLM config, environment, service unit, and Claude settings before applying changes. If the health check or Anthropic Messages inference test fails, it restores those files and restarts the previous service state.

Manual backup location is printed at the end of installation.

## Uninstall

```bash
make uninstall
```

This removes the service and active nclaude config, and removes only the Claude Code environment entries owned by this installer. Backups and model probe history are retained under `~/.local/state/nclaude/`.

## Security

- API credentials are stored in a mode-0600 systemd EnvironmentFile.
- Secrets are not embedded in the LiteLLM YAML/JSON config.
- The NVIDIA API key is not passed as a command-line argument.
- Proxy listens only on loopback.
- systemd uses `NoNewPrivileges`, `PrivateTmp`, `ProtectSystem=strict`, and `ProtectHome=read-only`.
