import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import externalLinks, { isExternalLink } from '../src/lib/external-links.mjs';
import { createSatteriMarkdownProcessor } from '@astrojs/markdown-satteri';

if (existsSync('.env')) loadEnvFile('.env');
const root = path.resolve('dist');
const origin = new URL(process.env.SITE_URL || 'https://cjrace.github.io').origin;
async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map((entry) =>
        entry.isDirectory()
          ? filesIn(path.join(directory, entry.name))
          : path.join(directory, entry.name),
      ),
    )
  ).flat();
}
const files = await filesIn(root);
const pages = await Promise.all(
  files
    .filter((file) => file.endsWith('.html'))
    .map(async (file) => ({
      file,
      html: await readFile(file, 'utf8'),
      route: `/${path
        .relative(root, file)
        .split(path.sep)
        .join('/')
        .replace(/index\.html$/, '')}`,
    })),
);
const mainPages = ['/', '/writing-and-talks/', '/projects/', '/about/'];
const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

test('main pages have distinct titles, descriptions, canonical URLs and semantic navigation', () => {
  const titles = new Set();
  for (const route of mainPages) {
    const page = pages.find((page) => page.route === route);
    assert.ok(page, `Missing ${route}`);
    const { html } = page;
    assert.match(html, /<html lang="en-GB"/);
    assert.equal([...html.matchAll(/<h1(?:\s|>)/g)].length, 1, `${route} needs one h1`);
    const title = html.match(/<title>(.*?)<\/title>/)?.[1];
    assert.ok(title);
    titles.add(title);
    assert.match(html, /<meta name="description" content="[^"]+"/);
    assert.ok(html.includes(`rel="canonical" href="${origin}${route}"`));
    assert.ok(html.includes(`property="og:url" content="${origin}${route}"`));
    assert.match(
      html,
      new RegExp(`property="og:image" content="${origin}/_astro/[^"]+\\.jpg"`),
      `${route} needs an absolute share image`,
    );
    assert.match(html, /name="twitter:card" content="summary_large_image"/);
    assert.match(html, /property="og:image:alt" content="[^"]+"/);
    assert.match(html, /class="skip-link" href="#main"/);
    assert.match(html, /<main id="main" tabindex="-1"/);
    const navigation = html.match(/<nav id="main-navigation"[\s\S]*?<\/nav>/)[0];
    assert.deepEqual(
      [...navigation.matchAll(/href="([^"]+)"/g)].map((match) => match[1]),
      mainPages,
    );
    for (const href of mainPages) assert.ok(html.includes(`href="${href}"`));
    assert.ok(html.includes('href="https://github.com/cjrace"'));
    assert.ok(html.includes('href="https://www.linkedin.com/in/cam-race-a5048b106/"'));
    assert.equal([...html.matchAll(/aria-current="page"/g)].length, 1);
  }
  assert.equal(titles.size, 4);
});

