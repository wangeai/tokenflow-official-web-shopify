/**
 * Reserve drawer: any link to the deposit product opens snippets/tokkey-reserve-drawer.liquid instead of
 * navigating. At 1200px and up the drawer is non-modal (the page stays usable beside it); below that it is a
 * modal sheet, and a tap on its backdrop closes it. Modified clicks (new tab, etc.) keep the normal link behaviour.
 */
(() => {
  const drawer = document.querySelector('[data-reserve-drawer]');
  if (!drawer || drawer.dataset.ready) return;
  drawer.dataset.ready = 'true';

  const productPath = drawer.dataset.productPath;
  const wide = matchMedia('(min-width: 1200px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let opener = null;

  const isReserveLink = (link) => {
    if (!link || drawer.contains(link)) return false;
    try {
      const url = new URL(link.href, location.href);
      return url.origin === location.origin && url.pathname.replace(/\/$/, '') === productPath;
    } catch {
      return false;
    }
  };

  /** The product image loads on first intent (hover, focus or touch on a reserve link), not with the page */
  const warm = () => {
    const img = drawer.querySelector('img[data-src]');
    if (!img) return;
    img.src = img.dataset.src;
    img.removeAttribute('data-src');
  };
  ['pointerover', 'focusin', 'touchstart'].forEach((type) =>
    document.addEventListener(type, (event) => isReserveLink(event.target.closest?.('a[href]')) && warm(), { passive: true })
  );

  const open = () => {
    warm();
    if (drawer.open) return drawer.querySelector('.rsv-pay')?.focus();
    if (wide.matches) drawer.show();
    else drawer.showModal();
    void drawer.offsetWidth;
    drawer.classList.add('is-in');
    drawer.querySelector('.rsv-pay')?.focus({ preventScroll: true });
  };

  const close = () => {
    if (!drawer.open) return;
    drawer.classList.remove('is-in');
    const done = () => {
      drawer.close();
      opener?.focus({ preventScroll: true });
    };
    if (reduced.matches) done();
    else setTimeout(done, 420);
  };

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!isReserveLink(link)) return;
    event.preventDefault();
    opener = link;
    open();
  });

  document.addEventListener('click', (event) => {
    if (event.target === drawer || event.target.closest('[data-reserve-close]')) close();
  });

  drawer.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drawer.open && wide.matches) close();
  });

  wide.addEventListener('change', () => {
    if (!drawer.open) return;
    drawer.classList.remove('is-in');
    drawer.close();
  });

  if (location.hash === '#reserve') open();
})();
