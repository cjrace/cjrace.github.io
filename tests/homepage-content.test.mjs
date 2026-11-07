import assert from 'node:assert/strict';
import test from 'node:test';
import { selectHomepageContent } from '../src/lib/homepage-content.ts';

function entry(id, { featured = false, draft = false } = {}) {
  return { id, data: { featured, draft } };
}

test('new posts leave room for both chosen highlights', () => {
  const entries = [
    entry('newest-post'),
    entry('another-post'),
    entry('third-post'),
    entry('article', { featured: true }),
    entry('talk', { featured: true }),
  ];
  assert.deepEqual(
    selectHomepageContent(entries).map((entry) => entry.id),
    ['newest-post', 'article', 'talk'],
  );
  assert.equal(entries[0].id, 'newest-post', 'The archive order must stay unchanged');
});

test('a highlighted latest entry is not repeated in the third place', () => {
  const selected = selectHomepageContent([
    entry('latest-highlight', { featured: true }),
    entry('second-highlight', { featured: true }),
    entry('next-newest'),
    entry('older'),
  ]);
  assert.deepEqual(
    selected.map((entry) => entry.id),
    ['latest-highlight', 'second-highlight', 'next-newest'],
  );
});

test('recent entries fill spare places when there are fewer than two highlights', () => {
  for (const featured of [false, true]) {
    assert.deepEqual(
      selectHomepageContent([
        entry('newest'),
        entry('middle'),
        entry('oldest', { featured }),
        entry('extra'),
      ]).map((entry) => entry.id),
      ['newest', 'middle', 'oldest'],
    );
  }
  assert.deepEqual(selectHomepageContent([]), []);
  const only = entry('only', { featured: true });
  assert.deepEqual(selectHomepageContent([only]), [only]);
});

test('drafts are excluded and only two featured entries take highlight places', () => {
  assert.deepEqual(
    selectHomepageContent([
      entry('draft-highlight', { featured: true, draft: true }),
      entry('draft-post', { draft: true }),
      entry('latest-post'),
      entry('first-highlight', { featured: true }),
      entry('second-highlight', { featured: true }),
      entry('older-highlight', { featured: true }),
    ]).map((entry) => entry.id),
    ['latest-post', 'first-highlight', 'second-highlight'],
  );
});
