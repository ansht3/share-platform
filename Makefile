.PHONY: up down dev build test verify migrate seed tf-plan

up:
	docker compose up -d --build

down:
	docker compose down

dev:
	pnpm dev:api

build:
	pnpm build

verify:
	pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e

migrate:
	pnpm db:migrate

seed:
	pnpm db:seed

tf-plan:
	cd infra/terraform && terraform init && terraform validate && terraform plan
