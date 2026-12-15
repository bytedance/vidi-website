(function () {
'use strict';
var nav = document.querySelector('.nav');
var panels = Array.prototype.slice.call(document.querySelectorAll('.benchmark-panel'));
var links = Array.prototype.slice.call(document.querySelectorAll('.chapter-rail a'));
var scheduled = false;
function reduced() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
function measure() {
  document.documentElement.style.setProperty('--navh', nav.offsetHeight + 'px');
  panels.forEach(function (panel) {
    var content = panel.querySelector('.chapter-content');
    if (content.scrollHeight > content.clientHeight + 2) {
      content.tabIndex = 0;
      content.setAttribute('role', 'region');
      content.setAttribute('aria-labelledby', panel.getAttribute('aria-labelledby'));
    } else {
      content.removeAttribute('tabindex');
      content.removeAttribute('role');
      content.removeAttribute('aria-labelledby');
    }
  });
  mark();
}
function mark() {
  scheduled = false;
  var boundary = nav.offsetHeight + Math.min(innerHeight * 0.2, 160);
  var active = 0;
  panels.forEach(function (panel, index) {
    if (panel.getBoundingClientRect().top <= boundary) active = index;
  });
  links.forEach(function (link, index) {
    if (index === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
function go(target, behavior) {
  target.querySelector('.chapter-content').scrollTop = 0;
  window.scrollTo({ top: scrollY + target.getBoundingClientRect().top - nav.offsetHeight, behavior: behavior });
}
document.addEventListener('click', function (event) {
  var link = event.target.closest('a.chapter-link');
  if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  var target = document.getElementById(link.hash.slice(1));
  if (!target) return;
  event.preventDefault();
  if (location.hash !== link.hash) history.pushState(null, '', link.hash);
  go(target, reduced() ? 'instant' : 'smooth');
});
window.addEventListener('scroll', function () {
  if (!scheduled) { scheduled = true; requestAnimationFrame(mark); }
}, { passive: true });
window.addEventListener('resize', measure, { passive: true });
window.addEventListener('hashchange', function () {
  var target = document.getElementById(location.hash.slice(1));
  go(target || panels[0], 'instant');
});
// Statistics views remain in the current research chapter.
Array.prototype.forEach.call(document.querySelectorAll('[data-stat-tabs]'), function (group) {
  var tabs = Array.prototype.slice.call(group.querySelectorAll('[role="tab"]'));
  function select(tab) {
    tabs.forEach(function (item) {
      var selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
      document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
    });
    measure();
  }
  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () { select(tab); });
    tab.addEventListener('keydown', function (event) {
      var next;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else return;
      event.preventDefault();
      select(tabs[next]);
      tabs[next].focus();
    });
  });
});
if (window.ResizeObserver) new ResizeObserver(measure).observe(nav);
measure();
if (document.fonts) document.fonts.ready.then(measure);
if (location.hash) requestAnimationFrame(function () {
  var target = document.getElementById(location.hash.slice(1));
  if (target) go(target, 'instant');
});
})();
