// Counts a click on a link to another site as the GoatCounter event
// outbound:<hostname>, to answer which of the site's links get followed. Only
// the hostname is ever used: never the path, query or fragment. Same-site links,
// mailto: and other non-web links, and anything without a hostname are ignored.
//
// A click before GoatCounter's script has loaded waits in a short queue, which
// the loader's onload flushes with a goatcounter:ready event once the page view
// is sent. A blocked script is ignored, and nothing here throws.
(() => {
  const maxQueued = 20;
  let queued = [];

  const ready = () => typeof window.goatcounter?.count === 'function';
  const send = (name) => {
    try {
      window.goatcounter.count({ path: name, title: name, event: true });
    } catch {
      // A blocked or broken script is ignored.
    }
  };

  document.addEventListener('click', (event) => {
    try {
      const link = event.target?.closest?.('a[href]');
      if (!link) return;
      if (link.protocol !== 'https:' && link.protocol !== 'http:') return;
      if (link.origin === location.origin) return;
      const host = String(link.hostname).toLowerCase();
      if (!/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/.test(host)) return;
      const name = `outbound:${host}`;
      if (ready()) send(name);
      else if (queued.length < maxQueued) queued.push(name);
    } catch {
      // Never get in the way of the click.
    }
  });

  document.addEventListener('goatcounter:ready', () => {
    if (!ready()) return;
    const waiting = queued;
    queued = [];
    waiting.forEach(send);
  });
})();
