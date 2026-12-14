(function () {
  'use strict';

  /** @type {AbortController | null} */
  let controller = null;
  /** @type {number[]} */
  let intervals = [];
  /** @type {number[]} */
  let rafIds = [];
  /** @type {IntersectionObserver[]} */
  let observers = [];

  function cleanup() {
    if (controller) {
      controller.abort();
      controller = null;
    }
    for (const id of intervals) clearInterval(id);
    intervals = [];
    for (const id of rafIds) cancelAnimationFrame(id);
    rafIds = [];
    for (const obs of observers) obs.disconnect();
    observers = [];
  }

  function initMotion() {
    cleanup();
    controller = new AbortController();
    const { signal } = controller;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const prefersReducedMotion = reducedMotionQuery.matches;

    /* 1. Gentle Scroll Reveal */
    const revealEls = document.querySelectorAll('.reveal:not(.visible)');
    if (revealEls.length > 0) {
      if (prefersReducedMotion || !('IntersectionObserver' in window)) {
        for (const el of revealEls) el.classList.add('visible');
      } else {
        const revObs = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                revObs.unobserve(entry.target);
              }
            }
          },
          { threshold: 0.14 }
        );
        for (const el of revealEls) revObs.observe(el);
        observers.push(revObs);
      }
    }

    /* 1B. Optical Caret Typewriter for Headlines (Zero Layout Shift) */
    (function initHeadlineTypewriters() {
      const heroActions = document.getElementById('heroActions');
      const targets = Array.from(document.querySelectorAll('[data-typewriter]')).filter(
        (el) => !el.dataset.twPrepared
      );

      if (prefersReducedMotion) {
        if (heroActions) heroActions.classList.add('tw-ready');
        return;
      }
      if (targets.length === 0) return;

      function splitTextNodes(root) {
        const chars = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        let node;
        while ((node = walker.nextNode())) {
          if (node.nodeValue && node.nodeValue.trim().length > 0) {
            textNodes.push(node);
          }
        }
        for (const tn of textNodes) {
          const frag = document.createDocumentFragment();
          const str = tn.nodeValue.replace(/\s+/g, ' ');
          for (const ch of str) {
            const span = document.createElement('span');
            span.className = 'tw-ch';
            span.textContent = ch;
            span.setAttribute('aria-hidden', 'true');
            frag.appendChild(span);
            chars.push(span);
          }
          tn.parentNode.replaceChild(frag, tn);
        }
        return chars;
      }

      const prepared = targets.map((el) => {
        el.dataset.twPrepared = '1';
        const fullText = el.textContent.replace(/\s+/g, ' ').trim();
        el.setAttribute('aria-label', fullText);
        const chars = splitTextNodes(el);
        return { el, chars, started: false, isHero: el.dataset.typewriter === 'hero' };
      });

      function syncBrandGradients(rootEl) {
        for (const acc of rootEl.querySelectorAll('.brand-ink')) {
          const accRect = acc.getBoundingClientRect();
          const totalW = Math.max(1, accRect.width);
          const bw = totalW * 2.6;
          const travel = totalW * 1.6;
          for (const sp of acc.querySelectorAll('.tw-ch')) {
            const spRect = sp.getBoundingClientRect();
            const dx = Math.max(0, spRect.left - accRect.left);
            sp.classList.add('tw-brand');
            sp.style.setProperty('--bw', bw.toFixed(1) + 'px');
            sp.style.setProperty('--bx0', (-dx).toFixed(1) + 'px');
            sp.style.setProperty('--bx1', (-(dx + travel)).toFixed(1) + 'px');
          }
        }
      }

      function syncAllBrandGradients() {
        for (const item of prepared) syncBrandGradients(item.el);
      }

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(syncAllBrandGradients);
      }
      window.addEventListener('resize', syncAllBrandGradients, { passive: true, signal });

      function playTypewriter(item) {
        if (item.started || item.chars.length === 0) return;
        item.started = true;
        syncBrandGradients(item.el);

        let i = 0;
        let prev = null;

        function step() {
          if (signal.aborted) return;
          if (prev) prev.classList.remove('is-caret');
          const cur = item.chars[i];
          cur.classList.add('is-typed', 'is-caret');
          prev = cur;

          if (item.isHero && heroActions && i >= Math.floor(item.chars.length * 0.65)) {
            heroActions.classList.add('tw-ready');
          }

          i += 1;
          if (i < item.chars.length) {
            const ch = cur.textContent;
            let delay = item.isHero ? 34 : 30;
            if (ch === '.') delay = 220;
            else if (ch === ',') delay = 135;
            else if (ch === ' ') delay = 24;
            else delay += Math.round(Math.sin(i * 1.7) * 8);
            window.setTimeout(step, delay);
          } else {
            item.el.classList.add('tw-done');
            for (const acc of item.el.querySelectorAll('.brand-ink')) {
              acc.classList.add('is-flowing');
            }
            cur.classList.add('is-caret-done');
            if (item.isHero && heroActions) heroActions.classList.add('tw-ready');
            window.setTimeout(() => {
              cur.classList.remove('is-caret', 'is-caret-done');
            }, 1600);
          }
        }

        window.setTimeout(step, item.isHero ? 160 : 90);
      }

      const twObs = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              const item = prepared.find((p) => p.el === entry.target);
              if (item) playTypewriter(item);
              twObs.unobserve(entry.target);
            }
          }
        },
        { threshold: 0.35 }
      );
      observers.push(twObs);

      for (const item of prepared) {
        if (item.isHero) playTypewriter(item);
        else twObs.observe(item.el);
      }
    })();

    /* 2. Hairline Navbar & Subtle Hero Weightless Parallax */
    const nav = document.getElementById('siteNav');
    const heroBg = document.getElementById('heroBg');

    function onScroll() {
      const y = window.scrollY;
      if (nav) nav.classList.toggle('scrolled', y > 24);
      if (heroBg && !prefersReducedMotion && y < window.innerHeight * 1.2) {
        heroBg.style.setProperty('--hero-py', (y * 0.08).toFixed(1) + 'px');
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true, signal });
    onScroll();

    /* 3. Scroll-Pinned 3D Spatial Liquid Glass Value Pyramid (Screen 2) */
    const thesisSection = document.getElementById('thesis');
    const pillarRows = Array.from(document.querySelectorAll('.pillar-row'));
    const prismStage = document.getElementById('prismStage');
    const prismRig = document.getElementById('prismRig');
    const glassPlates = Array.from(document.querySelectorAll('.glass-plate'));

    if (thesisSection && prismStage) {
      let thesisRaf = 0;
      let currentStage = -1;

      function setThesisStage(stage) {
        if (stage === currentStage) return;
        currentStage = stage;
        prismStage.setAttribute('data-stage', String(stage));

        pillarRows.forEach((row, i) => {
          const shown = stage >= i + 1;
          const active = stage === i + 1;
          const settled = stage > i + 1 && stage < 4;
          const complete = stage >= 4;

          row.classList.toggle('is-shown', shown);
          row.classList.toggle('is-active', active);
          row.classList.toggle('is-settled', settled);
          row.classList.toggle('is-complete', complete);
        });
      }

      function applyThesisStage() {
        thesisRaf = 0;
        if (window.innerWidth <= 1024) {
          const pin = thesisSection.querySelector('.thesis-sticky');
          if (!pin) return;
          const distance = thesisSection.offsetHeight - pin.offsetHeight;
          if (distance > 1 && getComputedStyle(pin).position === 'sticky') {
            const progress = -thesisSection.getBoundingClientRect().top / distance;
            setThesisStage(progress < 0.32 ? 1 : progress < 0.65 ? 2 : 3);
          } else if (currentStage < 1 || currentStage > 3) {
            setThesisStage(1);
          }
          return;
        }
        if (prefersReducedMotion) {
          setThesisStage(4);
          return;
        }

        const rect = thesisSection.getBoundingClientRect();
        const runway = Math.max(1, thesisSection.offsetHeight - window.innerHeight);
        const p = Math.max(0, Math.min(1, -rect.top / runway));

        let stage = 0;
        if (p >= 0.82) stage = 4;
        else if (p >= 0.55) stage = 3;
        else if (p >= 0.28) stage = 2;
        else if (p >= 0.03) stage = 1;

        setThesisStage(stage);
      }

      function requestThesisUpdate() {
        if (!thesisRaf) {
          thesisRaf = requestAnimationFrame(applyThesisStage);
          rafIds.push(thesisRaf);
        }
      }

      function focusPillar(i) {
        if (window.innerWidth <= 1024 && !prefersReducedMotion) {
          const pin = thesisSection.querySelector('.thesis-sticky');
          if (pin && getComputedStyle(pin).position === 'sticky') {
            const top = thesisSection.getBoundingClientRect().top + window.scrollY;
            const stops = [0.13, 0.48, 0.85];
            window.scrollTo({
              top: top + (thesisSection.offsetHeight - pin.offsetHeight) * stops[i],
              behavior: 'smooth',
            });
            return;
          }
        }
        if (window.innerWidth <= 1024 || prefersReducedMotion) {
          setThesisStage(i + 1);
          return;
        }
        const runway = Math.max(1, thesisSection.offsetHeight - window.innerHeight);
        const sectionTop = thesisSection.getBoundingClientRect().top + window.scrollY;
        const stops = [0.15, 0.41, 0.68];
        window.scrollTo({ top: sectionTop + runway * stops[i], behavior: 'smooth' });
      }

      pillarRows.forEach((row, i) => {
        row.addEventListener('click', () => focusPillar(i), { signal });
        row.addEventListener(
          'keydown',
          (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              focusPillar(i);
            }
          },
          { signal }
        );
      });

      glassPlates.forEach((plate, i) => {
        plate.addEventListener('click', () => focusPillar(i), { signal });
      });

      if (prismRig && !prefersReducedMotion) {
        prismStage.addEventListener(
          'pointermove',
          (e) => {
            const r = prismStage.getBoundingClientRect();
            const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
            const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
            prismRig.style.setProperty('--tilt-y', (nx * 7).toFixed(2) + 'deg');
            prismRig.style.setProperty('--tilt-x', (-ny * 6).toFixed(2) + 'deg');
            const gx = ((e.clientX - r.left) / r.width) * 100;
            const gy = ((e.clientY - r.top) / r.height) * 100;
            for (const pl of glassPlates) {
              pl.style.setProperty('--gx', gx.toFixed(1) + '%');
              pl.style.setProperty('--gy', gy.toFixed(1) + '%');
            }
          },
          { signal }
        );
        prismStage.addEventListener(
          'pointerleave',
          () => {
            prismRig.style.setProperty('--tilt-y', '0deg');
            prismRig.style.setProperty('--tilt-x', '0deg');
          },
          { signal }
        );
      }

      window.addEventListener('scroll', requestThesisUpdate, { passive: true, signal });
      window.addEventListener('resize', requestThesisUpdate, { passive: true, signal });
      applyThesisStage();

      /* 3B. Copy-Locked Living Animations Inside the 3 Liquid Glass Plates */
      const privFiles = Array.from(document.querySelectorAll('[data-priv-file]'));
      const liveTokenCount = document.getElementById('liveTokenCount');
      const liveCloudBill = document.getElementById('liveCloudBill');
      const cloudBarFill = document.getElementById('cloudBarFill');
      const localBarFill = document.getElementById('localBarFill');
      const memChips = Array.from(document.querySelectorAll('[data-mem]'));
      const memCurvePath = document.getElementById('memCurvePath');

      let thesisVisible = true;
      const visObs = new IntersectionObserver(
        (entries) => {
          thesisVisible = entries[0].isIntersecting;
        },
        { threshold: 0.02 }
      );
      visObs.observe(thesisSection);
      observers.push(visObs);

      let privIdx = 0;
      intervals.push(
        window.setInterval(() => {
          if (!thesisVisible || prefersReducedMotion || privFiles.length === 0) return;
          privIdx = (privIdx + 1) % privFiles.length;
          privFiles.forEach((el, i) => el.classList.toggle('sending', i === privIdx));
        }, 1800)
      );

      let streamProgress = 0.14;
      function tickMeter() {
        if (signal.aborted) return;
        const id = requestAnimationFrame(tickMeter);
        rafIds.push(id);
        if (!thesisVisible || prefersReducedMotion) return;

        if (currentStage === 2 || currentStage === 4) {
          streamProgress += 0.0024;
          if (streamProgress > 1) streamProgress = 0.08;
        } else {
          streamProgress += 0.0006;
          if (streamProgress > 1) streamProgress = 0.08;
        }

        const tokens = Math.round(50000 + streamProgress * 1950000);
        const cloudDollars = (tokens / 1000000) * 72;
        const pct = (12 + streamProgress * 84).toFixed(1) + '%';

        if (liveTokenCount) {
          liveTokenCount.textContent =
            tokens >= 1000000
              ? (tokens / 1000000).toFixed(2) + 'M tokens'
              : Math.round(tokens / 1000) + 'K tokens';
        }
        if (liveCloudBill) liveCloudBill.textContent = '$' + cloudDollars.toFixed(2);
        if (cloudBarFill) cloudBarFill.style.width = pct;
        if (localBarFill) localBarFill.style.width = pct;
      }
      tickMeter();

      let memStep = 0;
      function updateMemoryChips(step) {
        memChips.forEach((chip, i) => chip.classList.toggle('lit', i <= step));
        if (memCurvePath) memCurvePath.classList.toggle('drawn', step >= 1);
      }
      updateMemoryChips(2);

      intervals.push(
        window.setInterval(() => {
          if (!thesisVisible || prefersReducedMotion) return;
          if (currentStage === 3 || currentStage === 4) {
            memStep = (memStep + 1) % 4;
            const activeCount = memStep === 3 ? 2 : memStep;
            updateMemoryChips(activeCount);
          } else {
            updateMemoryChips(2);
          }
        }, 1500)
      );
    }

    /* 4. Scroll-Driven Sticky Cinema: Exterior -> X-Ray (Screen 3) */
    const craftSection = document.getElementById('craft');
    const vp = document.getElementById('xrayViewport');
    const panelExterior = document.getElementById('panelExterior');
    const panelXray = document.getElementById('panelXray');

    if (craftSection && vp && panelExterior && panelXray) {
      let craftRaf = 0;

      const clamp01 = (v) => Math.max(0, Math.min(1, v));
      const smoothstep = (t) => {
        const c = clamp01(t);
        return c * c * (3 - 2 * c);
      };

      function applyScrollCinema() {
        craftRaf = 0;
        if (window.innerWidth <= 1024) return;

        const rect = craftSection.getBoundingClientRect();
        const runway = Math.max(1, craftSection.offsetHeight - window.innerHeight);
        const p = clamp01(-rect.top / runway);

        const sweepRaw = clamp01((p - 0.2) / 0.6);
        const sweep = smoothstep(sweepRaw);

        const splitPct = sweep * 100;
        const hwShift = -9 + sweep * 20;
        const lineOpacity = Math.sin(sweepRaw * Math.PI) * 0.9;

        const extOp = 1 - smoothstep(clamp01((p - 0.16) / 0.22));
        const extDx = (1 - extOp) * 26;

        const xrayOp = smoothstep(clamp01((p - 0.62) / 0.22));
        const xrayDx = (1 - xrayOp) * -26;

        vp.style.setProperty('--split', splitPct.toFixed(2) + '%');
        vp.style.setProperty('--hw-shift', hwShift.toFixed(2) + '%');
        vp.style.setProperty('--scan-line-opacity', lineOpacity.toFixed(3));

        panelExterior.style.opacity = extOp.toFixed(3);
        panelExterior.style.transform = 'translate(' + extDx.toFixed(1) + 'px, -50%)';
        panelExterior.style.pointerEvents = extOp > 0.65 ? 'auto' : 'none';

        panelXray.style.opacity = xrayOp.toFixed(3);
        panelXray.style.transform = 'translate(' + xrayDx.toFixed(1) + 'px, -50%)';
        panelXray.style.pointerEvents = xrayOp > 0.65 ? 'auto' : 'none';
      }

      function requestCraftUpdate() {
        if (!craftRaf) {
          craftRaf = requestAnimationFrame(applyScrollCinema);
          rafIds.push(craftRaf);
        }
      }

      window.addEventListener('scroll', requestCraftUpdate, { passive: true, signal });
      window.addEventListener('resize', requestCraftUpdate, { passive: true, signal });
      applyScrollCinema();
    }

    /* Interactive cursor-following specular sheen on Liquid Glass surfaces */
    for (const panel of document.querySelectorAll('#siteNav, .btn-liquid, .overlay-panel, #waitlistCard')) {
      panel.addEventListener(
        'pointermove',
        (e) => {
          const r = panel.getBoundingClientRect();
          const gx = ((e.clientX - r.left) / r.width) * 100;
          const gy = ((e.clientY - r.top) / r.height) * 100;
          panel.style.setProperty('--gx', gx.toFixed(1) + '%');
          panel.style.setProperty('--gy', gy.toFixed(1) + '%');
        },
        { signal }
      );
    }

    /* 5. Interactive X-Ray Tech Visualization (Budget Toggle & 3 Mechanisms) */
    const btnBudgetFull = document.getElementById('btnBudgetFull');
    const btnBudgetHalf = document.getElementById('btnBudgetHalf');
    const probeLine = document.getElementById('probeLine');
    const dotPrefill = document.getElementById('dotPrefill');
    const dotDecode = document.getElementById('dotDecode');
    const valPrefill = document.getElementById('valPrefill');
    const subPrefill = document.getElementById('subPrefill');
    const valDecode = document.getElementById('valDecode');
    const subDecode = document.getElementById('subDecode');

    if (btnBudgetFull && btnBudgetHalf && probeLine && dotPrefill && dotDecode) {
      function setBudgetView(mode) {
        const isHalf = mode === 'half';
        btnBudgetFull.classList.toggle('active', !isHalf);
        btnBudgetHalf.classList.toggle('active', isHalf);

        const x = isHalf ? '236' : '58';
        probeLine.setAttribute('x1', x);
        probeLine.setAttribute('x2', x);
        dotPrefill.setAttribute('cx', x);
        dotPrefill.setAttribute('cy', isHalf ? '22' : '18');
        dotDecode.setAttribute('cx', x);
        dotDecode.setAttribute('cy', isHalf ? '46' : '20');

        if (isHalf) {
          if (valPrefill) valPrefill.textContent = '96.1%';
          if (subPrefill) subPrefill.textContent = '2,716.9 / 2,828.1 tok/s';
          if (valDecode) valDecode.textContent = '72.1%';
          if (subDecode) subDecode.textContent = '82.2 / 114.0 tok/s';
        } else {
          if (valPrefill) valPrefill.textContent = '2,828 tok/s';
          if (subPrefill) subPrefill.textContent = 'Full residency baseline · 100%';
          if (valDecode) valDecode.textContent = '114.0 tok/s';
          if (subDecode) subDecode.textContent = 'Full residency baseline · 100%';
        }
      }

      btnBudgetFull.addEventListener('click', () => setBudgetView('full'), { signal });
      btnBudgetHalf.addEventListener('click', () => setBudgetView('half'), { signal });
    }

    const mechTabs = Array.from(document.querySelectorAll('.mech-tab'));
    const mechDetail = document.getElementById('mechDetail');
    for (const tab of mechTabs) {
      const activate = () => {
        for (const t of mechTabs) t.classList.toggle('active', t === tab);
        if (mechDetail && tab.dataset.desc) {
          mechDetail.textContent = tab.dataset.desc;
        }
      };
      tab.addEventListener('mouseenter', activate, { signal });
      tab.addEventListener('click', activate, { signal });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMotion, { once: true });
  } else {
    initMotion();
  }

  document.addEventListener('shopify:section:load', initMotion);
})();
