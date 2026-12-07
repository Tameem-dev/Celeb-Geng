// Mirrors the server's zone matching so the checkout total preview equals what the server charges.
export function deliveryFor(settings, state, subtotal) {
  const zones = settings.delivery?.zones || [];
  const s = String(state || '').trim().toLowerCase();
  const zone = zones.find((z) => z.states.some((x) => x.trim().toLowerCase() === s)) || zones.find((z) => z.states.includes('*')) || zones[0];
  if (!zone) return { name: 'Standard', fee: 0, eta: '' };
  const free = settings.delivery.free_over > 0 && subtotal >= settings.delivery.free_over;
  return { name: zone.name, fee: free ? 0 : zone.fee, eta: zone.eta, free };
}
