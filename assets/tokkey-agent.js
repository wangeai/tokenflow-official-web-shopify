/**
 * Behaviour for the Personal Agent blocks on the homepage (snippets/tokkey-agent-*.liquid):
 * - reveals tall blocks as soon as they enter the viewport (the page-wide motion layer waits for 12%);
 * - grows the benchmark bars when the technical fold is opened;
 * - switches the privacy-mode card between Local only, Ask first and Cloud allowed;
 * - lets the phone approval card be sent or declined, and memory items be forgotten and restored.
 * Headline word entrances come from assets/tokkey-motion.js.
 */
(() => {
  if (!document.querySelector('.ag')) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!reduced && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('tk-in');
        io.unobserve(entry.target);
      }
    }, { threshold: 0.01, rootMargin: '0px 0px -4% 0px' });
    document.querySelectorAll('.ag [data-tk-reveal]').forEach((el) => io.observe(el));
  }

  document.querySelectorAll('.ag-tech').forEach((fold) => {
    fold.addEventListener('toggle', () => {
      if (fold.open) requestAnimationFrame(() => fold.classList.add('is-in'));
    });
  });

  /* Each mode's wording follows the PRD: Local only never falls back to the cloud,
     and sending always needs an approval */
  const MODES = {
    local: {
      say: 'Everything stays on this Mac. Cloud models and web tools are off for the task, even if it gets hard.',
      rows: { files: ['on', 'Stay on this Mac'], cloud: ['off', 'Off'], mask: ['on', 'Never uploaded'], web: ['off', 'Off'], send: ['ask', 'You approve each one'] },
    },
    ask: {
      say: 'Work runs on this Mac. If a task needs the cloud, Tokkey shows what would go, where and the cost, then waits for you.',
      rows: { files: ['on', 'Stay on this Mac'], cloud: ['ask', 'Asks first'], mask: ['on', 'Masked, with preview'], web: ['ask', 'Asks first'], send: ['ask', 'You approve each one'] },
    },
    cloud: {
      say: 'For tasks you mark, Tokkey can use a cloud model within your budget, and shows what it sent and what it cost.',
      rows: { files: ['on', 'Read on this Mac'], cloud: ['on', 'Within your budget'], mask: ['on', 'Masked, with preview'], web: ['on', 'Allowed'], send: ['ask', 'You approve each one'] },
    },
  };

  document.querySelectorAll('[data-ag-modes]').forEach((card) => {
    const buttons = [...card.querySelectorAll('[data-mode]')];
    const say = card.querySelector('[data-mode-say]');
    const apply = (key) => {
      const mode = MODES[key];
      if (!mode) return;
      if (say) say.textContent = mode.say;
      for (const [row, [state, text]] of Object.entries(mode.rows)) {
        const el = card.querySelector(`[data-row="${row}"]`);
        if (!el) continue;
        el.className = `ag-state ag-state--${state}`;
        el.textContent = text;
      }
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === key)));
    };
    buttons.forEach((b) => b.addEventListener('click', () => apply(b.dataset.mode)));
  });

  const DONE = {
    sent: 'Sent to Dana at 14:02. The receipt is saved with the task.',
    rejected: 'Not sent. The draft stays on your Mac until you decide.',
  };

  document.querySelectorAll('[data-ag-approve]').forEach((card) => {
    const done = card.querySelector('[data-approve-done]');
    card.querySelectorAll('[data-approve]').forEach((button) => {
      button.addEventListener('click', () => {
        const state = button.dataset.approve;
        card.dataset.state = state;
        if (done) done.textContent = DONE[state];
      });
    });
  });

  document.querySelectorAll('[data-ag-memory] .ag-mem__item').forEach((item) => {
    const button = item.querySelector('button');
    if (!button) return;
    button.addEventListener('click', () => {
      const gone = item.classList.toggle('is-gone');
      button.textContent = gone ? 'Undo' : 'Forget';
    });
  });
})();
