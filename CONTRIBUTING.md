# Contributing

See the [README](README.md) for setup and the development preview.

## Before committing

Run `npm run validate` to check formatting, lint the code, check Astro and TypeScript, build the site and run the tests. These checks also run in CI.

`npm install` installs a pre-commit hook. It formats staged files with Prettier, then lints staged JavaScript, TypeScript and Astro files with ESLint. Formatting changes are added to the commit; unstaged changes in partially staged files stay unstaged. Review the staged diff before committing.

| Command                | Purpose                                              |
| ---------------------- | ---------------------------------------------------- |
| `npm run format`       | Format source, content and configuration.            |
| `npm run format:check` | Check formatting without changing files.             |
| `npm run lint`         | Lint JavaScript, TypeScript and Astro files.         |
| `npm run check`        | Check Astro and TypeScript.                          |
| `npm run build`        | Build the production site in `dist/`.                |
| `npm run preview`      | Preview the production build; rebuild after edits.   |
| `npm test`             | Run the generated-site and theme tests; build first. |

Prettier handles formatting, including CSS and Markdown. ESLint uses the recommended JavaScript, TypeScript and Astro rules to catch code problems; formatting rules belong in Prettier. Generated files and local review screenshots are excluded from both.

Before publishing, also preview mobile, tablet and desktop layouts and check keyboard navigation with Tab and Enter.

## Project structure

```text
.github/workflows/deploy.yml   Check pull requests and deploy main to GitHub Pages
public/                       Root-level static assets and favicon
src/assets/                   Images optimised during the build
src/components/               Shared entry, heading and link components
src/content/work/             Projects and contributions (Markdown)
src/content/writing-and-talks/ External entries, articles and collections (Markdown)
src/content.config.ts         Typed, validated collection schemas
src/config.ts                 Profiles and photographs
src/layouts/                  Shared HTML, metadata, header and footer
src/lib/content.ts            Content ordering, URLs and date formatting
src/pages/                    Main pages, local articles, 404, robots and RSS
src/styles/global.css         Design tokens, layout and responsive styles
src/scripts/                  Theme preference and toggle (plain JavaScript)
tests/                        Generated-site and theme checks using Node's test runner
```

## Add content

Content is local and available at build time. No repositories or remote articles are imported automatically. Filenames become entry IDs; use short lowercase names separated by hyphens. `draft: true` excludes an entry from public listings, local routes, related links, sitemap and RSS, including during local development. Draft source is still visible to anyone who can read the Git repository.

### Add a Work entry

Create `src/content/work/example-project.md`:

```yaml
---
title: Example project
summary: A short description of the work and who it helps.
homeSummary: A shorter introduction for the homepage.
section: software-and-tools
featured: false
draft: true
order: 3
links:
  - label: Repository
    url: https://github.com/cjrace
relatedContent: []
---
```

Review the copy and supply the real evidence URL, then set `draft: false`. Choose a `section`: `services-and-organisations`, `software-and-tools`, `guidance-and-good-practice` or `other-contributions`. Within each section, lower `order` values appear first, with title as the tie-breaker. Describe the project and mention your connection briefly in its summary. Use past tense for historical involvement. The catalogue uses the frontmatter, so no body or detail page is needed. For separate paragraphs, use a YAML block scalar (`summary: |-`) with blank lines between paragraphs. Links can have an optional `group` label to bring related resources together.

The three main sections use level-two headings and project titles use level three. Other contributions is a smaller closing area with short acknowledgements and inline links. The Projects page uses the shared "On this page" navigation for these four sections: a sticky sidebar on desktop and links above the entries on smaller screens.

Use `relatedContent` to list relevant writing and talk IDs from `writing-and-talks`. Published entries appear as related writing and/or talks beneath the project, with their source where available. Repeated links appear only once. Each linked entry also shows a quiet Project or Projects line linking back to the relevant Projects anchors, in the archive, homepage list and local article pages. Both directions come from the same `relatedContent` data; drafts are excluded. Keep slide and recording destinations in Writing and talks and reference their entry IDs from projects.

The homepage shows up to four `featured` projects in catalogue order, independently of their section. Use `homeSummary` for a shorter introduction; it falls back to `summary` when omitted. The Projects page uses the full `summary`.

For a source-code project, add optional software details and mark its existing repository link:

```yaml
software:
  programmingLanguage: [Python]
  codeSampleType: Command-line script
links:
  - label: Repository
    role: repository
    url: https://github.com/example/project
```

These fields generate the compact software detail and `SoftwareSourceCode` metadata. Exactly one link must have `role: repository` when `software` is present; its label can change freely. Omit `programmingLanguage` when it does not apply, such as a YAML theme template. Keep documentation and live-site links in the usual `links` list. A repository alone does not make an entry a software project, and software metadata does not imply sole authorship or ongoing maintenance.

