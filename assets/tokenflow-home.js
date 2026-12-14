(function () {
  'use strict';

  /** @type {AbortController | null} */
  let controller = null;
  /** @type {Array<{ disconnect: () => void }>} */
  let observers = [];
  /** @type {number | null} */
  let slideTimer = null;
  /** @type {number | null} */
  let deviceScrollTimer = null;
  /** @type {number | null} */
  let heroRetryTimer = null;

  function cleanup() {
    if (controller) {
      controller.abort();
      controller = null;
    }
    for (const obs of observers) obs.disconnect();
    observers = [];
    if (slideTimer !== null) {
      clearTimeout(slideTimer);
      slideTimer = null;
    }
    if (deviceScrollTimer !== null) {
      clearTimeout(deviceScrollTimer);
      deviceScrollTimer = null;
    }
    if (heroRetryTimer !== null) {
      clearTimeout(heroRetryTimer);
      heroRetryTimer = null;
    }
  }

  function pickResponsivePoster(videoEl) {
    if (!videoEl || videoEl.getAttribute('src') || videoEl.querySelector('source[src]')) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const coverWidth = Math.max(window.innerWidth, window.innerHeight * 2.25);
    const effectiveWidth = coverWidth * dpr;
    let chosen = videoEl.dataset.posterLg || videoEl.dataset.posterMd;
    if (effectiveWidth > 1800 && videoEl.dataset.posterXl) chosen = videoEl.dataset.posterXl;

    if (chosen && videoEl.getAttribute('poster') !== chosen) {
      videoEl.setAttribute('poster', chosen);
    }
  }

  function initHome() {
    cleanup();
    controller = new AbortController();
    const { signal } = controller;

    /* Unwrap reader-detail wrappers and leave no-JS reader mode before measuring or playing media */
    for (const wrapper of document.querySelectorAll('.reader-detail')) {
      const dialog = wrapper.querySelector('dialog');
      if (dialog) wrapper.replaceWith(dialog);
    }
    document.documentElement.classList.remove('reader');

    const $ = (s) => document.querySelector(s);
    const clip = (id) => {
      const tpl = $('#media-' + id);
      const source = tpl && tpl.content && tpl.content.firstElementChild;
      if (!source) return '';
      const raw = source.getAttribute('src') || source.src || '';
      if (!raw) return '';
      try {
        return new URL(raw, window.location.href).href;
      } catch {
        return raw;
      }
    };

    const runway = $('.hero-runway');
    const pin = $('.hero');
    const film = $('.film-layer');
    const headline = $('.hero-head');
    const small = window.matchMedia('(max-width: 1024px)');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const track = $('.scan-track');
    const scan = $('.scan-pin');
    const controls = $('.scan-controls');
    const viewport = $('#xrayViewport');

    const clamp = (v) => Math.max(0, Math.min(1, v));
    const ease = (v) => {
      const t = clamp(v);
      return t * t * (3 - 2 * t);
    };

    function seek(targetTrack, targetPin, fraction) {
      if (!targetTrack || !targetPin) return;
      const top =
        window.scrollY +
        targetTrack.getBoundingClientRect().top -
        (parseFloat(getComputedStyle(targetPin).top) || 0);
      window.scrollTo({
        top: top + (targetTrack.offsetHeight - targetPin.offsetHeight) * fraction,
        behavior: reduce.matches ? 'instant' : 'smooth',
      });
    }

    const filmNext = $('.film-next');
    if (filmNext && runway && pin) {
      filmNext.addEventListener('click', () => seek(runway, pin, 0.89), { signal });
    }

    if (controls && track && scan) {
      controls.querySelectorAll('button').forEach((btn, i) => {
        btn.addEventListener('click', () => seek(track, scan, i ? 0.95 : 0.05), { signal });
      });
    }

    function placeScan() {
      if (!track || !scan || !viewport) return;
      const topbar = $('.craft-topbar');
      const craftStage = $('#craftStage');
      const panelExterior = $('#panelExterior');
      const panelXray = $('#panelXray');

      if (small.matches) {
        if (topbar) scan.prepend(topbar, viewport);
        else scan.prepend(viewport);
        if (panelExterior) panelExterior.removeAttribute('style');
        if (panelXray) panelXray.removeAttribute('style');
      } else {
        if (topbar) track.after(topbar);
        if (craftStage) craftStage.prepend(viewport);
      }
    }

    let frame = 0;
    let lastFilm;
    let lastScan;

    function paint() {
      frame = 0;

      if (runway && pin && film && headline) {
        const progress = clamp(
          -runway.getBoundingClientRect().top / Math.max(1, runway.offsetHeight - pin.offsetHeight)
        );
        const p = reduce.matches ? Number(progress >= 0.4) : clamp(progress / 0.78);

        if (lastFilm !== p) {
          lastFilm = p;
          pin.style.setProperty('--edge', p * 196 - 48 + '%');
          pin.style.setProperty('--intro', String(1 - ease(p / 0.34)));
          pin.style.setProperty('--title', String(ease((p - 0.33) / 0.34)));
          film.style.opacity = String(1 - ease((p - 0.46) / 0.26));
          film.classList.toggle('is-wiping', p > 0.001);
          pin.style.setProperty('--devices', String(ease((p - 0.61) / 0.35)));
          film.inert = p > 0.31;
          film.style.visibility = p === 1 ? 'hidden' : 'visible';
          headline.inert = p < 0.6;
          document.body.classList.toggle('cinema', p < 0.35);
        }
      }

      if (small.matches && track && scan && viewport && controls) {
        const top = parseFloat(getComputedStyle(scan).top) || 0;
        const t =
          (top - track.getBoundingClientRect().top) /
          Math.max(1, track.offsetHeight - scan.offsetHeight);
        const sweep = ease((t - 0.09) / 0.82);

        if (lastScan !== sweep) {
          lastScan = sweep;
          const split = (100 * sweep).toFixed(2) + '%';
          viewport.style.setProperty('--split', split);
          viewport.style.setProperty('--scan-line-opacity', Math.sin(Math.PI * sweep).toFixed(3));
          controls.style.setProperty('--split', split);
          controls.querySelectorAll('button').forEach((btn, i) => {
            btn.setAttribute('aria-pressed', String(i === Number(sweep >= 0.5)));
          });
        }
      }
    }

    function queuePaint() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    small.addEventListener(
      'change',
      () => {
        lastScan = undefined;
        placeScan();
        queuePaint();
      },
      { signal }
    );
    reduce.addEventListener('change', queuePaint, { signal });
    placeScan();
    paint();

    for (const ev of ['scroll', 'resize', 'pageshow', 'load']) {
      window.addEventListener(ev, queuePaint, { passive: true, signal });
    }

    if ('ResizeObserver' in window) {
      const resizeObs = new ResizeObserver(queuePaint);
      resizeObs.observe(document.body);
      observers.push(resizeObs);
    }

    /* Mobile navigation drawer */
    const linksEl = $('#links');
    const hambEl = $('.hamb');
    const setMenu = (open) => {
      if (!linksEl || !hambEl) return;
      linksEl.hidden = !open;
      hambEl.setAttribute('aria-expanded', String(open));
    };

    document.addEventListener(
      'click',
      (e) => {
        if (!linksEl || !hambEl) return;
        const clickedHamb = Boolean(e.target.closest('.hamb'));
        setMenu(clickedHamb && linksEl.hidden);
      },
      { signal }
    );

    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && linksEl && !linksEl.hidden) {
          setMenu(false);
          if (hambEl) hambEl.focus();
        }
      },
      { signal }
    );

    /* Tokkey modal internal compatibility scroll */
    const toSpecBtn = $('.to-spec');
    const compatEl = $('#compatibility');
    if (toSpecBtn && compatEl) {
      toSpecBtn.addEventListener(
        'click',
        () => compatEl.scrollIntoView({ block: 'start', behavior: reduce.matches ? 'instant' : 'smooth' }),
        { signal }
      );
    }

    /* Stories tabs + background preload of inactive tab images while viewing */
    const storiesSection = $('#stories');
    const storyTabs = Array.from(document.querySelectorAll('.story-tabs button'));
    const storyRows = Array.from(document.querySelectorAll('.story-row'));
    const saveData = Boolean(navigator.connection && navigator.connection.saveData);
    let storiesPreloaded = false;

    function warmStoryImage(img, priority) {
      if (!img) return;
      if (priority) img.fetchPriority = priority;
      if (img.loading === 'lazy') img.loading = 'eager';
      if (typeof img.decode === 'function') {
        const decodeImg = () => img.decode().catch(() => {});
        if (img.complete && img.naturalWidth > 0) {
          decodeImg();
        } else {
          img.addEventListener('load', decodeImg, { once: true, signal });
        }
      }
    }

    function preloadInactiveStories() {
      if (storiesPreloaded || saveData) return;
      storiesPreloaded = true;
      for (const row of storyRows) {
        if (!row.hidden) continue;
        for (const img of row.querySelectorAll('img')) {
          warmStoryImage(img, 'low');
        }
      }
    }

    function showStory(index) {
      storyTabs.forEach((btn, i) => btn.setAttribute('aria-pressed', String(index === i)));
      storyRows.forEach((row, i) => {
        const isTarget = index === i;
        row.hidden = !isTarget;
        if (isTarget) {
          for (const img of row.querySelectorAll('img')) {
            warmStoryImage(img, 'auto');
          }
        }
      });
      preloadInactiveStories();
    }

    storyTabs.forEach((btn, index) => {
      btn.addEventListener('click', () => showStory(index), { signal });
      btn.addEventListener(
        'keydown',
        (e) => {
          if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
          e.preventDefault();
          const next = (index + storyTabs.length + (e.key === 'ArrowRight' ? 1 : -1)) % storyTabs.length;
          storyTabs[next].focus();
          showStory(next);
        },
        { signal }
      );
    });

    if (storiesSection && storyRows.length > 1 && !saveData && 'IntersectionObserver' in window) {
      const storiesObs = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          storiesObs.disconnect();

          const activeRow = storyRows.find((row) => !row.hidden);
          const activeImg = activeRow ? activeRow.querySelector('img') : null;
          if (!activeImg || activeImg.complete) {
            preloadInactiveStories();
          } else {
            if (activeImg.loading === 'lazy') activeImg.loading = 'eager';
            activeImg.addEventListener('load', preloadInactiveStories, { once: true, signal });
            activeImg.addEventListener('error', preloadInactiveStories, { once: true, signal });
          }
        },
        { rootMargin: '100px 0px', threshold: 0.01 }
      );
      storiesObs.observe(storiesSection);
      observers.push(storiesObs);
    }

    /* CES booking modal */
    const modal = $('#cesModal');
    const openCesBtn = $('#openCesModal');
    const closeCesBtn = $('#closeCesModal');

    function dismissCesModal() {
      if (!modal || !modal.classList.contains('open')) return;
      modal.classList.remove('open');
      document.body.style.overflow = '';
      if (openCesBtn) openCesBtn.focus();
    }

    if (modal && openCesBtn && closeCesBtn) {
      openCesBtn.addEventListener(
        'click',
        () => {
          modal.classList.add('open');
          document.body.style.overflow = 'hidden';
          closeCesBtn.focus();
        },
        { signal }
      );
      closeCesBtn.addEventListener('click', dismissCesModal, { signal });
      modal.addEventListener(
        'click',
        (e) => {
          if (e.target === modal) dismissCesModal();
        },
        { signal }
      );
      document.addEventListener(
        'keydown',
        (e) => {
          if (e.key === 'Escape') dismissCesModal();
        },
        { signal }
      );
    }

    /* Waitlist (Early Access API or mailto draft) & CES booking form */
    const waitlistForm = $('#waitlistForm');
    if (waitlistForm) {
      const waitlistEmailInput = waitlistForm.querySelector('[type="email"]');
      const waitlistSubmitBtn = waitlistForm.querySelector('[type="submit"]');
      const waitlistMsg = $('#waitlistMsg');
      let waitlistSubmitting = false;
      /** @type {AbortController | null} */
      let waitlistRequestController = null;

      signal.addEventListener(
        'abort',
        () => {
          if (waitlistRequestController) {
            waitlistRequestController.abort();
            waitlistRequestController = null;
          }
        },
        { once: true }
      );

      if (waitlistEmailInput && waitlistMsg) {
        waitlistEmailInput.addEventListener(
          'input',
          () => {
            waitlistMsg.classList.remove('error');
          },
          { signal }
        );
      }

      waitlistForm.addEventListener(
        'submit',
        async (e) => {
          e.preventDefault();
          if (waitlistEmailInput) {
            waitlistEmailInput.value = waitlistEmailInput.value.trim();
          }
          if (!waitlistForm.reportValidity()) return;

          const email = waitlistEmailInput ? waitlistEmailInput.value : '';
          const targetEmail = waitlistForm.dataset.mailto || 'hello@tokenflow.ai';
          const mode = waitlistForm.dataset.mode || 'earlyaccess_api';

          if (mode === 'mailto') {
            if (waitlistMsg) {
              waitlistMsg.classList.remove('error', 'success');
              waitlistMsg.textContent =
                'Send the draft in your mail app or email ' + targetEmail + ' directly.';
            }
            window.location.href =
              'mailto:' +
              encodeURIComponent(targetEmail) +
              '?subject=' +
              encodeURIComponent('TokenFlow waitlist request') +
              '&body=' +
              encodeURIComponent('Please add me to the TokenFlow launch waitlist.\nEmail: ' + email);
            return;
          }

          if (waitlistSubmitting) return;

          const apiUrl =
            waitlistForm.dataset.apiUrl ||
            'https://amis-wifi-backend-947027167514.us-central1.run.app/api/v1/earlyaccess';
          const productName = waitlistForm.dataset.productName || 'tokenflow';
          const originalBtnLabel = waitlistSubmitBtn ? waitlistSubmitBtn.textContent : '';

          if (waitlistRequestController) {
            waitlistRequestController.abort();
          }
          const requestController = new AbortController();
          waitlistRequestController = requestController;
          waitlistSubmitting = true;

          if (waitlistSubmitBtn) {
            waitlistSubmitBtn.disabled = true;
            waitlistSubmitBtn.setAttribute('aria-busy', 'true');
            if (waitlistForm.dataset.btnSubmitting) {
              waitlistSubmitBtn.textContent = waitlistForm.dataset.btnSubmitting;
            }
          }
          if (waitlistMsg) {
            waitlistMsg.classList.remove('error', 'success');
            waitlistMsg.textContent = waitlistForm.dataset.msgSubmitting || 'Submitting...';
          }

          try {
            const response = await fetch(apiUrl, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                user_email: email,
                product_name: productName,
              }),
              signal: requestController.signal,
            });

            let payload = null;
            try {
              payload = await response.json();
            } catch {
              payload = null;
            }

            if (requestController.signal.aborted) return;

            if (response.ok) {
              if (waitlistMsg) {
                waitlistMsg.classList.remove('error');
                waitlistMsg.classList.add('success');
                waitlistMsg.textContent =
                  waitlistForm.dataset.msgSuccess || "You're on the TokenFlow waitlist.";
              }
              waitlistForm.reset();
            } else {
              const serverMessage =
                payload && typeof payload === 'object'
                  ? [payload.message, payload.detail, payload.error].find(
                      (val) => typeof val === 'string' && val.trim().length > 0
                    )
                  : '';
              if (waitlistMsg) {
                waitlistMsg.classList.remove('success');
                waitlistMsg.classList.add('error');
                waitlistMsg.textContent =
                  serverMessage ||
                  waitlistForm.dataset.msgError ||
                  'Unable to submit right now. Please try again or email ' + targetEmail + '.';
              }
            }
          } catch (err) {
            if (err && err.name === 'AbortError') return;
            if (waitlistMsg) {
              waitlistMsg.classList.remove('success');
              waitlistMsg.classList.add('error');
              waitlistMsg.textContent =
                waitlistForm.dataset.msgError ||
                'Unable to submit right now. Please try again or email ' + targetEmail + '.';
            }
          } finally {
            if (waitlistRequestController === requestController) {
              waitlistRequestController = null;
              waitlistSubmitting = false;
              if (waitlistSubmitBtn) {
                waitlistSubmitBtn.disabled = false;
                waitlistSubmitBtn.removeAttribute('aria-busy');
                waitlistSubmitBtn.textContent = originalBtnLabel;
              }
            }
          }
        },
        { signal }
      );
    }

    const cesForm = $('#cesForm');
    if (cesForm) {
      cesForm.addEventListener(
        'submit',
        (e) => {
          e.preventDefault();
          if (!cesForm.reportValidity()) return;
          const emailInput = cesForm.querySelector('[type="email"]');
          const email = emailInput ? emailInput.value.trim() : '';
          const targetEmail = cesForm.dataset.mailto || 'hello@tokenflow.ai';
          const nameInput = cesForm.querySelector('[type="text"]');
          const body =
            'Please arrange a product demo during CES 2027.\nName: ' +
            (nameInput ? nameInput.value.trim() : '');
          const msg = $('#cesFormMsg');
          if (msg) {
            msg.textContent =
              'Send the draft in your mail app or email ' + targetEmail + ' directly.';
          }
          window.location.href =
            'mailto:' +
            encodeURIComponent(targetEmail) +
            '?subject=' +
            encodeURIComponent('TokenFlow CES 2027 demo request') +
            '&body=' +
            encodeURIComponent(body + '\nEmail: ' + email);
        },
        { signal }
      );
    }

    /* Native dialogs & video player */
    const player = $('#player');
    const playerVideo = player ? player.querySelector('video') : null;

    document.addEventListener(
      'click',
      (event) => {
        const button = event.target.closest('button,[data-open]');
        if (!button) return;
        const { open, film: filmId, close } = button.dataset;
        if (close !== undefined) {
          const dlg = button.closest('dialog');
          if (dlg) dlg.close();
          return;
        }
        if (open) {
          const targetDialog = document.getElementById(open);
          if (targetDialog && typeof targetDialog.showModal === 'function') {
            event.preventDefault();
            if (!targetDialog.open) targetDialog.showModal();
            targetDialog.scrollTop = 0;
          }
        }
        if (filmId && player && playerVideo) {
          const src = clip(filmId);
          if (!src) return;
          player.setAttribute('aria-label', button.getAttribute('aria-label') || 'Product film');
          playerVideo.preload = 'auto';
          playerVideo.src = src;
          if (!player.open) player.showModal();
          playerVideo.play().catch(() => {});
        }
      },
      { signal }
    );

    if (player && playerVideo) {
      player.addEventListener(
        'close',
        () => {
          playerVideo.pause();
          playerVideo.removeAttribute('src');
          playerVideo.load();
        },
        { signal }
      );
    }

    for (const panel of document.querySelectorAll('dialog')) {
      panel.addEventListener(
        'click',
        (event) => {
          if (event.target !== panel) return;
          const r = panel.getBoundingClientRect();
          if (
            event.clientX < r.left ||
            event.clientX > r.right ||
            event.clientY < r.top ||
            event.clientY > r.bottom
          ) {
            panel.close();
          }
        },
        { signal }
      );
    }

    /* Mobile showcase app switcher + horizontal device swipe carousel */
    const apps = Array.from(document.querySelectorAll('[data-app]'));
    const examples = Array.from(document.querySelectorAll('.devices'));
    const deviceBtns = Array.from(document.querySelectorAll('[data-device]'));
    const mobileCarouselQuery = window.matchMedia('(max-width: 1000px)');
    let activeDevice = 1;
    let syncingDeviceScroll = false;
    let lastViewportWidth = window.innerWidth;

    function updateDeviceButtons(index) {
      activeDevice = index;
      deviceBtns.forEach((btn, i) => {
        btn.setAttribute('aria-pressed', String(i === index));
      });
    }

    function getVisibleExample() {
      return examples.find((el) => !el.hidden) || examples[0] || null;
    }

    function centerDevice(example, index, instant) {
      if (!example || !mobileCarouselQuery.matches) return;
      const scroller = example.querySelector('.devices-inner');
      if (!scroller) return;
      const cards = Array.from(scroller.children);
      const target = cards[index];
      if (!target) return;
      const scrollerRect = scroller.getBoundingClientRect();
      if (!scrollerRect.width) return;
      const targetRect = target.getBoundingClientRect();
      const delta =
        targetRect.left + targetRect.width / 2 - (scrollerRect.left + scrollerRect.width / 2);
      if (Math.abs(delta) < 1) return;
      syncingDeviceScroll = true;
      const immediate = instant || reduce.matches;
      scroller.scrollTo({
        left: scroller.scrollLeft + delta,
        behavior: immediate ? 'instant' : 'smooth',
      });
      if (deviceScrollTimer !== null) clearTimeout(deviceScrollTimer);
      deviceScrollTimer = window.setTimeout(
        () => {
          syncingDeviceScroll = false;
          deviceScrollTimer = null;
        },
        immediate ? 50 : 420
      );
    }

    function showApp(index) {
      apps.forEach((el, i) => {
        el.setAttribute('aria-pressed', String(i === index));
        if (examples[i]) {
          examples[i].hidden = i !== index;
          examples[i].classList.toggle('live', i === index);
        }
      });
      centerDevice(examples[index], activeDevice, true);
    }
    apps.forEach((el, i) => {
      el.addEventListener('click', () => showApp(i), { signal });
      el.addEventListener(
        'keydown',
        (e) => {
          if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
          e.preventDefault();
          const n = (i + apps.length + (e.key === 'ArrowRight' ? 1 : -1)) % apps.length;
          apps[n].focus();
          showApp(n);
        },
        { signal }
      );
    });

    examples.forEach((example) => {
      const scroller = example.querySelector('.devices-inner');
      if (!scroller) return;
      let scrollRaf = 0;
      scroller.addEventListener(
        'scroll',
        () => {
          if (syncingDeviceScroll || !mobileCarouselQuery.matches || example.hidden) return;
          if (scrollRaf) return;
          scrollRaf = requestAnimationFrame(() => {
            scrollRaf = 0;
            const scrollerRect = scroller.getBoundingClientRect();
            if (!scrollerRect.width) return;
            const center = scrollerRect.left + scrollerRect.width / 2;
            const cards = Array.from(scroller.children);
            let closest = activeDevice;
            let bestDist = Infinity;
            cards.forEach((card, idx) => {
              const r = card.getBoundingClientRect();
              const dist = Math.abs(r.left + r.width / 2 - center);
              if (dist < bestDist) {
                bestDist = dist;
                closest = idx;
              }
            });
            if (closest !== activeDevice) updateDeviceButtons(closest);
          });
        },
        { passive: true, signal }
      );

      Array.from(scroller.children).forEach((card, idx) => {
        card.addEventListener(
          'click',
          (e) => {
            if (!mobileCarouselQuery.matches || idx === activeDevice) return;
            if (e.target.closest('button, a')) return;
            updateDeviceButtons(idx);
            centerDevice(example, idx, false);
          },
          { signal }
        );
      });
    });

    deviceBtns.forEach((btn, i) => {
      btn.addEventListener(
        'click',
        () => {
          updateDeviceButtons(i);
          centerDevice(getVisibleExample(), i, false);
        },
        { signal }
      );
      btn.addEventListener(
        'keydown',
        (e) => {
          if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
          e.preventDefault();
          const n = (i + deviceBtns.length + (e.key === 'ArrowRight' ? 1 : -1)) % deviceBtns.length;
          deviceBtns[n].focus();
          updateDeviceButtons(n);
          centerDevice(getVisibleExample(), n, false);
        },
        { signal }
      );
    });

    centerDevice(getVisibleExample(), activeDevice, true);
    mobileCarouselQuery.addEventListener(
      'change',
      () => {
        if (mobileCarouselQuery.matches) {
          centerDevice(getVisibleExample(), activeDevice, true);
        }
      },
      { signal }
    );
    window.addEventListener(
      'resize',
      () => {
        if (window.innerWidth === lastViewportWidth) return;
        lastViewportWidth = window.innerWidth;
        if (mobileCarouselQuery.matches) {
          centerDevice(getVisibleExample(), activeDevice, true);
        }
      },
      { passive: true, signal }
    );

    const showcaseEl = $('.showcase');
    if (apps.length > 0 && showcaseEl) {
      const enterObs = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            const visibleDemo = examples.find((el) => !el.hidden);
            if (visibleDemo) visibleDemo.classList.add('live');
            enterObs.disconnect();
          }
        },
        { threshold: 0.2 }
      );
      enterObs.observe(showcaseEl);
      observers.push(enterObs);
    }

    /* Hero reveal video + Software carousel controller */
    const heroVideo = $('#reveal');
    const replayBtn = $('#replay');
    const rail = $('.rail');
    const cycleBtn = $('#cycle');
    const slides = Array.from(document.querySelectorAll('.scene'));
    const selectors = Array.from(document.querySelectorAll('[data-view]'));

    if (heroVideo) {
      heroVideo.defaultMuted = true;
      heroVideo.muted = true;
      heroVideo.playsInline = true;
      heroVideo.setAttribute('muted', '');
      heroVideo.setAttribute('playsinline', '');
      heroVideo.setAttribute('webkit-playsinline', '');

      pickResponsivePoster(heroVideo);
      window.addEventListener('resize', () => pickResponsivePoster(heroVideo), {
        passive: true,
        signal,
      });

      const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      let userPaused = motionQuery.matches || Boolean(navigator.connection && navigator.connection.saveData);
      let blockedAutoplay = false;
      let rotating = !motionQuery.matches;
      let heroVisible = true;
      let railVisible = false;
      let idx = 0;

      function setTransportState(button, action) {
        if (!button) return;
        button.dataset.state = action;
        button.title = button.dataset[action] || action;
        button.setAttribute('aria-label', button.title);
      }

      function syncReplayButton() {
        const isPlaying = !userPaused && !blockedAutoplay && !heroVideo.ended;
        setTransportState(
          replayBtn,
          isPlaying ? 'pause' : heroVideo.ended ? 'play' : 'resume'
        );
      }

      function ensureHeroVideoSrc() {
        if (
          (heroVideo.hasAttribute('src') && heroVideo.getAttribute('src')) ||
          heroVideo.querySelector('source[src]')
        ) {
          return true;
        }
        const useSmall = window.matchMedia('(max-width: 700px) and (orientation: portrait)').matches;
        const src =
          (useSmall ? clip('reveal-small') : clip('reveal')) ||
          clip('reveal') ||
          clip('reveal-small');
        if (!src) return false;
        heroVideo.preload = 'auto';
        heroVideo.muted = true;
        heroVideo.defaultMuted = true;
        heroVideo.playsInline = true;
        heroVideo.src = src;
        return true;
      }

      function attemptHeroPlay() {
        if (userPaused || heroVideo.ended) return;
        if (!ensureHeroVideoSrc()) return;
        heroVideo.defaultMuted = true;
        heroVideo.muted = true;
        heroVideo.playsInline = true;
        heroVideo.autoplay = true;
        if (!heroVideo.paused && !heroVideo.ended && heroVideo.currentTime > 0 && heroVideo.readyState >= 3) {
          return;
        }
        const playPromise = heroVideo.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              blockedAutoplay = false;
              syncReplayButton();
            })
            .catch((err) => {
              if (err && err.name === 'AbortError') return;
              blockedAutoplay = true;
              syncReplayButton();
            });
        }
      }

      function updateMedia() {
        const active = !document.hidden && !document.querySelector('dialog[open]');
        if (active && heroVisible && !userPaused && !heroVideo.ended) {
          attemptHeroPlay();
        } else {
          heroVideo.autoplay = false;
          heroVideo.pause();
        }

        syncReplayButton();
        setTransportState(cycleBtn, rotating ? 'pause' : 'resume');

        if (slideTimer !== null) {
          clearTimeout(slideTimer);
          slideTimer = null;
        }
        if (active && railVisible && rotating && slides.length > 1) {
          slideTimer = window.setTimeout(() => go((idx + 1) % slides.length), 6200);
        }
      }

      function markHeroPlaying() {
        blockedAutoplay = false;
        syncReplayButton();
        if (film && (heroVideo.currentTime > 0 || heroVideo.readyState >= 2)) {
          film.classList.add('is-playing');
        }
      }

      heroVideo.addEventListener('playing', markHeroPlaying, { signal });
      heroVideo.addEventListener(
        'timeupdate',
        () => {
          if (heroVideo.currentTime > 0) markHeroPlaying();
        },
        { signal }
      );
      if (!heroVideo.paused && heroVideo.currentTime > 0 && film) {
        film.classList.add('is-playing');
      }

      function retryHeroPlayIfReady() {
        const active = !document.hidden && !document.querySelector('dialog[open]');
        if (
          active &&
          !userPaused &&
          heroVisible &&
          !heroVideo.ended &&
          (heroVideo.paused || heroVideo.currentTime === 0)
        ) {
          attemptHeroPlay();
        }
      }

      for (const ev of ['loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough']) {
        heroVideo.addEventListener(ev, retryHeroPlayIfReady, { signal });
      }
      for (const ev of ['load', 'pageshow']) {
        window.addEventListener(ev, retryHeroPlayIfReady, { passive: true, signal });
      }

      heroVideo.addEventListener(
        'ended',
        () => {
          updateMedia();
        },
        { signal }
      );

      function unlockHeroAutoplay(event) {
        if (!blockedAutoplay || userPaused || !heroVisible || heroVideo.ended) return;
        if (replayBtn && event.target && event.target.closest('#replay')) return;
        blockedAutoplay = false;
        updateMedia();
      }
      for (const ev of ['touchstart', 'pointerdown', 'click']) {
        document.addEventListener(ev, unlockHeroAutoplay, { passive: true, signal });
      }
      window.addEventListener('scroll', unlockHeroAutoplay, { passive: true, signal });

      heroRetryTimer = window.setTimeout(() => {
        heroRetryTimer = null;
        retryHeroPlayIfReady();
      }, 1200);

      const restartFilmBtn = $('.restart-film');
      if (restartFilmBtn) {
        restartFilmBtn.addEventListener(
          'click',
          () => {
            window.scrollTo({ top: 0, behavior: 'instant' });
            blockedAutoplay = false;
            userPaused = false;
            heroVideo.currentTime = 0;
            updateMedia();
          },
          { signal }
        );
      }

      if (replayBtn) {
        replayBtn.addEventListener(
          'click',
          () => {
            if (heroVideo.ended) {
              heroVideo.currentTime = 0;
              blockedAutoplay = false;
              userPaused = false;
            } else if (blockedAutoplay) {
              blockedAutoplay = false;
              userPaused = false;
            } else {
              userPaused = !userPaused;
            }
            updateMedia();
          },
          { signal }
        );
      }

      if (cycleBtn) {
        cycleBtn.addEventListener(
          'click',
          () => {
            rotating = !rotating;
            updateMedia();
          },
          { signal }
        );
      }

      function selectSlide(i) {
        idx = i;
        selectors.forEach((button, n) => {
          button.setAttribute('aria-pressed', String(n === i));
          if (slides[n]) slides[n].classList.toggle('current', n === i && railVisible);
        });
      }

      function go(i) {
        if (!rail || slides.length < 2) return;
        const step = slides[1].offsetLeft - slides[0].offsetLeft;
        rail.scrollTo({
          left: i * step,
          behavior: motionQuery.matches || Math.abs(i - idx) > 1 ? 'instant' : 'smooth',
        });
        selectSlide(i);
        updateMedia();
      }

      function stopRotation() {
        rotating = false;
        updateMedia();
      }

      selectors.forEach((button, i) => {
        button.addEventListener(
          'click',
          () => {
            stopRotation();
            go(i);
          },
          { signal }
        );
      });

      if (rail && slides.length >= 2) {
        rail.addEventListener(
          'scroll',
          () => {
            const step = slides[1].offsetLeft - slides[0].offsetLeft;
            if (step <= 0) return;
            const n = Math.round(rail.scrollLeft / step);
            if (n !== idx && slides[n]) selectSlide(n);
          },
          { passive: true, signal }
        );
        rail.addEventListener('pointerdown', stopRotation, { signal });
        rail.addEventListener(
          'wheel',
          (e) => {
            if (Math.abs(e.deltaX) > 3) stopRotation();
          },
          { passive: true, signal }
        );

        const railObs = new IntersectionObserver(
          ([entry]) => {
            railVisible = entry.intersectionRatio > 0.32;
            selectSlide(idx);
            updateMedia();
          },
          { threshold: [0, 0.33] }
        );
        railObs.observe(rail);
        observers.push(railObs);
      }

      motionQuery.addEventListener(
        'change',
        () => {
          rotating = !motionQuery.matches;
          userPaused = motionQuery.matches;
          if (!userPaused) blockedAutoplay = false;
          updateMedia();
        },
        { signal }
      );

      const heroObs = new IntersectionObserver(([entry]) => {
        heroVisible = entry.isIntersecting;
        updateMedia();
      });
      heroObs.observe(heroVideo);
      observers.push(heroObs);

      const mutObs = new MutationObserver(updateMedia);
      mutObs.observe(document.body, {
        attributes: true,
        subtree: true,
        attributeFilter: ['open'],
      });
      observers.push(mutObs);

      document.addEventListener('visibilitychange', updateMedia, { signal });
      updateMedia();
    }

    queuePaint();
    window.dispatchEvent(new Event('resize'));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHome, { once: true });
  } else {
    initHome();
  }

  document.addEventListener('shopify:section:load', initHome);
})();
