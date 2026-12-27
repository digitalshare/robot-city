// Room-only lots flank the south approach, outside the ring road.
export const sites = [
  { id: 'depot', name: 'West depot', pos: [-10, 70], footprint: 4.4,
    supplies: 8, parts: 4, output: 'supplies', benefit: '1 extra supply per cycle' },
  { id: 'clinic', name: 'East clinic', pos: [10, 70], footprint: 4.4,
    supplies: 6, parts: 6, output: 'medicine', benefit: '1 extra medical kit per cycle' },
];

export function nearSite(player, site) {
  return !!player && Math.hypot(player.x - site.pos[0], player.z - site.pos[1]) <= 15;
}

export function missionError(city, site, role, name, player) {
  if (player?.trip) return 'Finish bus trip';
  const job = city.sites?.[site.id];
  if (job?.engineer) return 'Already open';
  if (job && job.dispatcher.toLowerCase() === name.toLowerCase()) return 'Awaiting another player';
  const needed = job ? 'Engineer' : 'Dispatcher';
  if (role !== needed) return 'Needs ' + needed;
  if (!player) return 'Enter 3D city';
  if (!nearSite(player, site)) return 'Move within 15 m';
  if (!job && (city.stock.supplies < site.supplies || city.stock.parts < site.parts))
    return 'Need more materials';
}
