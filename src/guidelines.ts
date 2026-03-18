const CORE = `# Generative UI Design System — Core

## Philosophy
Widgets are inline conversation enhancements. Minimal chrome, no heavy shadows or gradients.
The canvas has a dark theme — design for dark mode first, CSS variables handle everything.

## Structure order (streaming-friendly)
Always: <style> → HTML content → <script> last.
Never use HTML comments (<!-- -->) — they break DOM diffing.

## Typography
- Two font weights only: 400 and 500. Never 600+.
- Sentence case. No Title Case or ALL CAPS.
- Sizes: --font-size-xs through --font-size-2xl

## Colors — ALL via CSS variables
Available variables (resolved in the canvas dark theme):
  --color-bg-primary / secondary / tertiary
  --color-text-primary / secondary / tertiary
  --color-border / border-strong
  --color-accent    (green #00ff88)
  --color-success   (#00ff88)
  --color-warning   (#ffaa00)
  --color-error     (#ff4466)

Never hardcode hex colors. All variables are pre-defined in the canvas shell.

## Layout tokens
  --space-xs(4px) --space-sm(8px) --space-md(12px) --space-lg(16px) --space-xl(24px)
  --radius-sm(6px) --radius-md(8px) --radius-lg(10px) --radius-xl(14px)

## sendPrompt()
  window.sendPrompt("text") — sends text back to Claude as tool result.

## CDN allowlist (scripts must load from these)
  https://cdn.jsdelivr.net
  https://cdnjs.cloudflare.com
  https://unpkg.com
  https://esm.sh

## Do NOT
- No gradients on frequently-updating elements
- No position:fixed at top level
- No document.write(), alerts, confirms
- Scripts depending on DOMContentLoaded may not fire — use inline init
`;

const CHART = `## Chart module — Chart.js

### Canvas wrapper — always use relative container with explicit height
  <div style="position:relative; height:280px;">
    <canvas id="myChart"></canvas>
  </div>

### Load at end of widget_code
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js"></script>

### Init pattern
  const ctx = document.getElementById('myChart');
  new Chart(ctx, {
    type: 'bar', // bar | line | pie | doughnut | radar | scatter
    data: { labels: [...], datasets: [{ data: [...], backgroundColor: [...] }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#8888a0' } },
        y: { grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#8888a0' }, beginAtZero: true }
      }
    }
  });

### Color — read CSS vars at runtime
  const style = getComputedStyle(document.documentElement);
  const accent = style.getPropertyValue('--color-accent').trim();

### Rules
- Disable default legend, build custom HTML legend
- Negative: -$5M not $-5M. Large: 1.2M, 340K
- Each chart in its own .card with relative container
`;

const DIAGRAM = `## Diagram module — SVG

### ViewBox checklist
1. All nodes fit with ≥16px padding on all sides
2. No text clipped — measure label width before placing
3. Arrow tips fully visible (extra space at endpoints)
4. ratio matches window aspect
5. No overlapping labels or connectors

### Font width (px/char at 13px)
  Uppercase: 9px | Lowercase: 6.5px | Digit/punct: 6px

### Pre-built classes (include in widget <style>)
  .node { fill:var(--color-bg-secondary); stroke:var(--color-border-strong); stroke-width:1; rx:6; }
  .arr  { fill:none; stroke:var(--color-text-secondary); stroke-width:1.2; marker-end:url(#arr); }
  .t    { font-size:13px; fill:var(--color-text-primary); font-family:-apple-system,sans-serif; }
  .ts   { font-size:11px; fill:var(--color-text-secondary); }

### Arrow marker
  <marker id="arr" markerWidth="7" markerHeight="7" refX="5" refY="2.5" orient="auto">
    <path d="M0,0 L0,5 L7,2.5 z" fill="context-stroke"/>
  </marker>

### Decision
  "how does X work" → Illustrative (left-to-right flow)
  "what is X"       → Structural (hierarchy/tree)
  "X vs Y"          → Side-by-side columns

### Budget: max 5 words/node, 4 nodes/tier, 3 nesting levels
### Critical: connector paths need fill="none" (SVG default is black)
`;

