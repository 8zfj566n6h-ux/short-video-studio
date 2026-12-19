// Apply the saved theme before styles load to avoid a flash of light.
(() => {
  const key = "studio-theme";
  let theme = "light";
  try {
    const saved = localStorage.getItem(key);
    if (saved === "dark" || saved === "light") theme = saved;
  } catch (e) {}
  function apply(value) {
    theme = value;
    document.documentElement.dataset.theme = theme;
    document.querySelectorAll("[data-theme-choice]").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.themeChoice === theme));
    });
  }
  apply(theme);
  document.addEventListener("DOMContentLoaded", () => {
    apply(theme);
    document.querySelectorAll("[data-theme-choice]").forEach(button => {
      button.addEventListener("click", () => {
        apply(button.dataset.themeChoice);
        try { localStorage.setItem(key, theme); } catch (e) {}
      });
    });
  });
})();
