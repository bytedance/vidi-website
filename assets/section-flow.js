(function () {
'use strict';

var chapters = [
  { id: 'top', label: 'Overview' },
  { id: 'reel', label: 'The walkthrough' },
  { id: 'six', label: 'Key capabilities' },
  { id: 'history', label: 'The Vidi story' },
  { id: 'output', label: 'Structured outputs' },
  { id: 'benchmarks', label: 'The research' },
  { id: 'run', label: 'Try Vidi' }
];
var menu = document.querySelector('.chapter-rail');
var menuLinks = Array.prototype.slice.call(menu.querySelectorAll('a'));
var shape = document.querySelector('.reel-edge .open-next').innerHTML;
var nodes = chapters.map(function (chapter) { return document.getElementById(chapter.id); });

chapters.forEach(function (chapter, index) {
  var node = nodes[index];
  if (index > 1) {
    var content = document.createElement('div');
    content.className = 'chapter-content';
    while (node.firstChild) content.appendChild(node.firstChild);
    var edge = document.createElement('div');
    edge.className = 'reel-edge chapter-edge';
    edge.dataset.preview = chapter.id;
    var arrow = document.createElement('a');
    arrow.className = 'open-next chapter-link';
    arrow.href = '#' + chapter.id;
    arrow.setAttribute('aria-label', 'Continue to ' + chapter.label);
    arrow.innerHTML = shape;
    edge.appendChild(arrow);
    if (index === 2) {
      edge.classList.add('walkthrough-next');
      nodes[1].querySelector('.pin').appendChild(edge);
    } else node.appendChild(edge);
    node.appendChild(content);
  }
});

document.addEventListener('click', function (event) {
  var link = event.target.closest('a.chapter-link');
  if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  var target = document.getElementById(link.hash.slice(1));
  if (!target) return;
  event.preventDefault();
  var behavior = VIDI.reduced() ? 'auto' : 'smooth';
  var content = target.querySelector('.chapter-content');
  if (content) content.scrollTop = 0;
  if (target.id === 'top') window.scrollTo({ top: 0, behavior: behavior });
  else if (target.id === 'reel') {
    var navHeight = document.querySelector('.nav').offsetHeight;
    var edgeHeight = target.querySelector('.reel-edge').offsetHeight;
    window.scrollTo({ top: scrollY + target.getBoundingClientRect().top + edgeHeight - navHeight, behavior: behavior });
  }
  else {
    var incoming = target.querySelector('.chapter-edge');
    var offset = document.querySelector('.nav').offsetHeight - (incoming ? incoming.offsetHeight : 0);
    window.scrollTo({ top: scrollY + target.getBoundingClientRect().top - offset, behavior: behavior });
  }
});

var active = -1, scheduled = false;
function markChapter() {
  scheduled = false;
  var boundary = document.querySelector('.nav').offsetHeight + Math.min(innerHeight * 0.2, 160);
  var index = 0;
  nodes.forEach(function (node, i) { if (node.getBoundingClientRect().top <= boundary) index = i; });
  if (index === active) return;
  active = index;
  menu.classList.toggle('rail-dark', index === 1 || index === 6);
  menuLinks.forEach(function (link, i) {
    if (i === index) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
function onScroll() {
  if (!scheduled) { scheduled = true; requestAnimationFrame(markChapter); }
}
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll, { passive: true });
markChapter();
})();
