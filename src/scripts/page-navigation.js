(() => {
  const header = document.querySelector('.site-header');
  const button = document.querySelector('.back-to-top');
  const links = [...document.querySelectorAll('.contents-nav a')];
  const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
  const nav = document.querySelector('.contents-nav');
  const list = document.querySelector('.contents-nav ul');
  const scrollPrevious = document.querySelector('.contents-scroll-prev');
  const scrollNext = document.querySelector('.contents-scroll-next');
  let scheduled = false;
  let lastActive = -1;

  // Below the sidebar breakpoint the contents list is one row that scrolls sideways;
  // show an arrow at whichever end has more links off screen.
  function updateScrollArrows() {
    if (!list || !scrollPrevious || !scrollNext) return;
    const hiddenAtEnd = list.scrollWidth - list.clientWidth - list.scrollLeft;
    scrollPrevious.hidden = list.scrollLeft <= 1;
    scrollNext.hidden = hiddenAtEnd <= 1;
  }

  function scrollList(direction) {
    list.scrollBy({
      left: direction * list.clientWidth * 0.75,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }

  function update() {
    scheduled = false;
    updateScrollArrows();
    // Only a sticky header covers content, so only then does it offset anchors and focus.
    const sticky = header && window.getComputedStyle(header).position === 'sticky';
    const headerHeight = sticky ? header.getBoundingClientRect().height : 0;
    document.documentElement.style.setProperty('--header-height', `${headerHeight}px`);
    if (button) button.hidden = window.scrollY < 240 && document.activeElement !== button;
    // Below the sidebar breakpoint the contents row sticks beneath the header and covers
    // content too, so it adds to the offset and shows a rule once content passes under it.
    const row = nav && list && window.getComputedStyle(list).display === 'flex';
    const stuck =
      row &&
      window.getComputedStyle(nav).position === 'sticky' &&
      window.scrollY > 0 &&
      nav.getBoundingClientRect().top <= headerHeight + 1;
    nav?.toggleAttribute('data-stuck', Boolean(stuck));
    const navHeight = stuck ? nav.getBoundingClientRect().height : 0;
    let active = -1;
    sections.forEach((section, index) => {
      if (section && section.getBoundingClientRect().top <= headerHeight + navHeight + 80)
        active = index;
    });
    // A short final section can never reach the top of the viewport, so once the page
    // is scrolled to its end, treat the last section as the current one.
    const atBottom =
      window.scrollY > 0 &&
      window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    if (atBottom && sections.length > 0) active = sections.length - 1;
    links.forEach((link, index) => {
      if (index === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    // Keep the current chip in view in the sideways row, clear of the arrows and fades.
    if (row && active !== lastActive && active >= 0) {
      const link = links[active];
      list.scrollTo({
        left: link.offsetLeft - (list.clientWidth - link.offsetWidth) / 2,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      });
    }
    lastActive = active;
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(update);
  }

  button?.addEventListener('click', () => {
    document.querySelector('.wordmark')?.focus({ preventScroll: true });
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  });
  button?.addEventListener('blur', schedule);
  list?.addEventListener('scroll', schedule, { passive: true });
  // A focused chip that is partly off screen is not scrolled into view by the browser,
  // which leaves its focus ring cut off beneath an arrow.
  list?.addEventListener('focusin', (event) => {
    event.target.closest('a')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  scrollPrevious?.addEventListener('click', () => scrollList(-1));
  scrollNext?.addEventListener('click', () => scrollList(1));
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  if (header) new ResizeObserver(schedule).observe(header);
  update();
})();
