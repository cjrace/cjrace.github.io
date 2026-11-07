import { URL } from 'node:url';

// Other GitHub Pages projects share this site's host, but are separate sites.
export function isExternalLink(href, origin) {
  if (!/^https?:\/\//.test(href)) return false;
  const url = new URL(href);
  if (url.origin !== origin) return true;
  return (
    url.hostname === 'cjrace.github.io' &&
    !/^\/(?:$|index\.html$|404(?:\.html|\/)?$|about\/?$|projects\/?$|writing-and-talks(?:\/|$))/.test(
      url.pathname,
    )
  );
}

// Apply the same new-tab notice to links in locally written Markdown.
export default function externalLinks({ origin }) {
  return {
    name: 'external-link-notices',
    element: {
      filter: ['a'],
      visit(node, context) {
        const href = node.properties?.href;
        if (typeof href === 'string' && isExternalLink(href, origin)) {
          context.setProperty(node, 'target', '_blank');
          context.setProperty(node, 'rel', ['noopener', 'noreferrer']);
          context.appendChild(node, { type: 'text', value: ' (opens in a new tab)' });
        }
      },
    },
  };
}
