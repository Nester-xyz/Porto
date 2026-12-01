// Applies the saved light/dark theme before first paint, so Porto's pages
// don't flash white in dark mode. A file (not an inline script) because
// extension pages block inline scripts.
(function () {
  var stored = null;
  try {
    stored = localStorage.getItem("theme");
  } catch (e) {
    // Storage unavailable: fall back to the system preference.
  }
  var dark =
    stored === "dark" ||
    (stored !== "light" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
})();
