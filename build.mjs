// Builds dist/index.html from content/days/*.md. No dependencies.
// Day file format:
//   ---\ndate: YYYY-MM-DD\n---
//   ## Technique name
//   Description paragraph(s), in your own words.
//   video: https://www.youtube.com/watch?v=ID "Video title"
//   variation: Variation name | https://www.youtube.com/watch?v=ID "Video title"
import { readFileSync, readdirSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const vidOf = line => {
  const m = line.match(/(https?:\/\/\S+)(?:\s+"([^"]*)")?/);
  if (!m) return null;
  const url = new URL(m[1]);
  const id = url.hostname === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v');
  return { url: m[1], id, title: m[2] || '' };
};

function parse(text, file) {
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fm) throw new Error(`${file}: missing front matter`);
  const date = (fm[1].match(/^date:\s*(\d{4}-\d{2}-\d{2})/m) || [])[1];
  if (!date) throw new Error(`${file}: missing date`);
  const techs = [];
  for (const block of text.slice(fm[0].length).split(/^## /m).slice(1)) {
    const [name, ...lines] = block.split('\n');
    const t = { name: name.trim(), desc: [], video: null, vars: [] };
    let para = [];
    const flush = () => { if (para.length) t.desc.push(para.join(' ')); para = []; };
    for (const raw of lines) {
      const line = raw.trim();
      if (line.startsWith('video:')) { flush(); t.video = vidOf(line); }
      else if (line.startsWith('variation:')) {
        flush();
        const [vname, rest = ''] = line.slice(10).split('|');
        t.vars.push({ name: vname.trim(), ...vidOf(rest) });
      } else if (!line) flush();
      else para.push(line);
    }
    flush();
    techs.push(t);
  }
  return { date, techs };
}

const thumb = v => v && v.id ? `<a class="thumb" href="${esc(v.url)}" target="_blank" rel="noopener" aria-label="Watch: ${esc(v.title)}"><span class="t">${esc(v.title)}</span><img src="https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/hqdefault.jpg" alt="" loading="lazy"><span class="p"></span></a>` : '';

const fmtDate = d => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

const days = readdirSync('content/days').filter(f => f.endsWith('.md'))
  .map(f => parse(readFileSync(`content/days/${f}`, 'utf8'), f))
  .sort((a, b) => b.date.localeCompare(a.date));

const body = days.map(d => `<section class="day" id="d-${d.date}"><h2>${fmtDate(d.date)}</h2>
${d.techs.map(t => `<article class="tech">
  ${thumb(t.video)}
  <div><h3>${esc(t.name)}</h3>${t.desc.map(p => `<p>${esc(p)}</p>`).join('')}${t.video ? `<a class="src" href="${esc(t.video.url)}" target="_blank" rel="noopener">${esc(t.video.title || t.video.url)}</a>` : ''}</div>
  ${t.vars.length ? `<div class="vars"><h4>Variations</h4><div class="vgrid">${t.vars.map(v => `<div>${thumb(v)}<b>${esc(v.name)}</b></div>`).join('')}</div></div>` : ''}
</article>`).join('\n')}
</section>`).join('\n');

// Belt and training-day grid
const site = JSON.parse(readFileSync('site.json', 'utf8'));
const BELTS = { white: ['#f2f2f2', '#000'], blue: ['#1c4fc4', '#000'], purple: ['#6b2fb3', '#000'], brown: ['#6b3e1e', '#000'], black: ['#111', '#c8102e'] };
const [beltCol, barCol] = BELTS[site.belt] || BELTS.white;
const stripeDates = site.stripeDates || [];
const stripes = Math.min(4, stripeDates.length);
const beltSvg = `<svg class="belt" viewBox="0 0 520 72" role="img" aria-label="${esc(site.belt)} belt, ${stripes} stripe${stripes === 1 ? '' : 's'}">
<rect x="1" y="1" width="518" height="70" fill="${beltCol}" stroke="#000" stroke-width="2"/>
<path d="M1 12H519M1 60H519" stroke="#ffffff33" stroke-width="1"/>
<rect x="380" y="1" width="110" height="70" fill="${barCol}"/>
${Array.from({ length: stripes }, (_, i) => `<rect x="${466 - i * 18}" y="1" width="9" height="70" fill="#fff"/>`).join('')}
</svg>`;

const shortDate = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const timeline = `<ol class="prog" aria-label="Stripe progression">${[0, 1, 2, 3].map(i => stripeDates[i]
  ? `<li class="got"><i></i><time datetime="${esc(stripeDates[i])}">${shortDate(stripeDates[i])}</time></li>`
  : `<li><i></i><span></span></li>`).join('')}</ol>`;
const ymd = d => d.toISOString().slice(0, 10);
const now = new Date(); const todayUTC = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
const start = new Date(todayUTC); const WEEKS = 12;
start.setUTCDate(start.getUTCDate() - ((todayUTC.getUTCDay() + 6) % 7) - (WEEKS - 1) * 7);
const trained = new Set(days.map(d => d.date));
let cells = '', count = 0;
for (let i = 0; i < WEEKS * 7; i++) {
  const d = new Date(start); d.setUTCDate(d.getUTCDate() + i);
  const k = ymd(d);
  if (d > todayUTC) { cells += '<i class="fut"></i>'; continue; }
  const on = trained.has(k); if (on) count++;
  cells += on ? `<a class="on" href="#d-${k}" title="${fmtDate(k)}"></a>` : `<i title="${fmtDate(k)}"></i>`;
}
// Weekly line chart for the same weeks as the grid
const weekly = Array.from({ length: WEEKS }, (_, w) => {
  let n = 0;
  for (let d = 0; d < 7; d++) { const x = new Date(start); x.setUTCDate(x.getUTCDate() + w * 7 + d); if (trained.has(ymd(x))) n++; }
  return n;
});
const W = 380, H = 220, L = 30, R = 12, T = 14, B = 30;
const yMax = Math.max(3, ...weekly);
const px = i => L + (i * (W - L - R)) / (WEEKS - 1);
const py = v => T + (H - T - B) * (1 - v / yMax);
const pts = weekly.map((v, i) => `${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ');
const yTicks = Array.from({ length: yMax + 1 }, (_, v) => v);
const xLab = weekly.map((_, i) => i).filter(i => i % 4 === 0 || i === WEEKS - 1).map(i => {
  const d = new Date(start); d.setUTCDate(d.getUTCDate() + i * 7);
  return `<text x="${px(i)}" y="${H - 8}" text-anchor="${i === WEEKS - 1 ? 'end' : i === 0 ? 'start' : 'middle'}">${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</text>`;
}).join('');
const first = weekly.slice(0, WEEKS / 2).reduce((a, b) => a + b, 0), second = weekly.slice(WEEKS / 2).reduce((a, b) => a + b, 0);
const chart = `<figure class="line"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Classes per week over the last ${WEEKS} weeks">
${yTicks.map(v => `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" class="g"/><text x="${L - 8}" y="${py(v) + 4}" text-anchor="end">${v}</text>`).join('')}
<line x1="${L}" x2="${L}" y1="${T}" y2="${H - B}" class="ax"/><line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" class="ax"/>
<polyline points="${pts}" class="ln"/>
${weekly.map((v, i) => `<circle cx="${px(i)}" cy="${py(v)}" r="3.5"/>`).join('')}
${xLab}
</svg><figcaption>Classes per week. ${second > first ? 'Trending up' : second < first ? 'Trending down' : 'Holding steady'}: ${second} in the last 6 weeks, ${first} in the 6 before.</figcaption></figure>`;

const monthKey = ymd(todayUTC).slice(0, 7);
const weekStart = new Date(todayUTC); weekStart.setUTCDate(weekStart.getUTCDate() - (todayUTC.getUTCDay() + 6) % 7);
const stats = [
  [days.length, days.length === 1 ? 'Training day' : 'Training days'],
  [days.filter(d => d.date.startsWith(monthKey)).length, 'This month'],
  [days.reduce((a, d) => a + d.techs.length, 0), 'Techniques'],
];
const grid = `<div class="stats">${stats.map(([n, l]) => `<div><b>${n}</b><span>${l}</span></div>`).join('')}</div>
<div class="cal"><div class="days"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span>Sun</span></div><div class="cells">${cells}</div></div>
<p class="count">Last ${WEEKS} weeks</p></div>${chart}</div>`;

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mat journal</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="style.css">
</head>
<body>
<header><div class="wrap"><h1>Mat journal</h1>
<div class="top">${beltSvg}${timeline}</div>
${grid}
</div></header>
<main><div class="wrap">
${body}
</div></main>
<footer><div class="wrap">Descriptions are my own notes from class.</div></footer>
</body>
</html>
`;

mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
copyFileSync('style.css', 'dist/style.css');
console.log(`Built ${days.length} day(s) into dist/`);
