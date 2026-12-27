export const ballotSeconds = 30;
export const termSeconds = 240;
export const fiscalPeriod = 60;
export const taxRates = [0, 2, 4];
export const services = [
  { key: 'parks', name: 'Parks', cost: 6, benefit: '+8 satisfaction' },
  { key: 'power', name: 'Backup power', cost: 9, benefit: '+10 kWh up to capacity' },
];

export function forecast(policy, residents) {
  const revenue = policy.tax * residents;
  const cost = services.reduce((sum, s) => sum + (policy[s.key] ? s.cost : 0), 0);
  return { revenue, cost, net: revenue - cost };
}

export function describe(policy) {
  const selected = services.filter(s => policy[s.key]).map(s => s.name);
  return policy.tax + ' cr per resident · ' + (selected.join(' + ') || 'No services');
}

export function newGovernment() {
  return { mayor: null, termEnd: 0, ballot: null, result: null, statement: null,
    policy: { tax: 0, parks: false, power: false } };
}

export function tally(ballot) {
  return ballot.options.map(option => ({
    option, count: ballot.votes.filter(v => v.choice === option).length,
  }));
}

export function voterFor(ballot, name) {
  return ballot.electorate.find(n => n.toLowerCase() === name.toLowerCase());
}
