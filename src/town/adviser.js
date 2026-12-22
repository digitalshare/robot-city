import { economy, goods, quote, commodity } from './economy.js';
import { world } from './world.js';

// Only aggregated figures are sent to a provider. Every candidate is executable
// at the time of the request, and the UI checks the quote again on acceptance.
export function marketSnapshot() {
  const market = {};
  const choices = [
    { id: 'hold', label: 'Hold credits', score: 0, reason: 'Current reserves cover pending orders.' },
  ];
  for (const [key, item] of Object.entries(goods)) {
    const stock = economy.stock[key];
    const demand = world.robots.filter(
      ({ job }) => job?.delivery && job.phase === 'pickup' && (job.contract || commodity(job.model)) === key,
    ).length;
    const buy = quote(key, 'buy'),
      sell = quote(key, 'sell');
    market[key] = { stock, demand, buy, sell, capacity: item.capacity };
    // Keep a small buffer on top of all uncollected orders.
    const target = demand + Math.ceil(item.capacity * 0.2);
    const shortage = target - stock;
    const needed = Math.min(5, shortage, item.capacity - stock, Math.floor(economy.credits / buy));
    if (needed > 0)
      choices.push({
        id: 'buy-' + key,
        key,
        side: 'buy',
        quantity: needed,
        price: buy,
        score: shortage * (item.reward - buy + 1),
        label: 'Buy ' + needed + ' × ' + item.label + ' · ' + needed * buy + ' cr',
        reason: stock + ' units on hand for ' + demand + ' pickups. Rebuild the reserve.',
      });
    const surplus = Math.min(5, stock - target);
    if (surplus > 0)
      choices.push({
        id: 'sell-' + key,
        key,
        side: 'sell',
        quantity: surplus,
        price: sell,
        score: surplus * sell * (stock / item.capacity - 0.55),
        label: 'Sell ' + surplus + ' × ' + item.label + ' · ' + surplus * sell + ' cr',
        reason: stock + ' units on hand. Keep at least ' + target + ' for pickups and reserves.',
      });
  }
  choices.sort((a, b) => b.score - a.score);
  return { credits: economy.credits, market, choices };
}

export async function askAdviser(snapshot, complete) {
  const response = await complete([
    {
      role: 'system',
      content:
        'Choose one listed action to keep deliveries supplied and earn credits. Return only JSON with id and a short reason. Demand counts pending pickups.',
    },
    { role: 'user', content: JSON.stringify(snapshot) },
  ]);
  if (!response.ok) throw new Error('Provider unavailable.');
  const answer = JSON.parse(response.text);
  const choice = snapshot.choices.find((c) => c.id === answer.id);
  if (!choice || typeof answer.reason !== 'string' || !answer.reason.trim())
    throw new Error('Invalid recommendation.');
  return { ...choice, reason: answer.reason.slice(0, 240) };
}
