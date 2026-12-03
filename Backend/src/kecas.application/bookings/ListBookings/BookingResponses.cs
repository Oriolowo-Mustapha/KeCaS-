namespace kecas.application.bookings.ListBookings;

public sealed record BookingListItem(
    Guid Id,
    string BookingCode,
    Guid PassengerId,
    Guid TripId,
    string? TripCode,
    string? RouteCode,
    string? VehicleCode,
    string? VehiclePlate,
    string? VehicleCategory,
    int? FarePerSeatKobo,
    Guid? PickupStopId,
    Guid? DropoffStopId,
    int PartySize,
    string Status,
    string? RideCode,
    string? DecisionReason,
    DateTime CreatedAtUtc,
    DateTime? TripStartsAtUtc = null,
    DateTime? BoardingDeadlineUtc = null,
    string? DriverName = null,
    bool? TripIsLive = null,
    DateTime? PaymentHoldExpiresAtUtc = null);

public sealed record ListBookingsResponse(IReadOnlyList<BookingListItem> Items, int Page, int PageSize, int Total);
