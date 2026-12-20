import assert from 'node:assert/strict';
import { mkdir, mkdtemp, cp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const root = path.resolve('.');
const endpoint = 'https://example.goatcounter.com/count';
const eventsScript = await readFile(path.join(root, 'src/scripts/goatcounter-events.js'), 'utf8');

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

    // The event code comes with the page view code, and is never on its own
    assert.ok(home.includes(eventsScript), 'outbound link events are in the page');
    assert.ok(
      home.includes("new Event('goatcounter:ready')"),
      'the page view flushes queued events',
    );
    assert.ok(!plainHome.includes('outbound:') && !plainHome.includes('goatcounter:ready'));
    assert.ok(!notFound.includes('outbound:'), '404 page has no events');
    // Names carry a hostname or a same-site path, so the code never reads the query or
    // full address. It reads the fragment once, for a link to a project.
    assert.ok(!/\.(href|search)\b/.test(eventsScript));
    assert.equal([...eventsScript.matchAll(/\.hash\b/g)].length, 1);
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});

// Runs the real click handler against a stand-in page.
function clickPage({ loaded = true, count } = {}) {
  const listeners = new Map();
  const sent = [];
  const record = count ?? ((vars) => sent.push(vars));
  const context = {
    location: { origin: 'https://example.org' },
    document: { addEventListener: (type, listener) => listeners.set(type, listener) },
    window: { goatcounter: loaded ? { count: record } : undefined },
  };
  runInNewContext(eventsScript, context);
  return {
    sent,
    // A click on, or inside, a link to the given address
    click(href, extra = {}, attr, { type = 'click', button = 0 } = {}) {
      const url = new URL(href);
      // Reading the query or full address would be a mistake, as would the fragment of
      // anything but a project link, so fail if it happens
      const forbidden = Object.fromEntries(
        ['href', 'search', 'hash'].map((key) => [
          key,
          {
            get() {
              if (
                key === 'hash' &&
                url.origin === 'https://example.org' &&
                url.pathname === '/projects/'
              )
                return url.hash;
              throw new Error(`read ${key}`);
            },
          },
        ]),
      );
      const link = Object.defineProperties(
        {
          protocol: url.protocol,
          hostname: url.hostname,
          origin: url.origin,
          pathname: url.pathname,
          getAttribute: () => attr ?? href,
          ...extra,
        },
        forbidden,
      );
      listeners.get(type)({ button, target: { closest: () => link } });
    },
    clickElsewhere: () => listeners.get('click')({ target: { closest: () => null } }),
    scriptLoads() {
      context.window.goatcounter = { count: record };
      listeners.get('goatcounter:ready')();
    },
  };
}

test('a click on a link to another site sends its hostname and path, once', () => {
  const page = clickPage();
  page.click('https://github.com/cjrace/almostyellow?tab=readme#top');
  // Objects made inside the stand-in page have their own prototypes, so compare them as plain data
  assert.deepEqual(JSON.parse(JSON.stringify(page.sent)), [
    {
      path: 'outbound:github.com/cjrace/almostyellow',
      title: 'outbound:github.com/cjrace/almostyellow',
      event: true,
      no_session: true,
    },
  ]);
  page.click('http://www.Example.com:8080/a/b?c=d');
  assert.equal(page.sent.at(-1).path, 'outbound:example.com/a/b');
  page.click('https://example.com/');
  assert.equal(page.sent.at(-1).path, 'outbound:example.com');
  page.click('https://example.com/' + 'a'.repeat(300));
  assert.equal(page.sent.at(-1).path, 'outbound:example.com');
  assert.equal(page.sent.length, 4);
});

test('every click is sent so that it counts, even a repeat in the same visit', () => {
  const page = clickPage();
  page.click('https://github.com/cjrace');
  page.click('https://github.com/cjrace');
  page.click('https://example.org/about/');
  assert.deepEqual(
    page.sent.map(({ no_session: everyTime }) => everyTime),
    [true, true, true],
  );
});

test('a middle-click counts and a right-click does not', () => {
  const page = clickPage();
  page.click('https://github.com/cjrace', {}, undefined, { type: 'auxclick', button: 2 });
  assert.deepEqual(page.sent, []);
  page.click('https://github.com/cjrace', {}, undefined, { type: 'auxclick', button: 1 });
  assert.deepEqual(
    page.sent.map(({ path: name }) => name),
    ['outbound:github.com/cjrace'],
  );
});

test('a click on a link within the site sends its lower-case path alone', () => {
  const page = clickPage();
  page.click('https://example.org/About/?x=secret#frag');
  page.click('https://example.org/');
  page.click('https://example.org/posts/hello-world', {}, '/posts/hello-world#comments');
  assert.deepEqual(
    page.sent.map(({ path: name }) => name),
    ['internal:/about/', 'internal:/', 'internal:/posts/hello-world'],
  );
});

test('a link to a project sends which project, and nothing else from the address', () => {
  const page = clickPage();
  page.click('https://example.org/projects/#shinygovstyle');
  page.click('https://example.org/projects/?x=secret#govuk-brand-yml');
  page.click('https://example.org/projects/');
  page.click('https://example.org/projects/#Not a project');
  assert.deepEqual(
    page.sent.map(({ path: name }) => name),
    [
      'internal:/projects/#shinygovstyle',
      'internal:/projects/#govuk-brand-yml',
      'internal:/projects/',
      'internal:/projects/',
    ],
  );
});

test('links to a spot on the same page send nothing', () => {
  const page = clickPage();
  page.click('https://example.org/#top', {}, '#top');
  page.click('https://example.org/about/#team', {}, '#team');
  assert.deepEqual(page.sent, []);
});

test('an odd path within the site sends nothing', () => {
  const page = clickPage();
  page.click('https://example.org/a b', { pathname: '/a b' });
  page.click('https://example.org/x', { pathname: '/' + 'a'.repeat(300) });
  assert.deepEqual(page.sent, []);
});

test('mailto:, tel:, scripts and anything without a hostname send nothing', () => {
  const page = clickPage();
  page.click('mailto:cam@example.org');
  page.click('tel:+441234567890');
  page.click('javascript:void(0)');
  page.click('https://example.com/', { hostname: '' });
  page.click('https://example.com/', { hostname: 'bad host!' });
  page.click('https://example.com/', { hostname: '[::1]' });
  page.clickElsewhere();
  assert.deepEqual(page.sent, []);
});

test('a click before the script has loaded is sent once it has, in order', () => {
  const page = clickPage({ loaded: false });
  page.click('https://github.com/cjrace');
  page.click('https://www.linkedin.com/in/example');
  assert.deepEqual(page.sent, []);
  page.scriptLoads();
  page.scriptLoads();
  assert.deepEqual(
    page.sent.map(({ path: name }) => name),
    ['outbound:github.com/cjrace', 'outbound:linkedin.com/in/example'],
  );
});

test('a script that never loads queues at most 20 clicks, and flushing without it sends nothing', () => {
  const page = clickPage({ loaded: false });
  for (let i = 0; i < 50; i++) page.click('https://github.com/cjrace');
  page.scriptLoads();
  assert.equal(page.sent.length, 20);
});

test('a script that throws never gets in the way of the click', () => {
  const page = clickPage({
    count() {
      throw new Error('blocked');
    },
  });
  assert.doesNotThrow(() => page.click('https://github.com/cjrace'));
  assert.doesNotThrow(() => page.scriptLoads());
});
