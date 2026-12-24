import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

describe('@qa-verifier: Docker, Terraform & SQL invariant validation', () => {
  it('validates distroless multi-stage API Dockerfile and docker-compose services', () => {
    const dockerfile = fs.readFileSync(path.join(repoRoot, 'apps/api/Dockerfile'), 'utf8');
    expect(dockerfile).toContain('AS builder');
    expect(dockerfile).toContain('gcr.io/distroless/nodejs22-debian12:nonroot');
    expect(dockerfile).toContain('USER nonroot');

    const compose = fs.readFileSync(path.join(repoRoot, 'docker-compose.yml'), 'utf8');
    expect(compose).toContain('postgis/postgis:16');
    expect(compose).toContain('redis:7');
    expect(compose).toContain('minio/minio');
  });

  it('validates modular Terraform root and all 5 cloud modules', () => {
    const tfFiles = [
      'infra/terraform/main.tf',
      'infra/terraform/variables.tf',
      'infra/terraform/outputs.tf',
      'infra/terraform/modules/postgres-postgis/main.tf',
      'infra/terraform/modules/redis/main.tf',
      'infra/terraform/modules/r2-storage/main.tf',
      'infra/terraform/modules/secrets/main.tf',
      'infra/terraform/modules/cloud-run-api/main.tf',
    ];
    for (const rel of tfFiles) {
      const content = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
      // Balanced braces check
      const opens = (content.match(/\{/g) || []).length;
      const closes = (content.match(/\}/g) || []).length;
      expect(opens).toBe(closes);
      expect(content.length).toBeGreaterThan(50);
    }
  });

  it('enforces zero pricing columns across all SQL migrations', () => {
    const migrationsDir = path.join(repoRoot, 'db/migrations');
    const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql'));
    expect(files.length).toBe(5);
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      expect(sql).not.toMatch(/\b(price|currency|payment_intent|stripe_)\b/i);
    }
  });
});
