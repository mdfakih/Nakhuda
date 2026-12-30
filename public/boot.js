/*
 * Runs before first paint: decides whether the homepage starts in motion, and asks early for what motion needs.
 * Written in the oldest JavaScript there is, because it also has to run where the rest of the site's code cannot.
 */
(function () {
  var root = document.documentElement;
  var script = document.currentScript;

  function stored(area, name) {
    try {
      return window[area].getItem(name);
    } catch (e) {
      return null; /* Storage is blocked: follow the system setting. */
    }
  }
  function matches(query) {
    return matchMedia(query).matches;
  }

  /* Without support for modules the page's own script never runs, and the page has to work as if there were none. */
  var modern = 'noModule' in document.createElement('script');
  if (modern) root.classList.add('js');

  var choice = stored('localStorage', 'motion');
  /* Set by src/voyage.ts when this device could not keep up, earlier in the same tab. */
  var slow = stored('sessionStorage', 'slow') !== null || (navigator.deviceMemory || 8) <= 1;
  var line = navigator.connection || {};
  /* Moving is worth a third of a megabyte, but not to someone who is saving data or waits a second for every answer. */
  var costly = line.saveData || /2g$/.test(line.effectiveType || '') || matches('(prefers-reduced-data: reduce)');
  /* The second is for screens of electronic paper. */
  var calm = matches('(prefers-reduced-motion: reduce)') || matches('(update: slow)');
  /* Pinned scenes need some height, and more where text wraps early. src/voyage.ts asks again when the window changes. */
  var roomy = matches('(min-height: 480px) and (min-width: 340px), (min-height: 600px)');
  /* In high contrast mode the system repaints the text but not the canvas behind it. */
  var forced = matches('(forced-colors: active)');
  var capable =
    modern && !forced && 'WebGL2RenderingContext' in window && 'Worker' in window && 'DecompressionStream' in window &&
    CSS.supports('height', '100svh') && CSS.supports('overflow', 'clip');

  if (capable) root.dataset.capable = '';
  if (choice === 'on') root.dataset.chosen = '';
  var wanted = capable && (choice === 'on' || (choice !== 'off' && !calm && !costly && !slow));
  /* A phone held sideways starts still. src/voyage.ts begins to move once it is upright. */
  if (wanted) root.dataset.wanted = '';
  root.dataset.motion = wanted && roomy ? 'on' : 'off';

  /* The build lists what the moving page will load. Asked for now, it all travels at once, and not one after the other. */
  window.earlyAnswers = {};
  function askFor(address) {
    if (/\.js$/.test(address)) {
      var link = document.createElement('link');
      link.rel = 'modulepreload';
      link.href = address;
      document.head.appendChild(link);
      return;
    }
    /* Not a preload link, because Safari would load the file a second time. src/lib/download.ts picks the answer up. */
    var answer = fetch(address, { priority: 'low' });
    window.earlyAnswers[address] = answer;
    /* Whoever picks it up deals with a failure. */
    answer.catch(function () {});
  }
  if (wanted && roomy) (script.getAttribute('data-early') || '').split(' ').filter(Boolean).forEach(askFor);

  /* If the page's own script is lost, too new for this browser or very late, show the page that does not need it. */
  function settle() {
    if ('awake' in root.dataset) return;
    root.classList.remove('js');
    root.dataset.motion = 'off';
    /* A script that comes even later leaves the page as its reader found it. */
    root.removeAttribute('data-wanted');
  }
  addEventListener('error', function (event) {
    var failed = event.target;
    if (failed === window || (failed && failed.tagName === 'SCRIPT')) settle();
  }, true);
  setTimeout(settle, 10000);
})();
