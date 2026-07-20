// Headless structural validation of the bonsai generator.
// Extracts the pure (DOM-free) section of index.html between //#GEN_START and
// //#GEN_END, runs generateBonsai over a matrix, and checks the SVG output.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const m = html.match(/\/\/#GEN_START[^\n]*\n([\s\S]*?)\/\/#GEN_END/);
if (!m) { console.error('FAIL: could not find generator markers'); process.exit(1); }

const ctx = { Math, console };
vm.createContext(ctx);
vm.runInContext(m[1] + '\nthis.generateBonsai = generateBonsai;', ctx);

const seeds = ['bonsai','maple','storm','1987','koi','sakura','river','x','你好','a-very-long-seed-string-1234567890'];
const ages = [0, 1, 7, 30, 90, 180, 365, 730, 1000];
const seasons = ['cycle','Early Spring','Spring','Early Summer','Summer','Early Autumn','Autumn','Early Winter','Winter'];
const speciesList = ['auto','maple','pine','juniper','cherry','elm','ginkgo'];
const styleList = ['auto','Formal Upright','Informal Upright','Slant','Cascade','Semi-Cascade','Literati','Broom','Windswept'];

let runs = 0, fails = 0;
const det = {};               // determinism check
const counts = [];            // element counts for sanity range

function check(svg, label) {
  // 1. balanced-ish svg root
  if (!svg.startsWith('<svg') || !svg.endsWith('</svg>')) fail(label, 'svg root malformed');
  // 2. no bad numbers leaked into attributes (R2(NaN) => "NaN", etc.)
  if (/NaN|undefined|Infinity/.test(svg)) fail(label, 'NaN/undefined/Infinity in output');
  // 3. coordinate sanity: scan only numeric path/attr data, not hex colours
  const stripped = svg.replace(/#[0-9a-fA-F]{3,8}\b/g, '').replace(/hsl\([^)]*\)/g, '');
  const nums = stripped.match(/-?\d+\.\d+|-?\d+/g) || [];
  for (const n of nums) if (!Number.isFinite(parseFloat(n))) fail(label, 'non-finite number ' + n);
  // 4. viewBox present & positive size
  const vb = svg.match(/viewBox="([^"]+)"/);
  if (!vb) fail(label, 'no viewBox');
  else { const [, , w, h] = vb[1].split(/\s+/).map(Number);
    if (!(w > 0 && h > 0)) fail(label, 'non-positive viewBox ' + vb[1]); }
}
function fail(label, msg) { fails++; console.error(`  ✗ [${label}] ${msg}`); }

for (const seed of seeds) {
  for (const days of ages) {
    for (const season of seasons) {
      const label = `${seed}|${days}|${season}`;
      let res;
      try { res = ctx.generateBonsai({ seed, days, season }); }
      catch (e) { fail(label, 'threw: ' + e.message); continue; }
      runs++;
      check(res.svg, label);
      counts.push(res.meta.branches);
    }
  }
}

// extra coverage: species x styles render cleanly
for (const seed of seeds.slice(0, 4)) {
  for (const species of speciesList) {
    for (const style of styleList) {
      const label = `${seed}|${species}|${style}`;
      let res; try { res = ctx.generateBonsai({ seed, days: 420, species, style }); }
      catch (e) { fail(label, 'threw: ' + e.message); continue; }
      runs++; check(res.svg, label);
    }
  }
}

// determinism: same opts twice => identical svg
for (const seed of seeds.slice(0, 4)) {
  const a = ctx.generateBonsai({ seed, days: 300, season: 'Summer' }).svg;
  const b = ctx.generateBonsai({ seed, days: 300, season: 'Summer' }).svg;
  if (a !== b) fail(seed, 'non-deterministic output');
}

// structural invariant: silhouette independent of season, species & pot
const woody = (svg) => svg.split('<g stroke')[1].split('</g>')[0];
for (const seed of seeds.slice(0, 5)) {
  const base = ctx.generateBonsai({ seed, days: 400, season: 'Summer' });
  for (const season of ['Spring','Autumn','Winter','Early Spring'])
    if (woody(base.svg) !== woody(ctx.generateBonsai({ seed, days: 400, season }).svg)) fail(seed, `structure changed across season ${season}`);
  // deciduous broadleaf species are purely cosmetic (pine/juniper intentionally add deadwood)
  const baseMaple = ctx.generateBonsai({ seed, days: 400, season: 'Summer', species: 'maple' });
  for (const species of ['cherry','elm','ginkgo'])
    if (woody(baseMaple.svg) !== woody(ctx.generateBonsai({ seed, days: 400, season: 'Summer', species }).svg)) fail(seed, `structure changed across species ${species}`);
  for (const pot of ['slate','indigo'])
    if (woody(base.svg) !== woody(ctx.generateBonsai({ seed, days: 400, season: 'Summer', pot }).svg)) fail(seed, `structure changed across pot ${pot}`);
}

// foliage: each species scatters individual leaves via its own <use> glyph in summer,
// the leaf budget caps the node count, and detail:'low' falls back to blob-only canopies.
for (const species of speciesList.slice(1)) {
  const r = ctx.generateBonsai({ seed: 'leaf', days: 420, species, season: 'Summer' });
  const uses = (r.svg.match(/<use /g) || []).length;
  if (uses < 50) fail(species, `too few leaves (${uses}) for high-detail summer canopy`);
  if (uses > 2700) fail(species, `leaf budget exceeded (${uses} uses)`);
  const sym = (r.svg.match(/<g id="(lf_[a-z]+)"/) || [])[1];
  if (!sym) fail(species, 'no leaf glyph defined in <defs>');
  if (!r.svg.includes(`href="#${sym}"`)) fail(species, `leaf glyph ${sym} defined but never used`);
}
// distinct species => distinct leaf glyph symbol
const sym = s => (ctx.generateBonsai({ seed:'leaf', days:420, species:s, season:'Summer' }).svg.match(/<g id="(lf_[a-z]+)"/)||[])[1];
if (sym('maple') === sym('pine') || sym('ginkgo') === sym('maple')) fail('species', 'species share a leaf glyph');
// detail:'low' => blob-only (no individual leaves)
for (const species of ['maple','pine']) {
  if ((ctx.generateBonsai({ seed:'leaf', days:420, species, season:'Summer', detail:'low' }).svg.match(/<use /g)||[]).length)
    fail(species, 'detail:low still emitted individual leaves');
}
// deciduous winter => bare (no leaves); evergreen conifer => keeps its needles
if ((ctx.generateBonsai({ seed:'leaf', days:420, species:'maple', season:'Winter' }).svg.match(/<use /g)||[]).length)
  fail('maple', 'deciduous winter canopy still emitted leaves');
if (!(ctx.generateBonsai({ seed:'leaf', days:420, species:'pine', season:'Winter' }).svg.match(/<use /g)||[]).length)
  fail('pine', 'evergreen conifer dropped all needles in winter');

// growth monotonicity: more days => at least as many branches (sampled)
for (const seed of seeds.slice(0, 5)) {
  let prev = -1, ok = true;
  for (const days of [10, 60, 200, 600, 1000]) {
    const n = ctx.generateBonsai({ seed, days, season: 'Summer' }).meta.branches;
    if (n < prev) ok = false; prev = n;
  }
  if (!ok) fail(seed, 'branch count not non-decreasing with age');
}

const min = Math.min(...counts), max = Math.max(...counts);
console.log(`\nran ${runs} generations · branches ${min}..${max} · failures ${fails}`);
process.exit(fails ? 1 : 0);
