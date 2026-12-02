// TopChannel Melhorado — marca cada mensagem do chat como recebida ("in") ou enviada ("out").
// O site usa classes geradas (jss123...) que mudam entre builds; aqui detectamos pelo alinhamento
// do texto (mensagens enviadas ficam alinhadas à direita), assim o CSS não depende dessas classes.
(() => {
  const SCROLL = '[class*="react-scroll-to-bottom--css"]';
  let queued = false;

  function isFixed(el) {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      if (getComputedStyle(e).position === 'fixed') return true;
    }
    return false;
  }

  // Modais de carregamento (h2 + barra de progresso linear): "Encerrando..." x "Transferindo..." ganham ícone/cor próprios no CSS
  function markLoading() {
    document.querySelectorAll('h2 + .MuiLinearProgress-root').forEach((bar) => {
      const paper = bar.parentElement;
      const t = (bar.previousElementSibling.textContent || '').toLowerCase();
      const kind = /transfer/.test(t) ? 'transferir' : /encerr/.test(t) ? 'encerrar' : 'outro';
      if (paper.dataset.tcLoading !== kind) paper.dataset.tcLoading = kind;
    });
  }

  function mark() {
    queued = false;
    markLoading();
    // Distingue o chat dentro do modal (fixed) do chat no painel central
    // (o site repete o mesmo id no painel e no modal, por isso querySelectorAll)
    document.querySelectorAll('#contentCenterHeader').forEach((header) => {
      const paper = header.parentElement;
      if (!paper) return;
      const view = isFixed(header) ? 'modal' : 'panel';
      if (paper.dataset.tcView !== view) paper.dataset.tcView = view;
    });
    document.querySelectorAll(`${SCROLL} > div${SCROLL}`).forEach((list) => {
      list.setAttribute('data-tc-chat', '');
      for (const row of list.children) {
        if (row.tagName !== 'DIV' || row.children.length < 2) continue;
        const dir = getComputedStyle(row).textAlign === 'right' ? 'out' : 'in';
        if (row.dataset.tcDir !== dir) row.dataset.tcDir = dir;
      }
    });
  }

  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(mark);
  }

  // Marca a versão da extensão carregada no <html> (data-tc-version) para dar para conferir qual versão o Chrome está usando
  try { document.documentElement.dataset.tcVersion = chrome.runtime.getManifest().version; } catch (e) { /* sem acesso: ignora */ }

  function start() {
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    schedule();
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
