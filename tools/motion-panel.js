/*
 * LOCAL PREVIEW ONLY — no page references this file and GitHub Pages never loads it.
 * `python3 tools/preview.py` serves the site and injects it, so the entrance tokens in
 * assets/style.css (`--m-*`) can be tuned live on the real pages. The panel core below is
 * compiled from the same TypeScript the other sites use (me.isjia.page
 * components/dev/motion-panel.ts, ascii.isjia.page src/dev/motion-panel.ts); this site's
 * tabs are at the end of the file.
 */
/**
 * Motion tuning panel — development only, never shipped to visitors.
 *
 * A small floating panel that writes the entrance motion tokens (CSS custom
 * properties on :root) the components read, so entrances can be tuned live on
 * real screens. One tab per kind of entrance; one row per value; a curve
 * preview; Replay, a 1x / 0.25x speed switch, Reset and Copy.
 *
 * Framework-free on purpose: the same file serves the Next.js site, the Vite
 * site and (compiled to plain JS) the static app site.
 */
/* ---------------- curve helpers (also used by the sites' own code) ---------------- */
/** cubic-bezier(x1, y1, x2, y2) as a function of progress in time. */
function cubicBezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = (s) => ((ax * s + bx) * s + cx) * s;
    const sy = (s) => ((ay * s + by) * s + cy) * s;
    const dx = (s) => (3 * ax * s + 2 * bx) * s + cx;
    return (t) => {
        if (t <= 0)
            return 0;
        if (t >= 1)
            return 1;
        let s = t;
        for (let i = 0; i < 8; i++) {
            const e = sx(s) - t;
            const d = dx(s);
            if (Math.abs(e) < 1e-6)
                break;
            if (Math.abs(d) < 1e-6)
                break;
            s -= e / d;
        }
        if (s < 0 || s > 1) {
            let lo = 0, hi = 1;
            s = t;
            for (let i = 0; i < 30; i++) {
                if (sx(s) < t)
                    lo = s;
                else
                    hi = s;
                s = (lo + hi) / 2;
            }
        }
        return sy(s);
    };
}
/** Peak of an easing function above 1, as { value, at } (at = 0..1 of the duration). */
function overshoot(ease) {
    let value = 1, at = 1;
    for (let i = 0; i <= 400; i++) {
        const t = i / 400, y = ease(t);
        if (y > value) {
            value = y;
            at = t;
        }
    }
    return { value, at };
}
/** Spring (mass 1) from rest at 0 to 1, sampled into a CSS linear() easing. */
function spring(stiffness, damping, mass = 1) {
    const dt = 1 / 1000;
    const xs = [];
    let x = 0, v = 0, still = 0;
    for (let i = 0; i < 4000; i++) {
        xs.push(x);
        const a = (-stiffness * (x - 1) - damping * v) / mass;
        v += a * dt;
        x += v * dt;
        if (Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.01) {
            if (++still > 16)
                break;
        }
        else
            still = 0;
    }
    xs.push(1);
    const n = xs.length - 1;
    const ease = (t) => {
        if (t <= 0)
            return 0;
        if (t >= 1)
            return 1;
        const f = t * n, i = Math.floor(f);
        return xs[i] + (xs[i + 1] - xs[i]) * (f - i);
    };
    const steps = 24;
    const pts = [];
    for (let i = 0; i <= steps; i++)
        pts.push(i === steps ? '1' : String(+ease(i / steps).toFixed(4)));
    return { ease, durMs: n, linear: `linear(${pts.join(', ')})` };
}
/* ---------------- the panel ---------------- */
const CSS = `
.mp{position:fixed;left:16px;bottom:16px;z-index:2147483000;width:320px;max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);overflow:auto;
  font:12px/1.35 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#ececec;background:rgba(24,24,26,.96);
  border:1px solid rgba(255,255,255,.12);border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.45);padding:10px;letter-spacing:0}
.mp *{box-sizing:border-box}
.mp.min>:not(.mp-top){display:none}
.mp.right{left:auto;right:16px}
.mp-top{display:flex;align-items:center;gap:6px;margin-bottom:8px}
.mp-title{font-weight:600;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mp button{font:inherit;color:inherit;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);border-radius:6px;padding:3px 8px;cursor:pointer}
.mp button:hover{background:rgba(255,255,255,.14)}
.mp button[hidden]{display:none}
.mp-seg{position:relative;display:flex;padding:2px;border-radius:7px;background:rgba(255,255,255,.07)}
.mp-seg button{position:relative;z-index:1;flex:1;border:0;background:none;padding:3px 7px;white-space:nowrap}
.mp-seg button[aria-pressed=true]{color:#111}
.mp-knob{position:absolute;top:2px;bottom:2px;border-radius:5px;background:#f2f2f2;transition:left .26s cubic-bezier(.22,1,.36,1),width .26s cubic-bezier(.22,1,.36,1)}
.mp-tabs{margin-bottom:10px;overflow-x:auto}
.mp-row{display:grid;grid-template-columns:78px 1fr 64px;align-items:center;gap:8px;margin:6px 0}
.mp-row label{color:#bdbdbd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mp-track{position:relative;height:22px}
.mp-track input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize}
.mp-rail{position:absolute;left:0;right:0;top:7px;height:8px;border:1px solid rgba(255,255,255,.28);border-radius:5px;overflow:hidden}
.mp-fill{position:absolute;left:0;top:0;bottom:0;background:rgba(255,255,255,.55)}
.mp-def{position:absolute;top:3px;width:1px;height:16px;background:#ffcf4a;opacity:.9;pointer-events:none}
.mp-handle{position:absolute;top:2px;width:6px;height:18px;margin-left:-3px;border-radius:3px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.6);pointer-events:none}
.mp-track input:focus-visible~.mp-handle{outline:2px solid #6cb4ff;outline-offset:1px}
.mp-val{border:1px solid rgba(255,255,255,.18);border-radius:5px;padding:2px 5px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.mp-curve{display:block;width:100%;height:96px;margin-top:8px;border-radius:6px;background:rgba(255,255,255,.04)}
.mp-foot{display:flex;gap:6px;margin-top:8px;justify-content:flex-end}
`;
function fmt(v, step) {
    const d = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));
    return v.toFixed(d);
}
function mountMotionPanel(opts) {
    if (document.querySelector('.mp'))
        return () => { };
    const store = `motion-panel:${opts.site}`;
    const saved = (() => {
        try {
            return JSON.parse(localStorage.getItem(store) || '{}');
        }
        catch {
            return {};
        }
    })();
    const values = {};
    const SPEED = { key: 'speed', label: 'Speed', min: 0.5, max: 2, step: 0.05, def: 1, unit: '×', hint: 'Playback speed: every duration is divided by it' };
    for (const t of opts.tabs) {
        values[t.id] = {};
        for (const r of [...t.rows, SPEED])
            values[t.id][r.key] = saved[t.id]?.[r.key] ?? r.def;
    }
    let slow = 1;
    let cur = opts.tabs[0];
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    const root = document.createElement('div');
    root.className = 'mp';
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'Motion tuning (development only)');
    document.body.append(root);
    const writeTokens = () => {
        const el = document.documentElement;
        for (const t of opts.tabs) {
            const v = values[t.id];
            for (const [k, val] of Object.entries(t.tokens(v, v.speed * slow)))
                el.style.setProperty(k, val);
        }
        try {
            localStorage.setItem(store, JSON.stringify(values));
        }
        catch { /* private mode */ }
    };
    const seg = (labels, pressed, on) => {
        const wrap = document.createElement('div');
        wrap.className = 'mp-seg';
        const knob = document.createElement('span');
        knob.className = 'mp-knob';
        wrap.append(knob);
        const btns = labels.map((l, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = l;
            b.addEventListener('click', () => { set(i); on(i); });
            wrap.append(b);
            return b;
        });
        const set = (i) => {
            btns.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
            requestAnimationFrame(() => {
                knob.style.left = btns[i].offsetLeft + 'px';
                knob.style.width = btns[i].offsetWidth + 'px';
            });
        };
        set(pressed);
        return { wrap, set };
    };
    /* top bar: title, speed switch, replay, minimise */
    const top = document.createElement('div');
    top.className = 'mp-top';
    const title = document.createElement('span');
    title.className = 'mp-title';
    title.textContent = 'Motion';
    const speedSeg = seg(['1x', '0.25x'], 0, i => { slow = i ? 0.25 : 1; writeTokens(); cur.replay(); });
    const replay = document.createElement('button');
    replay.type = 'button';
    replay.textContent = 'Replay';
    replay.addEventListener('click', () => cur.replay());
    const minBtn = document.createElement('button');
    minBtn.type = 'button';
    minBtn.textContent = '–';
    minBtn.setAttribute('aria-label', 'Collapse panel');
    minBtn.addEventListener('click', () => {
        root.classList.toggle('min');
        minBtn.textContent = root.classList.contains('min') ? '+' : '–';
    });
    const side = document.createElement('button');
    side.type = 'button';
    side.textContent = '⇆';
    side.setAttribute('aria-label', 'Move panel to the other side');
    side.addEventListener('click', () => root.classList.toggle('right'));
    top.append(title, speedSeg.wrap, replay, side, minBtn);
    const tabs = seg(opts.tabs.map(t => t.label), 0, i => { cur = opts.tabs[i]; render(); });
    tabs.wrap.classList.add('mp-tabs');
    const rowsEl = document.createElement('div');
    const svgNS = 'http://www.w3.org/2000/svg';
    const curve = document.createElementNS(svgNS, 'svg');
    curve.setAttribute('class', 'mp-curve');
    curve.setAttribute('viewBox', '0 0 300 96');
    curve.setAttribute('preserveAspectRatio', 'none');
    const foot = document.createElement('div');
    foot.className = 'mp-foot';
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.textContent = 'Reset';
    reset.addEventListener('click', () => {
        for (const r of [...cur.rows, SPEED])
            values[cur.id][r.key] = r.def;
        writeTokens();
        render();
        cur.replay();
    });
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Copy tokens';
    copy.addEventListener('click', async () => {
        const lines = [];
        for (const t of opts.tabs) {
            lines.push(`  /* ${t.label} */`);
            for (const [k, val] of Object.entries(t.tokens(values[t.id], values[t.id].speed)))
                lines.push(`  ${k}: ${val};`);
        }
        const text = `:root {\n${lines.join('\n')}\n}\n`;
        try {
            await navigator.clipboard.writeText(text);
            copy.textContent = 'Copied';
        }
        catch {
            console.log(text);
            copy.textContent = 'In console';
        }
        setTimeout(() => { copy.textContent = 'Copy tokens'; }, 1400);
    });
    foot.append(reset, copy);
    root.append(top, tabs.wrap, rowsEl, curve, foot);
    const drawCurve = () => {
        const { ease, durMs } = cur.curve(values[cur.id]);
        const peak = overshoot(ease);
        const lo = -0.05, hi = Math.max(1.12, peak.value + 0.04);
        const y = (p) => 90 - ((p - lo) / (hi - lo)) * 84;
        let d = '';
        for (let i = 0; i <= 150; i++)
            d += (i ? 'L' : 'M') + (i * 2).toFixed(1) + ' ' + y(ease(i / 150)).toFixed(2);
        const real = Math.round(durMs / values[cur.id].speed);
        let marks = `<line x1="0" x2="300" y1="${y(1)}" y2="${y(1)}" stroke="rgba(255,255,255,.18)" stroke-dasharray="3 3"/>`;
        if (peak.value > 1.0005) {
            const px = peak.at * 300, py = y(peak.value);
            marks += `<circle cx="${px}" cy="${py}" r="3" fill="#ffcf4a"/>` +
                `<text x="${Math.min(px + 6, 200)}" y="${py - 4}" fill="#ffcf4a" font-size="10">+${((peak.value - 1) * 100).toFixed(1)}% @ ${Math.round(peak.at * real)}ms</text>`;
        }
        marks += `<text x="296" y="92" text-anchor="end" fill="rgba(255,255,255,.45)" font-size="10">${real}ms</text>`;
        curve.innerHTML = marks + `<path d="${d}" fill="none" stroke="#fff" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`;
    };
    const syncReset = () => {
        reset.hidden = [...cur.rows, SPEED].every(r => values[cur.id][r.key] === r.def);
    };
    function render() {
        rowsEl.textContent = '';
        for (const r of [...cur.rows, SPEED]) {
            const row = document.createElement('div');
            row.className = 'mp-row';
            const id = `mp-${cur.id}-${r.key}`;
            const label = document.createElement('label');
            label.htmlFor = id;
            label.textContent = r.label;
            if (r.hint)
                label.title = r.hint;
            const track = document.createElement('div');
            track.className = 'mp-track';
            track.innerHTML = '<div class="mp-rail"><div class="mp-fill"></div></div><div class="mp-def"></div>';
            const input = document.createElement('input');
            input.type = 'range';
            input.id = id;
            input.min = String(r.min);
            input.max = String(r.max);
            input.step = String(r.step);
            input.value = String(values[cur.id][r.key]);
            const handle = document.createElement('div');
            handle.className = 'mp-handle';
            track.append(input, handle);
            const pct = (v) => ((v - r.min) / (r.max - r.min)) * 100 + '%';
            track.querySelector('.mp-def').style.left = pct(r.def);
            const val = document.createElement('output');
            val.className = 'mp-val';
            const paint = () => {
                const v = values[cur.id][r.key];
                track.querySelector('.mp-fill').style.width = pct(v);
                handle.style.left = pct(v);
                val.textContent = r.show ? r.show(v) : fmt(v, r.step) + r.unit;
            };
            input.addEventListener('input', () => {
                values[cur.id][r.key] = +input.value;
                paint();
                writeTokens();
                drawCurve();
                syncReset();
            });
            input.addEventListener('change', () => cur.replay());
            paint();
            row.append(label, track, val);
            rowsEl.append(row);
        }
        drawCurve();
        syncReset();
    }
    // A modal <dialog> makes everything outside it inert: ride along inside the open one so the panel stays usable.
    const follow = () => {
        const modal = Array.from(document.querySelectorAll('dialog[open]')).filter(d => d.matches(':modal')).pop();
        const host = modal ?? document.body;
        if (root.parentElement !== host)
            host.append(root);
    };
    const mo = new MutationObserver(follow);
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
    writeTokens();
    render();
    return () => { mo.disconnect(); root.remove(); style.remove(); };
}