test('the floating back-to-top control leaves room for focus and short viewports', async () => {
  const css = await readFile('src/styles/global.css', 'utf8');
  assert.match(css, /scroll-padding-bottom:\s*5rem/);
  assert.match(css, /@media \(max-height: 480px\)\s*\{\s*\.back-to-top\s*\{\s*display: none/);
  assert.match(css, /\.back-to-top-label/);
});

test('home links to projects, About and profiles before featured work', () => {
  const home = pages.find((page) => page.route === '/').html;
  const hero = home.match(/<section class="hero"[\s\S]*?<\/section>/)?.[0];
  assert.ok(hero);
  assert.doesNotMatch(hero, /currently/i);
  assert.deepEqual(
    [...hero.matchAll(/href="([^"]+)"/g)].map((match) => match[1]),
    [
      '/projects/',
      '/about/',
      'https://www.linkedin.com/in/cam-race-a5048b106/',
      'https://github.com/cjrace',
    ],
  );
  assert.equal([...home.matchAll(/class="area-card"/g)].length, 4);
  const projectCards = home.slice(home.indexOf('aria-labelledby="selected-work"'));
  const projectLinks = [...projectCards.matchAll(/href="\/projects\/#([^"]+)"/g)].map(
    (match) => match[1],
  );
  assert.deepEqual(projectLinks, [
    'explore-government-statistics',
    'explore-education-statistics',
    'shinygovstyle',
    'almost-yellow',
  ]);
});

test('home shows the chosen highlights and the latest entry, newest first', () => {
  const home = pages.find((page) => page.route === '/').html;
  const section = home.match(
    /<section\b[^>]*aria-labelledby="writing-and-talks"[\s\S]*?<\/section>/,
  )?.[0];
  assert.ok(section, 'Missing Writing and talks section');
  assert.match(section, /<h2\b[^>]*>Writing and talks<\/h2>/);
  const entryLinks = (html) =>
    [...html.matchAll(/<h3\b[^>]*>[\s\S]*?href="([^"]+)"[\s\S]*?<\/h3>/g)].map((match) => match[1]);
  const highlights = [
    'https://analysisfunction.civilservice.gov.uk/blog/sometimes-our-job-is-to-publish-the-dots/',
    'https://www.youtube.com/watch?v=DreRY2IsgQ0',
  ];
  const archive = pages.find((page) => page.route === '/writing-and-talks/').html;
  const archiveLinks = entryLinks(archive);
  const latest = archiveLinks.find((href) => !highlights.includes(href));
  assert.ok(latest, 'The archive needs an entry beyond the two highlights');
  const expected = archiveLinks.filter((href) => [...highlights, latest].includes(href));
  assert.deepEqual(entryLinks(section), expected);

  const dates = [...archive.matchAll(/<time datetime="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(dates, [...dates].sort().reverse(), 'The archive must stay newest first');
});

test('about shows a portrait and avoids time-sensitive role claims', () => {
  const about = pages.find((page) => page.route === '/about/').html;
  const portrait = about.match(/<img[^>]*about-portrait[^>]*>/)?.[0];
  assert.ok(portrait, 'About needs a portrait');
  assert.match(portrait, /alt="[^"]+"/);
  assert.doesNotMatch(about, /currently/i);
});

test('the hero portrait is not lazy-loaded while marked high priority', () => {
  const home = pages.find((page) => page.route === '/').html;
  const portrait = home.match(/<img[^>]*class="[^"]*hero-portrait[^"]*"[^>]*>/)?.[0];
  assert.ok(portrait);
  assert.match(portrait, /fetchpriority="high"/);
  assert.match(portrait, /loading="eager"/);
});

test('internal links, fragments and root-relative assets resolve in the static build', async () => {
  for (const page of pages) {
    for (const [, raw] of page.html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      assert.ok(!raw.startsWith('//'), `Protocol-relative URL in ${page.route}`);
      const url = new URL(raw.replaceAll('&amp;', '&'), `${origin}${page.route}`);
      if (url.origin !== origin) continue;
      // Separate GitHub Pages projects share the production hostname.
      if (
        url.origin === 'https://cjrace.github.io' &&
        [
          '/govuk-brand-yml/',
          '/dc2021-standardising-open-data/',
          '/20200914-rap-champions-presentation/index.html',
          '/introduction-to-rap/',
          '/introduction-to-rap-2/',
        ].includes(url.pathname)
      )
        continue;
      assert.ok(!url.pathname.startsWith('/cjrace.github.io/'), `Incorrect base: ${raw}`);
      assert.ok(!url.pathname.includes('/undefined'), `Placeholder link: ${raw}`);
      const relative = decodeURIComponent(url.pathname).replace(/^\//, '');
      const target = path.join(root, relative || 'index.html');
      let resolved;
      try {
        resolved = (await stat(target)).isDirectory() ? path.join(target, 'index.html') : target;
        await stat(resolved);
      } catch {
        assert.fail(`Broken link ${raw} on ${page.route}`);
      }
      if (url.hash && resolved.endsWith('.html')) {
        const targetHtml = await readFile(resolved, 'utf8');
        const id = decodeURIComponent(url.hash.slice(1));
        assert.ok(targetHtml.includes(`id="${id}"`), `Missing fragment ${raw} on ${page.route}`);
      }
    }
  }
});

test('published projects, writing and talks appear; external entries have no duplicate pages', () => {
  const work = text(pages.find((page) => page.route === '/projects/').html);
  for (const name of [
    'Explore Education Statistics',
    'Explore Government Statistics',
    'Making charts and dashboards clearer and more accessible',
    'shinyGovstyle',
    'Open analytical work at DfE',
    'Almost Yellow',
    'MP lookup',
    'govuk-brand-yml',
    'Making data standards easier to follow',
    'Paradise Green',
  ])
    assert.ok(work.includes(name), `Missing ${name}`);
  const archive = text(pages.find((page) => page.route === '/writing-and-talks/').html);
  for (const title of [
    'Charting the future',
    'Sometimes our job',
    'accessible government design',
    'secret weapon',
    'scalable API access',
    'Open school data policies',
    'Open school data at the 9th ETINED Plenary',
  ])
    assert.ok(archive.includes(title), `Missing ${title}`);
  for (const id of [
    'future-statistics-dissemination',
    'publish-the-dots',
    'posit-conf-2025',
    'shiny-in-production-2025',
    'scalable-api-access',
    'edutalks-open-school-data',
  ]) {
    assert.ok(
      !pages.some((page) => page.route === `/writing-and-talks/${id}/`),
      `External entry duplicated: ${id}`,
    );
  }
});

test('projects have named headings and show each link destination once per entry', () => {
  const work = pages.find((page) => page.route === '/projects/').html;
  const entries = [...work.matchAll(/<article class="work-entry"[\s\S]*?<\/article>/g)];
  assert.ok(entries.length > 0, 'Missing project entries');
  for (const [entry] of entries) {
    const headingId = entry.match(/aria-labelledby="([^"]+)"/)?.[1];
    assert.ok(headingId, 'Each project needs an accessible name');
    assert.ok(entry.includes(`<h3 id="${headingId}"`));
    const links = [...entry.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
    assert.ok(links.length > 0, 'Each project needs a link');
    assert.equal(links.length, new Set(links).size, `Repeated destination in ${headingId}`);
  }
});

test('writing and talks link back to every project that lists them, including homepage entries', async () => {
  const expected = new Map();
  for (const file of await filesIn(path.resolve('src/content/work'))) {
    const source = await readFile(file, 'utf8');
    if (/^draft:\s*true\s*$/m.test(source)) continue;
    const id = path.basename(file, '.md');
    const references = source.match(/^relatedContent:\s*\[([^\]]+)\]/m)?.[1] ?? '';
    for (const ref of references
      .split(',')
      .map((ref) => ref.trim())
      .filter(Boolean)) {
      if (!expected.has(ref)) expected.set(ref, []);
      expected.get(ref).push(id);
    }
  }
  for (const route of ['/', '/writing-and-talks/']) {
    const html = pages.find((page) => page.route === route).html;
    for (const [entry, id] of html.matchAll(
      /<article class="content-entry" id="([^"]+)"[\s\S]*?<\/article>/g,
    )) {
      const projects = expected.get(id) ?? [];
      const line = entry.match(/<p class="entry-source project-references">([\s\S]*?)<\/p>/)?.[1];
      if (projects.length === 0) {
        assert.equal(line, undefined, `${route}: no unrelated project line for ${id}`);
        continue;
      }
      assert.ok(line, `${route}: missing reverse links for ${id}`);
      assert.match(text(line).trim(), projects.length === 1 ? /^Project:/ : /^Projects:/);
      const linked = [...line.matchAll(/href="\/projects\/#([^"]+)"/g)].map((match) => match[1]);
      assert.deepEqual(linked.sort(), projects.sort(), `${route}: reverse links for ${id}`);
      assert.ok(entry.indexOf('project-references') > entry.indexOf('entry-source'));
    }
  }
});

test('other GitHub Pages projects are external in components and local Markdown', async () => {
  const sameOrigin = 'https://cjrace.github.io';
  const paths = [
    '/govuk-brand-yml/',
    '/introduction-to-rap/',
    '/introduction-to-rap-2/',
    '/dc2021-standardising-open-data/',
    '/20200914-rap-champions-presentation/index.html',
  ];
  const processor = await createSatteriMarkdownProcessor({
    hastPlugins: [externalLinks({ origin: sameOrigin })],
  });
  for (const pathname of paths) {
    const href = sameOrigin + pathname;
    assert.equal(isExternalLink(href, sameOrigin), true);
    const { code } = await processor.render(`[Other project](${href})`);
    assert.match(code, /target="_blank"/);
    assert.match(code, /rel="noopener noreferrer"/);
    assert.match(code, /Other project \(opens in a new tab\)/);
    const anchors = pages
      .flatMap(({ html }) => [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>[\s\S]*?<\/a>/g)])
      .filter((match) => match[1] === href);
    assert.ok(anchors.length > 0, `Missing example ${href}`);
    for (const [anchor] of anchors) {
      assert.match(anchor, /target="_blank"/);
      assert.match(anchor, /rel="noopener noreferrer"/);
      assert.match(anchor, /class="link-icon"/);
      assert.match(anchor, /opens in a new tab|aria-describedby="new-tab-notice"/i);
    }
  }
  for (const pathname of [
    '/',
    '/about/',
    '/projects/#shinygovstyle',
    '/writing-and-talks/example/',
  ]) {
    assert.equal(isExternalLink(sameOrigin + pathname, sameOrigin), false);
    const { code } = await processor.render(`[Same site](${sameOrigin}${pathname})`);
    assert.doesNotMatch(code, /target=|opens in a new tab/);
  }
});

