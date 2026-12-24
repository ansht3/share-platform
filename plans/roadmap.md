# Pass It On — 5-Phase Execution Roadmap

| Phase | Name | Lead Agents | Branch / PR | Exit Criteria |
| --- | --- | --- | --- | --- |
| 0 | Scaffold | Principal Orchestrator | `main` + `chore/agent-definitions-and-plans` | Monorepo root, `.agents/agents/`, `plans/` locked |
| 1 | Schema & Contracts | `@db-architect` | `feat/db-schema-and-shared-contracts` | SQL migrations, spatial indexes, seeds, `packages/shared` Zod contracts passing tests |
| 2 | Parallel Backend | `@auth-security`, `@listings-feed`, `@claims-chat`, `@media-ai` | 4 parallel feature PRs | All API modules built, typechecked, unit-tested against locked contracts |
| 3 | Parallel Mobile & Infra | `@mobile-ui`, `@devops-deploy` | 2 parallel feature PRs | 4-tab Expo Router app, Docker Compose, distroless Dockerfile, Terraform, GitHub Actions |
| 4 | Verification | `@qa-verifier` | `test/qa-e2e-k6-verification` | Typecheck, lint, E2E lifecycle test, k6 < 50ms p95, Docker/Terraform checks green |