/* ---------------- app.isjia.page tabs ---------------- */
const ease = cubicBezier(0.22, 1, 0.36, 1);
const ms = (v, speed) => Math.round(v / speed) + 'ms';
const px = v => v + 'px';
/** CSS animations replay when their name is taken away and given back. */
const restart = sel => document.querySelectorAll(sel).forEach(el => {
  el.style.animationName = 'none';
  void el.offsetWidth;
  el.style.animationName = '';
});
// Hover cannot be forced from script, so Replay uses a class with the hover state's rules.
const force = document.createElement('style');
force.textContent = '.ico.mp-hover .ico-pop{opacity:1;visibility:visible;transform:none;transition:opacity var(--m-tip-fade) ease,transform var(--m-tip-dur) var(--m-ease),visibility 0s}';
document.head.append(force);
let tipTimer;
const replayTip = () => {
  const ico = document.querySelector('.ico');
  if (!ico) return;
  clearTimeout(tipTimer);
  ico.classList.remove('mp-hover');
  tipTimer = setTimeout(() => { ico.classList.add('mp-hover'); tipTimer = setTimeout(() => ico.classList.remove('mp-hover'), 1800); }, 220);
};

mountMotionPanel({
  site: 'app.isjia.page',
  tabs: [
    {
      id: 'tip', label: 'Tooltip',
      rows: [
        { key: 'dur', label: 'Duration', min: 60, max: 600, step: 10, def: 140, unit: 'ms' },
        { key: 'offset', label: 'Offset', min: 0, max: 24, step: 1, def: 4, unit: 'px' },
        { key: 'scale', label: 'Start scale', min: 0.8, max: 1, step: 0.01, def: 0.97, unit: '' },
      ],
      tokens: (v, s) => ({ '--m-tip-dur': ms(v.dur, s), '--m-tip-fade': ms(v.dur * 100 / 140, s), '--m-tip-offset': px(v.offset), '--m-tip-scale': String(v.scale), '--m-tip-leave': ms(140, s) }),
      curve: v => ({ ease, durMs: v.dur }),
      replay: replayTip,
    },
    {
      id: 'list', label: 'List',
      rows: [
        { key: 'dur', label: 'Duration', min: 100, max: 800, step: 10, def: 360, unit: 'ms' },
        { key: 'offset', label: 'Offset', min: 0, max: 40, step: 1, def: 8, unit: 'px' },
        { key: 'stagger', label: 'Stagger', min: 0, max: 120, step: 5, def: 30, unit: 'ms' },
      ],
      tokens: (v, s) => ({ '--m-list-dur': ms(v.dur, s), '--m-list-fade': ms(v.dur / 2, s), '--m-list-offset': px(v.offset), '--m-list-stagger': ms(v.stagger, s) }),
      curve: v => ({ ease, durMs: v.dur }),
      replay: () => restart('.shelf .card, .wf-results .wf-row'),
    },
    {
      id: 'page', label: 'Panel',
      rows: [
        { key: 'dur', label: 'Duration', min: 100, max: 800, step: 10, def: 240, unit: 'ms' },
        { key: 'offset', label: 'Offset', min: 0, max: 40, step: 1, def: 8, unit: 'px' },
        { key: 'lead', label: 'Stagger', min: 0, max: 120, step: 5, def: 25, unit: 'ms', hint: 'Content behind its container' },
      ],
      tokens: (v, s) => ({ '--m-page-dur': ms(v.dur, s), '--m-page-fade': ms(v.dur * 160 / 240, s), '--m-page-offset': px(v.offset), '--m-page-lead': ms(v.lead, s), '--m-page-big': ms(v.dur * 1.5, s) }),
      curve: v => ({ ease, durMs: v.dur }),
      replay: () => restart('.mode-sheet, .mode-sheet .tr, .detail-hero .cinema, .detail-hero .tagline.dual .src, .wf-hero .figure, .wf-setup ol'),
    },
    {
      id: 'pop', label: 'Chip',
      rows: [
        { key: 'squash', label: 'Squash', min: 0.5, max: 1, step: 0.01, def: 0.86, unit: '' },
        { key: 'y1', label: 'Bounce', min: 1, max: 2.2, step: 0.01, def: 1.45, unit: '',
          show: y1 => '+' + ((overshoot(cubicBezier(0.2, y1, 0.35, 1)).value - 1) * 100).toFixed(1) + '%' },
      ],
      tokens: (v, s) => ({ '--m-pop-squash': String(v.squash), '--m-pop-ease': `cubic-bezier(0.2, ${v.y1}, 0.35, 1)`, '--m-pop-dur': ms(360, s), '--m-pop-fade': ms(170, s) }),
      curve: v => ({ ease: cubicBezier(0.2, v.y1, 0.35, 1), durMs: 360 }),
      replay: () => restart('.mode-sheet .sheet-status'),
    },
    {
      id: 'scroll', label: 'Scroll',
      rows: [
        { key: 'offset', label: 'Offset', min: 0, max: 48, step: 1, def: 10, unit: 'px' },
        { key: 'scale', label: 'Start scale', min: 0.85, max: 1, step: 0.005, def: 0.98, unit: '' },
      ],
      tokens: v => ({ '--m-reveal-offset': px(v.offset), '--m-reveal-scale': String(v.scale) }),
      curve: () => ({ ease: t => t, durMs: 1000 }),
      replay: () => { window.scrollBy({ top: -innerHeight * 0.4 }); setTimeout(() => window.scrollBy({ top: innerHeight * 0.4, behavior: 'smooth' }), 120); },
    },
  ],
});
