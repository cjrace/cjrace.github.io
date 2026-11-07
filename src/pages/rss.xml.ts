import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { contentUrl, publishedContent } from '../lib/content';

export const GET: APIRoute = async ({ site }) =>
  rss({
    title: 'Articles by Cam Race',
    description:
      'Articles on statistics, software and making information useful, including pieces published on other sites.',
    site: site!,
    items: (await publishedContent())
      .filter((entry) => entry.data.type === 'Article')
      .map((entry) => {
        const { externalUrl, sourceLabel, summary, title, date } = entry.data;
        return {
          title,
          description: externalUrl
            ? `${summary} (Published on ${sourceLabel ?? new URL(externalUrl).hostname}.)`
            : summary,
          pubDate: date,
          link: contentUrl(entry),
          categories: [externalUrl ? 'External' : 'Original'],
        };
      }),
    customData: '<language>en-gb</language>',
  });
