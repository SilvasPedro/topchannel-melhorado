// TopChannel Melhorado — ancora as listas suspensas (Select do MUI) logo abaixo do campo.
// O MUI posiciona o menu de modo que o item SELECIONADO fique por cima do campo; por isso cada lista abria
// num lugar diferente, cobrindo os campos vizinhos. Aqui o menu passa a abrir embaixo do campo, com a mesma
// largura dele (ou em cima, se não houver espaço), sem mexer em nada do React.
(() => {
  const GAP = 6;
  const MARGIN = 12;

  // escreve só se mudou (evita disparar observadores à toa)
  function setImp(el, prop, value) {
    if (el.style.getPropertyValue(prop) !== value || el.style.getPropertyPriority(prop) !== 'important') {
      el.style.setProperty(prop, value, 'important');
    }
  }

  function compute(paper) {
    const trigger = document.querySelector('.MuiSelect-select[aria-expanded="true"]');
    if (!trigger) return null;
    const box = trigger.closest('.MuiInputBase-root') || trigger;
    const a = box.getBoundingClientRect();
    if (!a.width) return null;

    const width = Math.min(a.width, window.innerWidth - 2 * MARGIN);
    const left = Math.max(MARGIN, Math.min(a.left, window.innerWidth - width - MARGIN));
    const natural = paper.scrollHeight; // altura total do conteúdo, mesmo com max-height aplicado
    const below = window.innerHeight - (a.bottom + GAP) - MARGIN;
    const above = a.top - GAP - MARGIN;

    let top, maxH, origin;
    if (natural <= below || below >= above) {
      top = a.bottom + GAP; maxH = Math.max(120, below); origin = 'top center';
    } else {
      const h = Math.min(natural, above);
      top = a.top - GAP - h; maxH = Math.max(120, above); origin = 'bottom center';
    }
    return { left, width, top, maxH, origin };
  }

  function track(paper) {
    if (paper.__tcTracked) return;
    paper.__tcTracked = true;

    let mo = null;
    const watch = () => mo && mo.observe(paper, { attributes: true, attributeFilter: ['style'] });

    const apply = () => {
      if (!document.body.contains(paper)) return;
      const p = compute(paper);
      if (!p) return;
      // desliga o observador enquanto escrevemos: nossas próprias mudanças não podem re-disparar o apply
      mo.disconnect();
      setImp(paper, 'left', p.left + 'px');
      setImp(paper, 'width', p.width + 'px');
      setImp(paper, 'min-width', '0px');
      setImp(paper, 'max-width', p.width + 'px');
      setImp(paper, 'margin', '0px');
      setImp(paper, 'top', p.top + 'px');
      setImp(paper, 'max-height', p.maxH + 'px');
      if (paper.style.transformOrigin !== p.origin) paper.style.transformOrigin = p.origin;
      mo.takeRecords();   // descarta o que acabamos de escrever
      watch();
    };

    // só reage a mudanças feitas por outros (o MUI reposiciona durante a transição de entrada)
    let pending = false;
    mo = new MutationObserver(() => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; apply(); });
    });

    watch();
    apply();
    requestAnimationFrame(apply);
    setTimeout(apply, 60);
    setTimeout(apply, 340);
  }

  function scan(node) {
    if (node.nodeType !== 1) return;
    const papers = node.matches && node.matches('.MuiPopover-paper')
      ? [node]
      : (node.querySelectorAll ? [...node.querySelectorAll('.MuiPopover-paper')] : []);
    for (const p of papers) if (p.querySelector('ul[role="listbox"]')) track(p);
  }

  function start() {
    new MutationObserver((muts) => {
      for (const m of muts) for (const n of m.addedNodes) scan(n);
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
