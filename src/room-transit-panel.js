import { dayOf } from './room-citizens.js';
import { aboard, stops, lines, transitStatus, transitError, waiting, congested, seats, fare, queueLimit } from './room-transit.js';
import { watchPlant } from './room-controls.js';

const el = id => document.getElementById(id);
function node(tag, text) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  return item;
}

export function setupTransit(send) {
  const platforms = stops.map(name => {
    const panel = node('div'), value = node('strong'), meter = node('progress');
    meter.max = queueLimit;
    meter.setAttribute('aria-label', name + ' queue');
    panel.append(node('span', name), value, meter);
    el('platforms').append(panel);
    return { value, meter };
  });
  const cards = lines.map(line => {
    const card = node('div'), controls = node('div'), status = node('strong'), detail = node('p');
    card.style.setProperty('--line', line.color);
    controls.className = 'row';
    const fund = node('button'), toggle = node('button'), watch = node('button', 'Follow bus');
    fund.id = 'fund-' + line.id;
    toggle.id = 'toggle-' + line.id;
    watch.id = 'watch-' + line.id;
    watch.onclick = () => watchPlant(line.id);
    const route = stops.map((_, i) => stops[(line.start + i * line.direction + stops.length) % stops.length]);
    controls.append(fund, toggle, watch);
    card.append(node('h3', line.name), node('p', route.join(' → ')), status, detail, controls);
    el('bus-lines').append(card);
    return { line, fund, toggle, watch, status, detail };
  });
  return (city, passengers = []) => {
    const network = city.transit;
    const workers = city.citizens.filter(bot => bot.attended === dayOf(city));
    el('attendance').textContent = network ? 'Today · ' + workers.length + '/' + city.citizens.length +
      ' reached work · ' + workers.filter(bot => bot.onTime).length + ' arrived by bus in time for extra output' : '';
    el('traffic-state').textContent = !network ? 'No service' : congested(network) ? 'Congested · half speed' : 'Normal traffic';
    el('traffic-state').classList.toggle('busy', !!network && congested(network));
    platforms.forEach(({ value, meter }, i) => {
      meter.value = network?.waiting[i] ?? 0;
      value.textContent = meter.value + ' waiting';
    });
    el('ridership').textContent = network ? waiting(network) + ' waiting · ' + network.lost + ' turned away from full platforms' :
      'Open either line to build all four stations. Each holds 24 passengers.';
    for (const { line, fund, toggle, watch, status, detail } of cards) {
      const bus = network?.buses[line.id];
      const order = { type: 'transit', key: line.id };
      const error = transitError(city, bus);
      status.textContent = transitStatus(line, bus) + (error && !bus?.upgraded ? ' · ' + error : '');
      const commuters = aboard(city, line.id) + passengers.filter(key => key === line.id).length;
      detail.textContent = bus ? (bus.riders + commuters) + '/' + seats(bus) + ' aboard · ' + bus.delivered + ' paid trips · ' +
        bus.delivered * fare + ' cr earned' : '8 seats · 16 after expansion';
      fund.disabled = !!error;
      fund.textContent = bus?.upgraded ? 'Expanded' : bus ? 'Expand · 70 cr + 3 parts' : 'Open · 120 cr + 5 parts';
      fund.onclick = () => send({ ...order, operation: bus ? 'upgrade' : 'open' });
      toggle.hidden = watch.hidden = !bus;
      toggle.textContent = bus?.enabled ? 'Pause' : 'Resume';
      toggle.onclick = () => send({ ...order, operation: 'toggle', enabled: !bus.enabled });
    }
  };
}
