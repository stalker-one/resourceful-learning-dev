# Wraps the Docker Compose stack. `make help` lists targets.
#
# Dev is the default because .env sets COMPOSE_FILE to the dev pair. The prod targets pass the
# prod file explicitly so a production deploy is always a deliberate command, never an accident
# of which .env happens to be present.

COMPOSE      := docker compose
COMPOSE_PROD := docker compose -f docker-compose.yml -f docker-compose.prod.yml

# Services accepted by shell-<svc> and logs-<svc>.
SERVICES := client server engine postgres redis

.DEFAULT_GOAL := help
.PHONY: help up down restart build ps logs $(addprefix logs-,$(SERVICES)) $(addprefix shell-,$(SERVICES)) \
        test lint migrate config prod-config prod-build prod-up prod-down clean

help: ## Show this help
	@grep -E '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

# --- Development ----------------------------------------------------------------------------

up: ## Build and start the dev stack
	$(COMPOSE) up -d --build

down: ## Stop the dev stack (keeps volumes)
	$(COMPOSE) down

restart: ## Restart the application services without rebuilding
	$(COMPOSE) restart client server engine

build: ## Rebuild images without starting
	$(COMPOSE) build

ps: ## Show service status and health
	$(COMPOSE) ps

logs: ## Tail all logs
	$(COMPOSE) logs -f --tail=100

logs-%: ## Tail one service, e.g. make logs-engine
	$(COMPOSE) logs -f --tail=200 $*

shell-%: ## Shell into a service, e.g. make shell-server
	$(COMPOSE) exec $* sh

config: ## Render the effective dev configuration (validates the files)
	$(COMPOSE) config

# --- Quality ----------------------------------------------------------------------------------

test: ## Run every test suite inside the containers
	$(COMPOSE) exec server npm test
	$(COMPOSE) exec engine pytest -q

lint: ## Run every linter inside the containers
	$(COMPOSE) exec client npm run lint
	$(COMPOSE) exec server npm run lint
	$(COMPOSE) exec engine sh -c "ruff check . && ruff format --check ."

migrate: ## Apply engine migrations (alembic upgrade head; also runs automatically at container start)
	$(COMPOSE) exec engine alembic upgrade head

# --- Production -------------------------------------------------------------------------------

prod-config: ## Validate the prod file set and show what it would run
	$(COMPOSE_PROD) config

prod-build: ## Build the prod images on this host
	$(COMPOSE_PROD) build

prod-up: ## Build and start the prod stack (publishes only the client on 127.0.0.1:CLIENT_PORT)
	$(COMPOSE_PROD) up -d --build

prod-down: ## Stop the prod stack (keeps volumes)
	$(COMPOSE_PROD) down

# --- Danger -----------------------------------------------------------------------------------

clean: ## Stop the dev stack AND DELETE ALL VOLUMES (destroys local data)
	@echo "This deletes rl_pg_data, rl_redis_data, rl_uploads and rl_engine_media."
	@read -p "Type 'delete' to continue: " confirm && [ "$$confirm" = "delete" ] && $(COMPOSE) down -v
