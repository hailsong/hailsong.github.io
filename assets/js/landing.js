(function () {
  var root = document.documentElement;
  root.classList.add('js');

  // ---- menu
  var btn = document.querySelector('.menu-btn');
  var menu = document.getElementById('menu');
  function setMenu(open) {
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Close' : 'Menu';
    if (open) { menu.hidden = false; requestAnimationFrame(function () { menu.classList.add('is-open'); }); }
    else { menu.classList.remove('is-open'); setTimeout(function () { if (!menu.classList.contains('is-open')) menu.hidden = true; }, 260); }
  }
  btn.addEventListener('click', function () { setMenu(btn.getAttribute('aria-expanded') !== 'true'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { setMenu(false); btn.focus(); } });
  menu.addEventListener('click', function (e) { if (e.target.closest('a, [data-ride]')) setMenu(false); });
  document.addEventListener('click', function (e) {
    if (btn.getAttribute('aria-expanded') === 'true' && !e.target.closest('.menu, .menu-btn')) setMenu(false);
  });
  // ride buttons work even if the 3D module loads late
  document.querySelectorAll('[data-ride]').forEach(function (b) {
    b.addEventListener('click', function () { if (window.hailRide) { window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(window.hailRide, 500); } });
  });

  // ---- topbar becomes solid once the sheet arrives
  var topbar = document.querySelector('.topbar');
  var sheet = document.querySelector('.sheet');
  function onScroll() {
    var r = sheet.getBoundingClientRect();
    topbar.classList.toggle('is-solid', r.top < 64 && r.bottom > 64);
    var trail = document.querySelector('.trail');
    if (trail) {
      var t = trail.getBoundingClientRect();
      var p = (window.innerHeight * 0.7 - t.top) / t.height;
      trail.style.setProperty('--grow', Math.max(0, Math.min(1, p)).toFixed(3));
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ---- split headings into words for the rising reveal
  document.querySelectorAll('[data-reveal="words"]').forEach(function (el) {
    var words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = words.map(function (w, i) {
      return '<span class="w" aria-hidden="true"><span style="--i:' + i + '">' + w + '</span></span>';
    }).join(' ');
  });

  // ---- reveal on scroll
  var items = document.querySelectorAll('[data-reveal]');
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    items.forEach(function (el) { el.classList.add('in'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
  items.forEach(function (el) { io.observe(el); });
})();
