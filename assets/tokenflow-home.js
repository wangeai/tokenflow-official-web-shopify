(function () {
  'use strict';

  /** @type {AbortController | null} */
  let controller = null;
  /** @type {Array<{ disconnect: () => void }>} */
  let observers = [];
  /** @type {number | null} */
  let slideTimer = null;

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
  }

  function pickResponsivePoster(videoEl) {
    if (!videoEl) return;
    const effectiveWidth = window.innerWidth * Math.min(window.devicePixelRatio || 1, 2);
    let chosen = videoEl.dataset.posterMd;
    if (effectiveWidth <= 640 && videoEl.dataset.posterSm) chosen = videoEl.dataset.posterSm;
    else if (effectiveWidth <= 1100 && videoEl.dataset.posterMd) chosen = videoEl.dataset.posterMd;
    else if (effectiveWidth <= 1800 && videoEl.dataset.posterLg) chosen = videoEl.dataset.posterLg;
    else if (videoEl.dataset.posterXl) chosen = videoEl.dataset.posterXl;

    if (chosen && videoEl.getAttribute('poster') !== chosen) {
      videoEl.setAttribute('poster', chosen);
    }
  }

  function initHome() {
    cleanup();
    controller = new AbortController();
    const { signal } = controller;

    const $ = (s) => document.querySelector(s);
    const clip = (id) => {
      const tpl = $('#media-' + id);
      return tpl && tpl.content && tpl.content.firstElementChild ? tpl.content.firstElementChild.src : '';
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

    /* Mailto draft forms (waitlist & CES) */
    for (const id of ['waitlistForm', 'cesForm']) {
      const form = $('#' + id);
      if (!form) continue;
      form.addEventListener(
        'submit',
        (e) => {
          e.preventDefault();
          if (!form.reportValidity()) return;
          const emailInput = form.querySelector('[type="email"]');
          const email = emailInput ? emailInput.value : '';
          const targetEmail = form.dataset.mailto || 'hello@tokenflow.ai';
          const booking = id === 'cesForm';
          const subject = booking ? 'TokenFlow CES 2027 demo request' : 'TokenFlow waitlist request';
          const nameInput = form.querySelector('[type="text"]');
          const body = booking
            ? 'Please arrange a product demo during CES 2027.\nName: ' + (nameInput ? nameInput.value : '')
            : 'Please add me to the TokenFlow launch waitlist.';
          const msg = $(booking ? '#cesFormMsg' : '#waitlistMsg');
          if (msg) {
            msg.textContent =
              'Send the draft in your mail app or email ' + targetEmail + ' directly.';
          }
          window.location.href =
            'mailto:' +
            encodeURIComponent(targetEmail) +
            '?subject=' +
            encodeURIComponent(subject) +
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

    /* Mobile showcase app switcher */
    const apps = Array.from(document.querySelectorAll('[data-app]'));
    const examples = Array.from(document.querySelectorAll('.devices'));
    function showApp(index) {
      apps.forEach((el, i) => {
        el.setAttribute('aria-pressed', String(i === index));
        if (examples[i]) {
          examples[i].hidden = i !== index;
          examples[i].classList.toggle('live', i === index);
        }
      });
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
      pickResponsivePoster(heroVideo);
      window.addEventListener('resize', () => pickResponsivePoster(heroVideo), {
        passive: true,
        signal,
      });

      const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      let playing = !motionQuery.matches && !(navigator.connection && navigator.connection.saveData);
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

      function updateMedia() {
        const active = !document.hidden && !document.querySelector('dialog[open]');
        if (active && heroVisible && playing) {
          if (!heroVideo.hasAttribute('src')) {
            const useSmall = window.matchMedia('(max-width: 700px) and (orientation: portrait)').matches;
            const src = useSmall ? clip('reveal-small') : clip('reveal');
            if (src) heroVideo.src = src;
          }
          heroVideo.play().catch((err) => {
            if (err && err.name !== 'AbortError') {
              playing = false;
              setTransportState(replayBtn, 'play');
            }
          });
        } else {
          heroVideo.pause();
        }

        setTransportState(
          replayBtn,
          playing ? 'pause' : heroVideo.ended || !heroVideo.currentTime ? 'play' : 'resume'
        );
        setTransportState(cycleBtn, rotating ? 'pause' : 'resume');

        if (slideTimer !== null) {
          clearTimeout(slideTimer);
          slideTimer = null;
        }
        if (active && railVisible && rotating && slides.length > 1) {
          slideTimer = window.setTimeout(() => go((idx + 1) % slides.length), 6200);
        }
      }

      heroVideo.addEventListener(
        'ended',
        () => {
          playing = false;
          updateMedia();
        },
        { signal }
      );

      const restartFilmBtn = $('.restart-film');
      if (restartFilmBtn) {
        restartFilmBtn.addEventListener(
          'click',
          () => {
            window.scrollTo({ top: 0, behavior: 'instant' });
            heroVideo.currentTime = 0;
            playing = true;
            updateMedia();
          },
          { signal }
        );
      }

      if (replayBtn) {
        replayBtn.addEventListener(
          'click',
          () => {
            if (heroVideo.ended) heroVideo.currentTime = 0;
            playing = !playing;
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
          playing = rotating && !heroVideo.ended;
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

    /* Unwrap reader-detail wrappers now that JS dialogs are active */
    for (const wrapper of document.querySelectorAll('.reader-detail')) {
      const dialog = wrapper.querySelector('dialog');
      if (dialog) wrapper.replaceWith(dialog);
    }

    document.documentElement.classList.remove('reader');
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
