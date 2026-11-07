import type { CollectionEntry } from 'astro:content';
import { getImage } from 'astro:assets';
import { contentUrl, formattedDate, machineDate, workLinks, writingLinks } from './content';
import { people, type PersonKey } from '../data/people';
import { personDetails, roleNames, visibleCreditLines } from './credits';

export type SchemaNode = { '@type': string; '@id'?: string; [key: string]: unknown };
export type PageType = 'WebPage' | 'ProfilePage' | 'CollectionPage';
const reference = (id: string) => ({ '@id': id });
const absolute = (url: string, base: URL) => new URL(url, base).href;

function person(key: PersonKey, base: URL): SchemaNode {
  return {
    '@type': 'Person',
    '@id': absolute(key === 'cam' ? '/#person' : `/#person-${key}`, base),
    ...personDetails(key),
  };
}

function resources(links: { label: string; url: string }[], base: URL) {
  return links.map((link) => ({
    '@type': 'CreativeWork',
    name: link.label,
    url: absolute(link.url, base),
  }));
}

function itemList(id: string, name: string, items: SchemaNode[]): SchemaNode {
  return {
    '@type': 'ItemList',
    '@id': id,
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      item,
    })),
  };
}

export function projectList(
  page: URL,
  name: string,
  entries: CollectionEntry<'work'>[],
  content: CollectionEntry<'writing-and-talks'>[],
  home = false,
) {
  const catalogue = new URL('/projects/', page);
  return itemList(
    absolute('#projects-list', page),
    name,
    entries
      .filter((entry) => !entry.data.draft)
      .map((entry) => {
        const url = absolute(`#${entry.id}`, catalogue);
        const { links, related } = workLinks(entry, content);
        const { software } = entry.data;
        return {
          '@type': 'WebPageElement',
          '@id': url,
          url,
          name: entry.data.title,
          description: home ? (entry.data.homeSummary ?? entry.data.summary) : entry.data.summary,
          isPartOf: reference(absolute('#webpage', catalogue)),
          ...(software && {
            mainEntity: home
              ? reference(absolute(`#${entry.id}-software`, catalogue))
              : {
                  '@type': 'SoftwareSourceCode',
                  '@id': absolute(`#${entry.id}-software`, catalogue),
                  url,
                  name: entry.data.title,
                  description: entry.data.summary,
                  codeRepository: entry.data.links.find((link) => link.role === 'repository')!.url,
                  codeSampleType: software.codeSampleType,
                  ...(software.programmingLanguage.length > 0 && {
                    programmingLanguage: software.programmingLanguage,
                  }),
                  citation: resources(links, page),
                },
          }),
          ...(!home && {
            citation: resources(
              [
                ...links,
                ...related.map((item) => ({ label: item.data.title, url: contentUrl(item) })),
              ],
              page,
            ),
          }),
        };
      }),
  );
}

export async function writingWork(
  entry: CollectionEntry<'writing-and-talks'>,
  base: URL,
): Promise<SchemaNode> {
  const { data } = entry;
  const url = absolute(
    data.type === 'Article' ? contentUrl(entry) : `/writing-and-talks/#${entry.id}`,
    base,
  );
  const authors = data.credits.filter(({ role }) => role === 'author');
  const contributors = data.credits.filter(({ role }) => role !== 'author');
  const image =
    data.thumbnail && (await getImage({ src: data.thumbnail, width: 400, format: 'webp' }));
  return {
    '@type': data.type === 'Article' ? 'Article' : 'CreativeWork',
    '@id': absolute(`/writing-and-talks/#${entry.id}-work`, base),
    url,
    name: data.title,
    description: data.summary,
    genre: data.type,
    ...(authors.length > 0 && { author: authors.map(({ person: key }) => person(key, base)) }),
    ...(contributors.length > 0 && {
      contributor: contributors.map(({ person: key, role }) => ({
        '@type': 'Role',
        roleName: roleNames[role],
        contributor: person(key, base),
      })),
    }),
    citation: resources(
      [{ label: data.sourceLabel ?? data.title, url: contentUrl(entry) }, ...writingLinks(entry)],
      base,
    ),
    ...(data.tags.length > 0 && { keywords: data.tags }),
    ...(image && { image: absolute(image.src, base) }),
    // A talk's date is not necessarily the publication date of its recording.
    ...(data.type === 'Article' && {
      headline: data.title,
      datePublished: machineDate(data.date, data.datePrecision),
      ...(data.updatedDate && { dateModified: machineDate(data.updatedDate) }),
    }),
  };
}

export async function writingList(
  page: URL,
  name: string,
  entries: CollectionEntry<'writing-and-talks'>[],
) {
  const items = await Promise.all(
    entries
      .filter((entry) => !entry.data.draft)
      .map(async (entry): Promise<SchemaNode> => {
        const { data } = entry;
        const url = absolute(`#${entry.id}`, page);
        return {
          '@type': 'WebPageElement',
          '@id': url,
          url,
          name: data.title,
          description: data.summary,
          isPartOf: reference(absolute('#webpage', page)),
          // Keep the displayed date and source in the catalogue entry's text. This
          // records talk dates without asserting when a video or slides were published.
          text: [
            data.type,
            formattedDate(data.date, data.datePrecision),
            data.title,
            data.summary,
            ...visibleCreditLines(data.credits),
            data.sourceLabel,
            ...(data.updatedDate ? [`Updated ${formattedDate(data.updatedDate)}`] : []),
          ]
            .filter(Boolean)
            .join('\n'),
          mainEntity: await writingWork(entry, page),
          citation: resources(
            [
              { label: data.sourceLabel ?? data.title, url: contentUrl(entry) },
              ...writingLinks(entry),
            ],
            page,
          ),
        };
      }),
  );
  return itemList(absolute('#writing-list', page), name, items);
}

interface PageGraphOptions {
  base: URL;
  page: URL;
  type: PageType;
  name: string;
  description: string;
  siteName: string;
  siteDescription: string;
  profileUrls: string[];
  profileImage?: string;
  lists: SchemaNode[];
  content?: SchemaNode;
}

export function pageGraph(options: PageGraphOptions) {
  const {
    base,
    page,
    type,
    name,
    description,
    siteName,
    siteDescription,
    profileUrls,
    profileImage,
    lists,
    content,
  } = options;
  const personId = absolute('/#person', base);
  const websiteId = absolute('/#website', base);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        '@id': personId,
        name: siteName,
        alternateName: people.cam.alternateName,
        url: base.href,
        sameAs: profileUrls,
        mainEntityOfPage: reference(absolute('/about/#webpage', base)),
        ...(type === 'ProfilePage' && { description }),
        ...(profileImage && { image: profileImage }),
      },
      {
        '@type': 'WebSite',
        '@id': websiteId,
        url: base.href,
        name: siteName,
        description: siteDescription,
        inLanguage: 'en-GB',
        publisher: reference(personId),
      },
      {
        '@type': type,
        '@id': absolute('#webpage', page),
        url: page.href,
        name,
        description,
        inLanguage: 'en-GB',
        isPartOf: reference(websiteId),
        ...(type === 'ProfilePage'
          ? { mainEntity: reference(personId) }
          : content
            ? { mainEntity: reference(content['@id']!) }
            : lists.length > 0
              ? {
                  mainEntity:
                    lists.length === 1
                      ? reference(lists[0]['@id']!)
                      : lists.map((list) => reference(list['@id']!)),
                }
              : {}),
        ...(page.pathname === '/' && { about: reference(personId) }),
      },
      ...lists,
      ...(content ? [content] : []),
    ],
  };
}
