// Selection always paints immediately. Keep the latest deep link when readers
// move faster than the browser permits History API writes, especially in WebKit.
window.FjellLinks = (() => {
  const burst = 12;
  const interval = 400;
  let credit = burst;
  let updated = performance.now();
  let pending = null;
  let timer = null;

  function cancel() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    pending = null;
  }

  function current() {
    if (pending && location.href !== pending.from) cancel();
    return new URL(pending?.href ?? location.href);
  }

  function flush() {
    timer = null;
    if (!pending || location.href !== pending.from) return cancel();
    const now = performance.now();
    credit = Math.min(burst, credit + (now - updated) / interval);
    updated = now;
    if (credit < 1) {
      timer = setTimeout(flush, Math.ceil((1 - credit) * interval));
      return;
    }
    const change = pending;
    pending = null;
    credit--;
    if (change.push) history.pushState(null, '', change.href);
    else history.replaceState(history.state, '', change.href);
  }

  function write(url, push = false) {
    if (url.href === location.href) return cancel();
    // An option changed on a newly selected chart belongs in that entry.
    pending = { href: url.href, from: location.href, push: push || !!pending?.push };
    if (timer === null) flush();
  }

  // Going Back or following a real link takes precedence over a pending update.
  for (const type of ['pagehide', 'popstate', 'hashchange'])
    window.addEventListener(type, cancel);
  return Object.freeze({ current, write });
})();
