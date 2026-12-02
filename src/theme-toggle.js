// The OS theme applies until the reader chooses; the choice persists when storage allows.
export function setupThemeToggle() {
  const toggle = document.querySelector("#theme-toggle");
  if (!toggle) return;
  const root = document.documentElement;
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
  const label = toggle.querySelector(".theme-toggle-label");
  const themeColorMetas = [...document.querySelectorAll('meta[name="theme-color"]')];

  const isDark = () =>
    root.dataset.theme === "dark" || (!root.dataset.theme && systemDark.matches);

  const sync = () => {
    const dark = isDark();
    toggle.setAttribute("aria-label", dark
      ? "Switch to light mode / 라이트 모드로 전환"
      : "Switch to dark mode / 다크 모드로 전환");
    if (label) label.textContent = dark ? "Light" : "Dark";
    themeColorMetas.forEach((meta) => { meta.content = dark ? "#141512" : "#f1f0ec"; });
  };

  toggle.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch { /* storage unavailable: theme applies for this visit only */ }
    sync();
  });

  systemDark.addEventListener("change", () => {
    if (!root.dataset.theme) sync();
  });

  sync();
}