test('projects follow the thematic order and include agreed related writing and talks', () => {
  const work = pages.find((page) => page.route === '/projects/').html;
  const entries = [
    ...work.matchAll(/<article class="work-entry" id="([^"]+)"[\s\S]*?<\/article>/g),
  ];
  assert.deepEqual(
    entries.map((match) => match[1]),
    [
      'explore-government-statistics',
      'explore-education-statistics',
      'paradise-green',
      'analysis-function-visualisation',
      'analysts-guide',
      'ees-data-quality',
      'dfe-dashboarding',
      'shinygovstyle',
      'govuk-brand-yml',
      'almost-yellow',
      'pdf-combine-cli',
      'frederick',
      'mp-lookup',
      'dfer',
    ],
  );
  const entry = (id) => entries.find((match) => match[1] === id)[0];
  assert.match(entry('shinygovstyle'), /Related talks/);
  assert.match(entry('explore-education-statistics'), /Related writing and talks/);
  assert.match(entry('analysts-guide'), /Related talks/);
  assert.ok(
    entry('explore-education-statistics').includes(
      'href="https://analysisfunction.civilservice.gov.uk/blog/sometimes-our-job-is-to-publish-the-dots/"',
    ),
  );
  const home = pages.find((page) => page.route === '/').html;
  assert.match(home, /over 5,000 education datasets/);
});

