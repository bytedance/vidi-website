/* Vidi site — shared helpers. Depends on assets/samples.js (window.VIDI_SAMPLES). */
window.VIDI = (function () {
  const S = window.VIDI_SAMPLES || {};
  const TYPE_COLOR = {
    character: '#E3136F', attachment: '#C77900', thing: '#1F8A70',
    thing_group: '#3E6CA8', background: '#6E8497', text: '#7A4EA8',
  };
  const CAPS = [
    ['grounding', 'Spatio-temporal grounding', 'Ask for a thing in words; get its box in every frame it appears.'],
    ['retrieval', 'Temporal retrieval', 'Ask in words; get the moments that answer, ranked, with start and end times.'],
    ['shots', 'Shot detection', 'Every cut in the edit, found to the frame.'],
    ['chapters', 'Chaptering', 'The video divided into titled chapters that follow its structure.'],
    ['parsing', 'Video parsing', 'Every entity boxed, typed and tracked, with the same ID across cuts.'],
    ['vqa', 'Video QA', 'Questions answered from the video, with the timestamps the answer came from.'],
    ['mmtr', 'Multimodal temporal retrieval', 'Ask with a picture, a clip or a sound; get every moment in the video that matches it.'],
    ['dialogue', 'Follow the conversation', 'Follow who said what, with speaker-labelled dialogue.'],
    ['highlights', 'Discover the highlights', 'Find the standout actions, reveals and moments worth revisiting.'],
    ['audio', 'Parse audio information', 'Turn speech and sounds into useful notes and takeaways.'],
  ];
  /* one colour per speaker label in a dialogue result; wraps after five */
  const SPEAKER_COLOR = ['#E3136F', '#3E6CA8', '#C77900', '#1F8A70', '#7A4EA8'];
  const speakerColor = (n) => SPEAKER_COLOR[(Math.max(1, n) - 1) % SPEAKER_COLOR.length];

  const samples = () => S;
  const sample = (slug) => S[slug];
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** 12.4 -> "0:12.4" ; whole=true -> "0:12" */
  function time(t, whole) {
    t = Math.max(0, t || 0);
    const m = Math.floor(t / 60), s = t - m * 60;
    return whole ? `${m}:${String(Math.floor(s)).padStart(2, '0')}`
                 : `${m}:${(s < 10 ? '0' : '') + s.toFixed(1)}`;
  }

  /** Interpolate a track's box at time t. Boxes are {"<seconds>": [x,y,w,h]}. */
  function boxAt(track, t, maxGap = 0.6) {
    const keys = track._k || (track._k = Object.keys(track.boxes).map(Number).sort((a, b) => a - b));
    if (!keys.length) return null;
    if (t < keys[0] - maxGap || t > keys[keys.length - 1] + maxGap) return null;
    let lo = 0, hi = keys.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (keys[mid] < t) lo = mid + 1; else hi = mid; }
    const after = keys[lo], before = keys[Math.max(0, lo - (keys[lo] > t ? 1 : 0))];
    if (after === before) return track.boxes[String(after.toFixed(2))] || track.boxes[String(after)];
    if (after - before > maxGap * 2) return null;
    const A = get(track, before), B = get(track, after);
    if (!A || !B) return A || B;
    const f = (t - before) / (after - before);
    return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f, A[3] + (B[3] - A[3]) * f];
  }
  const get = (track, k) => track.boxes[k.toFixed(2)] ?? track.boxes[String(k)] ?? null;

  /** Maps video pixel space (w x h) onto the element box of an object-fit:contain video. */
  function fitRect(video, el) {
    const vw = video.videoWidth || 16, vh = video.videoHeight || 9;
    const cw = el.clientWidth, ch = el.clientHeight;
    const scale = Math.min(cw / vw, ch / vh);
    const w = vw * scale, h = vh * scale;
    return { x: (cw - w) / 2, y: (ch - h) / 2, scale, w, h };
  }

  /**
   * Draws labelled boxes over a <video>.
   *   const ov = VIDI.overlay(videoEl, canvasEl);
   *   ov.render(t) is called for you each frame; supply boxes via ov.setSource(fn)
   *   where fn(t) -> [{box:[x,y,w,h], label, color, dashed, dim}]
   */
  function overlay(video, canvas) {
    const ctx = canvas.getContext('2d');
    let source = () => [], raf = 0, stopped = false;
    function resize() {
      const r = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * r);
      canvas.height = Math.round(canvas.clientHeight * r);
    }
    function draw() {
      resize();
      const r = canvas.width / Math.max(1, canvas.clientWidth);
      const f = fitRect(video, canvas);
      ctx.setTransform(r, 0, 0, r, 0, 0);
      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
      const items = source(video.currentTime) || [];
      for (const it of items) {
        if (!it || !it.box) continue;
        const [x, y, w, h] = it.box;
        const X = f.x + x * f.scale, Y = f.y + y * f.scale, W = w * f.scale, H = h * f.scale;
        ctx.save();
        ctx.globalAlpha = it.dim ? 0.38 : 1;
        ctx.strokeStyle = it.color || '#E3136F';
        ctx.lineWidth = it.thick || 1.6;
        if (it.dashed) ctx.setLineDash([5, 4]);
        ctx.strokeRect(X, Y, W, H);
        ctx.setLineDash([]);
        if (it.label) {
          ctx.font = '500 12px "Geist", ui-sans-serif, system-ui, sans-serif';
          const tw = ctx.measureText(it.label).width + 10;
          const ty = Y > 18 ? Y - 17 : Y + H + 1;
          ctx.fillStyle = it.color || '#E3136F';
          ctx.fillRect(X, ty, tw, 16);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(it.label, X + 5, ty + 12);
        }
        ctx.restore();
      }
    }
    function loop() { if (stopped) return; draw(); raf = requestAnimationFrame(loop); }
    loop();
    addEventListener('resize', draw, { passive: true });
    return {
      setSource(fn) { source = fn; draw(); },
      redraw: draw,
      stop() { stopped = true; cancelAnimationFrame(raf); },
      /** Restarts a stopped loop (pages pause overlays that scroll off screen). */
      resume() { if (stopped) { stopped = false; loop(); } },
    };
  }

  /** Shot index containing time t. */
  const shotAt = (shots, t) => Math.max(0, shots.findIndex(s => t >= s.start && t < s.end));

  /** Builds a proportional clickable shot strip into `el`. onPick(i) gets the shot index. */
  function shotStrip(el, shots, duration, onPick) {
    el.className = 'shotstrip';
    el.innerHTML = '';
    shots.forEach((s, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.flexGrow = String(Math.max(0.02, (s.end - s.start) / duration));
      b.title = `Shot ${i + 1} · ${time(s.start)}–${time(s.end)}${s.desc ? ' · ' + s.desc : ''}`;
      b.setAttribute('aria-label', b.title);
      b.addEventListener('click', () => onPick && onPick(i));
      el.appendChild(b);
    });
    return {
      mark(i) { [...el.children].forEach((c, j) => c.setAttribute('aria-current', String(j === i))); },
    };
  }

  /** Grabs a still from a video at time t into a canvas (for filmstrips, crops). */
  function grab(video, t, canvas, crop) {
    return new Promise((resolve) => {
      const done = () => {
        const ctx = canvas.getContext('2d');
        const vw = video.videoWidth, vh = video.videoHeight;
        const c = crop || [0, 0, vw, vh];
        /* no crop: fit the whole frame (a portrait clip is pillarboxed, not stretched) */
        const k = crop ? 0 : Math.min(canvas.width / vw, canvas.height / vh);
        const dw = crop ? canvas.width : vw * k, dh = crop ? canvas.height : vh * k;
        if (!crop) { ctx.fillStyle = '#0A1219'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
        ctx.drawImage(video, c[0], c[1], c[2], c[3], (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
        resolve(canvas);
      };
      if (Math.abs(video.currentTime - t) < 0.02 && video.readyState >= 2) return done();
      video.addEventListener('seeked', function h() { video.removeEventListener('seeked', h); requestAnimationFrame(done); });
      video.currentTime = t;
    });
  }

  /**
   * Real client-side shot detection for uploaded video: samples frames and compares
   * downscaled luma histograms. Returns [{index,start,end}]. Honest, if coarse.
   */
  async function detectShots(video, { step = 0.25, threshold = 0.32, onProgress } = {}) {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const dur = video.duration, cuts = [0];
    let prev = null;
    for (let t = 0; t < dur; t += step) {
      await new Promise(r => { video.addEventListener('seeked', function h() { video.removeEventListener('seeked', h); r(); }); video.currentTime = t; });
      ctx.drawImage(video, 0, 0, 64, 36);
      const d = ctx.getImageData(0, 0, 64, 36).data, hist = new Float32Array(32);
      for (let i = 0; i < d.length; i += 4) hist[(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) >> 3]++;
      const n = 64 * 36; for (let i = 0; i < 32; i++) hist[i] /= n;
      if (prev) {
        let bc = 0; for (let i = 0; i < 32; i++) bc += Math.sqrt(hist[i] * prev[i]);
        if (Math.sqrt(Math.max(0, 1 - bc)) > threshold) cuts.push(+t.toFixed(2));
      }
      prev = hist;
      if (onProgress) onProgress(t / dur);
    }
    cuts.push(+dur.toFixed(2));
    const shots = [];
    for (let i = 0; i < cuts.length - 1; i++) if (cuts[i + 1] - cuts[i] > 0.2) shots.push({ index: shots.length, start: cuts[i], end: cuts[i + 1] });
    return shots;
  }

  /** Index of the dialogue line being spoken at time t, or -1 between lines. */
  const lineAt = (lines, t) => lines.findIndex(l => t >= l.start && t < l.end);

  return { samples, sample, time, boxAt, fitRect, overlay, shotAt, shotStrip, grab, detectShots, reduced, lineAt, speakerColor, TYPE_COLOR, CAPS };
})();