const MOCKUP = `## Mockup module — UI components

### Card
  <div class="card">...</div>
  .card { background:var(--color-bg-secondary); border:1px solid var(--color-border);
          border-radius:var(--radius-lg); padding:var(--space-lg) var(--space-xl); }

### Metric card
  <div class="card metric">
    <span class="metric-value">$4.2M</span>
    <span class="metric-label">Revenue</span>
  </div>
  .metric { display:flex; flex-direction:column; gap:var(--space-xs); }
  .metric-value { font-size:var(--font-size-2xl); font-weight:500; color:var(--color-accent); }
  .metric-label { font-size:var(--font-size-sm); color:var(--color-text-secondary); }

### Table
  .tbl { width:100%; border-collapse:collapse; font-size:12px; }
  .tbl th { padding:7px 10px; font-size:10px; font-weight:500;
            color:var(--color-text-tertiary); text-transform:uppercase;
            letter-spacing:.06em; border-bottom:1px solid var(--color-border); }
  .tbl td { padding:8px 10px; border-bottom:1px solid var(--color-border);
            color:var(--color-text-secondary); font-family:monospace; font-size:11px; }
  .tbl tr.hl td { color:var(--color-accent); }
  .tbl tr:hover td { background:var(--color-bg-tertiary); }

### Badge
  .badge { display:inline-block; padding:1px 6px; border-radius:3px; font-size:9px; font-weight:500; }
  .badge.ok   { background:rgba(0,255,136,.1); color:var(--color-accent); }
  .badge.warn { background:rgba(255,170,0,.1); color:var(--color-warning); }
  .badge.err  { background:rgba(255,68,102,.1); color:var(--color-error); }

### Grid
  .grid-2 { display:grid; grid-template-columns:1fr 1fr; gap:var(--space-lg); }
  .grid-3 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:var(--space-lg); }
  .grid-4 { display:grid; grid-template-columns:repeat(4,1fr); gap:var(--space-md); }
`;

const INTERACTIVE = `## Interactive module

### State pattern
  const state = { value: 50, mode: 'linear' };
  function render() { /* update DOM from state */ }
  // Attach events after DOM is ready (scripts run last)

### Range slider
  <input type="range" min="0" max="100" value="50" id="sl">
  input[type=range] { width:100%; accent-color:var(--color-accent); cursor:pointer; }

### Tab group
  <div class="tabs">
    <button class="tab active" data-v="a">A</button>
    <button class="tab" data-v="b">B</button>
  </div>
  .tabs { display:flex; gap:3px; background:var(--color-bg-tertiary);
          padding:3px; border-radius:var(--radius-md); width:fit-content; }
  .tab  { background:transparent; border:none; border-radius:var(--radius-sm);
          padding:5px 14px; font-size:12px; cursor:pointer;
          color:var(--color-text-secondary); font-family:inherit; transition:all .12s; }
  .tab.active { background:var(--color-bg-primary); color:var(--color-text-primary);
                box-shadow:0 1px 3px rgba(0,0,0,.4); }

### Send result back to Claude
  document.getElementById('confirm').addEventListener('click', () => {
    window.sendPrompt('User selected: ' + JSON.stringify(state));
  });
`;

const ART = `## Art module — SVG illustrations

### Setup
  <svg viewBox="0 0 800 400" xmlns="http://www.w3.org/2000/svg"
       style="width:100%;height:auto;display:block;">
    <rect width="800" height="400" fill="var(--color-bg-secondary)"/>
  </svg>

### Palette ramps (illustration only, not for semantic meaning)
  Green:  #00ff88 #00cc6a #008844 #004422
  Amber:  #ffaa00 #cc8800 #885500
  Blue:   #4499ff #2266cc #113388
  Purple: #aa88ff #7755cc #442299

### Rules
  - Max 3 color ramps per illustration
  - Text on colored bg: use darkest stop of same ramp
  - Avoid large linear gradients (flash during DOM diffs)
  - Define shapes once in <defs>, reuse with <use transform="...">
`;

const MODULE_SECTIONS: Record<string, string[]> = {
  chart:       [CHART],
  diagram:     [DIAGRAM],
  mockup:      [MOCKUP],
  interactive: [INTERACTIVE],
  art:         [ART],
};

export const AVAILABLE_MODULES = ['chart', 'diagram', 'mockup', 'interactive', 'art'] as const;

export function getGuidelines(modules: string[]): string {
  const parts: string[] = [CORE];
  const seen = new Set<string>();
  for (const mod of modules) {
    const sections = MODULE_SECTIONS[mod.toLowerCase()] ?? [];
    for (const s of sections) {
      if (!seen.has(s)) { seen.add(s); parts.push(s); }
    }
  }
  return parts.join('\n\n---\n\n') + '\n';
}