test('project sections have anchor navigation and keep other contributions in the closing area', () => {
  const work = pages.find((page) => page.route === '/projects/').html;
  const sections = [
    ...work.matchAll(
      /<section class="project-section"[^>]*aria-labelledby="([^"]+)"[\s\S]*?<\/section>/g,
    ),
  ];
  assert.deepEqual(
    sections.map((match) => match[1]),
    ['services-and-organisations', 'guidance-and-good-practice', 'software-and-tools'],
  );
  const nav = work.match(/<nav class="contents-nav"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(nav);
  const sectionNames = [
    'Services and organisations',
    'Guidance and good practice',
    'Software and tools',
  ];
  assert.deepEqual(
    sections.map(([section]) => section.match(/<h2[^>]*>(.*?)<\/h2>/)?.[1]),
    sectionNames,
  );
  for (const name of sectionNames) assert.ok(nav.includes(name));
  assert.ok(nav.includes('href="#other-contributions"'));
  assert.equal([...nav.matchAll(/<a\b/g)].length, 4);
  for (const [section, id] of sections) {
    assert.ok(nav.includes(`href="#${id}"`));
    assert.ok(section.includes(`<h2 id="${id}">`));
  }
  assert.ok(sections[0][0].includes('id="paradise-green"'));
  assert.ok(sections[2][0].includes('id="frederick"'));
  assert.ok(sections[2][0].includes('id="pdf-combine-cli"'));
  assert.match(sections[2][0], /href="https:\/\/github\.com\/cjrace\/pdf-combine-cli"/);
  assert.ok(sections[1][0].includes('id="ees-data-quality"'));
  const closing = work.match(/<section class="more-projects prose"[\s\S]*?<\/section>/)?.[0];
  assert.ok(closing);
  for (const id of ['other-contributions', 'dfe-analytical-services', 'elsewhere-title']) {
    assert.ok(closing.includes(`id="${id}"`));
  }
  assert.match(closing, /R Development Guide/);
  const paradise = sections[0][0].match(/<article[^>]*id="paradise-green"[\s\S]*?<\/article>/)?.[0];
  assert.equal([...paradise.matchAll(/<p>/g)].length, 2);
});

