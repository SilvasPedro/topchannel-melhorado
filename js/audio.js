// TopChannel Melhorado — player de áudio embutido no chat.
// O site não tem player: mensagens de áudio viram um cartão "Clique para visualizar" que abre uma janelinha.
// Aqui o cartão é trocado por um player no próprio balão (play/pausa, onda com busca, tempo, velocidade, download).
//
// Roda no "mundo principal" da página (manifest: world "MAIN"), porque o áudio e a URL ficam nas props/estado
// do React (não aparecem no HTML). Nada é enviado para fora: o áudio já está na página (data URI) e toca local.
// Se algo falhar, o cartão original continua visível e funcionando.
(() => {
  const MARK = 'tcAudioSeen';
  const AUDIO_EXT = /\.(ogg|oga|opus|mp3|m4a|aac|wav|weba|amr|mpga)(\?|#|$)/i;
  const SPEEDS = [1, 1.5, 2];
  let current = null;   // player tocando agora (só um por vez)
  let sharedCtx = null;

  const ICON_PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>';
  const ICON_DL = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>';

  const fmt = (s) => {
    if (!isFinite(s) || s < 0) s = 0;
    const m = Math.floor(s / 60), r = Math.floor(s % 60);
    return m + ':' + String(r).padStart(2, '0');
  };

  // --- acesso às props/estado do React (versão 16/17: __reactInternalInstance$...) ---
  function fiberOf(el) {
    const k = Object.getOwnPropertyNames(el).find((n) => n.startsWith('__reactInternalInstance') || n.startsWith('__reactFiber'));
    return k ? el[k] : null;
  }

  function mediaInfo(p) {
    let f = fiberOf(p), text = null, stateUrl = null;
    for (let i = 0; f && i < 14; i++, f = f.return) {
      const props = f.memoizedProps;
      if (props && props.text && typeof props.text === 'object' && props.text.media) {
        text = props.text;
        let st = f.memoizedState, c = 0;                       // URL que o componente calculou (useState)
        while (st && c < 10) {
          if (typeof st.memoizedState === 'string' && /^https?:/i.test(st.memoizedState)) stateUrl = st.memoizedState;
          st = st.next; c++;
        }
        break;
      }
    }
    if (!text) return null;
    const media = String(text.media);
    if (/^data:audio\//i.test(media)) return { id: text.id, source: media, kind: 'data' };
    if (/^embed:/i.test(media)) {
      const parts = media.split(';');
      const last = parts[parts.length - 1].trim();
      const mime = parts[0].replace(/^embed:/i, '').trim();   // ex.: "data:audio/ogg" (sim, com o prefixo data:)
      if (/^https?:\/\//i.test(last) && (/audio\//i.test(mime) || AUDIO_EXT.test(last))) return { id: text.id, source: last, kind: 'url' };
      return null;                                              // embed de vídeo/imagem/outros: não mexe
    }
    if (stateUrl && (AUDIO_EXT.test(media) || AUDIO_EXT.test(stateUrl))) return { id: text.id, source: stateUrl, kind: 'url' };
    // mídia que não é data URI e cuja URL o React ainda não calculou: tenta de novo daqui a pouco
    if (!/^data:/i.test(media) && !stateUrl && AUDIO_EXT.test(media)) return 'pending';
    return null;                                               // imagem, vídeo, documento etc.: não mexe
  }

  // --- onda (decodifica o áudio uma vez; se falhar, barras uniformes) ---
  async function peaksOf(blob, n) {
    try {
      if (blob.size > 3 * 1024 * 1024) return null;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      sharedCtx = sharedCtx || new Ctx();
      const ab = await sharedCtx.decodeAudioData(await blob.arrayBuffer());
      const ch = ab.getChannelData(0), size = Math.max(1, Math.floor(ch.length / n));
      const out = [];
      for (let i = 0; i < n; i++) {
        let sum = 0, cnt = 0;
        for (let j = i * size; j < Math.min(ch.length, (i + 1) * size); j += 8) { sum += Math.abs(ch[j]); cnt++; }
        out.push(cnt ? sum / cnt : 0);
      }
      const max = Math.max(...out, 1e-6);
      return out.map((v) => Math.max(0.12, Math.min(1, v / max)));
    } catch (e) { return null; }
  }

  async function build(info) {
    let blob = null;
    try {
      blob = await fetch(info.source).then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.blob(); });
    } catch (e) {
      if (info.kind === 'data') throw e;      // data URI sempre deve funcionar
      blob = null;                            // URL de outro domínio sem CORS: toca direto, sem onda
    }
    const src = blob ? URL.createObjectURL(blob) : info.source;
    const audio = new Audio();
    audio.preload = 'metadata';
    await new Promise((res, rej) => {
      const to = setTimeout(() => rej(new Error('metadata timeout')), 8000);
      audio.onloadedmetadata = () => { clearTimeout(to); res(); };
      audio.onerror = () => { clearTimeout(to); rej(new Error('audio error')); };
      audio.src = src;
    });
    // alguns Ogg/Opus (gravações de microfone) vêm sem duração: força o navegador a calcular
    if (!isFinite(audio.duration)) {
      await new Promise((res) => {
        const done = () => { audio.removeEventListener('timeupdate', done); audio.currentTime = 0; res(); };
        audio.addEventListener('timeupdate', done);
        audio.currentTime = 1e7;
        setTimeout(res, 1500);
      });
    }

    const N = 38;
    const peaks = blob ? await peaksOf(blob, N) : null;

    const root = document.createElement('div');
    root.className = 'tc-audio';
    root.dataset.for = String(info.id);
    root.innerHTML =
      '<button type="button" class="tc-au-play" aria-label="Reproduzir áudio">' + ICON_PLAY + '</button>' +
      '<div class="tc-au-main">' +
        '<div class="tc-au-bars" role="slider" tabindex="0" aria-label="Posição do áudio" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div>' +
        '<div class="tc-au-meta"><span class="tc-au-time">0:00</span><span class="tc-au-dur">' + fmt(audio.duration) + '</span></div>' +
      '</div>' +
      '<button type="button" class="tc-au-speed" aria-label="Velocidade de reprodução" title="Velocidade">1×</button>' +
      '<a class="tc-au-dl" title="Baixar áudio" aria-label="Baixar áudio">' + ICON_DL + '</a>';

    const bars = root.querySelector('.tc-au-bars');
    for (let i = 0; i < N; i++) {
      const b = document.createElement('i');
      b.style.height = Math.round((peaks ? peaks[i] : 0.35 + 0.3 * Math.abs(Math.sin(i * 1.3))) * 100) + '%';
      bars.appendChild(b);
    }
    const bi = [...bars.children];
    const play = root.querySelector('.tc-au-play');
    const time = root.querySelector('.tc-au-time');
    const speedBtn = root.querySelector('.tc-au-speed');
    const dl = root.querySelector('.tc-au-dl');
    const mime = (blob && blob.type) || 'audio/ogg';
    dl.href = src;
    dl.download = 'audio-' + info.id + '.' + (/mpeg|mp3/.test(mime) ? 'mp3' : /mp4|m4a|aac/.test(mime) ? 'm4a' : /wav/.test(mime) ? 'wav' : 'ogg');

    let raf = 0, speedIdx = 0;
    const paint = () => {
      const d = audio.duration || 0, p = d ? audio.currentTime / d : 0;
      const upto = Math.round(p * bi.length);
      bi.forEach((b, i) => b.classList.toggle('on', i < upto));
      time.textContent = fmt(audio.currentTime);
      bars.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    };
    const loop = () => { paint(); if (!audio.paused) raf = requestAnimationFrame(loop); };
    const setPlaying = (on) => {
      root.classList.toggle('playing', on);
      play.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
      play.setAttribute('aria-label', on ? 'Pausar áudio' : 'Reproduzir áudio');
    };

    play.addEventListener('click', () => {
      if (audio.paused) {
        if (current && current !== audio) current.pause();     // um áudio por vez
        current = audio;
        audio.play().catch(() => setPlaying(false));
      } else audio.pause();
    });
    audio.addEventListener('play', () => { setPlaying(true); cancelAnimationFrame(raf); loop(); });
    audio.addEventListener('pause', () => { setPlaying(false); paint(); });
    audio.addEventListener('ended', () => { setPlaying(false); audio.currentTime = 0; paint(); });

    const seekTo = (clientX) => {
      const r = bars.getBoundingClientRect();
      audio.currentTime = Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * (audio.duration || 0);
      paint();
    };
    let dragging = false;
    bars.addEventListener('pointerdown', (e) => { dragging = true; bars.setPointerCapture(e.pointerId); seekTo(e.clientX); });
    bars.addEventListener('pointermove', (e) => { if (dragging) seekTo(e.clientX); });
    bars.addEventListener('pointerup', () => { dragging = false; });
    bars.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5); paint(); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { audio.currentTime = Math.max(0, audio.currentTime - 5); paint(); e.preventDefault(); }
      if (e.key === ' ' || e.key === 'Enter') { play.click(); e.preventDefault(); }
    });
    speedBtn.addEventListener('click', () => {
      speedIdx = (speedIdx + 1) % SPEEDS.length;
      audio.playbackRate = SPEEDS[speedIdx];
      speedBtn.textContent = String(SPEEDS[speedIdx]).replace('.', ',') + '×';
    });
    return root;
  }

  async function process(p) {
    p.dataset[MARK] = '1';
    try {
      const info = mediaInfo(p);
      if (info === 'pending') { delete p.dataset[MARK]; p.dataset[MARK + 'Err'] = String((p.dataset[MARK + 'Err'] | 0) + 1); setTimeout(schedule, 800); return; }
      if (!info) return;
      const wrapper = p.parentElement && p.parentElement.parentElement;   // div com a miniatura + "Clique para visualizar"
      if (!wrapper || !wrapper.parentElement) return;
      const player = await build(info);
      // evita duplicar caso o React tenha recriado o bloco
      wrapper.parentElement.querySelectorAll(':scope > .tc-audio[data-for="' + info.id + '"]').forEach((n) => n.remove());
      wrapper.after(player);
      wrapper.setAttribute('data-tc-hide-media', '');
    } catch (e) {
      delete p.dataset[MARK];    // deixa o cartão original e permite tentar de novo mais tarde
      p.dataset[MARK + 'Err'] = String((p.dataset[MARK + 'Err'] | 0) + 1);
    }
  }

  let queued = false;
  function scan() {
    queued = false;
    document.querySelectorAll('p').forEach((p) => {
      if (p.dataset[MARK] || (p.dataset[MARK + 'Err'] | 0) >= 6) return;
      if (!/Clique para visualizar/i.test(p.textContent)) return;
      process(p);
    });
  }
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(scan); } };

  function start() {
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    schedule();
  }
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
