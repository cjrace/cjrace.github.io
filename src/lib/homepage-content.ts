import type { CollectionEntry } from 'astro:content';

// Entries arrive newest first from publishedContent(). Up to two featured entries
// are guaranteed a place; recent entries fill the rest. The result keeps the
// incoming (newest first) order rather than putting featured entries on top.
export function selectHomepageContent(entries: CollectionEntry<'writing-and-talks'>[]) {
  const published = entries.filter((entry) => !entry.data.draft);
  const highlights = published.filter((entry) => entry.data.featured).slice(0, 2);
  const highlightIds = new Set(highlights.map((entry) => entry.id));
  const latest = published.filter((entry) => !highlightIds.has(entry.id));
  const chosenIds = new Set([...highlights, ...latest].slice(0, 3).map((entry) => entry.id));
  return published.filter((entry) => chosenIds.has(entry.id));
}
