import { BUILDINGS } from './town/data.js';

export const roles = ['Resident', 'Dispatcher', 'Engineer', 'Firefighter', 'Medic'];
export const duration = 120;
export const radius = 25;
export const calls = [
  { site: 'factory', title: 'Factory fire', effect: 'Parts production paused', reward: 100,
    tasks: [
      { role: 'Firefighter', action: 'Extinguish fire', key: 'supplies', units: 4 },
      { role: 'Medic', action: 'Treat crew', key: 'medicine', units: 2 },
    ] },
  { site: 'sports', title: 'Stadium medical emergency', effect: 'Medical kit production paused', reward: 90,
    tasks: [
      { role: 'Dispatcher', action: 'Secure access', key: 'supplies', units: 2 },
      { role: 'Medic', action: 'Stabilize patients', key: 'medicine', units: 3 },
    ] },
  { site: 'power', title: 'Grid outage', effect: 'Power generation offline', reward: 85,
    tasks: [
      { role: 'Firefighter', action: 'Isolate cables', key: 'supplies', units: 2 },
      { role: 'Engineer', action: 'Repair grid', key: 'parts', units: 4 },
    ] },
].map(call => ({ ...call, pos: BUILDINGS.find(b => b.id === call.site).pos }));

export function responseError(city, call, role, name, player) {
  if (player?.trip) return 'Finish bus trip';
  const incident = city.incident;
  if (!incident || incident.site !== call.site || city.elapsed >= incident.due) return 'Call closed';
  const task = call.tasks[incident.first ? 1 : 0];
  if (incident.first?.toLowerCase() === name.toLowerCase()) return 'Awaiting a teammate';
  if (role !== task.role) return 'Needs ' + task.role;
  if (!player) return 'Enter 3D city';
  if (Math.hypot(player.x - call.pos[0], player.z - call.pos[1]) > radius) return 'Move within ' + radius + ' m';
  if (city.stock[task.key] < task.units) return 'Restock ' + task.key;
}
