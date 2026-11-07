import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import externalLinks from './src/lib/external-links.mjs';
import { satteri } from '@astrojs/markdown-satteri';

if (existsSync('.env')) loadEnvFile('.env');
const site = new URL(process.env.SITE_URL || 'https://cjrace.github.io');
if (
  site.pathname !== '/' ||
  !['http:', 'https:'].includes(site.protocol) ||
  site.search ||
  site.hash
) {
  throw new Error(
    'SITE_URL must be an HTTP or HTTPS domain root, without a path, query or fragment.',
  );
}

export default defineConfig({
  site: site.origin,
  base: '/',
  output: 'static',
  trailingSlash: 'always',
  markdown: { processor: satteri({ hastPlugins: [externalLinks({ origin: site.origin })] }) },
  integrations: [sitemap({ filter: (page) => !page.endsWith('/404/') })],
});
