(function () {
'use strict';

var S = VIDI.samples();
var T = VIDI.time;
var ACC = '#E3136F';
/* one film per capability */
var SLUG_P = 'card', SLUG_G = 'shard', SLUG_R = 'pearl', SLUG_SH = 'storm', SLUG_C = 'dentist', SLUG_Q = 'goldfish', SLUG_M = 'thermostat';
var PARSE = S[SLUG_P], GRD = S[SLUG_G], RETF = S[SLUG_R], SHOTF = S[SLUG_SH], CHAPF = S[SLUG_C], ASK = S[SLUG_Q], MMF = S[SLUG_M];
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
var pct = function (v) { return (v * 100) + '%'; };

/* ── the clips, one video element each, created on demand ───────────── */
var ACTS = [
  { slug: SLUG_P, data: PARSE },
  { slug: SLUG_G, data: GRD },
  { slug: SLUG_R, data: RETF },
  { slug: SLUG_SH, data: SHOTF },
  { slug: SLUG_C, data: CHAPF },
  { slug: SLUG_Q, data: ASK },
  { slug: SLUG_M, data: MMF }
];

/* ── the beats ──────────────────────────────────────────────────────── */
var G = GRD.grounding;                         // 3 queries
var GWIN = [[28.6, 38.5], [57.6, 66.3], [67.1, 76.4]];  // a readable window inside each query's tracks
var byQuery = function (list, q) { return list.filter(function (x) { return x.query === q || x.q === q; })[0]; };
var RET = byQuery(RETF.retrieval, 'Blue Lantern neon sign at night');
var MISS = RETF.retrieval.filter(function (r) { return !r.segments.length; })[0];   // returns nothing, honestly
var QA = byQuery(ASK.qa, 'Why does the little brother come back crying to the couple?');
/* multimodal retrieval: one question asked with a picture, shown with its ground truth (1 fps marks, half a second either side) */
var MM = MMF.mmtr[0];
var MMSPANS = MM.gold_ranges.map(function (r) { var h = 0.5 / (MM.annotation_fps || 1); return { start: Math.max(0, r[0] - h), end: r[1] + h }; });
var MMIMG = new Image(); MMIMG.src = 'assets/' + MM.reference;
/* dialogue: the first half of Open Wide, where all three voices are heard */
var DLG = CHAPF.dialogue, DLGWIN = [0.1, 44.9];
var DLGIN = DLG.lines.filter(function (l) { return l.start < DLGWIN[1]; });
var spk = function (n) { return 'Speaker ' + n; };
/* highlights: the four stretches Vidi picked out of Open Wide, played back to back */
var HL = CHAPF.highlights;
/* audio notes for The Thermostat War: no timestamps, so the beat plays the film through and the notes stay put */
var AU = MMF.audio;
var auN = function (k) { return AU.transcript.filter(function (x) { return x.kind === k; }).length; };
var QAWIN = QA.evidence.map(function (e) {
  return [Math.max(0, e.start - 1.3), Math.min(ASK.meta.duration, e.end + 1.3)];
});

var BEATS = [
  { key: 'parsing', name: 'Parsing', act: 0, len: 1.4, ranges: [[70.25, 107.5]] },
  { key: 'grounding', name: 'Grounding', act: 1, len: 1.4, ranges: GWIN },
  { key: 'retrieval', name: 'Retrieval', act: 2, len: 1.2, ranges: RET.segments.map(function (s) { return [s.start, s.end]; }) },
  { key: 'shots', name: 'Shots', act: 3, len: 1.3, ranges: [[0.2, SHOTF.meta.duration - 0.6]] },
  { key: 'chapters', name: 'Chapters', act: 4, len: 1.2, ranges: [[0.2, CHAPF.meta.duration - 0.6]] },
  { key: 'vqa', name: 'Video QA', act: 5, len: 1.1, ranges: QAWIN },
  { key: 'mmtr', name: 'Multimodal', act: 6, len: 1.2, ranges: MMSPANS.map(function (x) { return [x.start + 0.05, x.end - 0.05]; }) },
  { key: 'dialogue', name: 'Dialogue', act: 4, len: 1.4, ranges: [DLGWIN] },
  { key: 'highlights', name: 'Highlights', act: 4, len: 1.4, ranges: HL.segments.map(function (h) { return [h.start + 0.05, h.end - 0.05]; }) },
  { key: 'audio', name: 'Audio', act: 6, len: 1.2, ranges: [[0.2, MMF.meta.duration - 0.6]] }
];
var TOTAL = BEATS.reduce(function (a, b) { return a + b.len; }, 0);

var reel = $('#reel'), frame = $('#frame'), cv = $('#ovl'), ctx = cv.getContext('2d');
var qline = $('#qline'), roA = $('#ro-a'), roT = $('#ro-t'), roS = $('#ro-s'), roC = $('#ro-c');
var drail = $('#drail'), stepsEl = $('#steps'), ofEl = $('#of');
var heads = $$('.beat-h'), sides = $$('.beat-p');
$('#au-count').textContent = auN('speech') + ' lines of speech · ' + auN('sound') + ' sounds · ' + auN('music') + ' music cues · '
  + AU.key_points.length + ' key points';
$('#hl-sum').textContent = '“' + HL.summary + '”';
$('#hl-count').textContent = HL.segments.length + ' highlights · '
  + Math.round(HL.segments.reduce(function (a, h) { return a + h.end - h.start; }, 0)) + ' of ' + Math.round(CHAPF.meta.duration) + ' seconds';
$('#dlg-count').textContent = DLG.speakers + ' speakers · ' + DLG.lines.length + ' lines · ' + DLGIN.length + ' of them in this window';
$('#vqa-a').textContent = '“' + QA.q + '” — ' + QA.a;

reel.style.setProperty('--units', TOTAL.toFixed(2));

/* ── video plumbing ─────────────────────────────────────────────────── */
var audioEnabled = false;
function ensure(ai) {
  var a = ACTS[ai];
  if (a.v) return a.v;
  var v = document.createElement('video');
  v.muted = !audioEnabled; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
  v.tabIndex = -1; v.setAttribute('aria-hidden', 'true');
  v.style.display = 'none';
  v.addEventListener('seeked', function () { a.seeking = false; });
  v.addEventListener('loadeddata', function () {
    paint();
  });
  v.src = 'assets/' + a.slug + '.mp4';
  frame.insertBefore(v, cv);
  a.v = v;
  return v;
}
var act = -1, beat = -1, seg = 0, want = null, stepPlay = false;
var frameVisible = false, userPaused = false, playRequest = 0;
var grabbing = false;   /* the opening still is taken from the first clip before scrubbing starts */
function setAct(ai) {
  if (act === ai) return;
  act = ai;
  var v = ensure(ai);
  ACTS.forEach(function (a, i) {
    if (!a.v) return;
    a.v.style.display = i === ai ? 'block' : 'none';
    if (i !== ai) { try { a.v.pause(); } catch (e) {} }
  });
  roA.textContent = ACTS[ai].slug + '.mp4';
  roC.textContent = ACTS[ai].data.meta.source.split('|')[0].trim();
  want = null;
  sizeFrame();
}
/* stepping through on a phone: let the band take the clip's own shape */
function sizeFrame() {
  var m = ACTS[act] && ACTS[act].data.meta;
  if (mode === 'step' && m) frame.style.height = 'min(calc(100vw / ' + (m.w / m.h).toFixed(3) + '), 46vh)';
  else frame.style.height = '';
  cw = 0;
}
function cur() { return ACTS[act] && ACTS[act].v; }

/* throttled scrubbing: at most one seek every 70ms, only when the clip is ready */
var lastSeek = 0;
function pump(now) {
  if (grabbing) return;
  var a = ACTS[act]; if (!a || !a.v || want === null) return;
  var v = a.v;
  if (a.seeking || v.readyState < 1 || now - lastSeek < 70) return;
  if (Math.abs(v.currentTime - want) < 0.05) return;
  a.seeking = true; lastSeek = now;
  try { v.currentTime = want; } catch (e) { a.seeking = false; }
}

/* ── canvas ─────────────────────────────────────────────────────────── */
var geo = { x: 0, y: 0, scale: 1, w: 0, h: 0 }, cw = 0, ch = 0, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  var w = cv.clientWidth, h = cv.clientHeight;
  if (w === cw && h === ch && cv.width) return;
  cw = w; ch = h;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
}
function mono(size, weight) { ctx.font = (weight || 500) + ' ' + size + 'px "Geist Mono", ui-monospace, monospace'; }
function rect(b) { return [geo.x + b[0] * geo.scale, geo.y + b[1] * geo.scale, b[2] * geo.scale, b[3] * geo.scale]; }
function box(b, color, lw, dash) {
  var r = rect(b);
  ctx.strokeStyle = color; ctx.lineWidth = lw || 1.4;
  if (dash) ctx.setLineDash([5, 4]);
  ctx.strokeRect(r[0] + 0.5, r[1] + 0.5, r[2], r[3]);
  ctx.setLineDash([]);
  return r;
}
function tag(text, x, y, bg, fg, size, right) {
  size = size || (cw < 620 ? 10 : 11.5);
  mono(size);
  var w = ctx.measureText(text).width + 10, h = size + 8;
  var lx = clamp(right ? x - w : x, 2, Math.max(2, cw - w - 2));
  var ly = y - h; if (ly < 2) ly = clamp(y + 2, 2, ch - h - 2);
  ctx.fillStyle = bg; ctx.fillRect(lx, ly, w, h);
  ctx.fillStyle = fg; ctx.fillText(text, lx + 5, ly + h - 6);
}
/* the beat's own readout, kept clear of the query line and the footer strip */
function beatTag(text, bg, hasQ) {
  /* on a narrow band a long query wraps to three lines; sit the readout just under it, whatever its height */
  if (cw < 620) tag(text, geo.x + 8, hasQ ? Math.max(geo.y + 58, qline.offsetTop + qline.offsetHeight + 22) : geo.y + 30, bg, '#fff', 10);
  else if (hasQ) tag(text, geo.x + geo.w - 10, geo.y + 30, bg, '#fff', 13, true);
  else tag(text, geo.x + 10, geo.y + 30, bg, '#fff', 12);
}
/* a timeline drawn inside the picture: blocks, ticks, playhead.
   On a phone-sized band there is no room for it; the data rail below carries it. */
function strip(dur, blocks, t, opt) {
  if (cw < 620) return;
  opt = opt || {};
  var x0 = geo.x + 1, W = Math.max(10, geo.w - 2), H = 5, y = geo.y + geo.h - 62;
  ctx.fillStyle = 'rgba(8,17,26,.62)';
  ctx.fillRect(x0, y - 6, W, H + 12);
  ctx.fillStyle = 'rgba(255,255,255,.22)';
  ctx.fillRect(x0, y, W, H);
  (blocks || []).forEach(function (b) {
    /* b.c: a block with its own colour (a speaker), full strength only when hit */
    ctx.globalAlpha = b.c && !b.hit ? 0.5 : 1;
    ctx.fillStyle = b.c || (b.hit ? ACC : 'rgba(255,255,255,.55)');
    ctx.fillRect(x0 + (b.a / dur) * W, y, Math.max(1.5, ((b.b - b.a) / dur) * W), H);
    ctx.globalAlpha = 1;
  });
  (opt.ticks || []).forEach(function (tk) {
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.fillRect(x0 + (tk / dur) * W - 0.5, y - 3, 1, H + 6);
  });
  ctx.fillStyle = ACC;
  ctx.fillRect(clamp(x0 + (t / dur) * W - 1, x0, x0 + W - 2), y - 5, 2, H + 10);
}

/* ── per-beat painters ──────────────────────────────────────────────── */
var PAINT = {
  grounding: function (t) {
    var q = G[seg];
    q.tracks.forEach(function (tr) {
      var b = VIDI.boxAt(tr, t); if (!b) return;
      var r = box(b, ACC, 2.4);
      tag(tr.label, r[0], Math.max(r[1], geo.y + 52), ACC, '#fff');
    });
    roS.textContent = 'query ' + (seg + 1) + ' of ' + G.length;
  },
  parsing: function (t) {
    var list = [];
    PARSE.parsing.tracks.forEach(function (tr) {
      var b = VIDI.boxAt(tr, t); if (!b) return;
      list.push([tr, b]);
    });
    list.sort(function (a, b) { return (b[1][2] * b[1][3]) - (a[1][2] * a[1][3]); });
    list.forEach(function (p) {
      var tr = p[0], c = VIDI.TYPE_COLOR[tr.type] || ACC, bg = tr.type === 'background';
      var r = box(p[1], c, tr.type === 'character' ? 2.2 : 1.4, bg);
      if (tr.type === 'character') tag('#' + tr.id + ' ' + tr.name, r[0], r[1], c, '#fff');
      else if (tr.type === 'attachment') tag('#' + tr.id + ' ' + tr.category, r[0], r[1], c, '#fff', cw < 620 ? 9 : 10);
      else if (tr.type === 'text' && cw >= 620 && r[2] > 90) {
        var cap = tr.caption.length > 20 ? tr.caption.slice(0, 19) + '…' : tr.caption;
        tag('“' + cap + '”', r[0], r[1], c, '#fff', 9.5);
      }
    });
    roS.textContent = list.length + ' of ' + PARSE.parsing.stats.tracks + ' tracks on screen';
  },
  shots: function (t) {
    var sh = SHOTF.shots, i = VIDI.shotAt(sh, t), s = sh[i] || sh[0];
    if (i > 0 && t - s.start < 0.4) {
      ctx.strokeStyle = ACC; ctx.lineWidth = 4;
      ctx.strokeRect(geo.x + 2, geo.y + 2, geo.w - 4, geo.h - 4);
    }
    beatTag('shot ' + (i + 1) + ' / ' + sh.length + '   ' + T(s.start) + '–' + T(s.end), 'rgba(8,17,26,.75)', false);
    strip(SHOTF.meta.duration, null, t, { ticks: sh.slice(1).map(function (x) { return x.start; }) });
    roS.textContent = 'cut ' + Math.max(0, i) + ' of ' + (sh.length - 1) + ' passed';
  },
  chapters: function (t) {
    var ch7 = CHAPF.chapters, dur = CHAPF.meta.duration;
    var i = 0; for (var k = 0; k < ch7.length; k++) if (t >= ch7[k].start) i = k;
    var c = ch7[i], small = cw < 620;
    beatTag('chapter ' + (i + 1) + ' / ' + ch7.length + '   ' + T(c.start, 1) + '–' + T(c.end, 1)
      + (small ? '   ' + c.title : ''), 'rgba(8,17,26,.75)', false);
    if (!small) {
      ctx.font = '600 22px "Geist", ui-sans-serif, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 8;
      ctx.fillText(c.title, geo.x + 10, geo.y + geo.h - 76);
      ctx.shadowBlur = 0;
    }
    strip(dur, ch7.map(function (x, j) { return { a: x.start, b: x.end - 0.35, hit: j === i }; }), t);
    roS.textContent = '“' + c.title + '”';
  },
  retrieval: function (t) {
    var s = RET.segments[seg];
    beatTag('#' + (seg + 1) + '   ' + T(s.start) + '–' + T(s.end) + '   score ' + s.score.toFixed(2), ACC, true);
    strip(RETF.meta.duration, RET.segments.map(function (x, j) {
      return { a: x.start, b: x.end, hit: j === seg };
    }), t);
    roS.textContent = 'rank ' + (seg + 1) + ' of ' + RET.segments.length;
  },
  vqa: function (t) {
    var e = QA.evidence[seg];
    beatTag('evidence ' + (seg + 1) + ' / ' + QA.evidence.length + '   ' + T(e.start) + '–' + T(e.end), ACC, true);
    strip(ASK.meta.duration, QA.evidence.map(function (x, j) {
      return { a: x.start, b: x.end, hit: j === seg };
    }), t);
    roS.textContent = 'answering a question about the clip';
  },
  mmtr: function (t) {
    var x = MMSPANS[seg];
    beatTag('ground truth ' + (seg + 1) + ' / ' + MMSPANS.length + '   ' + T(x.start) + '–' + T(x.end), ACC, true);
    /* the reference sits in the corner of the picture, the way the question carries it */
    if (MMIMG.complete && MMIMG.naturalWidth && cw >= 620) {
      var sz = Math.round(Math.min(geo.h * 0.34, 150)), px = geo.x + geo.w - sz - 12, py = geo.y + 48;
      ctx.fillStyle = '#fff'; ctx.fillRect(px - 3, py - 3, sz + 6, sz + 6);
      ctx.drawImage(MMIMG, px, py, sz, sz);
      tag('@image1 · reference', px + sz + 3, py + sz + 22, ACC, '#fff', 10.5, true);
    }
    strip(MMF.meta.duration, MMSPANS.map(function (y, j) { return { a: y.start, b: y.end, hit: j === seg }; }), t);
    roS.textContent = 'interval ' + (seg + 1) + ' of ' + MMSPANS.length + ' · ground truth';
  },
  dialogue: function (t) {
    var i = VIDI.lineAt(DLG.lines, t), l = DLG.lines[i], small = cw < 620;
    if (l) {
      var c = VIDI.speakerColor(l.speaker);
      beatTag(spk(l.speaker) + '   ' + T(l.start) + '–' + T(l.end), c, false);
      /* the line itself, as a subtitle: on a phone the rail below carries it */
      if (!small) subtitle(l.text, c, spk(l.speaker));
    }
    strip(CHAPF.meta.duration, DLG.lines.map(function (x, j) {
      return { a: x.start, b: x.end, c: VIDI.speakerColor(x.speaker), hit: j === i };
    }), t);
    roS.textContent = l ? spk(l.speaker) + ' speaking' : DLG.speakers + ' speakers';
  },
  highlights: function (t) {
    var h = HL.segments[seg], small = cw < 620;
    beatTag('highlight ' + (seg + 1) + ' / ' + HL.segments.length + '   ' + T(h.start) + '–' + T(h.end)
      + (small ? '   ' + h.title : ''), ACC, false);
    if (!small) {
      ctx.font = '600 22px "Geist", ui-sans-serif, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 8;
      ctx.fillText(h.title, geo.x + 10, geo.y + geo.h - 76);
      ctx.shadowBlur = 0;
    }
    strip(CHAPF.meta.duration, HL.segments.map(function (x, j) { return { a: x.start, b: x.end, hit: j === seg }; }), t);
    roS.textContent = '“' + h.title + '”';
  },
  audio: function (t) {
    beatTag('audio notes · whole soundtrack · no timestamps', 'rgba(8,17,26,.75)', false);
    strip(MMF.meta.duration, [{ a: 0, b: MMF.meta.duration }], t);
    roS.textContent = AU.transcript.length + ' transcript entries';
  }
};
/* a centred, wrapped subtitle above the strip, led by the speaker's label */
function subtitle(text, color, who) {
  var size = cw < 900 ? 17 : 21, lh = size * 1.3, maxW = geo.w * 0.78;
  ctx.font = '600 ' + size + 'px "Geist", ui-sans-serif, sans-serif';
  var words = text.split(' '), rows = [], row = '';
  words.forEach(function (w) {
    var tryRow = row ? row + ' ' + w : w;
    if (ctx.measureText(tryRow).width > maxW && row) { rows.push(row); row = w; } else row = tryRow;
  });
  if (row) rows.push(row);
  var cx = geo.x + geo.w / 2, yb = geo.y + geo.h - 82;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 8;
  rows.forEach(function (r, k) { ctx.fillText(r, cx, yb - (rows.length - 1 - k) * lh); });
  ctx.shadowBlur = 0;
  ctx.textAlign = 'left';
  mono(11);
  var tw = ctx.measureText(who).width + 10, top = yb - (rows.length - 1) * lh - size - 26;
  ctx.fillStyle = color; ctx.fillRect(cx - tw / 2, top, tw, 19);
  ctx.fillStyle = '#fff'; ctx.fillText(who, cx - tw / 2 + 5, top + 13.5);
}

function paint() {
  var v = cur(); if (!v) return;
  resize();
  var b = BEATS[beat] || BEATS[0];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  if (v.readyState < 1) return;
  geo = VIDI.fitRect(v, cv);
  var t = v.currentTime;
  (PAINT[b.key] || function () {})(t);
  roT.textContent = T(t);
  if (railUpdate) railUpdate(t, seg);
}

/* ── data rail: one small structured readout per capability ─────────── */
var railUpdate = null;
function tl(inner) { return '<div class="tl">' + inner + '<i class="ph"></i></div>'; }
function blocks(dur, arr) {
  return arr.map(function (b, i) {
    return '<i class="blk" data-i="' + i + '" style="left:' + pct(b.a / dur) + ';width:' + pct(Math.max(0.004, (b.b - b.a) / dur)) + '">'
      + '</i>' + (b.label ? '<b style="left:' + pct(b.a / dur) + '">' + b.label + '</b>' : '');
  }).join('');
}
function phMover(dur) {
  var phs = $$('.ph', drail);
  return function (t) { var p = pct(clamp(t / dur, 0, 1)); phs.forEach(function (e) { e.style.left = p; }); };
}
var RAIL = {
  grounding: function () {
    var rows = G.map(function (q, i) {
      var span = q.tracks.reduce(function (a, tr) { return a + Object.keys(tr.boxes).length; }, 0);
      return '<div class="row" data-r="' + i + '"><span class="lab">“' + q.query + '”</span>'
        + tl(blocks(GRD.meta.duration, q.tracks.map(function (tr) { return { a: tr.start, b: tr.end }; })))
        + '<span class="num">' + span + ' boxes</span></div>';
    }).join('');
    drail.innerHTML = '<div class="lay q">' + rows + '</div>';
    var mv = phMover(GRD.meta.duration), rs = $$('.row', drail);
    return function (t, s) {
      mv(t);
      rs.forEach(function (r, i) { r.classList.toggle('on', i === s); });
    };
  },
  parsing: function () {
    var st = PARSE.parsing.stats, sh = PARSE.shots, dur = PARSE.meta.duration;
    var census = [['character', st.character], ['attachment', st.attachment], ['thing', st.thing],
      ['background', st.background], ['text', st.text]].filter(function (p) { return p[1] > 0; }).map(function (p) {
      return '<span><i style="--c:' + VIDI.TYPE_COLOR[p[0]] + '"></i><u>' + p[1] + '</u> ' + p[0] + '</span>';
    }).join('');
    var ids = PARSE.parsing.tracks.filter(function (x) { return x.type === 'character'; })
      .map(function (x) { return [x.id, x.name]; }).map(function (p) {
      var tr = PARSE.parsing.tracks.filter(function (x) { return x.id === p[0]; })[0];
      var bs = sh.filter(function (s) { return tr.shots.indexOf(s.index) >= 0; })
        .map(function (s) { return { a: s.start, b: s.end - 0.06 }; });
      return '<div class="row on"><span class="lab">#' + p[0] + ' ' + p[1] + '</span>' + tl(blocks(dur, bs)) + '</div>';
    }).join('');
    drail.innerHTML = '<div class="census">' + census + '</div><div class="lay id">' + ids + '</div>';
    var mv = phMover(dur);
    return function (t) { mv(t); };
  },
  shots: function () {
    var sh = SHOTF.shots, dur = SHOTF.meta.duration;
    var ticks = sh.map(function (s, i) {
      return '<i class="tick" data-i="' + i + '" style="left:' + pct(s.start / dur) + '"></i>';
    }).join('');
    drail.innerHTML = '<div class="lay id"><div class="row"><span class="lab">' + sh.length + ' shots</span>'
      + tl('<i class="blk" id="sh-now" style="left:0;width:0"></i>' + ticks) + '</div></div>'
      + '<p class="said" id="sh-desc"><b>shot 1</b></p>';
    var mv = phMover(dur), now = $('#sh-now'), desc = $('#sh-desc'), last = -1;
    return function (t) {
      mv(t);
      var i = VIDI.shotAt(sh, t), s = sh[i] || sh[0];
      if (i === last) return;
      last = i;
      now.style.left = pct(s.start / dur);
      now.style.width = pct((s.end - s.start) / dur);
      now.classList.add('hit');
      desc.innerHTML = '<b>shot ' + (i + 1) + ' · ' + T(s.start) + '–' + T(s.end) + '</b>' + s.desc;
    };
  },
  chapters: function () {
    var ch7 = CHAPF.chapters, dur = CHAPF.meta.duration;
    drail.innerHTML = '<div class="lay id"><div class="row"><span class="lab">' + ch7.length + ' chapters</span>'
      + tl(blocks(dur, ch7.map(function (c, i) {
          return { a: c.start, b: c.end - 0.4, label: (i + 1) + '. ' + c.title };
        }))) + '</div></div><p class="said" id="ch-desc"></p>';
    var mv = phMover(dur), desc = $('#ch-desc'), bls = $$('.blk', drail);
    var labs = $$('.tl b', drail), last = -1;
    return function (t) {
      mv(t);
      var i = 0; for (var k = 0; k < ch7.length; k++) if (t >= ch7[k].start) i = k;
      if (i === last) return;
      last = i;
      bls.forEach(function (b, j) { b.classList.toggle('hit', j === i); });
      labs.forEach(function (b, j) { b.classList.toggle('hit', j === i); });
      desc.innerHTML = '<b>' + T(ch7[i].start, 1) + '–' + T(ch7[i].end, 1) + '</b>' + ch7[i].summary;
    };
  },
  retrieval: function () {
    var dur = RETF.meta.duration;
    var rows = RET.segments.map(function (s, i) {
      return '<div class="row" data-r="' + i + '"><span class="lab">#' + (i + 1) + ' &nbsp;' + T(s.start) + '–' + T(s.end) + '</span>'
        + tl(blocks(dur, [{ a: s.start, b: s.end }]))
        + '<span class="num">score ' + s.score.toFixed(2) + '<span class="bar"><i style="width:' + pct(s.score) + '"></i></span></span></div>';
    }).join('');
    drail.innerHTML = '<div class="lay q">' + rows + '</div>'
      + '<p class="said" id="re-why"></p>'
      + '<p class="said miss"><b>no match</b>“' + MISS.query + '” — 0 segments returned.</p>';
    var mv = phMover(dur), rs = $$('.row', drail), why = $('#re-why'), last = -1;
    return function (t, s) {
      mv(t);
      rs.forEach(function (r, i) { r.classList.toggle('on', i === s); });
      if (s === last) return;
      last = s;
      why.innerHTML = '<b>why #' + (s + 1) + '</b>' + RET.segments[s].why;
    };
  },
  vqa: function () {
    var dur = ASK.meta.duration;
    var rows = QA.evidence.map(function (e, i) {
      return '<div class="row" data-r="' + i + '"><span class="lab">evidence ' + (i + 1) + '</span>'
        + tl(blocks(dur, [{ a: e.start, b: e.end }]))
        + '<span class="num">' + T(e.start) + '–' + T(e.end) + '</span></div>';
    }).join('');
    drail.innerHTML = '<div class="lay q">' + rows + '</div>'
      + '<p class="said"><b>asked</b>“' + QA.q + '” · ' + SLUG_Q + '.mp4 · ' + ASK.meta.title + '</p>';
    var mv = phMover(dur), rs = $$('.row', drail);
    return function (t, s) {
      mv(t);
      rs.forEach(function (r, i) { r.classList.toggle('on', i === s); });
    };
  },
  mmtr: function () {
    var dur = MMF.meta.duration;
    var rows = MMSPANS.map(function (x, i) {
      return '<div class="row" data-r="' + i + '"><span class="lab">interval ' + (i + 1) + '</span>'
        + tl(blocks(dur, [{ a: x.start, b: x.end }]))
        + '<span class="num">' + T(x.start) + '–' + T(x.end) + '</span></div>';
    }).join('');
    drail.innerHTML = '<div class="lay q">' + rows + '</div>'
      + '<p class="said"><b>asked</b>“' + MM.task + '” · ' + SLUG_M + '.mp4 · ' + MMF.meta.title + ' · <em>ground truth, not a model answer</em></p>';
    var mv = phMover(dur), rs = $$('.row', drail);
    return function (t, s) {
      mv(t);
      rs.forEach(function (r, i) { r.classList.toggle('on', i === s); });
    };
  },
  dialogue: function () {
    var dur = CHAPF.meta.duration, who = [];
    for (var n = 1; n <= DLG.speakers; n++) who.push(n);
    var rows = who.map(function (n) {
      var mine = DLG.lines.filter(function (l) { return l.speaker === n; });
      var bl = DLG.lines.map(function (l, j) {
        if (l.speaker !== n) return '';
        return '<i class="blk" data-j="' + j + '" style="left:' + pct(l.start / dur) + ';width:' + pct(Math.max(0.004, (l.end - l.start) / dur)) + '"></i>';
      }).join('');
      return '<div class="row" data-s="' + n + '" style="--c:' + VIDI.speakerColor(n) + '"><span class="lab"><i></i>' + spk(n) + '</span>'
        + tl(bl) + '<span class="num">' + mine.length + ' lines</span></div>';
    }).join('');
    drail.innerHTML = '<div class="lay q sp">' + rows + '</div><p class="said" id="dl-line"></p>';
    var mv = phMover(dur), rs = $$('.row', drail), bls = $$('.blk', drail), out = $('#dl-line'), last = -2;
    return function (t) {
      mv(t);
      var i = VIDI.lineAt(DLG.lines, t);
      /* between lines, keep the last one spoken on the rail */
      var shown = i;
      if (shown < 0) for (var k = 0; k < DLG.lines.length; k++) if (DLG.lines[k].end <= t) shown = k;
      if (shown === last) return;
      last = shown;
      var l = DLG.lines[shown];
      rs.forEach(function (r) { r.classList.toggle('on', !!l && +r.dataset.s === l.speaker); });
      bls.forEach(function (b) { b.classList.toggle('hit', +b.dataset.j === shown); });
      out.innerHTML = l ? '<span class="who" style="--c:' + VIDI.speakerColor(l.speaker) + '">' + spk(l.speaker) + ' · ' + T(l.start) + '–' + T(l.end) + '</span>' + l.text
        : '<b>' + DLG.speakers + ' speakers</b>' + DLG.lines.length + ' lines, each with a start, an end and a speaker label';
    };
  },
  highlights: function () {
    var dur = CHAPF.meta.duration;
    var rows = HL.segments.map(function (h, i) {
      return '<div class="row" data-r="' + i + '"><span class="lab">' + (i + 1) + '. ' + h.title + '</span>'
        + tl(blocks(dur, [{ a: h.start, b: h.end }]))
        + '<span class="num">' + T(h.start) + '–' + T(h.end) + '</span></div>';
    }).join('');
    drail.innerHTML = '<div class="lay q">' + rows + '</div><p class="said" id="hl-why"></p>';
    var mv = phMover(dur), rs = $$('.row', drail), why = $('#hl-why'), last = -1;
    return function (t, s) {
      mv(t);
      rs.forEach(function (r, i) { r.classList.toggle('on', i === s); });
      if (s === last) return;
      last = s;
      why.innerHTML = '<b>why #' + (s + 1) + '</b>' + HL.segments[s].description;
    };
  },
  audio: function () {
    var census = [['speech', auN('speech')], ['sound', auN('sound')], ['music', auN('music')]].map(function (p, i) {
      return '<span><i style="--c:' + ['var(--ink)', 'var(--ochre)', 'var(--sage)'][i] + '"></i><u>' + p[1] + '</u> ' + p[0] + '</span>';
    }).join('');
    var rows = AU.key_points.map(function (k) {
      return '<div class="row on"><span class="lab">' + k.label + '</span><span class="kp">' + k.text + '</span></div>';
    }).join('');
    drail.innerHTML = '<div class="census">' + census + '</div><div class="lay id kpl">' + rows + '</div>';
    return null;
  }
};

/* ── beat switching ─────────────────────────────────────────────────── */
var QTEXT = {
  grounding: function () { return ['grounding', G[seg].query]; },
  retrieval: function () { return ['retrieval', RET.query]; },
  vqa: function () { return ['question', QA.q]; },
  mmtr: function () { return ['image query', MM.task]; }
};
function setQline() {
  var b = BEATS[beat], f = QTEXT[b.key];
  if (!f) { qline.classList.remove('on'); qline.innerHTML = ''; return; }
  var p = f();
  qline.innerHTML = '<b>' + p[0] + '</b><span>“' + p[1] + '”</span>';
  qline.classList.add('on');
}
function setBeat(i, force) {
  i = clamp(i, 0, BEATS.length - 1);
  if (i === beat && !force) return;
  var b = BEATS[i];
  stopPlay(); userPaused = false;
  beat = i; seg = 0;
  setAct(b.act);
  heads.forEach(function (h) { h.classList.toggle('on', +h.dataset.b === i); });
  sides.forEach(function (p) { p.classList.toggle('on', +p.dataset.b === i); });
  stepBtns.forEach(function (btn, k) { btn.setAttribute('aria-current', String(k === i)); });
  railUpdate = RAIL[b.key] ? RAIL[b.key]() : (drail.innerHTML = '', null);
  setQline();
  ofEl.textContent = (i + 1) + ' of ' + BEATS.length;
  prevBtn.disabled = i === 0;
  nextBtn.disabled = i === BEATS.length - 1;
  var v = cur();
  v.loop = false;
  try { v.pause(); } catch (e) {}
  want = b.ranges[0][0] + 0.08;
  paint();
  autoPlay();
}
function setSeg(i) {
  if (i === seg) return;
  seg = i;
  setQline();
}

/* ── the rail of six ────────────────────────────────────────────────── */
var stepBtns = BEATS.map(function (b, i) {
  var el = document.createElement('button');
  el.type = 'button';
  el.innerHTML = '<i></i>' + b.name;
  el.setAttribute('aria-current', 'false');
  el.addEventListener('click', function () { goTo(i); });
  stepsEl.appendChild(el);
  return el;
});
function beatStart(i) { var u = 0; for (var k = 0; k < i; k++) u += BEATS[k].len; return u; }
function goTo(i) {
  if (mode === 'step') { setBeat(i); return; }
  var span = reel.offsetHeight - window.innerHeight;
  var y = reel.offsetTop + span * (beatStart(i) + 0.1 * BEATS[i].len) / TOTAL;
  window.scrollTo({ top: y, behavior: VIDI.reduced() ? 'auto' : 'smooth' });
}

/* ── scroll driving ─────────────────────────────────────────────────── */
var ticking = false;
/* The opening fades and settles a little as the walkthrough rides up over it.
   Runs in both modes; under reduced motion it only fades, it does not move. */
var openEl = $('#top');
function fadeOpening() {
  var h = Math.max(1, openEl.offsetHeight * 0.72);
  var p = clamp(window.pageYOffset / h, 0, 1);
  openEl.style.setProperty('--f', (1 - p).toFixed(3));
  openEl.style.setProperty('--y', VIDI.reduced() ? '0px' : (p * 26).toFixed(1) + 'px');
}

function onScroll() {
  fadeOpening();
  if (mode !== 'scroll' || ticking) return;
  ticking = true;
  requestAnimationFrame(function () {
    ticking = false;
    var span = Math.max(1, reel.offsetHeight - window.innerHeight);
    var p = clamp((window.pageYOffset - reel.offsetTop) / span, 0, 0.99999) * TOTAL;
    var i = 0, u = p;
    while (i < BEATS.length - 1 && u >= BEATS[i].len) { u -= BEATS[i].len; i++; }
    var local = u / BEATS[i].len;
    stepBtns.forEach(function (btn, k) {
      btn.style.setProperty('--p', (k < i ? 100 : k === i ? local * 100 : 0) + '%');
    });
    setBeat(i);
    /* Scrolling selects the capability; its video plays the annotated ranges. */
    /* keep the next act's clip loading from the start of this beat: every beat is its own film now */
    var nb = BEATS[i + 1];
    if (nb && nb.act !== BEATS[i].act) ensure(nb.act);
  });
}

/* ── step mode (reduced motion, narrow screens): tap through ─────────── */
var playBtn = $('#play'), prevBtn = $('#prev'), nextBtn = $('#next');
var audioBtn = $('#walkthrough-audio');
audioBtn.addEventListener('click', function () {
  audioEnabled = !audioEnabled;
  ACTS.forEach(function (a) { if (a.v) a.v.muted = !audioEnabled; });
  var label = audioEnabled ? 'Mute walkthrough audio' : 'Enable walkthrough audio';
  audioBtn.setAttribute('aria-pressed', String(audioEnabled));
  audioBtn.setAttribute('aria-label', label);
  audioBtn.title = label;
  $('#audio-label').textContent = audioEnabled ? 'Mute audio' : 'Enable audio';
  if (audioEnabled && frameVisible && !document.hidden && !userPaused && !VIDI.reduced()) {
    if (stepPlay) cur().play().catch(function () { stopPlay(); });
    else startPlay(false);
  }
});
prevBtn.addEventListener('click', function () { setBeat(beat - 1); });
nextBtn.addEventListener('click', function () { setBeat(beat + 1); });
playBtn.addEventListener('click', function () {
  if (stepPlay) { userPaused = true; stopPlay(); return; }
  userPaused = false; startPlay(false);
});
function startPlay(reset) {
  var v = cur(); if (!v) return;
  if (stepPlay) return;
  var request = ++playRequest;
  stepPlay = true; playBtn.textContent = 'Pause';
  if (!reset && want !== null) v.currentTime = want;
  want = null;
  if (reset) { seg = 0; setQline(); v.currentTime = BEATS[beat].ranges[0][0]; }
  v.play().catch(function () { if (request === playRequest) stopPlay(); });
}
function autoPlay() {
  if (frameVisible && !document.hidden && !userPaused && !VIDI.reduced()) startPlay(true);
}
function stopPlay() {
  playRequest++;
  stepPlay = false; playBtn.textContent = 'Play this beat';
  var v = cur(); if (v) { try { v.pause(); } catch (e) {} }
}
function stepTick() {
  if (!stepPlay) return;
  var v = cur(), b = BEATS[beat]; if (!v) return;
  var r = b.ranges[seg];
  if (v.currentTime >= r[1] - 0.02) {
    if (seg < b.ranges.length - 1) { setSeg(seg + 1); v.currentTime = b.ranges[seg][0]; }
    else { setSeg(0); v.currentTime = b.ranges[0][0]; }
  }
}

/* ── mode ───────────────────────────────────────────────────────────── */
var mqNarrow = window.matchMedia('(max-width: 880px)');
var mqShort = window.matchMedia('(max-height: 900px)');
var mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
var mode = '';
function setMode() {
  var m = (mqNarrow.matches || mqShort.matches || mqMotion.matches) ? 'step' : 'scroll';
  if (m === mode) return;
  mode = m;
  reel.classList.toggle('step', m === 'step');
  document.body.classList.toggle('m-step', m === 'step');
  sizeFrame();
  stopPlay();
  if (m === 'step') { setBeat(beat < 0 ? 0 : beat, true); }
  else { setBeat(beat < 0 ? 0 : beat, true); onScroll(); }
}
(mqNarrow.addEventListener ? mqNarrow.addEventListener('change', setMode) : mqNarrow.addListener(setMode));
(mqShort.addEventListener ? mqShort.addEventListener('change', setMode) : mqShort.addListener(setMode));
(mqMotion.addEventListener ? mqMotion.addEventListener('change', setMode) : mqMotion.addListener(setMode));

/* ── loop ───────────────────────────────────────────────────────────── */
function loop(now) {
  pump(now);
  stepTick();
  paint();
  requestAnimationFrame(loop);
}
function navh() {
  var n = document.querySelector('.nav');
  document.documentElement.style.setProperty('--navh', (n ? n.offsetHeight : 57) + 'px');
}
setTimeout(function () { grabbing = false; }, 6000);
/* The walkthrough's fine print, counted from the sample files themselves. */
(function walkthroughNote() {
  var n = Object.keys(S).length;
  $('#reel-led').textContent = 'Vidi ran these ' + n
    + ' clips ahead of time; this page reads the results.';
})();
navh();
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', function () { cw = 0; navh(); onScroll(); }, { passive: true });
setMode();
setBeat(0, true);
onScroll();
requestAnimationFrame(loop);
/* Only the visible clip runs. Explicit pause and reduced-motion preferences win. */
if (window.IntersectionObserver) {
  new IntersectionObserver(function (entries) {
    frameVisible = entries[0].isIntersecting && entries[0].intersectionRatio >= 0.25;
    if (frameVisible) autoPlay(); else stopPlay();
  }, { threshold: [0, 0.25] }).observe(frame);
}
document.addEventListener('visibilitychange', function () {
  if (document.hidden) stopPlay(); else autoPlay();
});

/* ── the six ────────────────────────────────────────────────────────── */
(function six() {
  var order = ['parsing', 'grounding', 'retrieval', 'shots', 'chapters', 'mmtr', 'dialogue', 'highlights', 'audio'];
  var shortNames = { parsing: 'Parsing', grounding: 'Grounding', retrieval: 'Retrieval', shots: 'Shot detection',
    chapters: 'Chapters', mmtr: 'Media search', dialogue: 'Dialogue', highlights: 'Highlights', audio: 'Audio notes' };
  var icons = {
    parsing: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    grounding: '<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/><circle cx="12" cy="12" r="3"/>',
    retrieval: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M7 10h6M10 7v6"/>',
    shots: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 3v18M6 9h2M16 15h2"/>',
    chapters: '<path d="M6 4h12a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 4v16M12 9h5M12 13h5"/>',
    mmtr: '<rect x="3" y="3" width="15" height="15" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m4 15 5-5 4 4M18 14v7M14 18h7"/>',
    dialogue: '<path d="M4 4h13a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM7 8h7M7 11h4"/>',
    highlights: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>',
    audio: '<path d="M3 10v4M7 6v12M12 3v18M17 7v10M21 10v4"/>'
  };
  var idx = {}; BEATS.forEach(function (b, i) { idx[b.key] = i; });
  var host = $('#six-grid');
  host.innerHTML = order.map(function (k) {
    var c = VIDI.CAPS.filter(function (x) { return x[0] === k; })[0];
    var label = c[1].replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    var description = c[2].replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    return '<button type="button" data-b="' + idx[k] + '" aria-label="' + label
      + '" aria-describedby="cap-desc-' + k + '" title="' + label + ' — ' + description + '">'
      + '<svg class="cap-icon" viewBox="0 0 24 24" aria-hidden="true">' + icons[k] + '</svg>'
      + '<h3 class="cap-title"><span class="cap-long">' + c[1] + '</span><span class="cap-short">' + shortNames[k] + '</span></h3>'
      + '<svg class="cap-go" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>'
      + '<p class="cap-desc" id="cap-desc-' + k + '">' + c[2] + '</p></button>';
  }).join('');
  $$('button', host).forEach(function (b) {
    b.addEventListener('click', function () {
      goTo(+b.dataset.b);
      if (mode === 'step') reel.scrollIntoView({ behavior: VIDI.reduced() ? 'auto' : 'smooth', block: 'start' });
    });
  });
  var about = $('.cap-about');
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape') about.open = false; });
  document.addEventListener('click', function (event) { if (!about.contains(event.target)) about.open = false; });
})();

/* ── developer panel ────────────────────────────────────────────────── */
var esc = function (s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
function hlJSON(s) {
  return esc(s).replace(/("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?)|([{}\[\],])/g,
    function (m, str, colon, num, p) {
      return str ? (colon ? '<span class="k">' + str + '</span><span class="p">' + colon + '</span>'
                          : '<span class="s">' + str + '</span>')
        : num ? '<span class="num">' + num + '</span>'
        : '<span class="p">' + p + '</span>';
    });
}
(function panes() {
  var chapters = CHAPF.chapters.slice(0, 3);
  var j1 = '"chapters": ' + JSON.stringify(chapters, null, 2).replace(/\n/g, '\n') ;
  j1 = j1.replace(/\n\]$/, ',\n  … ' + (CHAPF.chapters.length - 3) + ' more\n]');
  $('#json1').innerHTML = hlJSON(j1);
  $('#json1').tabIndex = 0;
  $('#json1').setAttribute('aria-label', 'The first three chapters returned for ' + SLUG_C + '.mp4');

  var g0 = G[0], tr = g0.tracks[0];
  var keys = Object.keys(tr.boxes).slice(0, 5);
  var j2 = '"grounding": [\n  {\n    "query": ' + JSON.stringify(g0.query) + ',\n    "tracks": [\n      {\n'
    + '        "label": ' + JSON.stringify(tr.label) + ',\n'
    + '        "start": ' + tr.start + ',\n        "end": ' + tr.end + ',\n'
    + '        "boxes": {\n'
    + keys.map(function (k) { return '          "' + k + '": [' + tr.boxes[k].join(', ') + ']'; }).join(',\n')
    + ',\n          … ' + (Object.keys(tr.boxes).length - keys.length) + ' more keyframes\n'
    + '        }\n      }\n    ]\n  }\n]';
  $('#json2').innerHTML = hlJSON(j2);
  $('#json2').tabIndex = 0;
  $('#json2').setAttribute('aria-label', 'A grounding track returned for ' + SLUG_G + '.mp4');

  var code = 'const [top] = ' + SLUG_R + '.retrieval\n'
    + '  .find(r => r.query === ' + JSON.stringify(RET.query) + ').segments;';
  $('#snip').innerHTML = esc(code)
    .replace(/("[^"]*")/g, '<span class="s">$1</span>')
    .replace(/\b(const|find)\b/g, '<span class="kw">$1</span>');
  $('#snip').tabIndex = 0;
  $('#snip').setAttribute('aria-label', 'Reading the top-ranked segment out of the returned JSON');
  var top = RET.segments[0];
  $('#out').innerHTML = '→ <b>{ start: ' + top.start + ', end: ' + top.end + ', score: ' + top.score + ' }</b>  '
    + T(top.start) + '–' + T(top.end) + ' of ' + Math.round(RETF.meta.duration) + 's';
})();
(function tabs() {
  var t = [$('#tab1'), $('#tab2')], p = [$('#pane1'), $('#pane2')];
  function sel(i, focus) {
    t.forEach(function (x, k) {
      x.setAttribute('aria-selected', String(k === i));
      x.tabIndex = k === i ? 0 : -1;
      p[k].classList.toggle('on', k === i);
    });
    if (focus) t[i].focus();
  }
  t.forEach(function (x, i) {
    x.addEventListener('click', function () { sel(i); });
    x.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); sel(1 - i, true); }
    });
  });
})();

