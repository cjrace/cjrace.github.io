import assert from 'node:assert/strict';
import { createSatteriMarkdownProcessor } from '@astrojs/markdown-satteri';
import test from 'node:test';
import externalLinks from '../src/lib/external-links.mjs';

test('Markdown external links open in a new tab with a notice while internal links stay in the page', async () => {
  const processor = await createSatteriMarkdownProcessor({
    hastPlugins: [externalLinks({ origin: 'https://example.org' })],
  });
  const { code } = await processor.render(
    '[Outside](https://example.net/path) and [Inside](/work/) and [Same site](https://example.org/about/).',
  );
  assert.match(
    code,
    /href="https:\/\/example.net\/path"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/,
  );
  assert.match(code, /Outside \(opens in a new tab\)/);
  assert.match(code, /<a href="\/work\/">Inside<\/a>/);
  assert.match(code, /<a href="https:\/\/example.org\/about\/">Same site<\/a>/);
});
