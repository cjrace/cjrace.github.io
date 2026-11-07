import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { serializeStructuredData } from '../src/lib/json-ld.mjs';

const root = path.resolve('dist');
async function htmlFiles(directory) {
  return (
    await Promise.all(
      (await readdir(directory, { withFileTypes: true })).map((entry) => {
        const file = path.join(directory, entry.name);
        return entry.isDirectory() ? htmlFiles(file) : file.endsWith('.html') ? [file] : [];
      }),
    )
  ).flat();
}
const pages = await Promise.all(
  (await htmlFiles(root)).map(async (file) => ({
    file,
    html: await readFile(file, 'utf8'),
    route:
      '/' +
      path
        .relative(root, file)
        .split(path.sep)
        .join('/')
        .replace(/index\.html$/, ''),
  })),
);
function decode(value) {
  return value.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (entity, decimal, hex, name) => {
    if (decimal || hex) return String.fromCodePoint(parseInt(decimal ?? hex, decimal ? 10 : 16));
    return { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }[name] ?? entity;
  });
}
const text = (html) =>
  decode(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
const normalise = (value) => value.replace(/\s+/g, ' ').trim();
const links = (html, base) =>
  [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(
    ([, href]) => new URL(decode(href), base).href,
  );
const pageAt = (route) => pages.find((page) => page.route === route);
function graphFor(page) {
  const blocks = [
    ...page.html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
  ];
  assert.equal(blocks.length, 1, `One JSON-LD block on ${page.route}`);
  const graph = JSON.parse(blocks[0][1]);
  assert.equal(graph['@context'], 'https://schema.org');
  return graph['@graph'];
}
function entryHtml(html, id) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = html.match(
    new RegExp(`<(?<tag>article|div)\\b[^>]*id="${escaped}"[^>]*>[\\s\\S]*?<\\/\\k<tag>>`),
  );
  assert.ok(match, `Visible entry ${id}`);
  return match[0];
}

test('public pages share an identity graph tied to their existing metadata and personal profiles', async () => {
  for (const page of pages) {
    if (/name="robots" content="noindex"/.test(page.html)) {
      assert.doesNotMatch(page.html, /application\/ld\+json/);
      continue;
    }
    const graph = graphFor(page);
    const canonical = new URL(decode(page.html.match(/rel="canonical" href="([^"]+)"/)[1]));
    const base = new URL('/', canonical).href;
    const person = graph.find((node) => node['@type'] === 'Person');
    const website = graph.find((node) => node['@type'] === 'WebSite');
    const webpage = graph.find((node) => node['@id'] === canonical.href + '#webpage');
    assert.equal(person['@id'], base + '#person');
    assert.equal(person.name, 'Cam Race');
    assert.equal(person.alternateName, 'Cameron Race');
    assert.equal(website['@id'], base + '#website');
    assert.deepEqual(website.publisher, { '@id': person['@id'] });
    assert.equal(webpage.name, decode(page.html.match(/<title>(.*?)<\/title>/)[1]));
    assert.equal(
      webpage.description,
      decode(page.html.match(/name="description" content="([^"]+)"/)[1]),
    );
    assert.equal(webpage.url, canonical.href);
    assert.equal(webpage.inLanguage, 'en-GB');
    assert.deepEqual(webpage.isPartOf, { '@id': website['@id'] });
    const lists = graph.filter((node) => node['@type'] === 'ItemList');
    if (lists.length > 0) {
      const subjects = lists.map((list) => ({ '@id': list['@id'] }));
      assert.deepEqual(webpage.mainEntity, subjects.length === 1 ? subjects[0] : subjects);
      assert.equal(webpage.hasPart, undefined, 'ItemList is not a CreativeWork for hasPart');
    }
    const footer = page.html.match(/<footer\b[\s\S]*?<\/footer>/)[0];
    assert.deepEqual(
      person.sameAs,
      links(footer, canonical).filter((url) => new URL(url).origin !== canonical.origin),
    );
    assert.ok(!person.sameAs.some((url) => url.includes('almostyellow')));
    assert.equal(person.jobTitle, undefined);
    if (person.image) {
      const image = new URL(person.image);
      assert.equal(image.origin, canonical.origin);
      assert.ok((await stat(path.join(root, decodeURIComponent(image.pathname)))).isFile());
    }
    if (page.route === '/about/') {
      assert.equal(webpage['@type'], 'ProfilePage');
      assert.deepEqual(webpage.mainEntity, { '@id': person['@id'] });
      assert.equal(person.description, webpage.description);
      assert.ok(person.image);
    }
  }
});

test('project metadata follows the displayed catalogue order, summaries and resource links', () => {
  const page = pageAt('/projects/');
  const graph = graphFor(page);
  const list = graph.find((node) => node['@type'] === 'ItemList');
  const visibleTitles = [...page.html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)]
    .map(([, title]) => text(title))
    .filter((title) => title !== 'Elsewhere');
  assert.deepEqual(
    list.itemListElement.map(({ item }) => item.name),
    visibleTitles,
  );
  assert.equal(list.numberOfItems, visibleTitles.length);
  list.itemListElement.forEach(({ item, position }, index) => {
    assert.equal(position, index + 1);
    assert.equal(item['@type'], 'WebPageElement');
    const url = new URL(item.url);
    const visible = entryHtml(page.html, url.hash.slice(1));
    assert.ok(text(visible).includes(normalise(item.description)), item.name);
    assert.deepEqual(
      item.citation.map((source) => source.url),
      links(visible, url),
    );
    for (const property of ['creator', 'author', 'publisher', 'owner'])
      assert.equal(item[property], undefined);
  });
});

test('writing metadata follows the visible dates, sources, summaries and destinations', async () => {
  const page = pageAt('/writing-and-talks/');
  const graph = graphFor(page);
  const list = graph.find((node) => node['@type'] === 'ItemList');
  const visibleIds = [...page.html.matchAll(/<article class="content-entry" id="([^"]+)"/g)].map(
    ([, id]) => id,
  );
  assert.equal(list.numberOfItems, visibleIds.length);
  assert.deepEqual(
    list.itemListElement.map(({ item }) => new URL(item.url).hash.slice(1)),
    visibleIds,
  );
  for (const { item } of list.itemListElement) {
    const visible = entryHtml(page.html, new URL(item.url).hash.slice(1));
    assert.ok(text(visible).includes(normalise(item.description)));
    const date = visible.match(/<time datetime="([^"]+)"[^>]*>([\s\S]*?)<\/time>/);
    assert.ok(item.text.includes(text(date[2])));
    assert.deepEqual(
      item.citation.map((source) => source.url),
      links(
        visible.replace(/<p class="entry-source project-references">[\s\S]*?<\/p>/g, ''),
        item.url,
      ),
    );
    const work = item.mainEntity;
    assert.equal(work.name, item.name);
    assert.deepEqual(work.citation, item.citation);
    if (work['@type'] === 'Article') {
      assert.equal(work.url, item.citation[0].url);
      assert.equal(work.datePublished, date[1]);
    } else {
      assert.equal(work['@type'], 'CreativeWork');
      assert.equal(work.url, item.url);
      assert.equal(work.author, undefined, 'Presenters do not become authors of linked reports');
      assert.equal(work.datePublished, undefined);
      assert.equal(work.organizer, undefined);
    }
    if (work.image) assert.ok((await stat(path.join(root, new URL(work.image).pathname))).isFile());
  }
});

