import { lines, station, stationAngle, platformRadius, rideError } from '../src/room-transit.js';

// Pick a clear section of sidewalk near the platform, including for simultaneous arrivals.
export function placeAtStop(room, player, index) {
  const a = stationAngle(index);
  for (const radius of [platformRadius, 66.7, 68.8, 56, 54]) {
    for (const offset of [4, -4, 6, -6, 0, 2, -2]) {
      if (radius === platformRadius && Math.abs(offset) < 4) continue;
      const x = radius * Math.sin(a) + offset * Math.cos(a);
      const z = radius * Math.cos(a) - offset * Math.sin(a);
      if (!room.inside(x, z)) continue;
      if ([...room.avatars.values()].some(p => p !== player && !p.trip?.aboard && Math.hypot(p.x - x, p.z - z) < 1.8)) continue;
      const yaw = Math.atan2(platformRadius * Math.sin(a) - x, platformRadius * Math.cos(a) - z);
      Object.assign(player, { x, z, yaw });
      return;
    }
  }
}

export function ride(room, player, action) {
  if (!player) return 'Enter the streets first.';
  if (action.type === 'leaveBus') {
    const trip = player.trip;
    if (!trip) return 'No trip in progress.';
    if (trip.aboard) {
      const line = lines.find(l => l.id === trip.key);
      placeAtStop(room, player, station(line, room.city.transit.buses[trip.key]));
    }
    delete player.trip;
    return;
  }
  const { key, from, to } = action;
  const error = rideError(room.city, player, key, from, to);
  if (error) return error;
  Object.assign(player, { speed: 0, turn: 0, throttle: 0, trip: { key, from, to, aboard: false } });
}

// Player reservations live only for the street session. Apply staged boarding and
// arrivals after the room snapshot has committed successfully.
export function applyTrips(room, trips) {
  for (const [player, trip] of trips) {
    if (trip.arrived) {
      placeAtStop(room, player, trip.to);
      delete player.trip;
    } else player.trip = trip;
  }
}
