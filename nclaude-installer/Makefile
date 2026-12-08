SHELL := /usr/bin/env bash
.DEFAULT_GOAL := help

.PHONY: all lint test feature install uninstall status logs clean ruff bandit shellcheck help update update-list

all: lint test feature

help: ## Show this help message
	@echo "Available targets:"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

lint: ## Run bash/python syntax checks
	bash -n install.sh
	bash -n uninstall.sh
	python3 -m py_compile scripts/nim_registry.py tests/test_registry.py
	python3 -m json.tool config/models.json >/dev/null

ruff: ## Run ruff linter on Python code
	python3 -m ruff check scripts/nim_registry.py tests/test_registry.py ../nclaude.py

bandit: ## Run bandit security linter
	python3 -m bandit -r scripts/ tests/ ../nclaude.py -f txt --skip B101

shellcheck: ## Run shellcheck on shell scripts
	shellcheck install.sh uninstall.sh

test: ## Run unit tests
	python3 -m unittest discover -s tests -v

feature: lint ruff bandit shellcheck test ## Run full feature pipeline (lint + test + benchmark)
	@echo "=== Running benchmark (model latency ranking) ==="
	PYTHONPATH=/home/cvsz/nclaude/nclaude-installer python3 scripts/nim_registry.py benchmark --registry config/models.json --output /tmp/benchmark-results.json --max-tokens 64 --interval 1 || true

install: ## Install nclaude service
	bash ./install.sh

uninstall: ## Uninstall nclaude service
	bash ./uninstall.sh

status: ## Show systemd service status
	systemctl --user status nclaude.service --no-pager -l

logs: ## Follow systemd service logs
	journalctl --user -u nclaude.service -f

clean: ## Clean Python cache files
	find . -type d -name __pycache__ -prune -exec rm -rf {} +
	find . -type f -name '*.pyc' -delete

update: ## Update models list from NVIDIA API and regenerate config/models.json
	python3 scripts/update_models.py --fetch-api --base-url https://integrate.api.nvidia.com/v1

update-list: ## List current models in the registry
	python3 scripts/update_models.py --list

update-add: ## Add a model to the registry (usage: make update-add MODEL="nvidia/owner/model")
	python3 scripts/update_models.py --add "$(MODEL)"

update-remove: ## Remove a model from the registry (usage: make update-remove MODEL="nvidia/owner/model")
	python3 scripts/update_models.py --remove "$(MODEL)"
