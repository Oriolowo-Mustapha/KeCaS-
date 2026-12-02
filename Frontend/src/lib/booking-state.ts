export function canCancelBooking(status: string): boolean {
  return status === "REQUESTED";
}

export function availabilityMessage(
  loaded: boolean,
  availability: { items: readonly unknown[] } | null,
): string | null {
  if (!loaded) return "Loading availability…";
  if (!availability) return "Live availability is unavailable right now.";
  if (availability.items.length === 0) return "No vehicles checked in right now.";
  return null;
}
export function bookingStatusLabel(status: string, tripIsLive?: boolean | null): string {
  if (status === "CONFIRMED") return "Booked";
  if (status === "COMPLETED" && tripIsLive) return "Occupied";
  return status;
}