test('the RAP talks link directly to slides and repositories', async () => {
  const archive = pages.find((page) => page.route === '/writing-and-talks/').html;
  const entries = [...archive.matchAll(/<article class="content-entry"[\s\S]*?<\/article>/g)].map(
    ([html]) => html,
  );
  const feed = await readFile(path.join(root, 'rss.xml'), 'utf8');
  for (const [id, slides, date] of [
    ['implementing-rap-dfe', '20200914-rap-champions-presentation/index.html', '2020-09-14'],
    ['introduction-to-rap', 'introduction-to-rap-2/', '2021-07-13'],
  ]) {
    const url = `https://cjrace.github.io/${slides}`;
    const matching = entries.filter((html) => html.includes(`href="${url}"`));
    assert.equal(matching.length, 1, `One archive entry for ${id}`);
    assert.ok(matching[0].includes(`datetime="${date}"`));
    assert.ok(matching[0].includes(`href="https://github.com/cjrace/${slides.split('/')[0]}"`));
    assert.ok(!pages.some((page) => page.route === `/writing-and-talks/${id}/`));
    assert.ok(!feed.includes(url), 'Talks stay out of the article feed');
  }
});

test('talks link directly to slides, show the recording once and use the confirmed testing date', async () => {
  const archive = pages.find((page) => page.route === '/writing-and-talks/').html;
  const entries = [...archive.matchAll(/<article class="content-entry"[\s\S]*?<\/article>/g)].map(
    (match) => match[0],
  );
  const dataConnect = entries.find((html) => html.includes('dc2021-standardising-open-data/'));
  assert.ok(dataConnect);
  assert.match(dataConnect, /<time datetime="2021-09-30">/);
  assert.ok(text(dataConnect).includes('DataConnect 2021 · Slides'));
  const recording = 'https://drive.google.com/file/d/1f_QtIj-oNOsYTrXrKPQAe2WpnNfr0WSc/view';
  assert.equal(dataConnect.split(`href="${recording}"`).length - 1, 1);
  assert.ok(dataConnect.indexOf('entry-source') < dataConnect.indexOf(`href="${recording}"`));
  const testing = entries.find((html) => html.includes('pass-fail-qa-cc-20241120/'));
  assert.match(testing, /<time datetime="2024-11-20">\s*20 November 2024\s*<\/time>/);
  const accessible = entries.find((html) => html.includes('public-dashboards-approach_20241128/'));
  assert.match(accessible, /<time datetime="2024-11-28">/);
  const feed = await readFile(path.join(root, 'rss.xml'), 'utf8');
  for (const id of ['accessible-statistics-services', 'standardising-open-data', 'test-that']) {
    assert.ok(!pages.some((page) => page.route === `/writing-and-talks/${id}/`));
  }
  for (const destination of [
    'dc2021-standardising-open-data',
    'pass-fail-qa-cc-20241120',
    'public-dashboards-approach_20241128',
    recording,
  ]) {
    assert.ok(!feed.includes(destination));
  }
});

test('external links include new-tab protection and an accessible notice across all pages', () => {
  for (const { html, route } of pages) {
    for (const [anchor, href, content] of html.matchAll(
      /<a\b[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g,
    )) {
      if (new URL(href).origin === origin && !anchor.includes('target="_blank"')) continue;
      assert.match(anchor, /target="_blank"/, `${route}: ${href}`);
      assert.match(anchor, /rel="[^"]*noopener/, `${route}: ${href}`);
      if (/<h[1-6]\b[^>]*>\s*$/.test(html.slice(0, html.indexOf(anchor)))) {
        // Links inside headings describe the new tab by reference, keeping headings clean.
        assert.match(anchor, /aria-describedby="new-tab-notice"/, `${route}: ${href}`);
        assert.ok(!/opens in a new tab/i.test(content), `Heading text polluted: ${route}`);
      } else {
        assert.match(content, /opens in a new tab/i, `${route}: ${href}`);
      }
    }
    assert.ok(html.includes('id="new-tab-notice"'), `${route} needs the new-tab notice`);
    assert.ok(!/tabindex="(?:0|[1-9][0-9]*)"/.test(html), `Unexpected Tab stop on ${route}`);
    const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
    assert.ok(!footer?.includes('almostyellow'), `Project appears in profile links on ${route}`);
    assert.match(html, /class="back-to-top"[^>]*hidden/);
  }
});

