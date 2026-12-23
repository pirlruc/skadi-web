// Sets the theme before the first paint. It is a file because the page allows no inline script.
(function () {
  let choice = null;
  try {
    choice = window.localStorage.getItem("skadi.tema");
  } catch {
    // Storage can be blocked. The system theme applies then.
  }
  const system = window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.classList.toggle(
    "dark",
    choice === "dark" || (choice !== "light" && system),
  );
})();
