import { initAtlas } from './atlas.js';
import { initResearch } from './research.js';
import { initDevelopment } from './development.js';
import { council, housing, services, budget, beds, period } from '../town/governance.js';
import { traffic } from '../town/routing.js';
import { scenarios } from '../town/emergencies.js';
import { dispatchRepair, repairBlocker, transit } from '../town/transit.js';
import { reportDamage } from '../town/management.js';
import { initDashboard } from './dashboard.js';
import { economy } from '../town/economy.js';
import { persistRoster } from '../town/robots.js';
import { world } from '../town/world.js';

export function initCouncil(api, close) {
  const el = (id) => document.getElementById('cv-' + id);
  const text = (id, value) => (el(id).textContent = value);
  const refreshDevelopment = initDevelopment(api, close);
  const refreshDashboard = initDashboard(el);
  const refreshResearch = initResearch(el);
  const refreshAtlas = initAtlas(api, close, el);
  const pages = { atlas: 'exploration', science: 'research', health: 'dashboard', policy: 'policies', planning: 'projects', response: 'emergency' };
  for (const tab of Object.keys(pages)) {
    el(tab).onclick = () => {
      for (const [key, panel] of Object.entries(pages)) {
        el(panel).classList.toggle('hidden', tab !== key);
        el(key).setAttribute('aria-pressed', String(tab === key));
      }
      refresh();
    };
  }
  for (const [site, plan] of Object.entries(scenarios)) {
    const button = document.createElement('button');
    button.textContent = plan.name + ' · ' + plan.credits + ' cr + ' + plan.parts + ' parts';
    button.onclick = () => {
      if (reportDamage(site)) persistRoster();
      refresh();
    };
    el('scenarios').append(button);
  }
  el('dispatch').onclick = () => {
    if (dispatchRepair(transit)) persistRoster();
    refresh();
  };
  el('locate').onclick = () => {
    if (!economy.incident) return;
    close();
    api.flyTo(economy.incident.site);
  };
  function refreshEmergency() {
    const job = economy.incident;
    text('response', job ? 'Emergencies (1)' : 'Emergencies');
    if (el('emergency').classList.contains('hidden')) return;
    for (const button of el('scenarios').children) button.disabled = !!job;
    text('reserves', economy.power.toFixed(1) + ' kWh stored · ' + economy.stock.parts + ' parts available');
    el('repair').classList.toggle('hidden', !job);
    if (!job) {
      text('incident', 'All facilities operational');
      text('impact', 'Repair costs are paid at dispatch. The rescue van handles one call at a time.');
      return;
    }
    const plan = scenarios[job.site];
    text('incident', plan.name);
    text('impact', plan.effect);
    const blocked = repairBlocker(transit);
    el('dispatch').disabled = !!blocked;
    el('dispatch').hidden = job.position !== null;
    el('restored').value = job.service / plan.seconds;
    const remaining = Math.ceil(plan.seconds - job.service);
    const phase = job.position === null ? blocked || 'Van ready' : job.service ? 'Repairing' : 'Crew en route';
    text('crew', phase + ' · ' + remaining + 's of work on site');
    text('dispatch', 'Dispatch crew · ' + plan.credits + ' cr + ' + plan.parts + ' parts');
  }
  const labels = {
    housing: 'Housing office',
    grid: 'Grid support (+8 kWh max)',
    traffic: 'Adaptive routing',
  };
  for (const [key, cost] of Object.entries(services)) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = 'cv-' + key;
    const price = document.createElement('span');
    price.textContent = cost + ' cr';
    label.append(input, labels[key], price);
    el('services').append(label);
  }
  function refresh() {
    refreshDevelopment();
    refreshEmergency();
    refreshDashboard();
    refreshResearch();
    refreshAtlas();
    const { rate, income, cost, requested } = budget();
    const homes = housing();
    text('next', 'Next vote · ' + Math.ceil(period - (economy.elapsed % period)) + 's');
    text('pop', world.robots.length);
    text('growth', homes.reduce((n, h) => n + Math.max(0, beds - h.count), 0) + ' vacant apartments');
    text('cash', economy.credits + ' cr');
    text('budget', 'Tax +' + income + ' · Planned services −' + cost + ' cr');
    text('routing', council.active.includes('traffic') ? 'Adaptive' : 'Standard');
    text('load', traffic.busy + ' busy junctions · ' + traffic.diversions + ' reroutes this session');
    el('auto').checked = council.auto;
    el('tax').disabled = council.auto;
    el('tax').value = rate;
    text('rate', rate + '%');
    for (const key of Object.keys(services)) {
      el(key).disabled = council.auto;
      el(key).checked = requested.includes(key);
    }
    while (el('homes').children.length < homes.length) {
      const home = homes[el('homes').children.length];
      const b = document.createElement('button');
      b.onclick = () => {
        close();
        api.flyTo(home.id);
      };
      el('homes').append(b);
    }
    homes.forEach(
      (h, i) => (el('homes').children[i].textContent = h.name + ' · ' + h.count + ' / ' + beds + '   ↗'),
    );
    el('build').disabled = homes.length >= 4;
    text('report', council.report);
    text('active', 'Active services · ' + (council.active.map((k) => labels[k]).join(', ') || 'None'));
  }
  el('auto').onchange = () => {
    council.auto = el('auto').checked;
    persistRoster();
    refresh();
  };
  el('tax').oninput = () => {
    council.rate = Number(el('tax').value);
    persistRoster();
    refresh();
  };
  el('services').onchange = () => {
    council.requested = Object.keys(services).filter((k) => el(k).checked);
    persistRoster();
    refresh();
  };
  el('build').onclick = () => {
    text('feedback', api.constructHousing() || 'Apartments ready. Select a block to visit.');
    refresh();
  };
  setInterval(() => {
    if (!document.getElementById('civic-panel').classList.contains('hidden')) refresh();
  }, 500);
  return refresh;
}
