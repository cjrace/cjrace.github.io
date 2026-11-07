import { getCollection, type CollectionEntry } from 'astro:content';

export async function publishedContent() {
  const entries = await getCollection('writing-and-talks', ({ data }) => !data.draft);
  return entries.sort(
    (a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id),
  );
}

export function contentUrl(entry: CollectionEntry<'writing-and-talks'>) {
  return entry.data.externalUrl ?? `/writing-and-talks/${entry.id}/`;
}

export async function relatedProjects(entry: CollectionEntry<'writing-and-talks'>) {
  if (entry.data.draft) return [];
  return (await getCollection('work', ({ data }) => !data.draft))
    .filter((project) => project.data.relatedContent.some((ref) => ref.id === entry.id))
    .sort(byCatalogueOrder);
}

export function softwareDetails(
  software: NonNullable<CollectionEntry<'work'>['data']['software']>,
) {
  return [...software.programmingLanguage, software.codeSampleType].join(' · ');
}

export function writingLinks(entry: CollectionEntry<'writing-and-talks'>) {
  const seen = new Set([contentUrl(entry)]);
  return entry.data.links.filter(({ url }) => {
    if (seen.has(url)) return false;
    seen.add(url);
    return true;
  });
}

export function workLinks(
  entry: CollectionEntry<'work'>,
  content: CollectionEntry<'writing-and-talks'>[],
) {
  const seen = new Set<string>();
  const related = content
    .filter(
      (item) => !item.data.draft && entry.data.relatedContent.some((ref) => ref.id === item.id),
    )
    .filter((item) => {
      const url = contentUrl(item);
      if (seen.has(url)) return false;
      seen.add(url);
      return true;
    });
  const links = entry.data.links.filter(({ url }) => {
    if (seen.has(url)) return false;
    seen.add(url);
    return true;
  });
  return { related, links };
}

export function formattedDate(date: Date, precision: 'day' | 'month' | 'year' = 'day') {
  return new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    ...(precision !== 'year' ? ({ month: 'long' } as const) : {}),
    ...(precision === 'day' ? ({ day: 'numeric' } as const) : {}),
    timeZone: 'UTC',
  }).format(date);
}

export function machineDate(date: Date, precision: 'day' | 'month' | 'year' = 'day') {
  return date.toISOString().slice(0, precision === 'year' ? 4 : precision === 'month' ? 7 : 10);
}

// Editorial order, then title.
export function byCatalogueOrder(a: CollectionEntry<'work'>, b: CollectionEntry<'work'>) {
  return a.data.order - b.data.order || a.data.title.localeCompare(b.data.title);
}
