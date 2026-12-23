export const goods = {
  supplies: {
    label: 'Supplies',
    depot: 'Warehouse & Logistics',
    capacity: 80,
    buy: 8,
    sell: 5,
    reward: 14,
    initial: 48,
  },
  parts: {
    label: 'Machine parts',
    depot: 'Factory',
    capacity: 60,
    buy: 14,
    sell: 10,
    reward: 23,
    initial: 32,
  },
  medicine: {
    label: 'Medical kits',
    depot: 'Hospital',
    capacity: 40,
    buy: 20,
    sell: 15,
    reward: 32,
    initial: 24,
  },
};
export const powerCapacity = 120;

// Accepted sea freight occupies warehouse space before it becomes usable stock.
export function stockLimit(city, key) {
  let limit = goods[key].capacity;
  for (const { shipment } of city.links ?? []) {
    if (shipment?.incoming && shipment.key === key) limit -= shipment.quantity;
  }
  return limit;
}
