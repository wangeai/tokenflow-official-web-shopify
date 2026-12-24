(function () {
  'use strict';

  /** Behaviour of the shared TokenFlow nav: the mobile drawer, the Products dropdown and the scrolled state of the bar. */
  class TokenflowNav {
    /** @type {AbortController | null} */
    #controller = null;

    /** Binds the listeners, replacing any from an earlier render of the section. */
    connect() {
      this.#controller?.abort();
      this.#controller = new AbortController();
      const { signal } = this.#controller;

      document.addEventListener('click', (event) => this.#onClick(event), { signal });
      document.addEventListener('keydown', (event) => this.#onKeydown(event), { signal });
      window.addEventListener('scroll', () => this.#onScroll(), { passive: true, signal });
      this.#onScroll();
    }

    /** Opens or closes the drawer and keeps the button state in sync. */
    #setMenu(open) {
      const links = document.getElementById('links');
      const button = document.querySelector('.hamb');
      if (!links || !button) return;
      links.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
    }

    /** Closes the Products dropdown; returns whether it was open. */
    #closeDropdown() {
      const menu = document.querySelector('.nav-menu[open]');
      if (!menu) return false;
      menu.open = false;
      return true;
    }

    /** The menu button toggles the drawer; a click anywhere else closes it. A click outside the dropdown closes it. */
    #onClick(event) {
      const links = document.getElementById('links');
      this.#setMenu(Boolean(event.target.closest('.hamb')) && Boolean(links?.hidden));
      if (!event.target.closest('.nav-menu')) this.#closeDropdown();
    }

    /** Escape closes the open dropdown or drawer and returns focus to its toggle. */
    #onKeydown(event) {
      if (event.key !== 'Escape') return;
      if (this.#closeDropdown()) {
        document.querySelector('.nav-menu summary')?.focus();
        return;
      }
      const links = document.getElementById('links');
      if (!links || links.hidden) return;
      this.#setMenu(false);
      document.querySelector('.hamb')?.focus();
    }

    #onScroll() {
      document.getElementById('siteNav')?.classList.toggle('scrolled', window.scrollY > 24);
    }
  }

  const nav = new TokenflowNav();
  nav.connect();
  /* The theme editor swaps the markup on every section change */
  document.addEventListener('shopify:section:load', () => nav.connect());
})();
