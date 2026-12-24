/* NutterX Technologies v0.2 - plain JavaScript (no framework, no build step) */
(function () {
  'use strict';

  var WHATSAPP_URL = 'https://wa.me/254758891491';

  var PACKAGES = {
    hotspot: {
      caption: 'Pay as you connect',
      defaultName: 'FREE 3 MINUTES',
      items: [
        { name: 'FREE 3 MINUTES', price: 'KSH 0', free: true },
        { name: '1 HR', price: 'KSH 10' },
        { name: '3 HRS', price: 'KSH 20' },
        { name: '6 HRS', price: 'KSH 30' },
        { name: '12 HRS', price: 'KSH 40' },
        { name: '24 HRS', price: 'KSH 50' },
        { name: '1 WEEK', price: 'KSH 250' },
        { name: '1 MONTH', price: 'KSH 600' }
      ]
    },
    family: {
      caption: 'Home connectivity',
      defaultName: '4 Mbps',
      items: [
        { name: '4 Mbps', price: 'KSH 800', suffix: '/ MONTH' },
        { name: '7 Mbps', price: 'KSH 1000', suffix: '/ MONTH' }
      ]
    }
  };

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $all(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }

  function openWhatsApp(message) {
    window.open(WHATSAPP_URL + '?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer');
  }

  /* WhatsApp buttons: <button data-wa="message"> */
  $all('[data-wa]').forEach(function (el) {
    el.addEventListener('click', function () {
      closeMenu();
      openWhatsApp(el.getAttribute('data-wa'));
    });
  });

  /* Mobile menu */
  var header = $('#site-header');
  var toggle = $('#menu-toggle');
  var mobileNav = $('#site-mobile-nav');
  var backdrop = $('#menu-backdrop');

  function setMenu(open) {
    header.classList.toggle('menu-open', open);
    mobileNav.hidden = !open;
    backdrop.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    $('[data-menu-icon="open"]', toggle).hidden = open;
    $('[data-menu-icon="close"]', toggle).hidden = !open;
  }
  function closeMenu() { setMenu(false); }

  toggle.addEventListener('click', function () { setMenu(mobileNav.hidden); });
  backdrop.addEventListener('click', closeMenu);
  $all('a', mobileNav).forEach(function (a) { a.addEventListener('click', closeMenu); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  /* WiFi packages */
  var grid = $('#package-grid');
  var caption = $('#package-caption');
  var askButton = $('#package-ask');
  var arrowIcon = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg>';
  var state = { type: 'hotspot', selected: PACKAGES.hotspot.defaultName };

  function renderPackages() {
    var group = PACKAGES[state.type];
    caption.textContent = group.caption;
    grid.textContent = '';
    group.items.forEach(function (item) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'package-card' + (item.free ? ' free' : '') + (state.selected === item.name ? ' selected' : '');
      btn.setAttribute('aria-pressed', String(state.selected === item.name));

      var name = document.createElement('span');
      name.className = 'package-name';
      name.textContent = item.name;

      var price = document.createElement('span');
      price.className = 'package-price';
      price.appendChild(document.createTextNode(item.price));
      if (item.suffix) {
        var small = document.createElement('small');
        small.textContent = item.suffix;
        price.appendChild(small);
      }

      btn.appendChild(name);
      btn.appendChild(price);
      btn.addEventListener('click', function () {
        state.selected = item.name;
        renderPackages();
      });
      grid.appendChild(btn);
    });
    askButton.innerHTML = 'Ask about ' + escapeHtml(state.selected) + ' ' + arrowIcon;
  }

  function escapeHtml(value) {
    return value.replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  $all('[data-package-type]').forEach(function (tab) {
    tab.addEventListener('click', function () {
      state.type = tab.getAttribute('data-package-type');
      state.selected = PACKAGES[state.type].defaultName;
      $all('[data-package-type]').forEach(function (t) {
        var active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      renderPackages();
    });
  });

  askButton.addEventListener('click', function () {
    openWhatsApp('Hello NutterX Technologies, I would like to ask about the ' + state.selected + ' NutterX Connect package.');
  });

  renderPackages();

  /* Footer year */
  var year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* Header shadow on scroll */
  function onScroll() { header.classList.toggle('scrolled', window.scrollY > 8); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* Highlight the nav link of the section being viewed */
  var navLinks = $all('.nav-links a');
  var spyTargets = navLinks.map(function (a) {
    return document.getElementById(a.getAttribute('href').slice(1));
  });
  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navLinks.forEach(function (a) {
          a.classList.toggle('active', a.getAttribute('href') === '#' + entry.target.id);
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    spyTargets.forEach(function (t) { if (t) spy.observe(t); });
  }

  /* Contact form: composes a WhatsApp message */
  var form = $('#contact-form');
  var formError = $('#cf-error');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = form.elements.name.value.trim();
    var service = form.elements.service.value;
    var message = form.elements.message.value.trim();
    [form.elements.name, form.elements.message].forEach(function (el) { el.classList.remove('invalid'); });
    if (!name || !message) {
      if (!name) form.elements.name.classList.add('invalid');
      if (!message) form.elements.message.classList.add('invalid');
      formError.textContent = 'Please enter your name and a short message.';
      formError.hidden = false;
      return;
    }
    formError.hidden = true;
    openWhatsApp('Hello NutterX Technologies, my name is ' + name + '. I am interested in: ' + service + '.\n\n' + message);
    form.reset();
  });

  /* Pricing form: composes a WhatsApp price request */
  var quoteForm = $('#quote-form');
  var quoteError = $('#qf-error');
  if (quoteForm) {
    quoteForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = quoteForm.elements;
      var name = f.name.value.trim();
      var phone = f.phone.value.trim();
      var details = f.details.value.trim();
      [f.name, f.phone, f.details].forEach(function (el) { el.classList.remove('invalid'); });
      var missing = [];
      if (!name) { f.name.classList.add('invalid'); missing.push('name'); }
      if (!phone) { f.phone.classList.add('invalid'); missing.push('phone number'); }
      if (!details) { f.details.classList.add('invalid'); missing.push('project details'); }
      if (missing.length) {
        quoteError.textContent = 'Please enter your ' + missing.join(', ') + '.';
        quoteError.hidden = false;
        return;
      }
      quoteError.hidden = true;
      openWhatsApp(
        'Hello NutterX Technologies, I would like to request a price for a project.\n\n' +
        'Name: ' + name + '\n' +
        'Phone: ' + phone + '\n' +
        'Service: ' + f.service.value + '\n' +
        'Timeline: ' + f.timeline.value + '\n\n' +
        'Details: ' + details
      );
      quoteForm.reset();
    });
  }
})();
