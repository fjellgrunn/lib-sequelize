// Without JavaScript each case is a readable figure with a stable anchor.
(() => {
  const flows = new Map();
  for (const section of document.querySelectorAll('[data-flow]')) {
    const control = section.querySelector('.case-switch');
    const choices = [...control.querySelectorAll('button')];
    const cases = [...section.querySelectorAll('[data-scenario]')];
    function show(wanted) {
      const name = choices.find(button => button.dataset.show === wanted)?.dataset.show
        ?? choices[0].dataset.show;
      for (const button of choices) {
        button.setAttribute('aria-pressed', String(button.dataset.show === name));
      }
      for (const frame of cases) frame.hidden = frame.dataset.scenario !== name;
      section.classList.add('enhanced');
      const guide = section.querySelector('.flow-head a');
      if (guide) {
        const next = new URL(guide.href);
        if (name === choices[0].dataset.show) next.searchParams.delete('case');
        else next.searchParams.set('case', name);
        guide.href = next;
      }
    }
    for (const button of choices) {
      button.addEventListener('click', () => {
        show(button.dataset.show);
        const dest = new URL(location.href);
        dest.hash = section.id;
        dest.searchParams.set('case', button.dataset.show);
        history.replaceState(null, '', dest);
      });
    }
    control.hidden = false;
    flows.set(section.id, { section, show, cases });
    show();
  }
  const atlas = document.querySelector('[data-atlas]');
  const links = atlas ? [...atlas.querySelectorAll('.diagram-picker a')] : [];
  function follow() {
    const url = new URL(location.href);
    const id = url.hash.slice(1);
    const fromFigure = [...flows.values()].find(f => f.cases.some(c => c.id === id));
    const current = flows.get(id) || fromFigure || flows.get('flow-cache') || flows.get('diagram');
    if (!current) return;
    const frame = current.cases.find(c => c.id === id);
    current.show(frame?.dataset.scenario || url.searchParams.get('case'));
    if (!atlas) return;
    for (const entry of flows.values()) entry.section.hidden = current !== entry;
    for (const a of links) {
      if (a.hash.slice(1) === current.section.id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
    atlas.classList.add('enhanced');
    const chosen = links.find(a => a.hasAttribute('aria-current'));
    const list = chosen?.closest('.pick-grid');
    if (list && list.scrollHeight > list.clientHeight) {
      list.scrollTop = chosen.offsetTop - list.clientHeight / 2 + chosen.offsetHeight / 2;
    }
  }
  if (flows.size > 0) {
    follow();
    window.addEventListener('hashchange', follow);
    window.addEventListener('popstate', follow);
  }
  for (const a of links) {
    a.addEventListener('click', event => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      const dest = new URL(location.href);
      dest.hash = a.hash;
      dest.searchParams.delete('case');
      if (dest.href !== location.href) history.pushState(null, '', dest);
      follow();
      const panel = flows.get(a.hash.slice(1)).section;
      if (matchMedia('(max-width: 970px)').matches) {
        panel.setAttribute('tabindex', '-1');
        panel.focus({ preventScroll:true });
        panel.scrollIntoView({ block:'start' });
      }
    });
  }
})();

// Native buttons expose the same cells and operations without a pointer.
(() => {
  const sequence = document.getElementById("journey");
  if (sequence?.classList.contains("sequence")) {
    const controls = sequence.querySelector(".case-switch");
    const buttons = [...controls.querySelectorAll("button")];
    const select = button => {
      for (const choice of buttons) {
        document.getElementById(choice.getAttribute("aria-controls")).hidden = button !== choice;
        choice.setAttribute("aria-pressed", String(choice === button));
      }
    };
    for (const button of buttons) button.addEventListener("click", () => select(button));
    controls.hidden = false;
    sequence.classList.add("enhanced");
    select(buttons[0]);
  }
  const history = document.querySelector("#cutoffs .clock");
  if (!history) return;
  const answer = history.parentElement.querySelector(".detail");
  const cells = [...history.querySelectorAll("td[data-date]")];
  function inspect(cell) {
    for (const td of cells) td.querySelector("button").setAttribute("aria-pressed", String(td === cell));
    answer.querySelector("b").textContent = cell.dataset.date + ". " + cell.dataset.sum + ".";
    answer.querySelector("span").textContent = cell.dataset.note;
  }
  for (const td of cells) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = td.textContent;
    button.setAttribute("aria-label", td.dataset.date + ", " + td.textContent);
    button.addEventListener("click", () => inspect(td));
    td.replaceChildren(button);
  }
  inspect(cells[1]);
  answer.hidden = false;
})();
