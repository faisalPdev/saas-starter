// Applies the saved theme before first paint to avoid a light/dark flash.
// Loaded as a same-origin file (not inline) so the Content-Security-Policy can
// stay `script-src 'self'`. Keep the storage key in sync with theme-provider.tsx.
(() => {
  try {
    const saved = localStorage.getItem("theme");
    const dark = saved === "dark" || (saved !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  } catch {
    // Storage unavailable (privacy mode): fall back to the light theme.
  }
})();
