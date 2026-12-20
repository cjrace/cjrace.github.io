// Counts every click on a link as a GoatCounter event, to answer which of the
// site's links get followed:
//   outbound:<hostname><path>  a link to another site, with any leading www. or
//                        final slash removed
//   internal:<path>      a link to another page on this site, lower-case, with
//                        the query string never used. A link to a project
//                        adds its name: internal:/projects/#frederick
// Middle-clicks count too; right-clicks do not.
// A link to a spot on the same page (#top) is ignored, as are mailto: and other
// non-web links.
//
// A click before GoatCounter's script has loaded waits in a short queue, which
// the loader's onload flushes with a goatcounter:ready event once the page view
// is sent. A blocked script is ignored, and nothing here throws.
(() => {
  const maxQueued = 20;
  let queued = [];

  const ready = () => typeof window.goatcounter?.count === 'function';
  // GoatCounter counts a repeat from the same visit only once, unless told to
  // skip sessions, so every click asks for that.
  const send = (name) => {
    try {
      window.goatcounter.count({ path: name, title: name, event: true, no_session: true });
    } catch {
      // A blocked or broken script is ignored.
    }
  };

  const countClick = (event) => {
    try {
      const link = event.target?.closest?.('a[href]');
      if (!link) return;
      if (link.protocol !== 'https:' && link.protocol !== 'http:') return;
      let name;
      if (link.origin === location.origin) {
        if (String(link.getAttribute('href')).startsWith('#')) return;
        const path = String(link.pathname).toLowerCase();
        if (!/^\/[a-z0-9/._~%-]{0,198}$/.test(path)) return;
        // Every project is on one page, so only the fragment tells them apart
        const project = path === '/projects/' ? String(link.hash) : '';
        name = `internal:${path}${/^#[a-z0-9-]{1,80}$/.test(project) ? project : ''}`;
      } else {
        const host = String(link.hostname)
          .toLowerCase()
          .replace(/^www\./, '');
        if (!/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/.test(host)) return;
        // A link with an odd path still counts, by its hostname.
        const path = String(link.pathname).replace(/\/+$/, '');
        name = `outbound:${host}${/^\/[\w.~%!$&'()*+,;=:@/-]{1,200}$/.test(path) ? path : ''}`;
      }
      if (ready()) send(name);
      else if (queued.length < maxQueued) queued.push(name);
    } catch {
      // Never get in the way of the click.
    }
  };

  document.addEventListener('click', countClick);
  // A middle-click fires auxclick instead of click, as does a right-click
  document.addEventListener('auxclick', (event) => {
    if (event.button === 1) countClick(event);
  });

  document.addEventListener('goatcounter:ready', () => {
    if (!ready()) return;
    const waiting = queued;
    queued = [];
    waiting.forEach(send);
  });
})();
