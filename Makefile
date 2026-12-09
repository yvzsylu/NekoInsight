SHELL := /bin/bash
.DEFAULT_GOAL := help

N8N_COMPOSE := docker compose -f automation/n8n/docker-compose.yml --env-file automation/n8n/.env
FUNCTIONS_PID := .tmp/functions.pid
FUNCTIONS_LOG := .tmp/functions.log

.PHONY: help env env-db n8n-import up down functions check reset seed test test-db test-functions test-evals test-integration test-console test-automation test-mobile mobile mobile-e2e mobile-e2e-cloud console-cloud mobile-cloud cloud-deploy mobile-android eval eval-mock lint console smoke-console smoke-demo

help: ## List targets
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-16s %s\n", $$1, $$2}'

env: ## Copy values from .env.local into the per-runtime env files
	@scripts/sync-env.sh

up: env ## Start Supabase, Edge Functions (background), n8n and Mailpit
	@supabase start >/dev/null
	@scripts/env-db.sh
	@scripts/console-env.sh
	@scripts/mobile-env.sh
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
	cd evals && deno fmt --check src golden && deno lint src && deno task check
	npm run check --workspace tools/tokens
	npm run lint --workspace apps/console && npm run typecheck --workspace apps/console
	$(MAKE) test-functions test-evals test-console
	supabase test db

reset: ## Recreate the local database (migrations + seed.sql)
	supabase db reset
	@scripts/env-db.sh

n8n-import: ## Import the n8n credentials and workflows and publish them
	@automation/n8n/scripts/import.sh

env-db: ## Store the n8n webhook URL and token in the local database's Vault
	@scripts/env-db.sh

seed: ## Demo users, memberships and datasets (idempotent)
	npm run datagen --silent
	scripts/with-local-env.sh npm run seed --silent
	scripts/with-local-env.sh npm run seed:verify --silent

test: test-db test-functions test-evals test-integration test-console test-mobile test-automation ## Run every test suite

test-db: ## pgTAP tests
	supabase test db

test-functions: ## Deno tests with the mock LLM provider
	scripts/with-local-env.sh sh -c 'cd supabase/functions && deno task test'

test-evals: ## Eval comparator unit tests
	cd evals && deno task test

test-integration: ## Permission matrix across all functions (serves them with the mock LLM)
	scripts/test-integration.sh

test-console: ## Console and token generator unit tests
	npm test --workspace tools/tokens
	npm test --workspace apps/console

test-automation: ## n8n workflow code and wiring tests
	node --test automation/n8n/tests/

test-mobile: ## Flutter analyze and tests
	cd apps/mobile && flutter analyze && flutter test

console-cloud: ## Run the console against the shared Supabase Cloud demo (no Docker, no keys)
	npm run console:cloud

mobile-cloud: ## Run the mobile app against the shared Supabase Cloud demo
	cd apps/mobile && flutter run --dart-define-from-file=config/cloud.json

cloud-deploy: ## Owner only: push migrations, functions, function secrets and auth settings to the linked cloud project
	scripts/cloud-deploy.sh

mobile: ## Run the mobile app on the iOS Simulator against the local stack
	scripts/mobile-env.sh
	cd apps/mobile && flutter run --dart-define-from-file=config/local.json

mobile-e2e: ## Drive the mobile app on a booted iOS Simulator against the local stack (screenshots in .tmp/mobile-e2e)
	scripts/with-local-env.sh scripts/mobile-e2e.sh

mobile-e2e-cloud: ## The same mobile integration test against the shared Supabase Cloud project
	scripts/with-cloud-env.sh env MOBILE_CONFIG=config/cloud.json scripts/mobile-e2e.sh "$(CURDIR)/.tmp/mobile-e2e-cloud"

mobile-android: ## Run the mobile app on an Android emulator against the local stack
	scripts/mobile-env.sh
	cd apps/mobile && flutter run --dart-define-from-file=config/local-android.json

console: ## Run the console (Next.js dev server) on http://localhost:3000
	scripts/console-env.sh
	npm run dev --workspace apps/console

smoke-console: ## Sign in as each demo user against a running console and check navigation and guards
	scripts/with-local-env.sh npm run smoke --workspace apps/console

smoke-demo: ## The 5-minute demo end to end (Gemini, n8n, Mailpit); needs a running console
	scripts/with-local-env.sh npm run smoke:demo --workspace apps/console

eval: env ## NL->SQL evals against Gemini (needs GEMINI_API_KEY); writes evals/report.md
	scripts/with-local-env.sh npm run eval

eval-mock: ## NL->SQL eval runner with MockProvider fixtures; writes evals/.tmp/report.md
	scripts/with-local-env.sh npm run eval:mock

lint: ## Lint everything
	cd supabase/functions && deno lint && deno task check
	npm run lint --workspace apps/console
	cd apps/mobile && flutter analyze
