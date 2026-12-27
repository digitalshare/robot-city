import { districts, districtFor, powered, rating, safetyEffect, safetyError, stations } from './room-safety.js';
import { watchPlant } from './room-controls.js';

const el = id => document.getElementById(id);

export function setupSafety(send) {
  function card(container, name) {
    const box = document.createElement('article');
    const title = document.createElement('h3'), status = document.createElement('p');
    title.textContent = name;
    box.append(title, status);
    el(container).append(box);
    return { box, status };
  }
  function button(box, id, label, click) {
    const node = document.createElement('button');
    node.id = id;
    node.textContent = label;
    node.onclick = click;
    box.append(node);
    return node;
  }
  function control(box, label, action) {
    const node = button(box, action.key + '-' + (action.station ?? action.district) +
      (action.key === 'assign' ? '-' + (action.district ?? 'base') : ''), label,
    () => send({ type: 'safety', ...action }));
    return (city, visible) => {
      node.hidden = !visible;
      if (!visible) return;
      const error = safetyError(city, action);
      node.disabled = !!error;
      node.title = error ?? '';
    };
  }

  const units = stations.map(({ id, name }) => {
    const { box, status } = card('precincts', name);
    button(box, 'visit-' + id, 'View in 3D', () => watchPlant(id));
    const open = control(box, 'Open · 120 cr + 4 parts', { key: 'open', station: id });
    const choices = [...districts, { id: null, name: 'Standby' }].map(area =>
      control(box, area.name, { key: 'assign', station: id, district: area.id }));
    return city => {
      const beat = city.safety?.units[id];
      const built = beat !== undefined;
      status.textContent = !built ? 'Available station site' : !beat ? 'On standby · choose a district' :
        districtFor(beat).name + (!powered(city) ? ' · Low power' :
          city.safety.cases[beat]?.investigating ? ' · Investigating' : ' · On patrol');
      open(city, !built);
      choices.forEach(show => show(city, built));
    };
  });

  const areas = districts.map(({ id, name, incident, program }) => {
    const { box, status } = card('beats', name);
    const fund = control(box, program + ' · 60 cr', { key: 'program', district: id });
    const report = control(box, 'Report ' + incident.toLowerCase(), { key: 'report', district: id });
    const action = { key: 'investigate', district: id };
    const investigate = control(box, 'Investigate', action);
    return city => {
      const state = city.safety, item = state?.cases[id];
      const enrolled = state?.programs.includes(id);
      const cooldown = state?.cooldown[id] - city.elapsed;
      box.classList.toggle('alert', !!item);
      const detail = item ? '#' + item.id + ' ' + incident + ' · ' + (item.due - city.elapsed) + 's left · ' +
        (item.investigating ? item.remaining + 's work' + (powered(city) ? '' : ' paused') :
          safetyError(city, { ...action, caseId: item.id }) ?? 'Patrol ready') :
        cooldown > 0 ? 'Closed · ' + cooldown + 's cooldown' : 'All clear';
      status.textContent = detail + (enrolled ? ' · ' + program + ' active' : '');
      action.caseId = item?.id;
      fund(city, !enrolled);
      report(city, !item && !(cooldown > 0));
      investigate(city, item && !item.investigating);
    };
  });

  return city => {
    const s = city.safety;
    el('safety-score').textContent = rating(city) + ' / 100';
    el('safety-results').textContent = (s?.resolved ?? 0) + ' / ' + (s?.missed ?? 0);
    el('safety-prevented').textContent = s?.prevented ?? 0;
    const effect = safetyEffect(city);
    el('safety-status').textContent = s ? 'Next check · ' + districts[s.turn].name + ' in ' +
      (s.next - city.elapsed) + 's · ' + (effect > 0 ? '+' : '') + effect * 8 + ' approval & comfort · ' +
      (effect > 0 ? '+' : '') + effect + ' visitor demand' : 'Open a station to start district checks. Keep 100 cr in reserve.';
    units.forEach(render => render(city));
    areas.forEach(render => render(city));
    el('beats').hidden = !s;
  };
}
