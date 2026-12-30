/*
 * Runs before first paint, on every page: puts on the colours that a visitor has chosen, so that the page does not flash up in
 * the original ones. src/theme/store.ts writes them. In old JavaScript, like public/boot.js.
 */
(function () {
  var root = document.documentElement;
  var css;
  try {
    css = JSON.parse(localStorage.getItem('colours')).css;
  } catch (e) {
    return; /* Nothing chosen, or storage is blocked. */
  }
  if (!css || typeof css !== 'object') return;
  Object.keys(css).forEach(function (name) {
    if (/^--[a-z-]+$/.test(name) && /^#([0-9a-f]{2}){3,4}$/i.test(css[name])) root.style.setProperty(name, css[name]);
  });
  /* Pictures stay hidden or in the original colours until src/theme/store.ts has written the filters for them. */
  root.setAttribute('data-themed', '');
})();
