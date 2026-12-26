/*
 * Keeps visitors from seeing a blank page while a new version of the site is going live.
 *
 * For a few seconds during a release, the page can ask for a code file that is not there yet.
 * The app itself then never starts, so it cannot help. This small file has a fixed name and
 * runs first: if the app's code fails to load, it waits a moment and loads the page again,
 * at most 3 times. After that it shows a short message with a button.
 */
(function () {
  var KEY = 'sportech-start-retries';
  var DELAYS = [1000, 3000, 6000];
  var FORGET_AFTER = 120000;
  var handled = false;

  function appHasStarted() {
    var root = document.getElementById('root');
    return !!root && root.childElementCount > 0;
  }

  // How many times we have already retried in the last 2 minutes. If the browser blocks
  // storage we cannot count, so we never reload by ourselves (no endless reloading).
  function retriesSoFar() {
    try {
      var saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      return saved && Date.now() - saved.at < FORGET_AFTER ? saved.count : 0;
    } catch (e) {
      return DELAYS.length;
    }
  }

  function saveRetries(count) {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ count: count, at: Date.now() }));
      return true;
    } catch (e) {
      return false;
    }
  }

  function show(text, withButton) {
    if (!document.body) return;
    var old = document.getElementById('start-recovery');
    if (old) old.remove();
    var box = document.createElement('div');
    box.id = 'start-recovery';
    box.setAttribute('role', 'status');
    box.style.cssText =
      'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;' +
      'gap:20px;padding:24px;text-align:center;background:#F7F7F2;color:#000;' +
      'font:500 17px/1.5 "Plus Jakarta Sans",system-ui,sans-serif';
    var p = document.createElement('p');
    p.style.margin = '0';
    p.textContent = text;
    box.appendChild(p);
    if (withButton) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Try again';
      button.style.cssText =
        'min-height:48px;padding:0 28px;border:0;border-radius:999px;background:#245BFF;color:#fff;' +
        'font:inherit;font-weight:700;cursor:pointer';
      button.addEventListener('click', function () {
        window.location.reload();
      });
      box.appendChild(button);
    }
    document.body.appendChild(box);
  }

  function recover() {
    if (handled) return;
    handled = true;
    var count = retriesSoFar();
    if (count >= DELAYS.length || !saveRetries(count + 1)) {
      show('Sportech could not load. Check your internet connection, then try again.', true);
      return;
    }
    show('Loading Sportech…', false);
    setTimeout(function () {
      window.location.reload();
    }, DELAYS[count]);
  }

  // A code or style file of the page failed to load before the app started.
  window.addEventListener(
    'error',
    function (event) {
      var el = event.target;
      if (!el || !el.tagName) return;
      var isScript = el.tagName === 'SCRIPT';
      var isStyle = el.tagName === 'LINK' && el.rel === 'stylesheet';
      var address = el.src || el.href || '';
      if ((!isScript && !isStyle) || address.indexOf(window.location.origin + '/assets/') !== 0) return;
      if (isScript ? !appHasStarted() : document.readyState !== 'complete') recover();
    },
    true
  );

  // Safety net: everything loaded, but nothing ever appeared.
  window.addEventListener('load', function () {
    setTimeout(function () {
      if (!appHasStarted()) recover();
    }, 5000);
  });
})();
