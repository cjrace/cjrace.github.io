// Cam's display name comes from site.name in the site configuration.
export const people = {
  cam: { alternateName: 'Cameron Race' },
  'sarah-wong-brown': { name: 'Sarah Wong-Brown' },
} as const;

export type PersonKey = keyof typeof people;
export const isPersonKey = (key: string): key is PersonKey => Object.hasOwn(people, key);
