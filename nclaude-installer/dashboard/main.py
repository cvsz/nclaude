#!/usr/bin/env python3
"""
nclaude Dashboard - Advanced Professional Monitoring Interface

A comprehensive web dashboard for monitoring NVIDIA NIM models,
LiteLLM proxy health, systemd service status, and probe history.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import subprocess
import sys
import time
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Literal

import uvicorn
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

# ─── Configuration ─────────────────────────────────────────────────────────────

CONFIG_DIR = Path(os.environ.get("NCLAUDE_CONFIG_DIR", Path.home() / ".config" / "nclaude"))
STATE_DIR = Path(os.environ.get("NCLAUDE_STATE_DIR", Path.home() / ".local" / "state" / "nclaude"))
SERVICE_NAME = "nclaude.service"
LITELLM_HOST = os.environ.get("NCLAUDE_HOST", "127.0.0.1")
LITELLM_PORT = int(os.environ.get("NCLAUDE_PORT", "4000"))
LITELLM_BASE_URL = f"http://{LITELLM_HOST}:{LITELLM_PORT}"

REGISTRY_FILE = STATE_DIR / "model-registry.json"
PROBE_HISTORY_DIR = STATE_DIR / "probe-history"
BACKUP_DIR = STATE_DIR / "backups"
CONFIG_FILE = CONFIG_DIR / "litellm_config.yaml"
ENV_FILE = CONFIG_DIR / "environment"
SETTINGS_FILE = Path.home() / ".claude" / "settings.json"

# Ensure directories exist
for d in [CONFIG_DIR, STATE_DIR, PROBE_HISTORY_DIR, BACKUP_DIR]:
    d.mkdir(parents=True, exist_ok=True)

# ─── Pydantic Models ───────────────────────────────────────────────────────────

class ModelStatus(BaseModel):
    model_id: str
    legacy_id: str
    rank: int
    state: Literal["ACTIVE", "EOL", "AUTH_ERROR", "FORBIDDEN", "RATE_LIMITED", "NOT_FOUND", "NETWORK_ERROR", "INCONCLUSIVE", "UNAVAILABLE"]
    status_code: int | None
    latency_seconds: float | None
    reason: str | None
    key_index: str | None
    is_primary: bool = False
    is_fallback: bool = False
    fallback_index: int | None = None

class ProbeResult(BaseModel):
    schema_version: int
    checked_at_epoch: int
    base_url: str
    probe_max_tokens: int
    api_key_count: int
    results: list[ModelStatus]
    active_model_ids: list[str]
    model_latencies: dict[str, float] | None = None

class ServiceStatus(BaseModel):
    service_name: str
    active: bool
    enabled: bool
    status_text: str
    uptime_seconds: int | None
    memory_mb: float | None
    cpu_percent: float | None
    main_pid: int | None
    restarts: int = 0

class LiteLLMHealth(BaseModel):
    healthy: bool
    liveliness: bool
    readiness: bool
    response_time_ms: float | None
    version: str | None
    models_loaded: int | None
    error: str | None

class SystemMetrics(BaseModel):
    timestamp: int
    cpu_percent: float
    memory_percent: float
    disk_percent: float
    load_avg: list[float]

class DashboardData(BaseModel):
    probe_result: ProbeResult | None
    service_status: ServiceStatus
    litellm_health: LiteLLMHealth
    system_metrics: SystemMetrics | None
    config_preview: dict[str, Any] | None
    backups: list[dict[str, Any]]
    probe_history: list[dict[str, Any]]

# ─── WebSocket Manager ─────────────────────────────────────────────────────────

class ConnectionManager:
    def __init__(self):
        self.active_connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: dict):
        for connection in self.active_connections[:]:
            try:
                await connection.send_json(message)
            except Exception:
                self.disconnect(connection)

manager = ConnectionManager()

# ─── Core Logic ────────────────────────────────────────────────────────────────

async def run_command(cmd: list[str], timeout: int = 10) -> tuple[int, str, str]:
    """Run command asynchronously and return (returncode, stdout, stderr)."""
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=timeout)
        return proc.returncode, stdout.decode("utf-8", "replace"), stderr.decode("utf-8", "replace")
    except asyncio.TimeoutError:
        return -1, "", f"Command timed out after {timeout}s"
    except Exception as e:
        return -1, "", str(e)


async def get_service_status() -> ServiceStatus:
    """Get systemd service status for nclaude."""
    # Check if service exists
    rc, stdout, _ = await run_command(["systemctl", "--user", "status", SERVICE_NAME, "--no-pager", "-l"])
    
    active = False
    enabled = False
    main_pid = None
    uptime_seconds = None
    memory_mb = None
    cpu_percent = None
    status_text = stdout[:500] if stdout else "Service not found"
    
    if rc == 0 or "Active:" in stdout:
        # Parse status output
        active = "active (running)" in stdout
        for line in stdout.splitlines():
            if "Active:" in line and "since" in line:
                # Parse uptime
                try:
                    since_str = line.split("since")[-1].strip().split(";")[0].strip()
                    since_dt = datetime.strptime(since_str, "%a %Y-%m-%d %H:%M:%S %Z")
                    uptime_seconds = int((datetime.now() - since_dt).total_seconds())
                except Exception:
                    pass
            if "Main PID:" in line:
                try:
                    main_pid = int(line.split("Main PID:")[-1].split()[0])
                except Exception:
                    pass
            if "Memory:" in line:
                try:
                    mem_str = line.split("Memory:")[-1].strip().split()[0]
                    if "M" in mem_str:
                        memory_mb = float(mem_str.replace("M", ""))
                    elif "K" in mem_str:
                        memory_mb = float(mem_str.replace("K", "")) / 1024
                    elif "G" in mem_str:
                        memory_mb = float(mem_str.replace("G", "")) * 1024
                except Exception:
                    pass
            if "CPU:" in line:
                try:
                    cpu_str = line.split("CPU:")[-1].strip().split()[0]
                    cpu_percent = float(cpu_str.replace("%", ""))
                except Exception:
                    pass

    # Check enabled status
    rc_en, stdout_en, _ = await run_command(["systemctl", "--user", "is-enabled", SERVICE_NAME])
    enabled = rc_en == 0 and "enabled" in stdout_en

    # Get restart count from journal
    rc_j, stdout_j, _ = await run_command(["journalctl", "--user", "-u", SERVICE_NAME, "--since", "1 hour ago", "-o", "cat", "--no-pager"])
    restarts = stdout_j.count("Started nclaude LiteLLM NVIDIA NIM Proxy") if rc_j == 0 else 0

    return ServiceStatus(
        service_name=SERVICE_NAME,
        active=active,
        enabled=enabled,
        status_text=status_text,
        uptime_seconds=uptime_seconds,
        memory_mb=memory_mb,
        cpu_percent=cpu_percent,
        main_pid=main_pid,
        restarts=restarts,
    )


async def get_litellm_health() -> LiteLLMHealth:
    """Check LiteLLM proxy health endpoints."""
    import aiohttp
    
    start = time.perf_counter()
    liveliness = False
    readiness = False
    version = None
    models_loaded = None
    error = None
    
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=5)) as session:
            # Check liveliness
            try:
                async with session.get(f"{LITELLM_BASE_URL}/health/liveliness") as resp:
                    liveliness = resp.status == 200
            except Exception:
                pass
            
            # Check readiness
            try:
                async with session.get(f"{LITELLM_BASE_URL}/health/readiness") as resp:
                    readiness = resp.status == 200
                    if readiness:
                        data = await resp.json()
                        version = data.get("version")
                        models_loaded = len(data.get("models", [])) if isinstance(data.get("models"), list) else None
            except Exception:
                pass
    except Exception as e:
        error = str(e)
    
    response_time_ms = round((time.perf_counter() - start) * 1000, 2)
    healthy = liveliness and readiness
    
    return LiteLLMHealth(
        healthy=healthy,
        liveliness=liveliness,
        readiness=readiness,
        response_time_ms=response_time_ms,
        version=version,
        models_loaded=models_loaded,
        error=error,
    )


def load_probe_result() -> ProbeResult | None:
    """Load latest probe results from all provider registry files."""
    # First try the main registry file (backward compatibility)
    if REGISTRY_FILE.exists():
        try:
            data = json.loads(REGISTRY_FILE.read_text(encoding="utf-8"))
            # Check if it's the new combined format
            if "providers" in data:
                return _load_combined_probe_result(data)
            # Legacy single-provider format
            return _load_single_probe_result(data, "nvidia_nim")
        except Exception:
            pass
    
    # Try loading from probe history directory (combined results)
    if PROBE_HISTORY_DIR.exists():
        for file in sorted(PROBE_HISTORY_DIR.glob("probe-combined-*.json"), reverse=True):
            try:
                data = json.loads(file.read_text(encoding="utf-8"))
                if "providers" in data:
                    return _load_combined_probe_result(data)
            except Exception:
                continue
    
    return None


def _load_single_probe_result(data: dict[str, Any], provider_name: str) -> ProbeResult:
    """Load probe result from single provider format."""
    results = data.get("results", [])
    
    # Determine primary/fallback from active_model_ids order
    active_ids = data.get("active_model_ids", [])
    active_set = set(active_ids)
    
    model_statuses = []
    for item in results:
        model_id = item.get("model_id", "")
        is_active = model_id in active_set
        fallback_index = None
        is_primary = False
        is_fallback = False
        
        if is_active:
            idx = active_ids.index(model_id)
            if idx == 0:
                is_primary = True
            else:
                is_fallback = True
                fallback_index = idx
        
        model_statuses.append(ModelStatus(
            model_id=model_id,
            legacy_id=item.get("legacy_id", ""),
            rank=item.get("rank", 0),
            state=item.get("state", "UNAVAILABLE"),
            status_code=item.get("status_code"),
            latency_seconds=item.get("latency_seconds"),
            reason=item.get("reason"),
            key_index=item.get("key_index"),
            is_primary=is_primary,
            is_fallback=is_fallback,
            fallback_index=fallback_index,
        ))
    
    return ProbeResult(
        schema_version=data.get("schema_version", 1),
        checked_at_epoch=data.get("checked_at_epoch", 0),
        base_url=data.get("base_url", ""),
        probe_max_tokens=data.get("probe_max_tokens", 512),
        api_key_count=data.get("api_key_count", 1),
        results=model_statuses,
        active_model_ids=active_ids,
        model_latencies=data.get("model_latencies"),
    )


def _load_combined_probe_result(data: dict[str, Any]) -> ProbeResult:
    """Load probe result from combined multi-provider format."""
    all_model_statuses = []
    all_active_ids = []
    all_latencies = {}
    latest_check = 0
    
    providers_data = data.get("providers", {})
    for provider_name, provider_data in providers_data.items():
        results = provider_data.get("results", [])
        active_ids = provider_data.get("active_model_ids", [])
        active_set = set(active_ids)
        latencies = provider_data.get("model_latencies", {})
        checked_at = provider_data.get("checked_at_epoch", 0)
        
        if checked_at > latest_check:
            latest_check = checked_at
        
        # Prefix model IDs with provider for uniqueness
        for item in results:
            model_id = item.get("model_id", "")
            prefixed_model_id = f"{provider_name}/{model_id}"
            prefixed_legacy_id = f"{provider_name}/{item.get('legacy_id', '')}"
            is_active = model_id in active_set
            fallback_index = None
            is_primary = False
            is_fallback = False
            
            if is_active:
                idx = active_ids.index(model_id)
                if idx == 0:
                    is_primary = True
                else:
                    is_fallback = True
                    fallback_index = idx
            
            all_model_statuses.append(ModelStatus(
                model_id=prefixed_model_id,
                legacy_id=prefixed_legacy_id,
                rank=item.get("rank", 0),
                state=item.get("state", "UNAVAILABLE"),
                status_code=item.get("status_code"),
                latency_seconds=item.get("latency_seconds"),
                reason=item.get("reason"),
                key_index=item.get("key_index"),
                is_primary=is_primary,
                is_fallback=is_fallback,
                fallback_index=fallback_index,
            ))
        
        # Prefix active IDs
        for aid in active_ids:
            all_active_ids.append(f"{provider_name}/{aid}")
        
        # Prefix latencies
        for mid, latency in latencies.items():
            all_latencies[f"{provider_name}/{mid}"] = latency
    
    return ProbeResult(
        schema_version=data.get("schema_version", 1),
        checked_at_epoch=latest_check,
        base_url="multi-provider",
        probe_max_tokens=512,
        api_key_count=sum(p.get("api_key_count", 1) for p in providers_data.values()),
        results=all_model_statuses,
        active_model_ids=all_active_ids,
        model_latencies=all_latencies if all_latencies else None,
    )


def load_probe_history(limit: int = 50) -> list[dict[str, Any]]:
    """Load historical probe results."""
    history = []
    if not PROBE_HISTORY_DIR.exists():
        return history
    
    for file in sorted(PROBE_HISTORY_DIR.glob("*.json"), reverse=True)[:limit]:
        try:
            data = json.loads(file.read_text(encoding="utf-8"))
            history.append({
                "file": file.name,
                "timestamp": data.get("checked_at_epoch", 0),
                "active_count": len(data.get("active_model_ids", [])),
                "total_count": len(data.get("results", [])),
                "latencies": data.get("model_latencies", {}),
            })
        except Exception:
            continue
    return history


def load_backups() -> list[dict[str, Any]]:
    """List available backups."""
    backups = []
    if not BACKUP_DIR.exists():
        return backups
    
    for backup_dir in sorted(BACKUP_DIR.iterdir(), reverse=True):
        if backup_dir.is_dir():
            try:
                stat = backup_dir.stat()
                backups.append({
                    "name": backup_dir.name,
                    "path": str(backup_dir),
                    "timestamp": int(stat.st_mtime),
                    "size_mb": round(sum(f.stat().st_size for f in backup_dir.rglob("*") if f.is_file()) / (1024 * 1024), 2),
                })
            except Exception:
                continue
    return backups


def load_config_preview() -> dict[str, Any] | None:
    """Load and parse LiteLLM config for preview."""
    if not CONFIG_FILE.exists():
        return None
    
    try:
        import yaml
        config = yaml.safe_load(CONFIG_FILE.read_text(encoding="utf-8"))
        return {
            "model_count": len(config.get("model_list", [])),
            "router_settings": config.get("router_settings", {}),
            "general_settings": {k: v for k, v in config.get("general_settings", {}).items() if k != "master_key"},
            "models": [
                {
                    "name": m.get("model_name"),
                    "model": m.get("litellm_params", {}).get("model"),
                    "api_base": m.get("litellm_params", {}).get("api_base"),
                }
                for m in config.get("model_list", [])
            ],
        }
    except Exception:
        return None


def get_system_metrics() -> SystemMetrics:
    """Get basic system metrics."""
    import psutil
    
    cpu = psutil.cpu_percent(interval=0.1)
    mem = psutil.virtual_memory()
    disk = psutil.disk_usage("/")
    load = psutil.getloadavg() if hasattr(psutil, "getloadavg") else [0, 0, 0]
    
    return SystemMetrics(
        timestamp=int(time.time()),
        cpu_percent=cpu,
        memory_percent=mem.percent,
        disk_percent=disk.percent,
        load_avg=list(load),
    )


async def collect_dashboard_data() -> DashboardData:
    """Collect all dashboard data."""
    probe_result, service_status, litellm_health, system_metrics, config_preview, backups, probe_history = await asyncio.gather(
        asyncio.to_thread(load_probe_result),
        get_service_status(),
        get_litellm_health(),
        asyncio.to_thread(get_system_metrics),
        asyncio.to_thread(load_config_preview),
        asyncio.to_thread(load_backups),
        asyncio.to_thread(load_probe_history),
    )
    
    return DashboardData(
        probe_result=probe_result,
        service_status=service_status,
        litellm_health=litellm_health,
        system_metrics=system_metrics,
        config_preview=config_preview,
        backups=backups,
        probe_history=probe_history,
    )


# ─── Background Tasks ──────────────────────────────────────────────────────────

async def periodic_broadcast():
    """Periodically broadcast dashboard updates to WebSocket clients."""
    while True:
        await asyncio.sleep(10)  # Update every 10 seconds
        try:
            data = await collect_dashboard_data()
            await manager.broadcast({
                "type": "dashboard_update",
                "data": data.model_dump(mode="json"),
            })
        except Exception as e:
            print(f"Broadcast error: {e}", file=sys.stderr)


# ─── FastAPI App ───────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    broadcast_task = asyncio.create_task(periodic_broadcast())
    yield
    # Shutdown
    broadcast_task.cancel()
    try:
        await broadcast_task
    except asyncio.CancelledError:
        pass


app = FastAPI(
    title="nclaude Dashboard",
    description="Advanced Professional Monitoring for NVIDIA NIM + LiteLLM Proxy",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── API Routes ────────────────────────────────────────────────────────────────

@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    return {"status": "ok", "timestamp": int(time.time())}


@app.get("/api/dashboard", response_model=DashboardData)
async def get_dashboard():
    """Get complete dashboard data."""
    return await collect_dashboard_data()


@app.get("/api/models", response_model=list[ModelStatus])
async def get_models():
    """Get all model statuses from all providers."""
    probe = load_probe_result()
    if not probe:
        return []
    return probe.results


@app.get("/api/models/{model_id}")
async def get_model(model_id: str):
    """Get specific model details (supports provider/model_id format)."""
    probe = load_probe_result()
    if not probe:
        raise HTTPException(status_code=404, detail="No probe data available")
    
    for model in probe.results:
        if model.model_id == model_id:
            return model
    raise HTTPException(status_code=404, detail="Model not found")


@app.post("/api/probe")
async def trigger_probe(request: Request):
    """Trigger a new probe of all models from all providers."""
    body = await request.json()
    mode = body.get("mode", "all")  # "all" or "primary"
    max_tokens = body.get("max_tokens", 512)
    provider = body.get("provider", "all")  # specific provider or "all"
    
    # Run probe_all.py for multi-provider support
    cmd = [
        sys.executable,
        str(Path(__file__).parent.parent / "scripts" / "probe_all.py"),
        "--provider", provider,
        "--registry-dir", str(Path(__file__).parent.parent / "config"),
        "--output-dir", str(PROBE_HISTORY_DIR),
        "--max-tokens", str(max_tokens),
        "--timeout", "90",
        "--interval", "1",
    ]
    
    if mode == "primary":
        # For primary mode, we only probe the first model of each provider
        # This is handled by probe_all.py using the first model in each registry
        pass
    
    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    stdout, stderr = await proc.communicate()
    
    if proc.returncode != 0:
        raise HTTPException(status_code=500, detail=f"Probe failed: {stderr.decode()}")
    
    # Copy combined result to main registry file for backward compatibility
    latest_combined = sorted(PROBE_HISTORY_DIR.glob("probe-combined-*.json"))
    if latest_combined:
        import shutil
        shutil.copy2(latest_combined[-1], REGISTRY_FILE)
    
    # Broadcast update
    data = await collect_dashboard_data()
    await manager.broadcast({"type": "dashboard_update", "data": data.model_dump(mode="json")})
    
    return {"success": True, "output": stdout.decode()}


@app.post("/api/service/{action}")
async def control_service(action: str):
    """Control systemd service (start/stop/restart/reload)."""
    valid_actions = ["start", "stop", "restart", "reload", "enable", "disable"]
    if action not in valid_actions:
        raise HTTPException(status_code=400, detail=f"Invalid action. Valid: {valid_actions}")
    
    rc, stdout, stderr = await run_command(["systemctl", "--user", action, SERVICE_NAME])
    
    if rc != 0 and action not in ["stop", "disable"]:  # stop/disable can fail if already stopped
        raise HTTPException(status_code=500, detail=f"Service {action} failed: {stderr}")
    
    # Broadcast update
    data = await collect_dashboard_data()
    await manager.broadcast({"type": "dashboard_update", "data": data.model_dump(mode="json")})
    
    return {"success": True, "action": action, "output": stdout}


@app.get("/api/logs")
async def get_logs(lines: int = 100, since: str = "1 hour ago"):
    """Get service logs."""
    rc, stdout, stderr = await run_command([
        "journalctl", "--user", "-u", SERVICE_NAME,
        "-n", str(lines), "--since", since, "--no-pager", "-o", "cat"
    ])
    
    if rc != 0:
        raise HTTPException(status_code=500, detail=f"Failed to get logs: {stderr}")
    
    return {"logs": stdout.splitlines()}


@app.get("/api/config")
async def get_config():
    """Get LiteLLM config preview."""
    config = load_config_preview()
    if not config:
        raise HTTPException(status_code=404, detail="Config not found")
    return config


@app.get("/api/config/raw")
async def get_raw_config():
    """Get raw LiteLLM config file."""
    if not CONFIG_FILE.exists():
        raise HTTPException(status_code=404, detail="Config not found")
    return FileResponse(CONFIG_FILE, media_type="application/yaml")


@app.get("/api/backups")
async def list_backups():
    """List available backups."""
    return load_backups()


@app.post("/api/backups/{backup_name}/restore")
async def restore_backup(backup_name: str):
    """Restore from a backup."""
    backup_path = BACKUP_DIR / backup_name
    if not backup_path.exists():
        raise HTTPException(status_code=404, detail="Backup not found")
    
    # Run restore using install.sh rollback logic
    rc, stdout, stderr = await run_command([
        "bash", "-c",
        f"""
        set -e
        cp -p "{backup_path}/litellm_config.yaml.bak" "{CONFIG_FILE}" 2>/dev/null || true
        cp -p "{backup_path}/environment.bak" "{ENV_FILE}" 2>/dev/null || true
        cp -p "{backup_path}/nclaude.service.bak" "{Path.home() / '.config' / 'systemd' / 'user' / 'nclaude.service'}" 2>/dev/null || true
        cp -p "{backup_path}/settings.json.bak" "{SETTINGS_FILE}" 2>/dev/null || true
        systemctl --user daemon-reload
        systemctl --user restart {SERVICE_NAME}
        """
    ], timeout=30)
    
    if rc != 0:
        raise HTTPException(status_code=500, detail=f"Restore failed: {stderr}")
    
    # Broadcast update
    data = await collect_dashboard_data()
    await manager.broadcast({"type": "dashboard_update", "data": data.model_dump(mode="json")})
    
    return {"success": True, "backup": backup_name}


@app.get("/api/history")
async def get_history(limit: int = 50):
    """Get probe history."""
    return load_probe_history(limit)


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """WebSocket for real-time updates."""
    await manager.connect(websocket)
    try:
        # Send initial data
        data = await collect_dashboard_data()
        await websocket.send_json({"type": "dashboard_update", "data": data.model_dump(mode="json")})
        
        # Keep connection alive
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)


# ─── Static Files & Frontend ──────────────────────────────────────────────────

# Serve static files if frontend build exists
FRONTEND_DIR = Path(__file__).parent / "frontend" / "dist"
if FRONTEND_DIR.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIR / "assets"), name="assets")
    
    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "ws":
            raise HTTPException(status_code=404)
        index_file = FRONTEND_DIR / "index.html"
        if index_file.exists():
            return FileResponse(index_file)
        raise HTTPException(status_code=404)

# ─── CLI Entry Point ──────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description="nclaude Dashboard Server")
    parser.add_argument("--host", default="127.0.0.1", help="Host to bind to")
    parser.add_argument("--port", type=int, default=8080, help="Port to listen on")
    parser.add_argument("--reload", action="store_true", help="Enable auto-reload for development")
    parser.add_argument("--log-level", default="info", choices=["debug", "info", "warning", "error"])
    args = parser.parse_args()
    
    uvicorn.run(
        "dashboard.main:app",
        host=args.host,
        port=args.port,
        reload=args.reload,
        log_level=args.log_level,
    )


if __name__ == "__main__":
    main()