# nclaude-installer

Multi-provider AI model routing for Claude Code through a local LiteLLM Proxy, with an ordered fallback chain across NVIDIA NIM, Google Gemini, OpenRouter, Anthropic, OpenCode, Codex, and KiloCode.

The maintained, distributable installer lives in `nclaude-installer/`. The root-level
`install`, `install.sh`, and `uninstall.sh` are thin delegates to
`nclaude-installer/install.sh` and `nclaude-installer/uninstall.sh`, so
`./install.sh` and `make install` perform the same operation.

## Architecture

`Claude Code -> LiteLLM Proxy (127.0.0.1:4000) -> Multiple AI Providers`

Claude Code uses model aliases (`nclaude`, `nclaude-fallback-02`, …). LiteLLM is configured with
candidates from multiple providers that pass real inference probes. Models are ordered by
probe latency (fastest first) or registry rank, with the first passing candidate becoming
`nclaude` primary; remaining become sequential fallbacks.

## Supported Providers

| Provider | Display Name | API Key Env Var | LiteLLM Prefix | Base URL |
|----------|--------------|-----------------|----------------|----------|
| `nvidia_nim` | NVIDIA NIM | `NVIDIA_NIM_API_KEY` | `nvidia_nim/` | `https://integrate.api.nvidia.com/v1` |
| `gemini` | Google Gemini | `GEMINI_API_KEY` | `gemini/` | `https://generativelanguage.googleapis.com/v1beta/openai/` |
| `openrouter` | OpenRouter | `OPENROUTER_API_KEY` | `openrouter/` | `https://openrouter.ai/api/v1` |
| `anthropic` | Anthropic | `ANTHROPIC_API_KEY` | `anthropic/` | `https://api.anthropic.com/v1` |
| `opencode` | OpenCode | `OPENCODE_API_KEY` | `opencode/` | `https://api.opencode.ai/v1` |
| `codex` | OpenAI Codex | `CODEX_API_KEY` | `openai/` | `https://api.openai.com/v1` |
| `kilocode` | KiloCode | `KILOCODE_API_KEY` | `kilocode/` | `https://api.kilocode.ai/v1` |

## Installer behavior (nclaude-installer/)

- Probes candidates from all configured providers against their real APIs **before**
  touching any installed files.
- Excludes `410 Gone` (EOL), `404`, authorization failures, rate-limited,
  network-failed, and `200` responses with no assistant text from the active chain.
- Backs up existing LiteLLM config, environment, systemd unit, and Claude Code
  settings before applying changes.
- Rolls back and restores the previous service state if the LiteLLM health check or
  the Claude Messages inference smoke test fails.
- Preserves an existing LiteLLM master key so Claude Code clients are not
  reconfigured on upgrades.
- Merges Claude Code settings instead of overwriting unrelated settings.
- Binds the proxy to `127.0.0.1` only; secrets are stored in a mode-0600
  systemd EnvironmentFile.
- Supports multiple API keys per provider for rotation and failover.

## Install

```bash
chmod +x nclaude-installer/install.sh
./nclaude-installer/install.sh
```

Equivalently, from the repository root:

```bash
./install.sh
```

or

```bash
make -C nclaude-installer install
```

The installer prompts for API keys for each selected provider (NVIDIA NIM, Gemini, OpenRouter, Anthropic, OpenCode, Codex, KiloCode) if not already available in environment variables, then asks whether to probe all candidates per provider. Each probe makes a real inference request and may consume API quota.

Non-interactive (NVIDIA NIM only):

```bash
NVIDIA_NIM_API_KEY='...' \
NCLAUDE_PROBE_MODE=all \
NCLAUDE_PROBE_MAX_TOKENS=512 \
./nclaude-installer/install.sh
```

- `NCLAUDE_PROBE_MODE=all|primary`
- `NCLAUDE_PROBE_MAX_TOKENS=512` (valid range: 128..4096)
- `NCLAUDE_PROVIDER_TIMEOUT=120`
- `NCLAUDE_PORT=4000` (loopback only)
- `NCLAUDE_SORT_BY_LATENCY=1` (optional: sort fallbacks by probe latency, fastest first)

See `nclaude-installer/README.md` for the full reference, including file paths,
validation commands, model-ID mapping, limitations, rollback, uninstall, and
security notes.

## Multi-Provider Usage

### Probing Models (standalone)

```bash
# List all available providers
python nclaude-installer/scripts/probe_all.py --list-providers

# Probe all providers
python nclaude-installer/scripts/probe_all.py

# Probe a specific provider
python nclaude-installer/scripts/probe_all.py --provider gemini

# Probe with custom settings
python nclaude-installer/scripts/probe_all.py --provider openrouter --max-tokens 1024 --timeout 120 --interval 2.0
```

### Updating Model Registries

```bash
# Update NVIDIA NIM models (updates both nclaude.py and config)
python nclaude-installer/scripts/update_models.py --provider nvidia_nim --fetch-api

# Update other providers
python nclaude-installer/scripts/update_models.py --provider gemini --fetch-api
python nclaude-installer/scripts/update_models.py --provider openrouter --fetch-api

# Add/remove models manually
python nclaude-installer/scripts/update_models.py --provider gemini --add "gemini/gemini-2.0-flash" --remove "gemini/gemini-1.5-flash-8b"
```

### Dashboard Integration

The dashboard automatically loads probe results from all providers. Models are displayed with provider prefix (e.g., `gemini/gemini-1.5-pro`, `openrouter/anthropic/claude-3.5-sonnet`).

Trigger probes from dashboard:
```bash
# Via API
curl -X POST http://localhost:8080/api/probe \
  -H "Content-Type: application/json" \
  -d '{"provider": "all", "max_tokens": 512}'

# Probe specific provider
curl -X POST http://localhost:8080/api/probe \
  -H "Content-Type: application/json" \
  -d '{"provider": "gemini", "max_tokens": 512}'
```

## Validation

```bash
make -C nclaude-installer lint
make -C nclaude-installer test
```

## Uninstall

```bash
./nclaude-installer/uninstall.sh
```

or, from the repository root, `./uninstall.sh`. This removes the service and
active nclaude configuration and removes only the Claude Code environment entries
owned by this installer. Backups and model probe history are retained.
