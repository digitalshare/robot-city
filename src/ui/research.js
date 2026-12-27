import { branches, technologies, cost, discover, knows, priorities, level } from '../town/research.js';
import { economy } from '../town/economy.js';
import { world } from '../town/world.js';
import { persistRoster } from '../town/robots.js';

export function initResearch(el) {
  let selected = 'Energy', previous;
  const fields = {}, cards = {};
  for (const [branch, path] of Object.entries(branches)) {
    const tab = document.createElement('button');
    fields[branch] = tab;
    tab.textContent = branch;
    tab.onclick = () => {
      selected = branch;
      refresh();
    };
    el('fields').append(tab);
    for (const key of path) {
      const [name, benefit] = technologies[key];
      const card = document.createElement('div');
      const title = document.createElement('strong');
      const detail = document.createElement('p');
      const button = document.createElement('button');
      title.textContent = name;
      detail.textContent = benefit;
      button.id = 'discover-' + key;
      button.onclick = () => {
        if (discover(economy, key)) persistRoster();
        refresh();
      };
      card.append(title, detail, button);
      cards[key] = { card, button };
      el('tree').append(card);
    }
  }
  el('research-auto').onchange = () => {
    economy.research.auto = el('research-auto').checked;
    persistRoster();
    refresh();
  };

  function refresh() {
    if (el('research').classList.contains('hidden')) return;
    const state = economy.research;
    const available = priorities(economy);
    const next = available.find(id => cost(id) <= state.points);
    el('points').textContent = state.points + ' research points';
    el('research-auto').checked = state.auto;
    el('discovered').value = state.discoveries.length;
    el('research-total').textContent = state.discoveries.length + ' of ' + el('discovered').max + ' discoveries';
    el('recommend').textContent = !available.length ? 'All technologies discovered.' :
      next ? 'Recommended · ' + technologies[next][0] :
      'Earn ' + (Math.min(...available.map(cost)) - state.points) + ' more points for the next discovery.';
    for (const [branch, path] of Object.entries(branches)) {
      fields[branch].setAttribute('aria-pressed', String(branch === selected));
      for (const [index, key] of path.entries()) {
        const { card, button } = cards[key];
        card.hidden = branch !== selected;
        const done = knows(economy, key);
        const locked = index > 0 && !knows(economy, path[index - 1]);
        button.disabled = done || locked || state.points < cost(key);
        button.textContent = done ? 'Discovered' : locked ? 'Requires ' + technologies[path[index - 1]][0] :
          'Discover · ' + cost(key) + ' points';
      }
    }
    const ranks = world.robots.map(r => Math.max(0, ...Object.values(r.skills || {}).map(level)));
    el('ranks').textContent = ranks.filter(n => n === 1).length + ' specialists · ' +
      ranks.filter(n => n === 2).length + ' experts · ' + ranks.length + ' robots';
    if (previous === state.history[0] && previous) return;
    previous = state.history[0];
    const history = el('chronicle');
    history.replaceChildren(...state.history.map(event => {
      const row = document.createElement('li');
      row.textContent = event.time + 's · ' + event.text;
      return row;
    }));
    if (!previous) history.textContent = 'Discoveries and promotions will appear here.';
  }
  return refresh;
}
