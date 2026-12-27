import { stops, lines, nearestStop, rideError, transitStatus, boardingRange, station, leg } from './room-transit.js';

const el = id => document.getElementById(id);
export function setupRides(send) {
  const route = el('ride-line'), destination = el('ride-stop'), board = el('board-bus');
  for (const line of lines) route.add(new Option(line.name, line.id));
  stops.forEach((stop, i) => destination.add(new Option(stop, i)));
  el('cancel-ride').onclick = () => send({ type: 'leaveBus' });
  let previous;
  function render(city, player) {
    const network = city.transit;
    el('ride-panel').hidden = !network || !player;
    if (!network || !player) {
      previous = null;
      return;
    }
    const trip = player.trip;
    el('ride-options').hidden = !!trip;
    el('cancel-ride').hidden = !trip;
    const status = el('ride-info');
    const near = nearestStop(player);
    if (trip) {
      const line = lines.find(l => l.id === trip.key);
      const bus = network.buses[trip.key];
      status.textContent = (trip.aboard ? 'Riding ' : 'Waiting for ') + line.name + ' to ' + stops[trip.to] +
        ' · ' + transitStatus(line, bus);
      el('cancel-ride').textContent = trip.aboard ? 'Get off at ' + stops[station(line, bus)] : 'Cancel wait';
      previous = trip;
      return;
    }
    const arrived = previous?.aboard && previous.to === near.index;
    if (previous || near.distance > boardingRange) el('ride-result').textContent = arrived ? 'Arrived at ' + near.name : '';
    previous = null;
    for (const option of route.options) option.disabled = !network.buses[option.value]?.enabled;
    if (!network.buses[route.value]?.enabled) {
      const active = lines.find(l => network.buses[l.id]?.enabled);
      if (active) route.value = active.id;
    }
    for (const option of destination.options) option.disabled = Number(option.value) === near.index;
    if (Number(destination.value) === near.index) destination.value = (near.index + 1) % stops.length;
    const line = lines.find(l => l.id === route.value);
    const bus = network.buses[line.id];
    const error = rideError(city, player, route.value, near.index, Number(destination.value));
    const guide = Math.abs(near.turn) < 0.18 ? 'Straight ahead' :
      (near.turn > 0 ? 'Turn left ' : 'Turn right ') + Math.round(Math.abs(near.turn) * 180 / Math.PI) + '°';
    const hops = ((Number(destination.value) - near.index) * line.direction + stops.length) % stops.length;
    const here = bus && bus.distance % leg === 0 && station(line, bus) === near.index;
    status.textContent = near.name + ' · ' + (near.distance > boardingRange ? Math.ceil(near.distance) + ' m · ' + guide :
      error || (here ? 'Bus at platform' : transitStatus(line, bus)) + ' · ' + hops + (hops === 1 ? ' stop' : ' stops'));
    board.disabled = !!error;
    board.textContent = here ? 'Board bus' : 'Wait for bus';
    board.onclick = () => send({ type: 'ride', key: route.value, from: near.index, to: Number(destination.value) });
    route.onchange = destination.onchange = () => render(city, player);
  }
  return render;
}
