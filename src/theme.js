// Apply a persisted theme before CSS is parsed so the first painted
// frame matches the user's previous choice. Otherwise CSS follows the OS.
try {
  const storedTheme = localStorage.getItem("theme");
  if (storedTheme === "dark" || storedTheme === "light") {
    document.documentElement.dataset.theme = storedTheme;
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.content = storedTheme === "dark" ? "#141512" : "#f1f0ec";
    });
  }
} catch {
  // Storage can be unavailable in hardened or private contexts.
}
