import { goods, stockLimit } from './town/goods.js';

export const keys = Object.keys(goods);
export const reviewPeriod = 10;
export const reserve = 100;
export const defaults = { enabled: false, limit: 100, targets: { supplies: 20, parts: 15, medicine: 10 } };

export function allowance(city) {
  const policy = city.logistics ?? defaults;
  const spent = policy.minute === Math.floor(city.elapsed / 60) ? policy.spent : 0;
  return Math.max(0, Math.min(policy.limit - spent, city.credits - reserve));
}

export function outlook(city, key) {
  const inbound = goods[key].capacity - stockLimit(city, key);
  const samples = (city.flows ?? []).filter(s => s.time > city.elapsed - 60);
  const used = samples.reduce((sum, s) => sum + (s.used[key] ?? 0), 0);
  const made = samples.reduce((sum, s) => sum + (s.made[key] ?? 0), 0);
  const site = city.incident?.site;
  const halted = !city.productionEnabled || city.power < 10.5 ||
    (key === 'medicine' && site === 'sports') || (key === 'parts' && site === 'factory');
  const available = city.stock[key] + inbound;
  const forecast = Math.min(goods[key].capacity, Math.max(0, available + (halted ? 0 : made) - used));
  const target = (city.logistics ?? defaults).targets[key];
  const need = Math.min(goods[key].capacity - available, Math.max(0, target - forecast));
  return { inbound, used, made, forecast, target, need };
}
