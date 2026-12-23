import { BUILDINGS, EXPANSIONS, graphNode, rng } from './data.js';
import { economy, goods, powerCapacity, record } from './economy.js';
import { chronicle, knows } from './research.js';

const profiles = {
  mining: { type: 'factory', title: 'Basalt works', yield: '2 machine parts', color: '#a6c48b' },
  energy: { type: 'power', title: 'Sun station', yield: '5 kWh', color: '#c4d885' },
  science: { type: 'research', title: 'Field laboratory', yield: '4 research points', color: '#73c9a6' },
};
const templates = [...BUILDINGS, ...EXPANSIONS.flatMap(s => s.buildings)];
const names = ['Amber', 'Pearl', 'Coral', 'Silver', 'Jade', 'Opal', 'Indigo', 'Copper'];
export const surveyCost = 25;
export const settlementCost = { credits: 240, supplies: 8, parts: 5 };
export const frontier = { seed: 1701, selected: 0, surveyed: [], settled: [], mission: null };
export const islands = [];

// Version 1 keeps three disjoint shipping corridors beyond the south pier.
// The saved seed determines the coastline, layout, sites and local industry.
export function generateIslands(seed) {
  const rand = rng(seed);
  const pick = list => list.splice(Math.floor(rand() * list.length), 1)[0];
  const titles = [...names], economies = Object.keys(profiles);
  return [-1, 0, 1].map((side, index) => {
    const id = 'isle-' + index;
    const name = pick(titles) + [' Cove', ' Reach', ' Bay'][index];
    const offset = side ? [side * (205 + Math.floor(rand() * 18)), 242 + Math.floor(rand() * 16)] :
      [Math.floor(rand() * 31) - 15, 306 + Math.floor(rand() * 14)];
    const kind = pick(economies);
    const profile = profiles[kind];
    const spin = rand() * Math.PI * 2;
    const radii = Array.from({ length: 24 }, (_, i) =>
      71 + 4 * Math.sin(i * Math.PI / 4) + 3 * Math.cos(i * Math.PI / 2) + rand() * 6);
    const plots = [1, 3, 5, 7];
    const types = [profile.type, 'residential', pick(['cafe', 'park', 'hospital', 'mall'])];
    const buildings = types.map((type, i) => {
      const base = templates.find(b => b.type === type);
      return { id: id + '-' + type, type, name: name + ' · ' + (i ? base.name : profile.title),
        labelHeight: base.labelHeight, footprint: base.footprint, desc: base.desc,
        k: pick(plots), lr: 43 + Math.floor(rand() * 3) };
    });
    return { id, index, name, kind, ...profile, offset, anchor: 'br2', scale: 1, spin, radii,
      ring: 24, round: 8, trees: Math.floor(rand() * 100000), buildings };
  });
}

const validSeed = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
const validIndex = i => Number.isInteger(i) && i >= 0 && i < islands.length;
export function setSeed(seed) {
  if (!validSeed(seed) || frontier.mission || frontier.surveyed.length) return false;
  frontier.seed = seed;
  islands.splice(0, islands.length, ...generateIslands(seed));
  return true;
}

export function restoreFrontier(saved, mount) {
  frontier.mission = null;
  frontier.surveyed = [];
  setSeed(validSeed(saved?.seed) ? saved.seed : 1701);
  frontier.selected = validIndex(saved?.selected) ? saved.selected : 0;
  const indices = list => Array.isArray(list) ? [...new Set(list.filter(validIndex))] : [];
  frontier.surveyed = indices(saved?.surveyed);
  frontier.settled = indices(saved?.settled).filter(i => frontier.surveyed.includes(i));
  const m = saved?.mission;
  if (m && validIndex(m.index) && !frontier.surveyed.includes(m.index) &&
      [18, 24].includes(m.duration) && Number.isFinite(m.start) && m.start >= 0 && m.start <= economy.elapsed)
    frontier.mission = { index: m.index, start: m.start, duration: m.duration };
  for (const i of frontier.settled) mount?.(islands[i]);
}
restoreFrontier();

export const surveyDuration = () => knows(economy, 'air') ? 18 : 24;
export function surveyProgress() {
  const m = frontier.mission;
  return m ? Math.min(1, (economy.elapsed - m.start) / m.duration) : 0;
}
export function startSurvey(index) {
  if (!validIndex(index) || frontier.mission || frontier.surveyed.includes(index)) return false;
  if (economy.credits < surveyCost) return false;
  frontier.mission = { index, start: economy.elapsed, duration: surveyDuration() };
  record('Survey drone · ' + islands[index].name, -surveyCost);
  return true;
}

export function finishSurvey() {
  if (surveyProgress() < 1) return null;
  const { index } = frontier.mission;
  frontier.surveyed.push(index);
  frontier.mission = null;
  const island = islands[index];
  chronicle(economy, 'Surveyed ' + island.name + ' · ' + island.title);
  return island;
}

export function settlementBlocker(index) {
  if (!frontier.surveyed.includes(index)) return 'Survey this island first';
  if (frontier.settled.includes(index)) return 'Already connected';
  const { credits, supplies, parts } = settlementCost;
  if (economy.credits < credits + 100) return 'Keep 100 cr in reserve';
  if (economy.stock.supplies < supplies || economy.stock.parts < parts) return 'Replenish stock in Economy';
  return '';
}

export function settleIsland(index, mount) {
  if (settlementBlocker(index)) return false;
  const island = islands[index];
  const { credits, supplies, parts } = settlementCost;
  mount(island);
  frontier.settled.push(index);
  economy.stock.supplies -= supplies;
  economy.stock.parts -= parts;
  record('Settlement · ' + island.name, -credits);
  chronicle(economy, 'Connected ' + island.name + ' to the south pier');
  return true;
}

export function collectIslandOutput() {
  for (const i of frontier.settled) {
    const kind = islands[i].kind;
    if (kind === 'mining') economy.stock.parts = Math.min(goods.parts.capacity, economy.stock.parts + 2);
    if (kind === 'energy') economy.power = Math.min(powerCapacity, economy.power + 5);
    if (kind === 'science') economy.research.points += 4;
  }
}

export function dronePosition() {
  const m = frontier.mission;
  const pier = graphNode('br2');
  if (!m) return [pier.x, pier.z];
  const [x, z] = islands[m.index].offset;
  const t = surveyProgress();
  const f = Math.min(1, t * 1.4);
  const angle = Math.max(0, t - 1 / 1.4) * 7 * Math.PI;
  return [pier.x + (x - pier.x) * f + 32 * Math.sin(angle),
    pier.z + (z - pier.z) * f + 32 * (Math.cos(angle) - 1)];
}
