(() => {
  const button = document.querySelector('.menu-toggle');
  const navigation = document.getElementById('main-navigation');
  if (!button || !navigation) return;

  const mobile = window.matchMedia('(max-width: 45em)');

  function setExpanded(expanded) {
    button.setAttribute('aria-expanded', String(expanded));
    navigation.hidden = mobile.matches && !expanded;
  }

  function reset() {
    const navigationFocused = navigation.contains(document.activeElement);
    const buttonFocused = document.activeElement === button;
    button.hidden = !mobile.matches;
    setExpanded(false);
    // Keep focus available when a breakpoint change hides its current control.
    if (mobile.matches && navigationFocused) button.focus();
    else if (!mobile.matches && buttonFocused) navigation.querySelector('a')?.focus();
  }

  function closeOnEscape(event) {
    if (event.key !== 'Escape' || !mobile.matches || navigation.hidden) return;
    setExpanded(false);
    button.focus();
    event.preventDefault();
  }

  button.addEventListener('click', () => {
    setExpanded(button.getAttribute('aria-expanded') !== 'true');
  });
  button.addEventListener('keydown', closeOnEscape);
  navigation.addEventListener('keydown', closeOnEscape);
  mobile.addEventListener('change', reset);
  reset();
})();
