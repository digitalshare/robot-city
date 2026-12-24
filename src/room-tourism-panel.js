import { buildingError, capacity, checkIn, coast, conditions, itinerary, occupied, rate, stay, tourFor, tourKey, tours } from './room-tourism.js';
import { watchPlant } from './room-controls.js';

const el = id => document.getElementById(id);
const text = (id, value) => el(id).textContent = value;
function node(tag, value) {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  return element;
}

export function setupTourism(send) {
  const order = action => send({ type: 'tourism', ...action });
  const cards = coast.map(site => {
    const card = node('div'), build = node('button'), inspect = node('button', 'View in 3D');
    card.style.setProperty('--accent', site.color);
    const status = node('p');
    inspect.id = 'visit-' + site.id;
    inspect.onclick = () => watchPlant(site.id);
    build.id = 'build-' + site.id;
    build.onclick = () => order({ operation: 'build', key: site.id });
    card.append(node('h3', site.name), status, build, inspect);
    el('waterfront').append(card);
    return { site, status, build };
  });
  const select = el('itinerary');
  for (const route of tours) select.add(new Option(route.name + ' · ' + rate(route) + ' cr per guest', route.id));
  select.onchange = () => order({ operation: 'route', key: select.value });
  const parties = [0, 1].map(() => {
    const row = node('div'), label = node('span'), follow = node('button', 'Follow tour');
    row.className = 'row';
    row.append(label, follow);
    el('guests').append(row);
    return { row, label, follow };
  });
  return city => {
    const t = city.tourism;
    const { demand, hold, busy, festival, service, pollution } = conditions(city);
    text('hotel-state', !t ? 'Build a hotel to begin' : !t.enabled ? 'Check-ins paused' : hold ||
      (occupied(t) === capacity(t) ? 'Fully booked' : 'Next check-in in ' + (checkIn - city.elapsed % checkIn) + 's'));
    for (const { site, status, build } of cards) {
      const error = buildingError(city, site);
      status.textContent = error && error !== 'Open' ? error : site.rooms ? site.rooms + ' rooms' : '+' + site.fee + ' cr per tour guest';
      build.disabled = !!error;
      build.textContent = error === 'Open' ? 'Open' : 'Build · ' + site.cost + ' cr + ' + site.parts + ' parts';
    }
    el('hotel-info').hidden = !t;
    if (!t) return;
    text('beds', occupied(t) + ' / ' + capacity(t));
    text('rating', t.last ? t.last.rating + '%' : 'Pending');
    text('hotel-revenue', t.earned + ' cr');
    text('tour-demand', 'Demand · ' + demand + ' guests · ' + service + (service === 1 ? ' active bus line · ' : ' active bus lines · ') + pollution + ' pollution' +
      (busy ? ' · Congested' : '') + (festival ? ' · Festival boost' : ''));
    select.value = t.route;
    tours.forEach((route, i) => select.options[i].disabled = route.stops.some(id => !t.built[id]));
    text('hotel-toggle', t.enabled ? 'Pause check-ins' : 'Resume check-ins');
    el('hotel-toggle').onclick = () => order({ operation: 'toggle', enabled: !t.enabled });
    parties.forEach(({ row, label, follow }, i) => {
      const group = t.groups[i];
      row.hidden = !group;
      if (!group) return;
      label.textContent = group.count + (group.count === 1 ? ' guest' : ' guests') + ' · ' + itinerary(group, city.elapsed).label +
        ' · ' + Math.round(group.score / group.samples) + '% satisfied · ' + (group.start + stay - city.elapsed) + 's left';
      follow.hidden = group.route === 'rest';
      follow.onclick = () => watchPlant(tourKey(group));
    });
    text('hotel-report', t.served + ' checked out · ' + t.missed + ' turned away' +
      (t.last ? ' · Last stay · ' + tourFor(t.last.route).name + ' · ' + t.last.revenue + ' cr' : ''));
  };
}