test('software facts match the visible details and designated repositories', () => {
  const page = pageAt('/projects/');
  const list = graphFor(page).find((node) => node['@type'] === 'ItemList');
  const software = list.itemListElement.filter(
    ({ item }) => item.mainEntity?.['@type'] === 'SoftwareSourceCode',
  );
  assert.equal(
    software.length,
    [...page.html.matchAll(/class="entry-source software-detail"/g)].length,
  );
  for (const { item } of software) {
    const source = item.mainEntity;
    const visible = entryHtml(page.html, new URL(item.url).hash.slice(1));
    assert.equal(source.name, item.name);
    assert.equal(source.description, item.description);
    assert.ok(links(visible, item.url).includes(source.codeRepository));
    const detail = text(
      visible.match(/<p class="entry-source software-detail">([\s\S]*?)<\/p>/)[1],
    );
    assert.equal(
      detail,
      [...(source.programmingLanguage ?? []), source.codeSampleType].join(' · '),
    );
    assert.ok(source.citation.every((citation) => links(visible, item.url).includes(citation.url)));
    for (const property of ['creator', 'author', 'publisher', 'owner', 'maintainer'])
      assert.equal(source[property], undefined);
  }
  for (const id of ['mp-lookup', 'frederick']) {
    const item = list.itemListElement.find(({ item }) => item.url.endsWith(`#${id}`)).item;
    assert.equal(item.mainEntity, undefined);
  }
});

