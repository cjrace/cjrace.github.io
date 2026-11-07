import { site } from '../config';
import { people, type PersonKey } from '../data/people';

export type CreditRole = 'author' | 'presenter' | 'panellist' | 'participant';
export interface Credit {
  person: PersonKey;
  role: CreditRole;
}

export function personDetails(key: PersonKey) {
  return key === 'cam' ? { name: site.name, ...people.cam } : people[key];
}

export const roleNames: Record<CreditRole, string> = {
  author: 'Author',
  presenter: 'Presenter',
  panellist: 'Panellist',
  participant: 'Participant',
};

// A byline only earns its place on Cam's own site when someone else shares the credit.
export function visibleCreditLines(credits: Credit[]) {
  return credits.some(({ person }) => person !== 'cam') ? creditLines(credits) : [];
}

export function creditLines(credits: Credit[]) {
  return [...new Set(credits.map(({ role }) => role))].map((role) => {
    const names = credits
      .filter((credit) => credit.role === role)
      .map(({ person }) => personDetails(person).name);
    const label = roleNames[role] + (names.length > 1 ? 's' : '');
    return `${label}: ${new Intl.ListFormat('en-GB', { style: 'long', type: 'conjunction' }).format(names)}`;
  });
}
