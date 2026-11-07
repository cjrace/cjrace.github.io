import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const script = await readFile('src/scripts/page-navigation.js', 'utf8');

function page({ reducedMotion = false, headerPosition = 'sticky' } = {}) {
  const events = new Map();
  const attributes = [new Map(), new Map()];
  const positions = [100, 900];
  const header = { getBoundingClientRect: () => ({ height: 100 }) };
  const button = {
    hidden: true,
    addEventListener: (key, callback) => events.set(`button:${key}`, callback),
  };
  const wordmark = {
    focus: () => {
      document.activeElement = wordmark;
    },
  };
  const links = ['first', 'second'].map((id, index) => ({
    hash: `#${id}`,
    setAttribute: (key, value) => attributes[index].set(key, value),
    removeAttribute: (key) => attributes[index].delete(key),
  }));
  const offsets = [];
  const document = {
    activeElement: null,
    documentElement: { style: { setProperty: (name, value) => offsets.push([name, value]) } },
    querySelector: (selector) =>
      ({ '.site-header': header, '.back-to-top': button, '.wordmark': wordmark })[selector],
    querySelectorAll: () => links,
    getElementById: (id) => ({
      getBoundingClientRect: () => ({ top: positions[id === 'first' ? 0 : 1] }),
    }),
  };
  const window = {
    scrollY: 0,
    innerHeight: 800,
    addEventListener: (key, callback) => events.set(`window:${key}`, callback),
    requestAnimationFrame: (callback) => callback(),
    matchMedia: () => ({ matches: reducedMotion }),
    getComputedStyle: () => ({ position: headerPosition }),
    scrollTo: (options) => {
      window.lastScroll = options;
    },
  };
  runInNewContext(script, {
    document,
    window,
    ResizeObserver: class {
      observe() {}
    },
  });
  return { events, attributes, positions, button, wordmark, document, window, offsets };
}

test('a static header adds no scroll offset, a sticky one does', () => {
  assert.deepEqual(page().offsets.at(-1), ['--header-height', '100px']);
  assert.deepEqual(page({ headerPosition: 'static' }).offsets.at(-1), ['--header-height', '0px']);
});

test('back-to-top appears after a short scroll and keeps a focused button available', () => {
  const state = page();
  assert.equal(state.button.hidden, true);
  state.window.scrollY = 100;
  state.events.get('window:scroll')();
  assert.equal(state.button.hidden, true, 'not shown before a short scroll');
  state.window.scrollY = 400;
  state.events.get('window:scroll')();
  assert.equal(state.button.hidden, false);
  state.document.activeElement = state.button;
  state.window.scrollY = 0;
  state.events.get('window:scroll')();
  assert.equal(state.button.hidden, false);
  state.document.activeElement = null;
  state.events.get('button:blur')();
  assert.equal(state.button.hidden, true);
});

test('returning to the top moves keyboard focus to the header and respects reduced motion', () => {
  for (const reducedMotion of [false, true]) {
    const state = page({ reducedMotion });
    state.events.get('button:click')();
    assert.equal(state.document.activeElement, state.wordmark);
    assert.equal(state.window.lastScroll.top, 0);
    assert.equal(state.window.lastScroll.behavior, reducedMotion ? 'instant' : 'smooth');
  }
});

test('contents identifies the current section and clears it above the first section', () => {
  const state = page();
  assert.equal(state.attributes[0].get('aria-current'), 'location');
  state.positions[0] = -700;
  state.positions[1] = 120;
  state.events.get('window:scroll')();
  assert.equal(state.attributes[0].has('aria-current'), false);
  assert.equal(state.attributes[1].get('aria-current'), 'location');
  state.positions[0] = 500;
  state.positions[1] = 900;
  state.events.get('window:scroll')();
  assert.equal(state.attributes[1].has('aria-current'), false);
});