test('shared credits are shown, and metadata keeps separate authors and precise contributor roles', () => {
  for (const route of ['/', '/writing-and-talks/']) {
    const page = pageAt(route);
    const list = graphFor(page).find(
      (node) => node['@type'] === 'ItemList' && node.name === 'Writing and talks',
    );
    for (const { item } of list.itemListElement) {
      const visible = entryHtml(page.html, new URL(item.url).hash.slice(1));
      const lines = [
        ...visible.matchAll(/<p class="entry-source entry-credit">([\s\S]*?)<\/p>/g),
      ].map(([, line]) => text(line));
      const work = item.mainEntity;
      const groups = new Map();
      for (const author of work.author ?? []) {
        if (!groups.has('Author')) groups.set('Author', []);
        groups.get('Author').push(author);
      }
      for (const role of work.contributor ?? []) {
        assert.equal(role['@type'], 'Role');
        if (!groups.has(role.roleName)) groups.set(role.roleName, []);
        groups.get(role.roleName).push(role.contributor);
      }
      // A byline appears only when someone other than Cam shares the credit.
      const shared = [...groups.values()].flat().some((person) => person.name !== 'Cam Race');
      assert.equal(lines.length, shared ? groups.size : 0);
      for (const [role, people] of groups) {
        const label = role + (people.length > 1 ? 's' : '');
        const names = new Intl.ListFormat('en-GB').format(people.map((person) => person.name));
        assert.equal(lines.includes(`${label}: ${names}`), shared);
        assert.equal(item.text.includes(`${label}: ${names}`), shared);
        for (const person of people) {
          assert.equal(person['@type'], 'Person');
          if (person.name === 'Cam Race') assert.ok(person['@id'].endsWith('/#person'));
        }
      }
    }
  }
  const entries = graphFor(pageAt('/writing-and-talks/')).find(
    (node) => node['@type'] === 'ItemList',
  ).itemListElement;
  const workAt = (id) => entries.find(({ item }) => item.url.endsWith(`#${id}`)).item.mainEntity;
  assert.deepEqual(
    workAt('posit-conf-2025').contributor.map((role) => role.contributor.name),
    ['Cam Race', 'Sarah Wong-Brown'],
  );
  assert.equal(workAt('edutalks-open-school-data').contributor[0].roleName, 'Panellist');
  assert.equal(workAt('open-school-data-workshop-2026').contributor[0].roleName, 'Presenter');
});

test('homepage metadata uses exactly its selected projects and writing highlights', () => {
  const page = pageAt('/');
  const lists = graphFor(page).filter((node) => node['@type'] === 'ItemList');
  assert.equal(lists.length, 2);
  const projectNames = [
    ...page.html.matchAll(/<article class="area-card">[\s\S]*?<h3>([\s\S]*?)<\/h3>/g),
  ].map(([, title]) => text(title));
  const projectList = lists.find((list) => list.name === 'Projects and contributions');
  assert.deepEqual(
    projectList.itemListElement.map(({ item }) => item.name),
    projectNames,
  );
  const writingList = lists.find((list) => list.name === 'Writing and talks');
  const visible = [...page.html.matchAll(/<article class="content-entry" id="([^"]+)"/g)].map(
    ([, id]) => id,
  );
  assert.deepEqual(
    writingList.itemListElement.map(({ item }) => new URL(item.url).hash.slice(1)),
    visible,
  );
  for (const { item } of projectList.itemListElement)
    assert.ok(text(page.html).includes(item.description));
});

test('all local graph references resolve to definitions across the generated pages', () => {
  const ids = new Set();
  const references = [];
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (value['@id']) {
      assert.match(value['@id'], /^https?:\/\//);
      if (value['@type']) ids.add(value['@id']);
      else references.push(value['@id']);
    }
    for (const child of Object.values(value)) visit(child);
  }
  for (const page of pages) {
    if (!/name="robots" content="noindex"/.test(page.html)) visit(graphFor(page));
  }
  for (const id of references) assert.ok(ids.has(id), `Undefined entity ${id}`);
});

test('JSON-LD safely round-trips content containing HTML and script delimiters', () => {
  const value = { description: '</script><script>alert("test")</script><!-- <b>R & Python</b>' };
  const output = serializeStructuredData(value);
  assert.doesNotMatch(output, /</);
  assert.deepEqual(JSON.parse(output), value);
});
