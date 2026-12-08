SHELL := /usr/bin/env bash
.DEFAULT_GOAL := help

.PHONY: all lint test feature install uninstall status logs clean ruff bandit shellcheck help update update-list

all: lint test feature

help: ## Show this help message
	@echo "Available targets:"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

all: lint test feature ## Run all checks (lint, test, feature)

lint: ## Run syntax checks (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer lint

test: ## Run unit tests (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer test

feature: ## Run full feature pipeline (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer feature

install: ## Install nclaude service (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer install

uninstall: ## Uninstall nclaude service (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer uninstall

status: ## Show systemd service status (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer status

logs: ## Follow systemd service logs (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer logs

clean: ## Clean Python cache files (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer clean

update: ## Update models list from NVIDIA API (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer update

update-list: ## List current models in the registry (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer update-list

ruff: ## Run ruff linter (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer ruff

bandit: ## Run bandit security linter (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer bandit

shellcheck: ## Run shellcheck on shell scripts (delegates to nclaude-installer)
	$(MAKE) -C nclaude-installer shellcheck
