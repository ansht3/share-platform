import { execSync } from 'node:child_process';
import { buildApp } from '../../apps/api/dist/app.js';

async function main() {
  const { app } = await buildApp({ nodeEnv: 'test', storageMode: 'memory' });
  await app.listen({ host: '127.0.0.1', port: 0 });
  const addr = app.server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // Seed realistic neighborhood listings
    await fetch(`${baseUrl}/v1/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+14155558888' }),
    });
    const authRes = await fetch(`${baseUrl}/v1/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: '+14155558888',
        code: '123456',
        displayName: 'Load Seed Giver',
        deviceFingerprint: 'load-seed-fp',
      }),
    });
    const { accessToken } = await authRes.json();

    for (let i = 0; i < 60; i++) {
      await fetch(`${baseUrl}/v1/listings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          title: `Neighborhood Free Item #${i}`,
          description: 'Free neighborhood item for load testing',
          category: i % 2 === 0 ? 'furniture' : 'kitchen',
          condition: 'good',
          photoUrls: [`https://cdn.passiton.local/load-${i}.webp`],
          exactLocation: {
            lat: 40.6712 + (i % 10) * 0.001,
            lng: -73.9818 + (i % 10) * 0.001,
          },
        }),
      });
    }

    // Use real k6 binary if installed, otherwise run equivalent Node HTTP smoke benchmark
    let hasK6 = false;
    try {
      execSync('which k6', { stdio: 'ignore' });
      hasK6 = true;
    } catch {
      hasK6 = false;
    }

    if (hasK6) {
      execSync(`API_BASE_URL=${baseUrl} k6 run tests/load/feed-smoke.js`, { stdio: 'inherit' });
    } else {
      const totalRequests = 400;
      const concurrency = 20;
      const latencies = [];
      let failures = 0;

      const worker = async (count) => {
        for (let i = 0; i < count; i++) {
          const t0 = performance.now();
          const res = await fetch(
            `${baseUrl}/v1/listings/feed?lat=40.6712&lng=-73.9818&radiusMeters=5000&limit=20`,
          );
          const dt = performance.now() - t0;
          latencies.push(dt);
          if (!res.ok) failures++;
        }
      };

      await Promise.all(
        Array.from({ length: concurrency }, () => worker(totalRequests / concurrency)),
      );

      latencies.sort((a, b) => a - b);
      const p50 = latencies[Math.floor(latencies.length * 0.5)];
      const p95 = latencies[Math.floor(latencies.length * 0.95)];
      const p99 = latencies[Math.floor(latencies.length * 0.99)];

      console.log(
        `Feed smoke test (${totalRequests} reqs, ${concurrency} VUs): p50=${p50.toFixed(2)}ms p95=${p95.toFixed(2)}ms p99=${p99.toFixed(2)}ms failures=${failures}`,
      );

      if (failures > 0 || p95 >= 50) {
        console.error(`FAIL: expected 0 failures and p95 < 50ms (got p95=${p95.toFixed(2)}ms)`);
        process.exit(1);
      }
      console.log('PASS: Feed smoke test p95 < 50ms threshold met!');
    }
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
