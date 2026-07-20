// Rasterize bonsai SVGs to PNG with resvg (pure Node, no browser).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import vm from 'node:vm';
import { Resvg } from '@resvg/resvg-js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const m = html.match(/\/\/#GEN_START[^\n]*\n([\s\S]*?)\/\/#GEN_END/);
const ctx = { Math, console }; vm.createContext(ctx);
vm.runInContext(m[1] + '\nthis.gen = generateBonsai;', ctx);

const outDir = new URL('../out/', import.meta.url);
mkdirSync(outDir, { recursive: true });

const shots = [
  // species (summer) — same seed, so structure is shared and only foliage differs
  ['sp_maple',   {seed:'a1', days:340, species:'maple',   season:'Summer'}],
  ['sp_pine',    {seed:'a1', days:340, species:'pine',    season:'Summer'}],
  ['sp_juniper', {seed:'a1', days:340, species:'juniper', season:'Summer'}],
  ['sp_cherry',  {seed:'a1', days:340, species:'cherry',  season:'Summer'}],
  ['sp_elm',     {seed:'a1', days:340, species:'elm',     season:'Summer'}],
  ['sp_ginkgo',  {seed:'a1', days:340, species:'ginkgo',  season:'Autumn'}],
  // 8 seasons (cherry, so spring blooms)
  ['se1_earlyspring',{seed:'sak', days:300, species:'cherry', season:'Early Spring'}],
  ['se2_spring',     {seed:'sak', days:300, species:'cherry', season:'Spring'}],
  ['se3_earlysummer',{seed:'sak', days:300, species:'cherry', season:'Early Summer'}],
  ['se4_summer',     {seed:'sak', days:300, species:'cherry', season:'Summer'}],
  ['se5_earlyautumn',{seed:'sak', days:300, species:'cherry', season:'Early Autumn'}],
  ['se6_autumn',     {seed:'sak', days:300, species:'cherry', season:'Autumn'}],
  ['se7_earlywinter',{seed:'sak', days:300, species:'cherry', season:'Early Winter'}],
  ['se8_winter',     {seed:'sak', days:300, species:'cherry', season:'Winter'}],
  // styles
  ['st_formal',   {seed:'b2', days:360, style:'Formal Upright'}],
  ['st_slant',    {seed:'b2', days:360, style:'Slant'}],
  ['st_cascade',  {seed:'b2', days:360, style:'Cascade'}],
  ['st_literati', {seed:'b2', days:360, style:'Literati'}],
  ['st_broom',    {seed:'b2', days:360, style:'Broom'}],
  ['st_windswept',{seed:'b2', days:360, style:'Windswept'}],
  // expert: deadwood on a juniper
  ['ex_deadwood', {seed:'cliff', days:420, species:'juniper', style:'Slant', adv:{deadwood:0.7, nebari:0.6}}],
];

for (const [name, opt] of shots) {
  const r = ctx.gen(Object.assign({ wind:false, particles:false }, opt));
  const resvg = new Resvg(r.svg, { fitTo: { mode:'width', value:560 } });
  writeFileSync(new URL(`${name}.png`, outDir), resvg.render().asPng());
  console.log(`${name}  branches=${r.meta.branches} depth=${r.meta.depth} species=${r.meta.species} pot=${r.meta.pot}`);
}
console.log('done');
