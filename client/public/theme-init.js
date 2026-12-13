// Applies the saved or system theme before the page paints, so there is no flash.
(function () {
  var saved = null;
  try {
    saved = localStorage.getItem('hb-theme');
  } catch {
    /* storage can be blocked */
  }
  var dark = saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
})();