test('drafts are absent from every generated text file and have no routes', async () => {
  for (const directory of ['writing-and-talks', 'work']) {
    for (const file of await filesIn(path.resolve('src/content', directory))) {
      if (!file.endsWith('.md')) continue;
      const source = await readFile(file, 'utf8');
      if (!/^draft:\s*true\s*$/m.test(source)) continue;
      const title = source.match(/^title:\s*(.+)$/m)?.[1].replace(/^['"]|['"]$/g, '');
      const id = path.basename(file, '.md');
      for (const generated of files.filter((file) => /\.(html|xml|txt|json|js)$/.test(file))) {
        const output = await readFile(generated, 'utf8');
        assert.ok(!output.includes(title), `Draft title leaked: ${title}`);
        assert.ok(!output.includes(`/writing-and-talks/${id}/`), `Draft route leaked: ${id}`);
      }
    }
  }
});

test('sitemap, robots and RSS use the configured domain root', async () => {
  const index = await readFile(path.join(root, 'sitemap-index.xml'), 'utf8');
  const sitemap = await readFile(path.join(root, 'sitemap-0.xml'), 'utf8');
  const feed = await readFile(path.join(root, 'rss.xml'), 'utf8');
  const robots = await readFile(path.join(root, 'robots.txt'), 'utf8');
  assert.ok(index.includes(`${origin}/sitemap-0.xml`));
  assert.ok(robots.includes(`Sitemap: ${origin}/sitemap-index.xml`));
  assert.match(feed, /<rss\b[^>]*version="2.0"/);
  assert.match(feed, /<channel>/);
  assert.ok(feed.includes(`${origin}/`));
  // External articles are linked directly; talks and recordings are excluded.
  assert.ok(
    feed.includes(
      'analysisfunction.civilservice.gov.uk/blog/sometimes-our-job-is-to-publish-the-dots/',
    ),
  );
  assert.ok(!feed.includes('opensource.posit.co'));
  assert.ok(!feed.includes('youtube.com'));
  assert.ok(!sitemap.includes('/404'));
  for (const route of mainPages) assert.ok(sitemap.includes(`${origin}${route}</loc>`));
  for (const [, loc] of `${index}${sitemap}`.matchAll(/<loc>(.*?)<\/loc>/g)) {
    assert.equal(new URL(loc).origin, origin);
    assert.ok(!new URL(loc).pathname.startsWith('/cjrace.github.io/'));
  }
});

test('content stays static, with local theme and navigation scripts and no client-side framework', () => {
  // The one remote script, present only when the build sets a GoatCounter endpoint.
  const pageViewScript = 'src="https://gc.zgo.at/count.js"';
  for (const { html, route } of pages) {
    assert.ok(!html.includes('astro-island'), `Unexpected client component on ${route}`);
    const executableScripts = [...html.matchAll(/<script\b[^>]*>/g)].filter(
      ([tag]) => !tag.includes('type="application/ld+json"') && !tag.includes(pageViewScript),
    );
    // A counted page also carries the inline script that counts link clicks.
    const expected = html.includes(pageViewScript) ? 5 : 4;
    assert.equal(
      executableScripts.length,
      expected,
      `Unexpected executable script count on ${route}`,
    );
    for (const [tag] of executableScripts) {
      const src = tag.match(/src="([^"]+)"/)?.[1];
      if (src) assert.ok(src.startsWith('/_astro/'), `Non-local script on ${route}`);
    }
    assert.match(html, /aria-label="Switch to dark mode" hidden/);
  }
});
