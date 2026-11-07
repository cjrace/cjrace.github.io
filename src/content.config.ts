import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { isPersonKey } from './data/people';

const webUrl = z.url().refine((value) => /^https?:\/\//.test(value), 'Use an HTTP or HTTPS URL.');
const link = z.object({ label: z.string().min(1), url: webUrl });
const shared = {
  title: z.string().min(1),
  summary: z.string().min(1),
  tags: z.array(z.string()).default([]),
  featured: z.boolean().default(false),
  draft: z.boolean().default(false),
};

const work = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/work' }),
  schema: z
    .object({
      ...shared,
      homeSummary: z.string().min(1).optional(),
      section: z.enum([
        'services-and-organisations',
        'software-and-tools',
        'guidance-and-good-practice',
        'other-contributions',
      ]),
      order: z.number().default(100),
      links: z
        .array(
          link.extend({
            group: z.string().min(1).optional(),
            role: z.literal('repository').optional(),
          }),
        )
        .min(1),
      software: z
        .object({
          programmingLanguage: z.array(z.string().min(1)).default([]),
          codeSampleType: z.string().min(1),
        })
        .optional(),
      relatedContent: z.array(reference('writing-and-talks')).default([]),
    })
    .refine(
      (data) =>
        !data.software || data.links.filter((item) => item.role === 'repository').length === 1,
      {
        message: 'A software entry needs exactly one link with role: repository.',
        path: ['links'],
      },
    ),
});

const writingAndTalks = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/writing-and-talks' }),
  schema: ({ image }) =>
    z.object({
      ...shared,
      date: z.coerce.date(),
      datePrecision: z.enum(['day', 'month', 'year']).default('day'),
      updatedDate: z.coerce.date().optional(),
      type: z.enum(['Article', 'Talk', 'Panel', 'Workshop', 'Collection', 'Research', 'Note']),
      externalUrl: webUrl.optional(),
      sourceLabel: z.string().optional(),
      links: z.array(link).default([]),
      thumbnail: image().optional(),
      credits: z
        .array(
          z.object({
            person: z
              .string()
              .refine(
                isPersonKey,
                'Unknown person key; add the person to src/data/people.ts first.',
              )
              .transform((key) => {
                if (!isPersonKey(key)) throw new Error(`Unknown person: ${key}`);
                return key;
              }),
            role: z.enum(['author', 'presenter', 'panellist', 'participant']),
          }),
        )
        .default([]),
    }),
});

export const collections = { work, 'writing-and-talks': writingAndTalks };
