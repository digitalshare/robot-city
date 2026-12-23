export const scenarios = {
  power: { name: 'Grid outage', effect: 'Power plant offline. Charging and production draw on stored power.', credits: 60, parts: 3, seconds: 12 },
  factory: { name: 'Factory fire', effect: 'Assembly line damaged. Machine parts production suspended.', credits: 45, parts: 2, seconds: 10 },
  warehouse: { name: 'Warehouse flood', effect: 'Loading bays flooded. Supplies production suspended.', credits: 35, parts: 1, seconds: 8 },
};

export function restoreIncident(saved) {
  if (!Object.hasOwn(scenarios, saved?.site)) return null;
  const { site, position, service } = saved;
  if (position === null) return { site, position: null, service: 0 };
  // Paid jobs store the van's fractional lap, independent of the transient road fleet.
  if (!Number.isFinite(position) || position < 0 || position >= 1 ||
      !Number.isFinite(service) || service < 0 || service >= scenarios[site].seconds) return null;
  return { site, position, service };
}
