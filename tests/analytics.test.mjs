import assert from 'node:assert/strict';
import { mkdir, mkdtemp, cp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const root = path.resolve('.');
const endpoint = 'https://example.goatcounter.com/count';

async function build(fixture, env) {
  const result = spawnSync(
    process.execPath,
    [path.join(root, 'node_modules/astro/bin/astro.mjs'), 'build'],
    {
      cwd: fixture,
      encoding: 'utf8',
      timeout: 120000,
      env: { ...process.env, SITE_URL: 'https://analytics.example.org', ...env },
    },
  );
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  return Promise.all(
    ['index.html', '404.html'].map((file) => readFile(path.join(fixture, 'dist', file), 'utf8')),
  );
}

test('page views are counted only when an endpoint is set, and never on the 404 page', async () => {
  await mkdir(path.join(root, '.local'), { recursive: true });
  const fixture = await mkdtemp(path.join(root, '.local', 'analytics-'));
  try {
    for (const name of ['src', 'public', 'astro.config.mjs', 'package.json']) {
      await cp(path.join(root, name), path.join(fixture, name), { recursive: true });
    }
    const [plainHome, plain404] = await build(fixture, { PUBLIC_GOATCOUNTER_ENDPOINT: '' });
    assert.ok(!plainHome.includes('goatcounter'), 'no endpoint, no script');
    assert.ok(!plain404.includes('goatcounter'));

    const [home, notFound] = await build(fixture, { PUBLIC_GOATCOUNTER_ENDPOINT: endpoint });
    assert.equal([...home.matchAll(/src="https:\/\/gc\.zgo\.at\/count\.js"/g)].length, 1);
    assert.ok(home.includes(`data-goatcounter="${endpoint}"`));
    assert.ok(home.includes('no_onload'));
    // The path sent is the pathname alone, so no query string or fragment.
    assert.ok(home.includes('path: location.pathname'));
    assert.ok(!/location\.(search|href|hash)/.test(home));
    assert.ok(!notFound.includes('goatcounter'), '404 page is not counted');
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});
