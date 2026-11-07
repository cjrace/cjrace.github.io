import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const root = path.resolve('.');

test('content edits update visible details and JSON-LD, and invalid references fail the build', async () => {
  await mkdir(path.join(root, '.local'), { recursive: true });
  const fixture = await mkdtemp(path.join(root, '.local', 'content-metadata-'));
  const edit = async (file, transform) => {
    const target = path.join(fixture, file);
    await writeFile(target, transform((await readFile(target, 'utf8')).replace(/\r\n/g, '\n')));
  };
  const run = (command = 'build') =>
    spawnSync(process.execPath, [path.join(root, 'node_modules/astro/bin/astro.mjs'), command], {
      cwd: fixture,
      encoding: 'utf8',
      timeout: 60000,
      env: { ...process.env, SITE_URL: 'https://metadata.example.org' },
    });
  const output = (result) => `${result.stdout}\n${result.stderr}`;
  try {
    for (const name of ['src', 'public', 'astro.config.mjs', 'package.json']) {
      await cp(path.join(root, name), path.join(fixture, name), { recursive: true });
    }
    const project = 'src/content/work/shinygovstyle.md';
    await edit(project, (source) =>
      source
        .replace('title: shinyGovstyle', 'title: A revised software title')
        .replace(/^summary: .+$/m, 'summary: A revised description from the content.')
        .replace('programmingLanguage: [R]', 'programmingLanguage: [Julia]')
        .replace('label: View code on GitHub', 'label: Browse the code')
        .replace(
          'https://github.com/dfe-analytical-services/shinyGovstyle',
          'https://github.com/example/revised-code',
        ),
    );
    await edit('src/config.ts', (source) =>
      source.replace("name: 'Cam Race'", "name: 'Cam Example'"),
    );
    await edit('src/data/people.ts', (source) =>
      source.replace("name: 'Sarah Wong-Brown'", "name: 'Sarah Example'"),
    );
    await edit('src/content/writing-and-talks/posit-conf-2025.md', (source) =>
      source.replace(
        'person: sarah-wong-brown\n    role: presenter',
        'person: sarah-wong-brown\n    role: author',
      ),
    );
    await writeFile(
      path.join(fixture, 'src/content/writing-and-talks/local-credit-check.md'),
      `---
title: Local credit check
summary: A local article without assumed authorship.
date: 2026-11-01
type: Article
---
Some local content.
`,
    );
    await writeFile(
      path.join(fixture, 'src/content/writing-and-talks/draft-credit-check.md'),
      `---
title: Private draft credit check
summary: This draft must not appear in public metadata.
date: 2026-11-01
type: Talk
draft: true
externalUrl: https://example.org/private-draft
credits:
  - person: sarah-wong-brown
    role: presenter
---
`,
    );
    await edit(project, (source) =>
      source.replace(
        /^relatedContent:.*$/m,
        'relatedContent: [local-credit-check, draft-credit-check]',
      ),
    );
    await writeFile(
      path.join(fixture, 'src/content/work/draft-project-check.md'),
      '---\ntitle: Private draft project check\nsummary: Hidden project.\nsection: software-and-tools\ndraft: true\nlinks:\n  - label: Hidden link\n    url: https://example.org/hidden-project\nrelatedContent: [local-credit-check]\n---\n',
    );
    const build = run();
    assert.equal(build.status, 0, output(build));
    const htmlAt = (route) => readFile(path.join(fixture, 'dist', route, 'index.html'), 'utf8');
    const graph = (html) =>
      JSON.parse(
        html.match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)[1],
      )['@graph'];
    const projects = await htmlAt('projects');
    assert.match(projects, /Julia · Package/);
    assert.match(projects, /<p>A revised description from the content\.<\/p>/);
    assert.match(projects, /Browse the code/);
    const software = graph(projects)
      .find((node) => node['@type'] === 'ItemList')
      .itemListElement.find(({ item }) => item.name === 'A revised software title').item.mainEntity;
    assert.deepEqual(software.programmingLanguage, ['Julia']);
    assert.equal(software.description, 'A revised description from the content.');
    assert.equal(software.codeRepository, 'https://github.com/example/revised-code');
    assert.ok(software['@id'].startsWith('https://metadata.example.org/'));
    const archive = await htmlAt('writing-and-talks');
    assert.match(archive, /Author: Sarah Example/);
    assert.match(archive, /Presenter: Cam Example/);
    const entries = graph(archive).find((node) => node['@type'] === 'ItemList').itemListElement;
    const posit = entries.find(({ item }) => item.url.endsWith('#posit-conf-2025')).item.mainEntity;
    assert.equal(posit.author[0].name, 'Sarah Example');
    assert.equal(posit.contributor[0].contributor.name, 'Cam Example');
    assert.equal(posit.author[0]['@id'], 'https://metadata.example.org/#person-sarah-wong-brown');
    for (const route of ['', 'projects', 'writing-and-talks'])
      assert.doesNotMatch(await htmlAt(route), /Private draft credit check|private-draft/);
    const local = await htmlAt('writing-and-talks/local-credit-check');
    for (const html of [local, archive, await htmlAt('')]) {
      assert.match(
        html,
        /Project:.*?<a href="\/projects\/#shinygovstyle">A revised software title<\/a>/s,
      );
      assert.doesNotMatch(html, /Private draft project check|draft-project-check/);
    }
    assert.doesNotMatch(local, /entry-credit/);
    assert.equal(graph(local).find((node) => node['@type'] === 'Article').author, undefined);
    await edit('src/content/writing-and-talks/local-credit-check.md', (source) =>
      source.replace('type: Article', 'type: Article\ncredits:\n  - person: cam\n    role: author'),
    );
    const credited = run();
    assert.equal(credited.status, 0, output(credited));
    const creditedLocal = await htmlAt('writing-and-talks/local-credit-check');
    assert.doesNotMatch(creditedLocal, /entry-credit/, 'A sole credit needs no byline');
    assert.equal(
      graph(creditedLocal).find((node) => node['@type'] === 'Article').author[0].name,
      'Cam Example',
    );

    const original = await readFile(path.join(fixture, project), 'utf8');
    await writeFile(path.join(fixture, project), original.replace('    role: repository\n', ''));
    const missingRepository = run('sync');
    assert.notEqual(missingRepository.status, 0);
    assert.match(output(missingRepository), /shinygovstyle/);
    assert.match(output(missingRepository), /exactly one link with role: repository/);
    await writeFile(
      path.join(fixture, project),
      original.replace(
        'links:\n',
        'links:\n  - label: A second repository\n    role: repository\n    url: https://example.org/second\n',
      ),
    );
    const duplicateRepository = run('sync');
    assert.notEqual(duplicateRepository.status, 0);
    assert.match(output(duplicateRepository), /exactly one link with role: repository/);
    await writeFile(path.join(fixture, project), original);
    await edit('src/content/writing-and-talks/posit-conf-2025.md', (source) =>
      source.replace('person: sarah-wong-brown', 'person: unknown-speaker'),
    );
    const unknownPerson = run('sync');
    assert.notEqual(unknownPerson.status, 0);
    assert.match(output(unknownPerson), /posit-conf-2025/);
    assert.match(output(unknownPerson), /Unknown person key/);
  } finally {
    assert.ok(fixture.startsWith(path.join(root, '.local', 'content-metadata-')));
    await rm(fixture, { recursive: true, force: true });
  }
});
