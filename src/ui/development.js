import { plans, development, ballot, title, progress } from '../town/development.js';
import { economy } from '../town/economy.js';
import { persistRoster } from '../town/robots.js';
import { world } from '../town/world.js';

export function initDevelopment(api, close) {
  const el = (id) => document.getElementById('cv-' + id);
  const text = (id, value) => (el(id).textContent = value);
  function page(show) {
    el('projects').classList.toggle('hidden', !show);
    el('policies').classList.toggle('hidden', show);
    el('planning').setAttribute('aria-pressed', String(show));
    el('policy').setAttribute('aria-pressed', String(!show));
    refresh();
  }
  el('planning').onclick = () => page(true);
  el('policy').onclick = () => page(false);
  el('evolve').onchange = () => {
    development.auto = el('evolve').checked;
    persistRoster();
  };
  let error = '';
  el('vote').onclick = () => {
    error = api.voteOnDevelopment();
    refresh();
  };
  el('visit').onclick = () => {
    if (!development.project) return;
    close();
    api.visitProject(development.project.key);
  };
  const cards = new Map();
  for (const [key, plan] of Object.entries(plans)) {
    const card = document.createElement('div');
    card.innerHTML = '<div><b></b><span></span></div><progress></progress><small></small><p></p>';
    card.querySelector('small').textContent =
      plan.credits +
      ' cr · ' +
      plan.supplies +
      ' supplies · ' +
      plan.parts +
      ' parts · ' +
      plan.duration +
      's';
    card.querySelector('p').textContent = plan.benefit;
    cards.set(key, card);
    el('ballot').append(card);
  }
  function refresh() {
    if (el('projects').classList.contains('hidden')) return;
    const { rows, winner } = ballot();
    const active = development.project;
    if (active) error = null;
    for (const row of rows) {
      const card = cards.get(row.key);
      const building = active?.key === row.key;
      card.querySelector('b').textContent = row.name;
      card.querySelector('span').textContent = building ? 'Building' : row.blocked || row.votes + ' votes';
      const meter = card.querySelector('progress');
      meter.setAttribute('aria-label', row.name + ' votes');
      meter.max = world.robots.length || 1;
      meter.value = row.votes;
      meter.hidden = !!active || !!row.blocked;
      if (active && !building && !row.blocked) card.querySelector('span').textContent = 'Available';
    }
    text(
      'lead',
      active ? 'Construction underway' : winner ? 'Leading · ' + winner.name : 'No eligible projects',
    );
    text(
      'funds',
      economy.credits + ' cr · ' + economy.stock.supplies + ' supplies · ' + economy.stock.parts + ' parts',
    );
    el('vote').disabled = !!active || !winner;
    el('evolve').checked = development.auto;
    el('site').classList.toggle('hidden', !active);
    if (active) {
      const fraction = progress();
      text('work', title(active.key));
      el('progress').value = fraction;
      const stage = fraction < 0.25 ? 'Groundwork' : fraction < 0.8 ? 'Assembly' : 'Finishing';
      text(
        'stage',
        stage +
          ' · ' +
          Math.floor(fraction * 100) +
          '% · ' +
          Math.ceil((1 - fraction) * plans[active.key].duration) +
          's left',
      );
    }
    text('decision', error || development.report);
    text(
      'built',
      world.expansionIndex + ' / 4 neighborhoods connected · ' + economy.upgrades.length + ' / 2 upgrades',
    );
  }
  return refresh;
}