### Add an external article or talk

Create `src/content/writing-and-talks/example-talk.md`:

```yaml
---
title: Example talk
summary: A short account of what the talk covers.
date: 2026-11-06
type: Talk
tags: [Statistics]
featured: false
draft: true
externalUrl: https://github.com/cjrace
sourceLabel: Event name · Recording
---
```

Replace the example URL and confirm the title, date and contribution before publishing. With `externalUrl`, the entry links directly to that source; it has no duplicate local article page. It appears in RSS only when `type: Article`, linking directly to the source and labelled "External". External links open in a new tab, with a square external-link icon and an accessible notice. The same behaviour applies to external links in local Markdown articles, which have a visible text notice. Other projects under `cjrace.github.io` are separate sites and receive external-link treatment even though they share this site's origin. Absolute links to this site's Home, About, Projects and Writing and talks pages remain internal. The shared rule lives in `src/lib/external-links.mjs`.

For a recorded talk, add a genuine thumbnail to `src/assets/talks/` and reference it from the entry with `thumbnail: ../../assets/talks/example-talk.jpg`. Astro generates local responsive WebP images, so visitors do not contact the video host until they follow the link. The thumbnail has an empty alt attribute because the adjacent title and description identify the talk. Leave it out when no recording image is available.

Types are `Article`, `Talk`, `Panel`, `Workshop`, `Collection`, `Research` and `Note`. `sourceLabel`, tags, featured status and `updatedDate` are optional. Add secondary destinations, such as a recording alongside slides, in `links` using the same label-and-URL structure as Work entries. They appear beneath the source label; repeated destinations appear only once.

Add verified credits in the entry's frontmatter:

```yaml
# Credit source: https://example.org/programme
credits:
  - person: cam
    role: presenter
  - person: sarah-wong-brown
    role: presenter
```

Roles are `author`, `presenter`, `panellist` and `participant`. Add each co-presenter separately and record the supporting source in a comment. Where the person has confirmed their role but the public report does not name them, record that distinction too. People are defined once in `src/data/people.ts`; Cam's display name comes from `site.name`, with Cameron Race as an alternate name. Unknown person keys fail content validation. Do not invent profile links or infer credits from the site owner: omitted credits produce no byline or authorship assertion, including on local articles.

The same credits generate structured data on the archive, homepage highlights and local pages. A visible credit line appears only when an entry credits someone besides Cam, so shared work is acknowledged without a byline on every entry. Article authors use `author`; other roles use `contributor` with a precise role name. Non-article contributions use their archive anchor as their metadata URL, with slides, recordings and event reports as citations. Crediting a contribution does not credit its presenter as the author of an organiser's programme or report.

If only a month or year is known, use `datePrecision: month` or `datePrecision: year`, with the first day of that period in `date` as the sorting key. The public date and machine-readable `<time>` value use only the known precision. Prefer exact dates when a programme confirms them. The Writing and talks archive stays newest first.

The homepage's "Writing and talks" section shows two chosen highlights, followed by the newest other published entry. Set `featured: true` on the two entries you want to highlight, whether they live here or elsewhere. Highlights appear newest first. If the latest entry is already a highlight, the third place goes to the next newest distinct entry. With fewer than two highlights, recent entries fill the remaining places, up to three in total. If more than two entries are featured, the two newest are used. Drafts never appear.

### Add a locally written article

Create `src/content/writing-and-talks/example-article.md`, omit `externalUrl` and write Markdown below the frontmatter:

```markdown
---
title: Example article
summary: A short introduction to the article.
date: 2026-11-06
type: Article
draft: true
---

Write the article here.

## A section heading

Use level-two headings beneath the page's title.
```

After review, change to `draft: false`. The page will be available at `/writing-and-talks/example-article/` and appear in the archive, sitemap and RSS. A published local entry must have a body. Use `type: Collection` to bring related materials together on one local page, with dated sections and links to each item. RSS contains published entries with `type: Article`, both local and external (talks, collections and other types are excluded); it contains summaries and links only, never full text.

## Profiles, photographs and design

Structured data is generated at build time from the same configuration, page metadata and published entries as the visible site. `src/lib/structured-data.ts` creates the shared Person and WebSite identities, page descriptions and catalogue lists; the layout embeds them as JSON-LD. The homepage uses its selected entries, Projects uses its displayed groups and Writing and talks uses its published archive. There is no separate catalogue to update. Drafts and the 404 page are excluded.

