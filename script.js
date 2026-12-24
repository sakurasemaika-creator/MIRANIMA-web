/* MIRANIMA — page behaviour: config, header, menu, language switcher, section state, name motion, NIARIM reel. */
(() => {
  const config = window.MIRANIMA_CONFIG || {};
  const root = document.documentElement;

  /* ---------- Official addresses and links from site.config.js ---------- */
  document.querySelectorAll('[data-email]').forEach((link) => {
    const address = config[link.dataset.email];
    if (!address) return;
    link.href = `mailto:${address}`;
    const text = link.querySelector('[data-email-text]') || (link.children.length ? null : link);
    if (text) text.textContent = address;
  });

  /* Captures and the store badges are hosted on the NIARIM site. If one cannot load, mark
     it so the stylesheet can show readable fallback text instead of a clipped alt or an
     empty phone frame. Error events do not bubble, so listen in the capture phase; also
     catch anything that already failed before this deferred script ran. */
  const markBroken = (img) => {
    const badge = img.closest('.nr-play-badge-link, .nr-ms-badge-link');
    if (badge) badge.classList.add('is-broken');
    const phone = img.closest('.phone');
    if (phone) phone.classList.add('is-broken');
  };
  document.addEventListener('error', (event) => {
    if (event.target instanceof HTMLImageElement) markBroken(event.target);
  }, true);
  document.querySelectorAll('.nr-play-badge, .nr-ms-badge, .phone img').forEach((img) => {
    if (img.complete && img.naturalWidth === 0 && img.currentSrc) markBroken(img);
  });

  const year = document.querySelector('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());

  /* ---------- Header border once the page has scrolled ---------- */
  const header = document.querySelector('[data-header]');
  if (header) {
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- Mobile menu ---------- */
  const menuBtn = document.querySelector('[data-menu-btn]');
  const menu = document.querySelector('[data-menu]');
  const menuLabel = document.querySelector('[data-menu-label]');
  const main = document.querySelector('#main');
  const footer = document.querySelector('.site-footer');
  /* While the menu is open the header stays visible for its close button, but the skip
     link and the brand behind it must not take focus (the page they point at is inert). */
  const behindMenu = [main, footer, document.querySelector('.skip-link'), document.querySelector('.site-header .brand')];

  const setMenu = (open, { restoreFocus = true } = {}) => {
    if (!menuBtn || !menu) return;
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    if (menuLabel) menuLabel.textContent = open ? (menuBtn.dataset.labelClose || 'Close') : (menuBtn.dataset.labelOpen || 'Menu');
    root.classList.toggle('menu-open', open);
    behindMenu.forEach((el) => { if (el) el.inert = open; });
    if (open) {
      const first = menu.querySelector('a');
      if (first) first.focus();
    } else if (restoreFocus) {
      menuBtn.focus();
    }
  };

  if (menuBtn && menu) {
    menuBtn.addEventListener('click', () => setMenu(menu.hidden));
    menu.addEventListener('click', (event) => {
      if (event.target.closest('a')) setMenu(false, { restoreFocus: false });
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !menu.hidden) setMenu(false);
    });
    window.matchMedia('(min-width: 861px)').addEventListener('change', (event) => {
      if (event.matches && !menu.hidden) setMenu(false, { restoreFocus: false });
    });
  }

  /* ---------- Language switcher (a <details> element, so it also works without JS) ---------- */
  const langMenus = [...document.querySelectorAll('[data-lang]')];
  if (langMenus.length) {
    document.addEventListener('click', (event) => {
      langMenus.forEach((menuEl) => { if (menuEl.open && !menuEl.contains(event.target)) menuEl.open = false; });
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      langMenus.forEach((menuEl) => {
        if (!menuEl.open) return;
        menuEl.open = false;
        const summary = menuEl.querySelector('summary');
        if (summary) summary.focus();
      });
    });
  }

  /* ---------- Name: the word parts along the mirror axis when it comes into view ---------- */
  const diagram = document.querySelector('[data-name-diagram]');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (diagram && 'IntersectionObserver' in window && !reduceMotion) {
    const rect = diagram.getBoundingClientRect();
    const alreadyPassed = rect.bottom < window.innerHeight * 0.5; // e.g. reloaded further down the page
    if (!alreadyPassed) {
      diagram.classList.add('is-joined');
      const split = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        requestAnimationFrame(() => diagram.classList.remove('is-joined'));
        split.disconnect();
      }, { threshold: 0.6 });
      split.observe(diagram);
    }
  }

  /* ---------- Current section in the header navigation ---------- */
  const navLinks = [...document.querySelectorAll('[data-nav]')];
  if ('IntersectionObserver' in window && navLinks.length) {
    const sections = navLinks
      .map((link) => document.querySelector(link.getAttribute('href')))
      .filter(Boolean);
    const visible = new Map();
    const update = () => {
      let current = null;
      sections.forEach((section) => { if (visible.get(section)) current = section; });
      navLinks.forEach((link) => {
        const active = current && link.getAttribute('href') === `#${current.id}`;
        if (active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    };
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => visible.set(entry.target, entry.isIntersecting));
      update();
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach((section) => observer.observe(section));
  }

  /* ---------- NIARIM reel: position indicator on small screens ---------- */
  const scroller = document.querySelector('[data-reel-scroller]');
  const controls = document.querySelector('[data-reel-controls]');
  if (scroller && controls) {
    const frames = [...scroller.querySelectorAll('.frame')];
    const dots = [...controls.querySelectorAll('.reel-dots i')];
    const current = controls.querySelector('[data-reel-current]');
    let ticking = false;

    const sync = () => {
      ticking = false;
      const overflow = scroller.scrollWidth > scroller.clientWidth + 4;
      controls.hidden = !overflow;
      /* Keyboard-scrolling the strip only makes sense while it actually overflows;
         on a wide screen it is a plain grid and must not be a dead tab stop. */
      scroller.tabIndex = overflow ? 0 : -1;
      if (!overflow) return;
      const start = scroller.getBoundingClientRect().left;
      let index = 0;
      let best = Infinity;
      frames.forEach((frame, i) => {
        const distance = Math.abs(frame.getBoundingClientRect().left - start - parseFloat(getComputedStyle(scroller).scrollPaddingLeft || 0));
        if (distance < best) { best = distance; index = i; }
      });
      if (scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 4) index = frames.length - 1;
      dots.forEach((dot, i) => dot.classList.toggle('is-active', i === index));
      if (current) current.textContent = String(index + 1).padStart(2, '0');
    };
    const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(sync); } };
    scroller.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    sync();
  }

  /* ---------- Soft reveal (700ms, staggered) + capture lightbox ---------- */
  const revealTargets = [...document.querySelectorAll('.sec-head, .name-figure, .meaning, .product-intro, .flipbook, .frame, .studio-grid, .contact-grid, .mail')];
  if (!reduceMotion && 'IntersectionObserver' in window) {
    revealTargets.forEach((el, i) => { el.classList.add('rv'); el.style.transitionDelay = `${(i % 3) * 90}ms`; });
    const rvObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => { if (entry.isIntersecting) { entry.target.classList.add('is-in'); rvObserver.unobserve(entry.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    revealTargets.forEach((el) => rvObserver.observe(el));
  }
  const dialog = document.querySelector('[data-capture-dialog]');
  const reel = document.querySelector('[data-reel]');
  if (dialog && reel && typeof dialog.showModal === 'function') {
    const imgs = [...reel.querySelectorAll('.phone img')];
    const dialogImg = dialog.querySelector('[data-capture-img]');
    const caption = dialog.querySelector('[data-capture-caption]');
    const count = dialog.querySelector('[data-capture-count]');
    let index = 0; let trigger = null;
    const show = (i) => {
      index = ((i % imgs.length) + imgs.length) % imgs.length;
      dialogImg.src = imgs[index].currentSrc || imgs[index].src;
      dialogImg.alt = imgs[index].alt;
      caption.textContent = imgs[index].alt;
      count.textContent = `${String(index + 1).padStart(2, '0')} / ${String(imgs.length).padStart(2, '0')}`;
    };
    imgs.forEach((img, i) => {
      const phone = img.closest('.phone');
      if (!phone || phone.classList.contains('is-broken')) return;
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'capture-open';
      button.setAttribute('aria-label', `${reel.dataset.enlargeLabel || 'Enlarge'}: ${img.alt}`);
      phone.insertBefore(button, phone.firstChild);
      button.appendChild(phone.querySelector('picture') || img);
      button.addEventListener('click', () => { trigger = button; show(i); dialog.showModal(); });
    });
    dialog.querySelector('[data-capture-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') { event.preventDefault(); show(index + 1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); show(index - 1); }
    });
    dialog.addEventListener('close', () => { if (trigger) trigger.focus(); });
  }
})();
