export const capacities = { water: 24, wastewater: 24, scrap: 16 };
export const facilities = [
  { id: 'pump', name: 'Water tower', color: '#56cfff', pos: [-36, -69], footprint: 5,
    credits: 65, parts: 2, detail: 'Pumps up to 7 extra water for 1 kWh when storage drops below 12.' },
  { id: 'treatment', name: 'Treatment plant', color: '#62e4d8', pos: [-47, -65], footprint: 5,
    credits: 75, parts: 3, detail: 'Treats up to 7 extra wastewater for 1 kWh when 12 or more remain.' },
  { id: 'recycler', name: 'Recycling center', color: '#aee47c', pos: [-56, -58], footprint: 5,
    credits: 80, parts: 3, detail: 'Turns 4 scrap into 1 machine part for 0.5 kWh, up to twice per cycle.' },
];

export function newUtilities() {
  return { water: capacities.water, wastewater: 0, scrap: 0, installed: {} };
}

export const residentDemand = city => Math.ceil((city.citizens?.length ?? 3) / 3);

export function utilityError(city, facility) {
  if (city.utilities?.installed[facility.id]) return 'Installed';
  if (city.credits < facility.credits + 100) return 'Keep 100 cr in reserve';
  if (city.stock.parts < facility.parts) return 'Need more machine parts';
}

export function serviceBlock(u) {
  if (u?.water === 0) return 'Waiting for water';
  if (u?.wastewater >= capacities.wastewater) return 'Wastewater tank full';
}
