/**
 * KERAMIKANO — Preserve scroll position on page refresh (site-wide)
 */
(function () {
  'use strict';

  var KEY_PREFIX = 'keramikano-scroll:';
  var restoring = false;
  var savedHash = '';

  function getStorageKey() {
    return KEY_PREFIX + window.location.pathname + window.location.search + window.location.hash;
  }

  function getSavedPosition() {
    try {
      var raw = sessionStorage.getItem(getStorageKey());
      if (raw === null) return null;

      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.y === 'number') {
        return parsed;
      }

      var legacy = parseInt(raw, 10);
      return isNaN(legacy) ? null : { y: legacy, ratio: null };
    } catch (e) {
      return null;
    }
  }

  function getTargetScrollY(saved) {
    var docHeight = document.documentElement.scrollHeight - window.innerHeight;
    if (docHeight <= 0) return saved.y;

    if (typeof saved.ratio === 'number' && !isNaN(saved.ratio)) {
      return Math.round(saved.ratio * docHeight);
    }

    return saved.y;
  }

  function saveScrollPosition() {
    if (restoring) return;

    try {
      var docHeight = document.documentElement.scrollHeight - window.innerHeight;
      var ratio = docHeight > 0 ? window.scrollY / docHeight : 0;

      sessionStorage.setItem(getStorageKey(), JSON.stringify({
        y: window.scrollY,
        ratio: ratio
      }));
    } catch (e) { /* storage unavailable */ }
  }

  function restoreScrollPosition(force) {
    var saved = getSavedPosition();
    if (!saved) return false;

    restoring = true;

    var docHeight = document.documentElement.scrollHeight - window.innerHeight;
    var targetY = Math.max(0, Math.min(getTargetScrollY(saved), docHeight));

    if (force || Math.abs(window.scrollY - targetY) > 2) {
      var html = document.documentElement;
      var previousBehavior = html.style.scrollBehavior;
      html.style.scrollBehavior = 'auto';
      window.scrollTo(0, targetY);
      html.style.scrollBehavior = previousBehavior;
    }

    restoring = false;
    return true;
  }

  function suppressHashJump() {
    if (!window.location.hash || !getSavedPosition()) return;

    savedHash = window.location.hash;
    history.replaceState(
      null,
      '',
      window.location.pathname + window.location.search
    );
  }

  function restoreHashWithoutJump() {
    if (!savedHash) return;

    history.replaceState(
      null,
      '',
      window.location.pathname + window.location.search + savedHash
    );
    savedHash = '';
  }

  if ('scrollRestoration' in window.history) {
    window.history.scrollRestoration = 'manual';
  }

  suppressHashJump();

  var scrollTicking = false;
  window.addEventListener('scroll', function () {
    if (!scrollTicking) {
      requestAnimationFrame(function () {
        saveScrollPosition();
        scrollTicking = false;
      });
      scrollTicking = true;
    }
  }, { passive: true });

  window.addEventListener('beforeunload', saveScrollPosition);
  window.addEventListener('pagehide', saveScrollPosition);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      saveScrollPosition();
    }
  });

  function scheduleRestore() {
    restoreScrollPosition(true);
    requestAnimationFrame(function () {
      restoreScrollPosition(true);
      requestAnimationFrame(function () {
        restoreScrollPosition(true);
        restoreHashWithoutJump();
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleRestore);
  } else {
    scheduleRestore();
  }

  window.addEventListener('load', function () {
    scheduleRestore();
    setTimeout(function () { restoreScrollPosition(true); }, 100);
    setTimeout(function () {
      restoreScrollPosition(true);
      restoreHashWithoutJump();
    }, 400);
  });

  window.addEventListener('keramikano:content-updated', scheduleRestore);

  if (typeof ResizeObserver !== 'undefined') {
    var resizeTimer;
    var resizeObserver = new ResizeObserver(function () {
      if (!getSavedPosition()) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        restoreScrollPosition(true);
      }, 50);
    });

    function observeRoot() {
      if (document.body) {
        resizeObserver.observe(document.body);
      }
    }

    if (document.body) {
      observeRoot();
    } else {
      document.addEventListener('DOMContentLoaded', observeRoot);
    }
  }
})();
