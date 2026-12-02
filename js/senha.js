// TopChannel Melhorado — medidor de força da senha no modal "Troca de Senha".
// Privacidade: a senha é lida só para calcular a força, na própria página. Nada é salvo, enviado ou escrito em log.
// Exibe: medidor Fraca / Média / Forte no campo "nova senha" e se as duas senhas coincidem.
(() => {
  const COMMON = ['123456', '12345678', '123456789', '1234', '111111', '000000', 'senha', 'senha123', 'password',
    'qwerty', 'abc123', 'admin', 'admin123', 'topchannel', 'topsapp', 'mudar123', 'teste123', 'iloveyou'];

  function strength(pw) {
    if (!pw) return { level: 0, score: 0, missing: [] };
    const lower = /[a-z]/.test(pw), upper = /[A-Z]/.test(pw), digit = /\d/.test(pw), symbol = /[^A-Za-z0-9]/.test(pw);
    const classes = [lower, upper, digit, symbol].filter(Boolean).length;
    const low = pw.toLowerCase();
    const common = COMMON.some((c) => low === c || (c.length >= 6 && low.includes(c)));
    const repeated = /(.)\1{2,}/.test(pw);                                   // aaa, 111
    const sequence = /(0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef|qwer|wert|asdf|zxcv)/i.test(pw);

    let score = 0;
    if (pw.length >= 8) score += 1;
    if (pw.length >= 12) score += 1;
    if (pw.length >= 16) score += 1;
    score += Math.max(0, classes - 1);        // diversidade: até +3
    if (repeated) score -= 1;
    if (sequence) score -= 1;
    if (common) score = 0;

    const missing = [];
    if (pw.length < 8) missing.push('8+ caracteres');
    if (!upper || !lower) missing.push('maiúsculas e minúsculas');
    if (!digit) missing.push('número');
    if (!symbol) missing.push('símbolo');

    let level = 1;                                          // Fraca
    if (pw.length >= 8 && score >= 3) level = 2;           // Média
    if (pw.length >= 10 && score >= 5 && classes >= 3) level = 3; // Forte
    if (common || pw.length < 6) level = 1;
    return { level, score, missing, common };
  }

  const LABEL = ['Digite uma senha', 'Fraca', 'Média', 'Forte'];

  function ensure(dialog) {
    const content = dialog.querySelector('.MuiDialogContent-root');
    if (!content) return null;
    const fields = content.querySelectorAll('.MuiTextField-root');
    if (fields.length !== 2) return null;
    let meter = content.querySelector('#tc-pw-meter');
    let match = content.querySelector('#tc-pw-match');
    if (!meter) {
      meter = document.createElement('div');
      meter.id = 'tc-pw-meter';
      meter.setAttribute('aria-live', 'polite');
      meter.dataset.level = '0';
      meter.innerHTML =
        '<div class="tc-pw-bars"><i></i><i></i><i></i></div>' +
        '<div class="tc-pw-row"><span class="tc-pw-hint"></span><b class="tc-pw-label"></b></div>';
      fields[0].after(meter);
    }
    if (!match) {
      match = document.createElement('div');
      match.id = 'tc-pw-match';
      match.setAttribute('aria-live', 'polite');
      fields[1].after(match);
    }
    return { fields, meter, match };
  }

  function update(dialog) {
    const parts = ensure(dialog);
    if (!parts) return;
    const [a, b] = [...parts.fields].map((f) => f.querySelector('input'));
    const pw = a ? a.value : '';
    const s = strength(pw);

    parts.meter.dataset.level = String(s.level);
    parts.meter.querySelector('.tc-pw-label').textContent = LABEL[s.level];
    const hint = parts.meter.querySelector('.tc-pw-hint');
    if (!pw) hint.textContent = 'Use 8+ caracteres com maiúsculas, números e símbolos';
    else if (s.common) hint.textContent = 'Senha muito comum: evite';
    else if (s.level === 3) hint.textContent = 'Ótima! Difícil de adivinhar';
    else hint.textContent = s.missing.length ? 'Falta: ' + s.missing.join(', ') : 'Misture mais caracteres ou aumente o tamanho';

    const confirm = b ? b.value : '';
    if (!confirm) { parts.match.textContent = ''; parts.match.dataset.state = ''; }
    else if (confirm === pw) { parts.match.textContent = 'As senhas coincidem'; parts.match.dataset.state = 'ok'; }
    else { parts.match.textContent = 'As senhas não coincidem'; parts.match.dataset.state = 'erro'; }
  }

  const isPwDialog = (d) => {
    const t = d.querySelector('.MuiDialogTitle-root');
    return t && /senha/i.test(t.textContent) && d.querySelectorAll('.MuiDialogContent-root .MuiTextField-root').length === 2;
  };

  let queued = false;
  function scan() {
    queued = false;
    document.querySelectorAll('.MuiDialog-paper').forEach((d) => { if (isPwDialog(d)) update(d); });
  }
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(scan); } };

  function start() {
    // cria o medidor quando o modal abre; idempotente (os nós inseridos por nós não geram trabalho extra)
    new MutationObserver((muts) => {
      for (const m of muts) {
        for (const n of m.addedNodes) {
          if (n.nodeType === 1 && (n.matches('.MuiDialog-root, .MuiDialog-paper') || n.querySelector('.MuiDialog-paper'))) { schedule(); return; }
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
    // atualiza a cada tecla / colagem nos campos do modal
    document.addEventListener('input', (e) => {
      const d = e.target.closest && e.target.closest('.MuiDialog-paper');
      if (d && isPwDialog(d)) update(d);
    }, true);
    schedule();
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
