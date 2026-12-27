import { stations } from '../src/room-safety.js';
import { campuses } from '../src/room-education.js';
import { coast } from '../src/room-tourism.js';
import { facilities } from '../src/room-utilities.js';
import { plants } from '../src/room-industry.js';
import { apartments } from '../src/room-citizens.js';
import { sites } from '../src/room-sites.js';
import { BUILDINGS, graphNode, islandRadiusAt, sectorBuildingDef, sectorRadiusAt } from '../src/town/data.js';
import { generateIslands } from '../src/town/frontier.js';

const colors = ['#ff8738', '#12c3ec', '#ce68ff', '#20de94', '#ff5671', '#ffce36',
  '#767bff', '#85df42', '#ed77be', '#826045', '#dde8ff', '#36a5ac'];

export function roomTerrain(seed) {
  const islands = generateIslands(seed);
  const buildings = BUILDINGS.concat(stations, sites, apartments, plants, facilities, coast, campuses.filter(c => c.cost), islands.flatMap(s => s.buildings.map(b => sectorBuildingDef(s, b))));
  const pier = graphNode('br2');
  return (x, z) => {
    const r = Math.hypot(x, z);
    if (r < 13.8 || buildings.some(b => Math.hypot(x - b.pos[0], z - b.pos[1]) < b.footprint + 0.75))
      return false;
    if (r <= islandRadiusAt(Math.atan2(z, x)) - 2 || (Math.abs(x) <= 3.35 && z >= 80 && z <= pier.z)) return true;
    return islands.some(s => {
      const [cx, cz] = s.offset;
      if (Math.hypot(x - cx, z - cz) <= sectorRadiusAt(Math.atan2(z - cz, x - cx), s) - 2) return true;
      const dz = cz - pier.z;
      const f = Math.max(0, Math.min(1, (x * cx + (z - pier.z) * dz) / (cx * cx + dz * dz)));
      return Math.hypot(x - cx * f, z - pier.z - dz * f) <= 3.35;
    });
  };
}

function clear(players, self, x, z) {
  for (const p of players.values()) {
    if (p !== self && !p.trip?.aboard && Math.hypot(p.x - x, p.z - z) < 1.8) return false;
  }
  return true;
}

export function spawn(players, name) {
  const color = colors.find(c => ![...players.values()].some(p => p.color === c));
  for (let i = 0; i < 30; i++) {
    const x = i % 2 ? 1.55 : -1.55, z = 70 + Math.floor(i / 2) * 4;
    if (clear(players, null, x, z)) return { name, color, x, z, yaw: Math.PI, speed: 0, drive: false,
      turn: 0, throttle: 0, expires: 0 };
  }
}

export function input(player, msg, now) {
  if (![-1, 0, 1].includes(msg.turn) || ![-1, 0, 1].includes(msg.throttle) || typeof msg.drive !== 'boolean')
    return 'Invalid controls.';
  if (msg.drive !== player.drive) player.speed = 0;
  Object.assign(player, { turn: msg.turn, throttle: msg.throttle, drive: msg.drive, expires: now + 600 });
}

// Fixed 50 ms steps bound displacement even when many input packets arrive at once.
export function step(players, inside, now) {
  let changed = false;
  for (const p of players.values()) {
    if (now >= p.expires) p.turn = p.throttle = 0;
    if (!p.throttle && !p.turn && !p.speed) continue;
    changed = true;
    const target = p.throttle * (p.drive ? (p.throttle < 0 ? 8 : 18) : 4.5);
    const accel = !p.drive ? 4.5 : p.throttle ? 0.45 : 0.85;
    p.speed += Math.max(-accel, Math.min(accel, target - p.speed));
    p.yaw += p.turn * (p.drive ? 0.085 : 0.115) * (p.speed < 0 ? -1 : 1);
    const x = p.x + p.speed * 0.05 * Math.sin(p.yaw);
    const z = p.z + p.speed * 0.05 * Math.cos(p.yaw);
    if (inside(x, z) && clear(players, p, x, z)) Object.assign(p, { x, z });
    else p.speed = 0;
  }
  return changed;
}
