namespace kecas.application.bookings.AutoAssignBooking;

using kecas.domain.common;

/// <summary>
/// Automatically assigns a passenger to either a chosen live loading vehicle,
/// the most-filled loading vehicle of that class, or the next free driver in FIFO order.
/// </summary>
public sealed record AutoAssignBookingCommand(
    Guid ActorId,
    string? RouteCode,
    int PartySize,
    VehicleCategory? VehicleCategory = null,
    Guid? PickupStopId = null,
    Guid? DropoffStopId = null,
    Guid? PreferredTripId = null,
    DateTime? ScheduledForUtc = null,
    string? DestinationLocation = null) : ICommand<AutoAssignBookingResult>;

public sealed record AutoAssignBookingResult(
    Guid BookingId,
    string BookingCode,
    string RideCode,
    string Status,
    Guid TripId,
    string TripCode,
    string RouteCode,
    string RouteName,
    string VehicleCode,
    string VehiclePlate,
    string VehicleCategory,
    int VehicleCapacity,
    int SeatsRemaining,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc,
    int? FarePerSeatKobo,
    int? TotalFareKobo,
    string AssignmentMode,
    DateTime? BoardingDeadlineUtc = null,
    string? DriverFirstName = null,
    string? DriverName = null);
