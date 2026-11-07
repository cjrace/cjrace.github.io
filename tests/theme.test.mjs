import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const init = await readFile('src/scripts/theme-init.js', 'utf8');
const toggle = await readFile('src/scripts/theme-toggle.js', 'utf8');

function page({ dark = false, saved, blockedStorage = false } = {}) {
  const root = { dataset: {} };
  const attributes = new Map();
  const listeners = new Map();
  const button = {
    dataset: {},
    hidden: true,
    setAttribute: (key, value) => attributes.set(key, value),
    addEventListener: (key, callback) => listeners.set(`button:${key}`, callback),
  };
  const meta = { setAttribute: (key, value) => attributes.set(`meta:${key}`, value) };
  const media = {
    matches: dark,
    addEventListener: (key, callback) => listeners.set(`media:${key}`, callback),
  };
  const storage = new Map(saved ? [['theme', saved]] : []);
  const context = {
    document: { documentElement: root, getElementById: () => button, querySelector: () => meta },
    window: {
      matchMedia: () => media,
      addEventListener: (key, callback) => listeners.set(`window:${key}`, callback),
    },
    localStorage: {
      getItem(key) {
        if (blockedStorage) throw new Error('Storage unavailable');
        return storage.get(key) ?? null;
      },
      setItem(key, value) {
        if (blockedStorage) throw new Error('Storage unavailable');
        storage.set(key, value);
      },
    },
  };
  runInNewContext(init, context);
  const initialTheme = root.dataset.theme;
  runInNewContext(toggle, context);
  return { root, button, attributes, listeners, media, storage, initialTheme };
}

test('the initial theme follows the device and responds to device changes', () => {
  for (const dark of [false, true]) {
    const state = page({ dark });
    assert.equal(state.initialTheme, undefined);
    assert.equal(state.button.hidden, false);
    assert.equal(state.attributes.get('aria-label'), `Switch to ${dark ? 'light' : 'dark'} mode`);
    state.media.matches = !dark;
    state.listeners.get('media:change')();
    assert.equal(state.attributes.get('aria-label'), `Switch to ${!dark ? 'light' : 'dark'} mode`);
    assert.equal(state.storage.size, 0);
  }
});

test('a saved choice is applied before paint, survives navigation and overrides the device', () => {
  const state = page({ dark: false, saved: 'dark' });
  assert.equal(state.initialTheme, 'dark');
  assert.equal(state.attributes.get('aria-label'), 'Switch to light mode');
  state.listeners.get('button:click')();
  assert.equal(state.root.dataset.theme, 'light');
  assert.equal(state.storage.get('theme'), 'light');
  assert.equal(state.attributes.get('title'), 'Switch to dark mode');
  assert.equal(state.attributes.get('meta:content'), '#faf8f3');
  state.media.matches = true;
  state.listeners.get('media:change')();
  assert.equal(state.attributes.get('aria-label'), 'Switch to dark mode');
  const nextPage = page({ dark: true, saved: state.storage.get('theme') });
  assert.equal(nextPage.initialTheme, 'light');
});

test('the toggle still works when browser storage is blocked', () => {
  const state = page({ dark: false, blockedStorage: true });
  state.listeners.get('button:click')();
  assert.equal(state.root.dataset.theme, 'dark');
  assert.equal(state.attributes.get('aria-label'), 'Switch to light mode');
  assert.equal(state.attributes.get('meta:content'), '#181818');
});

test('theme changes in other tabs stay in sync and clearing the choice restores the device setting', () => {
  const state = page({ dark: false });
  state.listeners.get('window:storage')({ key: 'theme', newValue: 'dark' });
  assert.equal(state.attributes.get('aria-label'), 'Switch to light mode');
  state.listeners.get('window:storage')({ key: 'theme', newValue: null });
  assert.equal(state.root.dataset.theme, undefined);
  assert.equal(state.attributes.get('aria-label'), 'Switch to dark mode');
});
