import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// Use only the public calendar. Keep the last good SVG if the format changes.
const username = 'BoonyasakR';
async function calendar() {
  const res = await fetch('https://github.com/users/' + username + '/contributions', {
    headers: { 'User-Agent': username + '-profile-calendar' },
    signal: AbortSignal.timeout(30000)
  });
  if (!res.ok) throw new Error('GitHub calendar: ' + res.status);
  return res.text();
}
const html = process.argv[2] ? readFileSync(process.argv[2], 'utf8') : await calendar();
const days = [...html.matchAll(/<td\b[^>]*\bdata-date="([0-9-]+)"[^>]*>/g)]
  .map(([tag, date]) => ({ date, level: Number(tag.match(/data-level="([0-4])"/)?.[1]) }))
  .sort((a, b) => a.date.localeCompare(b.date));
assert(days.length >= 360 && days.length <= 372, 'Unexpected calendar size');
const first = Date.parse(days[0].date);
const leading = new Date(first).getUTCDay();
const grid = Array.from({ length: Math.ceil((days.length + leading) / 7) }, () => Array(7).fill(0));
days.forEach(({ date, level }, i) => {
  assert.equal(Date.parse(date), first + i * 86400000);
  assert(Number.isInteger(level));
  grid[Math.floor((i + leading) / 7)][(i + leading) % 7] = level;
});

// Visit the occupied range of each week, then move right, never doubling back.
const route = [];
let row = 0;
function visit(x, y) {
  const last = route.at(-1);
  if (last) assert.equal(Math.abs(last.x - x) + Math.abs(last.y - y), 1);
  route.push({ x, y });
  row = y;
}

let direction = 1;
const weeks = grid.map((week, x) => ({
  x, lo: week.findIndex(Boolean), hi: week.findLastIndex(Boolean)
})).filter(w => w.lo >= 0);
let col = -3;
for (const [i, week] of weeks.entries()) {
  while (col < week.x) visit(++col, row);
  const next = weeks[i + 1] ?? week;
  const end = direction > 0 ? Math.max(week.hi, next.hi) : Math.min(week.lo, next.lo);
  while (row !== end) visit(col, row + direction);
  direction *= -1;
}
while (col < grid.length + 13) visit(++col, row);
const ticks = new Map(route.map(({x,y}, i) => [x + ',' + y, i]));
assert.equal(ticks.size, route.length);

const width = 52 + grid.length * 16;
const px = x => 34 + x * 16;
const py = y => 59 + y * 16;
const step = 0.1;
const duration = ((route.length - 1) * step).toFixed(1);
const colors = ['#353432','#b74a20','#ff5a1f','#ff934e','#ffca83'];
const draw = (x,y,level) => '<rect x="' + x + '" y="' + y + '" width="12" height="12" rx="3" fill="' + colors[level] + '"/>';
const base = [], food = [], frames = [];
for (const [x, week] of grid.entries()) {
  for (const [y, level] of week.entries()) {
    base.push(draw(px(x)-6, py(y)-6, 0));
    if (!level) continue;
    const tick = ticks.get(x + ',' + y);
    assert(Number.isInteger(tick));
    const at = (100 * tick / (route.length - 1)).toFixed(3);
    frames.push('@keyframes b' + tick + '{' + at + '%,100%{opacity:0}}');
    food.push(draw(px(x)-6, py(y)-6, level).replace('/>', ' style="animation-name:b' + tick + '"/>'));
  }
}
const path = route.map(({x,y}) => px(x) + ' ' + py(y)).join(' ');
const body = [];
for (let i = 9; i >= 0; i--) {
  const r = 7 - i * .35;
  const fill = i === 0 ? '#ff5a1f' : i % 3 === 0 ? '#ff742e' : '#161616';
  const eyes = i ? '' : '<path d="M4-2h7m-7 4h7" stroke="#ff5a1f" stroke-width="2"/><path d="M2-4v2m0 4v2" stroke="#161616" stroke-width="3"/>';
  body.push('<g><animateMotion dur="' + duration + 's" begin="' + (step*i).toFixed(1) +
    's" rotate="auto" repeatCount="indefinite"><mpath xlink:href="#route"/></animateMotion>' +
    '<rect x="-' + r + '" y="-' + r + '" width="' + (r*2) + '" height="' + (r*2) +
    '" rx="4" fill="' + fill + '" stroke="#ffba7b" stroke-width="1.5"/>' + eyes + '</g>');
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="188" viewBox="0 0 ${width} 188">
<title>${username} • Contribution snake</title>
<desc>Public contribution calendar from ${days[0].date} to ${days.at(-1).date}. The snake visits all ${food.length} active days.</desc>
<defs>
  <path id="route" d="M${path}"/>
  <clipPath id="screen"><rect x="6" y="42" width="${width-12}" height="132"/></clipPath>
</defs>
<style>
#food rect { animation-duration:${duration}s; animation-iteration-count:infinite; animation-timing-function:steps(1,end) }
${frames.join('\n')}
@media (prefers-reduced-motion:reduce) { #food rect { animation:none!important } #snake { display:none } }
</style>
<rect width="100%" height="100%" rx="10" fill="#1a1a1a"/>
<g font-family="Consolas,monospace" font-weight="bold" fill="#f4f1ea">
  <path d="M29 17l6 6-6 6m10-12 6 6-6 6" stroke="#ff5a1f" stroke-width="3" fill="none"/>
  <text x="57" y="29" font-size="17" letter-spacing="1">CONTRIBUTION SNAKE</text>
  <text x="${width-167}" y="28" text-anchor="end" font-size="13">LESS</text>
  ${colors.map((_, i) => draw(width-155+16*i,17,i)).join('')}
  <text x="${width-68}" y="28" font-size="13">MORE</text>
</g>
<g>${base.join('')}</g>
<g id="food">${food.join('\n')}</g>
<g id="snake" clip-path="url(#screen)">${body.join('\n')}</g>
</svg>\n`;
writeFileSync('snake.svg', svg);
console.log(days.at(-1).date, food.length, 'active days,', duration, 'seconds,', svg.length, 'bytes');
