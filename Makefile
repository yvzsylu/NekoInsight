SHELL := /bin/bash
.DEFAULT_GOAL := help

N8N_COMPOSE := docker compose -f automation/n8n/docker-compose.yml --env-file automation/n8n/.env
FUNCTIONS_PID := .tmp/functions.pid
FUNCTIONS_LOG := .tmp/functions.log

.PHONY: help env up down functions check reset seed test test-db test-functions test-console test-mobile eval lint

help: ## List targets
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-16s %s\n", $$1, $$2}'

env: ## Copy values from .env.local into the per-runtime env files
	@scripts/sync-env.sh

up: env ## Start Supabase, Edge Functions (background), n8n and Mailpit
	@supabase start >/dev/null
	@supabase status -o env | grep -E '^(API_URL|STUDIO_URL|MAILPIT_URL)=' | tr -d '"'
	@mkdir -p .tmp
	@if [ -f $(FUNCTIONS_PID) ] && kill -0 $$(cat $(FUNCTIONS_PID)) 2>/dev/null; then \
		echo "functions already running (pid $$(cat $(FUNCTIONS_PID)))"; \
	else \
		nohup supabase functions serve --env-file supabase/functions/.env >$(FUNCTIONS_LOG) 2>&1 & echo $$! >$(FUNCTIONS_PID); \
		echo "functions serving in background, log: $(FUNCTIONS_LOG)"; \
	fi
	@if [ -f automation/n8n/docker-compose.yml ]; then $(N8N_COMPOSE) up -d; fi

down: ## Stop everything started by `make up`
	@if [ -f $(FUNCTIONS_PID) ]; then kill $$(cat $(FUNCTIONS_PID)) 2>/dev/null || true; rm -f $(FUNCTIONS_PID); fi
	@if [ -f automation/n8n/docker-compose.yml ]; then $(N8N_COMPOSE) down; fi
	supabase stop

functions: env ## Serve Edge Functions in the foreground
	supabase functions serve --env-file supabase/functions/.env

check: ## Everything that must pass before a commit (format, lint, types, tests, pgTAP)
	cd supabase/functions && deno fmt --check && deno lint && deno task check
	$(MAKE) test-functions
	supabase test db

reset: ## Recreate the local database (migrations + seed.sql)
	supabase db reset

seed: ## Demo users, memberships and datasets (idempotent)
	npm run datagen --silent
	scripts/with-local-env.sh npm run seed --silent
	scripts/with-local-env.sh npm run seed:verify --silent

test: test-db test-functions test-console test-mobile ## Run every test suite

test-db: ## pgTAP tests
	supabase test db

test-functions: ## Deno tests with the mock LLM provider
	scripts/with-local-env.sh sh -c 'cd supabase/functions && deno task test'

test-console: ## Console unit tests
	npm test --workspace apps/console

test-mobile: ## Flutter tests
	cd apps/mobile && flutter test

eval: env ## NL->SQL evals against Gemini (needs GEMINI_API_KEY)
	npm run eval --workspace evals

lint: ## Lint everything
	cd supabase/functions && deno lint && deno task check
	npm run lint --workspace apps/console
	cd apps/mobile && flutter analyze
