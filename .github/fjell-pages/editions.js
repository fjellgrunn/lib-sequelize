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
  const follow = () => select(new URL(location.href).searchParams.get("language"));
  for (const button of buttons) button.addEventListener("click", () => {
    select(button.value);
    const next = new URL(location.href);
    next.searchParams.set("language", button.value);
    next.hash = "setup";
    history.replaceState(null, "", next);
  });
  group.hidden = false;
  follow();
  window.addEventListener("popstate", follow);
})();
