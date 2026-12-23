if (!customElements.get('tokkey-compute')) {
  customElements.define('tokkey-compute', class extends HTMLElement {
    connectedCallback() {
      const controller = this.controller = new AbortController();
      const options = { signal: controller.signal, passive: true };
      const motion = matchMedia('(prefers-reduced-motion: no-preference)');
      const frame = this.querySelector('.compute-frame');
      const clamp = value => Math.max(0, Math.min(1, value));
      const update = () => {
        this.pending = 0;
        if (!this.hasAttribute('data-scroll')) return;
        const box = this.getBoundingClientRect();
        const progress = clamp((-box.top / (box.height - frame.offsetHeight) - .16) / .66);
        const ease = progress * progress * (3 - 2 * progress);
        this.style.setProperty('--travel', ease);
        this.style.setProperty('--cloud', clamp(1 - ease * 2.3));
        this.style.setProperty('--local', clamp((ease - .56) * 2.3));
      };
      const resize = () => {
        this.toggleAttribute('data-scroll', motion.matches && innerHeight >= 560);
        if (this.hasAttribute('data-scroll') && frame.scrollHeight > frame.clientHeight + 2) {
          this.removeAttribute('data-scroll');
        }
        update();
      };
      window.addEventListener('scroll', () => {
        if (!this.pending && this.hasAttribute('data-scroll')) this.pending = requestAnimationFrame(update);
      }, options);
      window.addEventListener('resize', resize, options);
      motion.addEventListener('change', resize, options);
      resize();
    }
    disconnectedCallback() {
      this.controller.abort();
      cancelAnimationFrame(this.pending);
      this.pending = 0;
    }
  });
}

if (!customElements.get('tokkey-gift-demo')) {
  customElements.define('tokkey-gift-demo', class extends HTMLElement {
    connectedCallback() {
      const signal = (this.controller = new AbortController()).signal;
      const button = this.querySelector('.gift-pick');
      const unplug = this.querySelector('.gift-unplug');
      const progress = this.querySelector('progress');
      const status = this.querySelector('[role=status]');
      const spinner = this.querySelector('.gift-spinner');
      const pickup = () => {
        clearInterval(this.timer);
        const connected = button.getAttribute('aria-pressed') !== 'true';
        button.setAttribute('aria-pressed', String(connected));
        this.querySelector('.gift-on').hidden = !connected;
        this.querySelector('.gift-report').hidden = !connected;
        if (!connected && document.activeElement === unplug) button.focus({preventScroll:true});
        unplug.hidden = !connected;
        progress.value = 0;
        progress.hidden = false;
        spinner.hidden = true;
        status.textContent = connected ? 'Starting the local model' : '';
        if (!connected) return;
        const start = performance.now();
        const tick = () => {
          const percent = Math.min(100, Math.floor((performance.now() - start) / 24));
          progress.value = percent;
          if (percent === 100) {
            clearInterval(this.timer);
            progress.hidden = true;
            spinner.hidden = false;
            status.textContent = 'Working on your files, on this Mac';
          }
        };
        tick();
        this.timer = setInterval(tick, 180);
      };
      button.addEventListener('click', pickup, {signal});
      unplug.addEventListener('click', pickup, {signal});
      window.addEventListener('keydown', event => {
        if (event.key.toLowerCase() !== 'f' || event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.target.closest('input,textarea,[contenteditable=true]')) return;
        const rect = button.getBoundingClientRect();
        if (rect.top >= 0 && rect.bottom <= innerHeight) pickup();
      }, {signal});

      const source = this.closest('.mask')?.querySelector('.compute-key');
      if (!source) return;
      let previousY = scrollY;
      let fired = false;
      window.addEventListener('scroll', () => {
        const down = scrollY > previousY;
        previousY = scrollY;
        const target = button.getBoundingClientRect();
        const origin = source.getBoundingClientRect();
        if (target.top > innerHeight * 1.5) fired = false;
        if (!down || fired || target.top > innerHeight * .95 || target.bottom < 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        fired = true;
        const key = source.cloneNode();
        const size = Math.max(48, origin.width);
        const x = origin.left, y = Math.max(-size, origin.top);
        key.style.cssText = `position:fixed;pointer-events:none;z-index:1000;left:${x}px;top:${y}px;width:${size}px;height:auto`;
        document.body.append(key);
        const dx = target.left + target.width * .29 - x - size / 2;
        const dy = target.top + target.height / 2 - y - size / 2;
        const animation = key.animate([
          {transform:'translate(0,0)',opacity:1},
          {transform:`translate(${dx * .55}px,${dy * .28}px) rotate(-14deg)`,opacity:1,offset:.38},
          {transform:`translate(${dx}px,${dy}px) scale(.64)`,opacity:0}
        ], {duration:480,easing:'cubic-bezier(.25,.65,.3,1)'});
        animation.onfinish = () => key.remove();
      }, {passive:true,signal});
    }
    disconnectedCallback() {
      this.controller.abort();
      clearInterval(this.timer);
    }
  });
}