Profiles and images are configured in `src/config.ts`. The profile list supplies the footer. The homepage uses Cam's supplied `src/assets/cam-headshot.png`; setting `photograph` to `undefined` omits it. The About page portrait uses `src/assets/cam-climbing.jpg` (configured as `outdoors`). The About cover uses `src/assets/filey-brigg-cover.png`, with a visible credit identifying it as an AI-edited version of TimHill's original photograph on Pixabay. Its source link and photographer are configured alongside the image. Astro generates responsive WebP images at build time. Page loads do not contact LinkedIn, Pixabay or ChatGPT.

Colours, system fonts, spacing, rounded corners and content widths live in the CSS custom properties at the top of `src/styles/global.css`. The site uses warm backgrounds, clear text, a restrained orange accent and visible keyboard focus. Labels use sentence case. There are no hosted fonts or stock portraits.

Light and dark themes follow the device setting by default. The header's unboxed sun/moon button names its action accessibly: "Switch to light mode" or "Switch to dark mode". It saves a manual choice in browser storage, applies it before the next page paints, and follows subsequent device changes until a manual choice is made. This is a local display preference, with no cookies or tracking. Clear the site's `theme` local-storage entry to return to the device setting. CSS still follows the device when JavaScript is disabled; the toggle stays hidden in that case. If storage is blocked, the toggle works for the current page.

The [GitHub Actions workflow](.github/workflows/deploy.yml) checks pull requests and deploys changes on main to GitHub Pages.

## Analytics

The layout loads hosted [GoatCounter](https://www.goatcounter.com/) when `PUBLIC_GOATCOUNTER_ENDPOINT` is set at build time (for example `https://<site-code>.goatcounter.com/count`). It sends one page view per page load, and this site's code passes it the pathname alone. GoatCounter's own script also sends the page's query string and the referring address with page views and events. The 404 page is not counted. Without the setting, local builds and previews send nothing.

Every click or middle-click on a link is recorded as an event, to show which links get followed. A link to another site is `outbound:<hostname><path>`, such as `outbound:github.com/cjrace/frederick`, with any leading `www.` or final slash removed, so each link is counted apart. A link to another page on this site is `internal:<path>`, such as `internal:/about/`, in lower case. A link to a project adds its name, such as `internal:/projects/#frederick`, as every project is on the one page. `src/scripts/goatcounter-events.js` adds one listener for the whole page. Apart from that, the link's query string and fragment are never read, so links that differ only in those, such as two YouTube videos, share a name. Links to a spot on the same page (`#top`), `mailto:` and other non-web links, and anything without a usable hostname or path are ignored. An internal click is also followed by a page view for the page it opens, so the two overlap; the event adds which link was used, not just where the visitor arrived. Events are sent with GoatCounter's `no_session` option, so every click counts; page views are not, so reloading a page is still one visit. A click before GoatCounter's script has loaded waits in a short queue and is sent once the page view has been; a blocked script is ignored. The event code is in the page only when the endpoint is set, and `tests/analytics.test.mjs` checks both that and the click behaviour. It does not use `isExternalLink` from `src/lib/external-links.mjs`, which runs at build time and treats other GitHub Pages projects on this host as external; the event listener treats every link to this site's own origin as internal.

The deploy workflow takes the value from the `GOATCOUNTER_ENDPOINT` repository variable. The endpoint is public, so it is a variable rather than a secret. Keep individual pageview collection off in GoatCounter. Once a month, download the full aggregate JSON ZIP from the site's settings and keep it in a private folder outside this public repository, named by site and export date.

## Dependency maintenance

Use the Node.js release recorded in `.node-version` and npm. Commit `package-lock.json` when dependencies change. Use `npm install` for local setup and dependency changes. CI uses `npm ci` to install the exact locked versions.

Astro 7.4.7 is the current stable release. TypeScript 6 is used because this version of the Astro checker does not support TypeScript 7.

The npm override in `package.json` keeps `@emnapi/runtime` at stable 1.11.3, matching the core used by Astro's `astro2tsx` checker. Automatic peer resolution otherwise selected an incompatible 2.0 beta and caused the checker to fail. Recheck this override when upgrading Astro's language tools.

The Astro ESLint plugin is pinned to the compatible 1.x release because newer versions require a newer Node.js patch than the current local installation. Recheck it when updating Node.js. ESLint and typescript-eslint use their supported releases.

The scoped minimatch override updates affected versions used by the lint tools to the patched 11.0.10 release (GHSA-g3hv-75wg-m249, GHSA-cf2h-pxjq-68xw and GHSA-3924-r96c-gp9w). Remove it when the tools resolve patched versions themselves. After changing it, check both full linting and staged-file hooks.

The `css-what` override moves `svgo` and `css-select` to the patched 8.1.0 release, which clears the Dependabot alerts for `css-what`. Both still declare version 7, so remove the override once they require 8.1.0 or later themselves.

After changing dependencies, run `npm run validate` to check formatting, lint, check types, build the site and test the output.
