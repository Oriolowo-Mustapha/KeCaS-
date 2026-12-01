namespace kecas.application.bookings.AutoAssignBooking;

using kecas.domain.common;

/// <summary>
/// Automatically assigns an available scheduled vehicle on the requested route
/// for a passenger who is about to board, confirming the seat immediately.
/// </summary>
public sealed record AutoAssignBookingCommand(
    Guid ActorId,
    string RouteCode,
    int PartySize,
    VehicleCategory? VehicleCategory = null,
    Guid? PickupStopId = null,
    Guid? DropoffStopId = null) : ICommand<AutoAssignBookingResult>;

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
    string AssignmentMode);
