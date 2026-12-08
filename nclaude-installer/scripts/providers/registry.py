#!/usr/bin/env python3
"""Provider registry for auto-discovering and managing provider adaptors."""
from __future__ import annotations

from pathlib import Path
from typing import Any
from scripts.providers.base import ProviderAdaptor


class ProviderRegistry:
    """Registry for discovering and managing provider adaptors.

    Automatically discovers ProviderAdaptor subclasses in the providers directory
    and instantiates them for use.
    """

    def __init__(self, providers_dir: Path | None = None):
        self._adaptors: dict[str, ProviderAdaptor] = {}
        self._providers_dir = providers_dir or Path(__file__).parent
        self._discover()

    def _discover(self) -> None:
        """Auto-discover provider adaptors in the providers directory."""
        for file in self._providers_dir.glob("*.py"):
            if file.name.startswith("__") or file.name == "base.py" or file.name == "registry.py":
                continue
            module_name = f"scripts.providers.{file.stem}"
            try:
                module = __import__(module_name, fromlist=["*"])
                for attr_name in dir(module):
                    attr = getattr(module, attr_name)
                    if (
                        isinstance(attr, type)
                        and issubclass(attr, ProviderAdaptor)
                        and attr is not ProviderAdaptor
                    ):
                        instance = attr()
                        self._adaptors[instance.provider_name] = instance
            except Exception:
                pass  # nosec B110 - Skip modules that don't have adaptors

    def get(self, provider_name: str) -> ProviderAdaptor | None:
        """Get a provider adaptor by name."""
        return self._adaptors.get(provider_name)

    def list_providers(self) -> list[str]:
        """List all discovered provider names."""
        return list(self._adaptors.keys())

    def get_all(self) -> dict[str, ProviderAdaptor]:
        """Get all discovered provider adaptors."""
        return self._adaptors.copy()