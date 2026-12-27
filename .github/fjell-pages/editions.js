// Every language stays readable and linkable without scripting.
(() => {
  const section = document.querySelector(".setup");
  const group = section.querySelector(".case-switch");
  const buttons = [...group.querySelectorAll("button")];
  const select = wanted => {
    const chosen = buttons.find(b => b.value === wanted) || buttons[0];
    for (const button of buttons) {
      const panel = document.getElementById(button.getAttribute("aria-controls"));
      const selected = chosen === button;
      button.setAttribute("aria-pressed", String(selected));
      panel.hidden = !selected;
      panel.querySelector(".static-label").hidden = true;
    }
  };
  const follow = () => {
    const address = window.FjellLinks.current();
    const deep = /^#edition-(typescript|python|rust)$/.exec(address.hash);
    select(deep?.[1] || address.searchParams.get("language"));
  };
  for (const button of buttons) button.addEventListener("click", () => {
    select(button.value);
    const next = window.FjellLinks.current();
    next.searchParams.set("language", button.value);
    next.hash = "setup";
    window.FjellLinks.write(next);
  });
  group.hidden = false;
  follow();
  window.addEventListener("hashchange", follow);
  window.addEventListener("popstate", follow);
})();
