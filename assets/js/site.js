/* AVM Interiors — shared behaviour for every page.
 *
 *  - theme toggle (persisted in localStorage, drives the `.dark` class)
 *  - mobile nav drawer
 *  - back-to-top button
 *  - scroll reveals
 *  - home page: scroll-driven 0% -> 100% interior transformation
 *  - about page: hero crossfade carousel
 *  - contact page: form handoff to WhatsApp / email
 */
(function () {
  'use strict';

  var clamp01 = function (n) {
    return Math.min(1, Math.max(0, n));
  };

  /* ----------------------------------------------------------------------- *
   * Theme toggle
   * ----------------------------------------------------------------------- */
  var ICON_SUN =
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"' +
    ' stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' +
    ' class="lucide lucide-sun h-4 w-4" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle>' +
    '<path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path>' +
    '<path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path>' +
    '<path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path></svg>';

  var ICON_MOON =
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"' +
    ' stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' +
    ' class="lucide lucide-moon h-4 w-4" aria-hidden="true"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472' +
    'c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"></path></svg>';

  function readTheme() {
    try {
      return localStorage.getItem('theme') || 'dark';
    } catch (err) {
      return 'dark';
    }
  }

  function applyTheme(theme) {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('theme', theme);
    } catch (err) {
      /* private mode — the class is still applied for this session */
    }
    var icon = theme === 'dark' ? ICON_SUN : ICON_MOON;
    var label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
    Array.prototype.forEach.call(document.querySelectorAll('[data-theme-toggle]'), function (btn) {
      btn.innerHTML = icon;
      btn.setAttribute('aria-label', label);
    });
  }

  function initTheme() {
    var current = readTheme();
    applyTheme(current);
    Array.prototype.forEach.call(document.querySelectorAll('[data-theme-toggle]'), function (btn) {
      btn.addEventListener('click', function () {
        current = readTheme() === 'dark' ? 'light' : 'dark';
        applyTheme(current);
      });
    });
  }

  /* ----------------------------------------------------------------------- *
   * Mobile navigation
   * ----------------------------------------------------------------------- */
  function initNav() {
    var button = document.querySelector('[data-nav-toggle]');
    var panel = document.querySelector('[data-nav-panel]');
    if (!button || !panel) return;

    var ICON_MENU =
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"' +
      ' stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"' +
      ' class="lucide lucide-menu h-5 w-5" aria-hidden="true"><path d="M4 5h16"></path>' +
      '<path d="M4 12h16"></path><path d="M4 19h16"></path></svg>';
    var ICON_X =
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"' +
      ' stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"' +
      ' class="lucide lucide-x h-5 w-5" aria-hidden="true"><path d="M18 6 6 18"></path>' +
      '<path d="m6 6 12 12"></path></svg>';

    var open = false;
    function set(next) {
      open = next;
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      button.innerHTML = open ? ICON_X : ICON_MENU;
      if (open) {
        panel.classList.remove('max-h-0', 'opacity-0');
        panel.classList.add('max-h-60', 'opacity-100');
      } else {
        panel.classList.remove('max-h-60', 'opacity-100');
        panel.classList.add('max-h-0', 'opacity-0');
      }
    }

    button.addEventListener('click', function () {
      set(!open);
    });
    Array.prototype.forEach.call(panel.querySelectorAll('a'), function (link) {
      link.addEventListener('click', function () {
        set(false);
      });
    });
    set(false);
  }

  /* ----------------------------------------------------------------------- *
   * Back to top
   * ----------------------------------------------------------------------- */
  function initBackToTop() {
    var button = document.querySelector('[data-back-to-top]');
    if (!button) return;
    function sync() {
      if (window.scrollY > 400) {
        button.classList.remove('pointer-events-none', 'opacity-0');
        button.classList.add('pointer-events-auto', 'opacity-100');
      } else {
        button.classList.remove('pointer-events-auto', 'opacity-100');
        button.classList.add('pointer-events-none', 'opacity-0');
      }
    }
    button.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    window.addEventListener('scroll', sync, { passive: true });
    sync();
  }

  /* ----------------------------------------------------------------------- *
   * Scroll reveals
   * ----------------------------------------------------------------------- */
  function initReveals() {
    var nodes = document.querySelectorAll('.reveal');
    if (!nodes.length) return;
    if (typeof IntersectionObserver !== 'function') {
      Array.prototype.forEach.call(nodes, function (el) {
        el.classList.add('is-visible');
      });
      return;
    }
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );
    Array.prototype.forEach.call(nodes, function (el) {
      observer.observe(el);
    });
  }

  /* ----------------------------------------------------------------------- *
   * Home — scroll-driven interior transformation
   *
   * The section is 500vh tall with a sticky viewport-height stage. Scroll
   * progress (0 -> 1) drives a left-to-right clip-path wipe; within the wipe,
   * the four later frames cross-fade in sequence so the space is progressively
   * built. The gold handle and the progress bar are both draggable.
   * ----------------------------------------------------------------------- */
  function initTransform() {
    var section = document.querySelector('[data-transform]');
    if (!section) return;

    var frame = section.querySelector('[data-transform-frame]');
    var clip = section.querySelector('[data-transform-clip]');
    var divider = section.querySelector('[data-transform-divider]');
    var handle = section.querySelector('[data-transform-handle]');
    var bar = section.querySelector('[data-transform-bar]');
    var barFill = section.querySelector('[data-transform-fill]');
    var layers = clip ? clip.querySelectorAll('img') : [];
    var stageCount = layers.length; // later frames; total = stageCount + 1

    var progress = 0;
    var overridden = false; // once dragged, stop following scroll
    var dragging = false;
    var target = 'frame';
    var pending = null;
    var raf = 0;

    function paint() {
      var pct = progress * 100;
      var fade = progress * stageCount;
      if (clip) clip.style.clipPath = 'inset(0 ' + (100 - pct) + '% 0 0)';
      for (var i = 0; i < layers.length; i++) {
        layers[i].style.opacity = String(clamp01(fade - i));
      }
      if (divider) divider.style.left = pct + '%';
      if (barFill) barFill.style.width = pct + '%';
      if (handle) {
        var show = progress < 0.995;
        handle.style.opacity = show ? '1' : '0';
        handle.style.pointerEvents = show ? 'auto' : 'none';
      }
    }

    function fromScroll() {
      raf = 0;
      if (overridden) return;
      var rect = section.getBoundingClientRect();
      var travel = rect.height - window.innerHeight;
      progress = clamp01(travel > 0 ? -rect.top / travel : 0);
      paint();
    }

    function schedule() {
      if (!raf) raf = requestAnimationFrame(fromScroll);
    }

    function setFromClientX(clientX) {
      var node = target === 'bar' ? bar : frame;
      if (!node) return;
      var rect = node.getBoundingClientRect();
      if (rect.width <= 0) return;
      overridden = true;
      progress = clamp01((clientX - rect.left) / rect.width);
      paint();
    }

    function setTransitions(on) {
      [clip, divider].forEach(function (node) {
        if (!node) return;
        node.classList.toggle('transition-[left,width,clip-path]', on);
        node.classList.toggle('duration-200', on);
        node.classList.toggle('ease-out', on);
      });
      if (barFill) {
        barFill.classList.toggle('transition-[width]', on);
        barFill.classList.toggle('duration-150', on);
        barFill.classList.toggle('ease-out', on);
      }
    }

    function beginDrag(which) {
      return function (event) {
        target = which;
        event.preventDefault();
        event.stopPropagation();
        pending = null;
        dragging = true;
        setTransitions(false);
        setFromClientX(event.clientX);
      };
    }

    if (frame) {
      frame.addEventListener('pointerdown', function (event) {
        if (dragging) return;
        if (event.pointerType === 'mouse') {
          beginDrag('frame')(event);
          return;
        }
        // Touch: wait to see whether this is a horizontal drag or a page scroll.
        pending = { x: event.clientX, y: event.clientY, id: event.pointerId };
      });
    }
    if (handle) handle.addEventListener('pointerdown', beginDrag('frame'));
    if (bar) bar.addEventListener('pointerdown', beginDrag('bar'));

    window.addEventListener(
      'pointermove',
      function (event) {
        if (!dragging && pending && event.pointerId === pending.id) {
          var dx = event.clientX - pending.x;
          var dy = event.clientY - pending.y;
          if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
            pending = null;
            target = 'frame';
            dragging = true;
            setTransitions(false);
            try {
              if (frame) frame.setPointerCapture(event.pointerId);
            } catch (err) {
              /* capture is best-effort */
            }
          } else if (Math.abs(dy) > 8) {
            pending = null;
            return;
          } else {
            return;
          }
        }
        if (dragging) {
          if (event.cancelable) event.preventDefault();
          setFromClientX(event.clientX);
        }
      },
      { passive: false }
    );

    function endDrag() {
      pending = null;
      if (dragging) {
        dragging = false;
        setTransitions(true);
      }
    }
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    fromScroll();
  }

  /* ----------------------------------------------------------------------- *
   * About — hero crossfade carousel
   * ----------------------------------------------------------------------- */
  function initHeroCarousel() {
    var root = document.querySelector('[data-hero-carousel]');
    if (!root) return;
    var slides = root.querySelectorAll('[data-hero-slide]');
    var dots = root.querySelectorAll('[data-hero-dot]');
    if (slides.length < 2) return;

    var index = 0;
    function show(next) {
      index = next % slides.length;
      Array.prototype.forEach.call(slides, function (slide, i) {
        slide.classList.toggle('opacity-100', i === index);
        slide.classList.toggle('opacity-0', i !== index);
      });
      Array.prototype.forEach.call(dots, function (dot, i) {
        dot.classList.toggle('w-6', i === index);
        dot.classList.toggle('bg-[oklch(0.8_0.12_82)]', i === index);
        dot.classList.toggle('w-3', i !== index);
        dot.classList.toggle('bg-white/40', i !== index);
      });
    }
    show(0);
    setInterval(function () {
      show(index + 1);
    }, 5500);
  }

  /* ----------------------------------------------------------------------- *
   * Contact — send the enquiry through WhatsApp, with an email fallback.
   * A static site has no server, so the form composes a message and hands it
   * to whichever channel the visitor picked.
   * ----------------------------------------------------------------------- */
  function initContactForm() {
    var form = document.querySelector('[data-enquiry-form]');
    if (!form) return;
    var status = form.querySelector('[data-enquiry-status]');
    var whatsapp = form.getAttribute('data-whatsapp') || '';
    var email = form.getAttribute('data-email') || '';

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (typeof form.reportValidity === 'function' && !form.reportValidity()) return;

      var data = new FormData(form);
      var name = (data.get('name') || '').toString().trim();
      var phone = (data.get('phone') || '').toString().trim();
      var mail = (data.get('email') || '').toString().trim();
      var message = (data.get('message') || '').toString().trim();
      var channel = (data.get('channel') || 'whatsapp').toString();

      var lines = [
        'New enquiry from the AVM Interiors website',
        '',
        'Name: ' + name,
        'Phone: ' + phone,
      ];
      if (mail) lines.push('Email: ' + mail);
      lines.push('', message);
      var body = lines.join('\n');

      var url;
      if (channel === 'email' && email) {
        url =
          'mailto:' +
          email +
          '?subject=' +
          encodeURIComponent('Website enquiry — ' + (name || 'AVM Interiors')) +
          '&body=' +
          encodeURIComponent(body);
      } else {
        url = 'https://wa.me/' + whatsapp.replace(/[^0-9]/g, '') + '?text=' + encodeURIComponent(body);
      }

      window.open(url, channel === 'email' ? '_self' : '_blank', 'noopener');
      if (status) {
        status.textContent =
          channel === 'email'
            ? 'Opening your email app with the message ready to send.'
            : 'Opening WhatsApp with your message ready to send.';
        status.classList.remove('hidden');
      }
    });
  }

  function boot() {
    initTheme();
    initNav();
    initBackToTop();
    initReveals();
    initTransform();
    initHeroCarousel();
    initContactForm();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
