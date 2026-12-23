class TokkeyInference extends HTMLElement {
  connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    const flow = this.querySelector('.lab-flow');
    const steps = [...flow.querySelectorAll('button')];
    const captions = [...flow.querySelectorAll('li')];
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const showStep = (index) => {
      flow.dataset.phase = String(index);
      flow.querySelector('[data-chip-state]').textContent = ['Waiting for weights', 'Computing', 'Pass complete'][index];
      flow.querySelector('[data-token-state]').textContent = ['Token on hold', 'Token on hold', 'Token ready'][index];
      steps.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
      captions.forEach((caption, i) => { caption.hidden = i !== index; });
    };
    let manual = false;
    let visible = false;
    const play = () => {
      clearTimeout(this.timer);
      if (visible && !manual && !motion.matches && !document.hidden) {
        const phase = Number(flow.dataset.phase);
        this.timer = setTimeout(() => {
          showStep((phase + 1) % steps.length);
          play();
        }, [4700, 1250, 1000][phase]);
      }
    };
    steps.forEach((button, i) => button.addEventListener('click', () => {
      manual = true;
      play();
      showStep(i);
    }, { signal }));
    this.observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      play();
    }, { threshold: .35 });
    this.observer.observe(flow);
    motion.addEventListener('change', play, { signal });
    document.addEventListener('visibilitychange', play, { signal });
    showStep(0);

    const track = this.querySelector('.lab-scroll');
    const pin = track.querySelector('.lab-pin');
    const ruler = track.querySelector('.lab-ruler');
    const choices = [...ruler.querySelectorAll('[data-gb]')];
    const select = (gb) => {
      choices.forEach(choice => choice.setAttribute('aria-pressed', String(Number(choice.dataset.gb) === gb)));
      ruler.style.setProperty('--limit', `${100 * gb / 48}%`);
      ruler.style.setProperty('--fit', `${100 * gb / 40}%`);
      const label = Number.isInteger(gb) ? gb : gb.toFixed(1);
      ruler.querySelector('[data-reading]').textContent = `${label} GB budget · ${Number((40 - gb).toFixed(1))} GB short of the 70B model.`;
    };
    let lastValue;
    const scroll = () => {
      this.frame = 0;
      if (motion.matches || getComputedStyle(pin).position !== 'sticky') return;
      const rect = track.getBoundingClientRect();
      const stickyTop = parseFloat(getComputedStyle(pin).top);
      const travel = Math.max(1, rect.height - pin.offsetHeight);
      const progress = Math.max(0, Math.min(1, (stickyTop - rect.top) / travel));
      const gb = Math.round((16 + 20 * progress) * 10) / 10;
      if (gb !== lastValue) {
        lastValue = gb;
        select(gb);
      }
    };
    choices.forEach(button => button.addEventListener('click', () => {
      const gb = Number(button.dataset.gb);
      if (!motion.matches && getComputedStyle(pin).position === 'sticky') {
        const offset = track.getBoundingClientRect().top - parseFloat(getComputedStyle(pin).top);
        window.scrollBy({ top: offset + (gb - 16) / 20 * (track.offsetHeight - pin.offsetHeight), behavior: 'instant' });
      }
      select(gb);
    }, { signal }));
    const schedule = () => { if (!this.frame) this.frame = requestAnimationFrame(scroll); };
    window.addEventListener('scroll', schedule, { signal, passive: true });
    window.addEventListener('resize', schedule, { signal });
    scroll();
    const price = this.querySelector('.lab-price-panel');
    const roll = price.querySelector('[data-price-roll]');
    this.priceObserver = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      this.priceObserver.disconnect();
      price.classList.add('price-in');
      if (motion.matches) return;
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / 1450);
        roll.textContent = Math.round(1700 * (1 - (1 - t) ** 3)).toLocaleString('en-US');
        if (t < 1) this.priceFrame = requestAnimationFrame(tick);
      };
      this.priceFrame = requestAnimationFrame(tick);
    }, { threshold: .2 });
    this.priceObserver.observe(price);
    this.dataset.ready = '';
  }
  disconnectedCallback() {
    this.controller.abort();
    this.observer.disconnect();
    this.priceObserver.disconnect();
    clearTimeout(this.timer);
    cancelAnimationFrame(this.priceFrame);
    cancelAnimationFrame(this.frame);
  }
}
if (!customElements.get('tokkey-inference')) customElements.define('tokkey-inference', TokkeyInference);
