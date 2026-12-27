import { averageHealth, beds, health, healthChange, hospital, occupied, physician, protectedFor,
  reserved, sick, visits, visitError, wardError } from './room-health.js';
import { watchPlant } from './room-controls.js';

const el = id => document.getElementById(id);
const text = (id, value) => el(id).textContent = value;

export function setupHealthcare(send) {
  const rows = new Map();
  el('visit-hospital').onclick = () => watchPlant(hospital.id);
  el('expand-ward').onclick = () => send({ type: 'health', key: 'ward' });

  function createRow(name) {
    const row = document.createElement('div'), info = document.createElement('div');
    const status = document.createElement('span'), meter = document.createElement('progress');
    row.className = 'order';
    meter.max = 100;
    meter.setAttribute('aria-label', name + ' health');
    info.append(name, meter, status);
    row.append(info);
    const controls = visits.map(visit => {
      const button = document.createElement('button');
      button.id = visit.id + '-' + name;
      button.textContent = visit.name + ' · ' + visit.kits + (visit.kits === 1 ? ' kit' : ' kits');
      button.onclick = () => send({ type: 'health', target: name, key: visit.id });
      row.append(button);
      return { button, visit };
    });
    el('patients').append(row);
    return { row, status, meter, controls };
  }

  return city => {
    const change = healthChange(city);
    const doctor = physician(city);
    const emergency = reserved(city);
    const speed = doctor && !city.incident && city.power >= 10.5 ? 2 : 1;
    text('hospital-average', averageHealth(city) + '%');
    text('hospital-beds', occupied(city) + ' / ' + beds(city));
    text('hospital-completed', city.healthcare?.completed ?? 0);
    text('hospital-change', (change > 0 ? '+' : '') + change + ' health in ' + (30 - city.elapsed % 30) + 's · ' +
      (city.environment?.pollution ?? 0) + ' pollution' + (city.incident ? ' · Emergency' : ''));
    text('hospital-staff', city.power < 10.5 ? 'Care paused · Need 10.5 kWh' :
      speed === 2 ? doctor.name + ' on duty · Double care speed' : 'Standard care · Train a physician at the university for faster visits.');
    text('hospital-capacity', (emergency ? 'One bed reserved for emergency response. Existing visits continue. ' : '') +
      (city.sites?.clinic?.engineer ? 'East clinic adds one bed.' : 'Open East clinic for one more bed.'));
    const error = wardError(city);
    el('expand-ward').disabled = !!error;
    text('expand-ward', error || 'Add 2 beds · 90 cr + 4 parts');
    for (const [name, entry] of rows) {
      if (!city.citizens.some(b => b.name === name)) {
        entry.row.remove();
        rows.delete(name);
      }
    }
    for (const bot of city.citizens) {
      if (!rows.has(bot.name)) rows.set(bot.name, createRow(bot.name));
      const { row, meter, status, controls } = rows.get(bot.name);
      const protection = protectedFor(city, bot);
      meter.value = health(bot);
      row.classList.toggle('unwell', sick(bot));
      const notes = [health(bot) + '%'];
      if (bot.visit) notes.push(bot.activity, Math.ceil(bot.visit.remaining / speed) + 's of care left');
      else if (sick(bot)) notes.push('Sick leave');
      if (protection) notes.push('Protected for ' + protection + 's');
      const reasons = controls.map(({ button, visit }) => {
        const reason = visitError(city, bot, visit);
        button.disabled = !!reason;
        button.title = reason || visit.name;
        return reason;
      });
      if (!bot.visit && reasons[0] && reasons[0] === reasons[1]) notes.push(reasons[0]);
      status.textContent = notes.join(' · ');
    }
  };
}