/* ── the film ─────────────────────────────────────────────────────────
   A player for assets/history-grid.mp4. It starts muted, as a video in a page
   should; the sound button says what pressing it will do rather than what
   the state is. Scrubbing writes to the video and the video writes back. */
(function film() {
  var v = $('#fp-v'); if (!v) return;
  var cover = $('#fp-cover'), play = $('#fp-play'), seek = $('#fp-seek'),
      clock = $('#fp-t'), sound = $('#fp-sound');
  var scrubbing = false;

  function dur() { return (isFinite(v.duration) && v.duration > 0) ? v.duration : 95; }
  function paint() {
    var p = Math.min(1, v.currentTime / dur());
    if (!scrubbing) seek.value = String(Math.round(p * 1000));
    seek.style.setProperty('--played', p.toFixed(4));
    clock.textContent = T(v.currentTime, true) + '\u200A/\u200A' + T(dur(), true);
    seek.setAttribute('aria-valuetext', T(v.currentTime, true) + ' of ' + T(dur(), true));
  }
  function toggle() {
    if (v.paused) { var p = v.play(); if (p) p.catch(function () {}); } else { v.pause(); }
  }

  v.addEventListener('loadedmetadata', paint);
  v.addEventListener('timeupdate', paint);
  v.addEventListener('play', function () { play.textContent = 'Pause'; cover.hidden = true; });
  v.addEventListener('pause', function () { play.textContent = 'Play'; });
  v.addEventListener('ended', function () { cover.hidden = false; });
  play.addEventListener('click', toggle);
  cover.addEventListener('click', toggle);
  v.addEventListener('click', toggle);
  seek.addEventListener('input', function () {
    scrubbing = true;
    seek.style.setProperty('--played', (Number(seek.value) / 1000).toFixed(4));
    v.currentTime = Number(seek.value) / 1000 * dur();
  });
  seek.addEventListener('change', function () { scrubbing = false; });
  sound.addEventListener('click', function () {
    v.muted = !v.muted;
    sound.textContent = v.muted ? 'Turn sound on' : 'Turn sound off';
  });

  /* The history film starts only on user action and pauses off screen. */
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting || es[0].intersectionRatio < 0.25) v.pause();
    }, { threshold: [0, 0.25] }).observe(v);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) v.pause();
  });

  paint();
})();
})();
