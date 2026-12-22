import { chat } from '../ai/client.js';
import { getActive } from '../ai/config.js';
import { marketSnapshot, askAdviser } from '../town/adviser.js';
import { plans, employer, firmId, staff, transfer } from '../town/business.js';
import { economy, goods, quote, trade } from '../town/economy.js';
import { jobFor } from '../town/jobs.js';
import { persistRoster } from '../town/robots.js';
import { world } from '../town/world.js';

export function initBusinesses(api, getConfig, closeDialogs, refresh) {
  const el = (id) => document.getElementById('ec-' + id);
  const firms = el('firms');
  let proposal,
    generation = 0;
  function finish(error, message) {
    if (!error) {
      for (const robot of world.robots) jobFor(robot);
      persistRoster();
    }
    el('feedback').textContent = error || message;
    el('feedback').classList.toggle('warning', !!error);
    refresh();
  }
  function button(parent, label, action) {
    const control = document.createElement('button');
    control.textContent = label;
    control.onclick = action;
    parent.append(control);
    return control;
  }
  function renderFirms() {
    for (const [key, plan] of Object.entries(plans)) {
      let row = el(key);
      if (!row) {
        row = document.createElement('article');
        row.id = 'ec-' + key;
        firms.append(row);
      }
      const firm = economy.firms.find((f) => f.key === key);
      const worker = world.robots.find((r) => r.id === firm?.worker);
      const available = world.robots.filter(
        (r) => !employer(r.id) && !r.job?.cargo && r.home !== firmId(key),
      );
      const signature = JSON.stringify([
        firm,
        worker?.name,
        worker?.job?.cargo,
        available.map((r) => [r.id, r.name]),
      ]);
      const status = worker
        ? worker.name + ' · Sales ' + firm.sales + ' cr · Wages ' + firm.wages + ' cr'
        : firm?.owned
          ? 'Vacant · hire a robot'
          : firm
            ? 'Cooperative ownership'
            : 'New construction';
      if (row.dataset.state !== signature) {
        const selected = row.querySelector('select')?.value;
        row.dataset.state = signature;
        row.innerHTML =
          '<div class="ec-heading"><b></b><span></span></div><small></small><div class="ec-tools"></div>';
        row.querySelector('b').textContent = plan.name;
        row.querySelector('small').textContent = status;
        row.style.borderLeftColor = plan.color;
        const tools = row.querySelector('.ec-tools');
        if (!firm) {
          button(tools, 'Build · ' + plan.cost + ' cr', () =>
            finish(api.constructBusiness(key), plan.name + ' built. Hire a robot to start deliveries.'),
          );
        } else {
          if (firm.owned && !worker) {
            const select = document.createElement('select');
            select.setAttribute('aria-label', 'Employee for ' + plan.name);
            for (const r of available) select.add(new Option(r.name, r.id));
            if (available.some((r) => r.id === selected)) select.value = selected;
            tools.append(select);
            button(tools, 'Hire', () =>
              finish(staff(firm, select.value), 'Employee assigned to ' + plan.name + '.'),
            ).disabled = !available.length;
          }
          if (worker) {
            button(tools, worker.job?.cargo ? 'Delivery underway' : 'Release', () =>
              finish(staff(firm, null), 'Employee returned to regular duties.'),
            ).disabled = !!worker.job?.cargo;
          } else {
            button(
              tools,
              firm.owned ? 'Sell · ' + plan.cost * 0.6 + ' cr' : 'Buy · ' + plan.cost + ' cr',
              () =>
                finish(transfer(firm), plan.name + (firm.owned ? ' acquired.' : ' sold to the cooperative.')),
            );
          }
          button(tools, 'View on map', () => {
            closeDialogs();
            api.flyTo(firmId(key));
          });
        }
      }
      row.querySelector('span').textContent =
        goods[key].label + ' · ' + (goods[key].reward + quote(key, 'sell') + 4) + ' cr / delivery';
    }
  }
  function display(choice, source) {
    proposal = choice;
    el('source').textContent = source;
    el('choice').textContent = choice?.label || '';
    el('reason').textContent = choice?.reason || '';
    el('apply').hidden = !choice?.key;
  }
  function local() {
    generation++;
    display(marketSnapshot().choices[0], 'Local analysis');
  }
  el('local').onclick = local;
  el('ask').onclick = async () => {
    const active = getActive(getConfig());
    if (!active) {
      display(marketSnapshot().choices[0], 'No model configured · Local analysis');
      return;
    }
    const token = ++generation;
    display(null, 'Asking ' + active.model + '…');
    try {
      const choice = await askAdviser(marketSnapshot(), (messages) =>
        chat({ ...active.provider, model: active.model, messages }),
      );
      if (generation === token) display(choice, active.model);
    } catch {
      if (generation === token) display(marketSnapshot().choices[0], 'Model unavailable · Local analysis');
    }
  };
  el('apply').onclick = () => {
    if (!proposal?.key) return;
    const { key, side, quantity, price, label } = proposal;
    const error = trade(key, side, quantity, price);
    display(null, error || 'Trade completed · ' + label);
    finish(error, label);
  };
  function switchPage(show) {
    el('market').classList.toggle('hidden', show);
    el('business').classList.toggle('hidden', !show);
    el('business-tab').setAttribute('aria-pressed', String(show));
    el('market-tab').setAttribute('aria-pressed', String(!show));
    if (show) local();
    refresh();
  }
  el('business-tab').onclick = () => switchPage(true);
  el('market-tab').onclick = () => switchPage(false);
  return () => {
    el('round').textContent = 'Next price update in ' + (30 - Math.floor(economy.elapsed % 30)) + 's';
    if (!el('business').classList.contains('hidden')) renderFirms();
  };
}
