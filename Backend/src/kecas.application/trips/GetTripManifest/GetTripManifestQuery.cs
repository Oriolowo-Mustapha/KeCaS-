namespace kecas.application.trips.GetTripManifest;

public sealed record GetTripManifestQuery(
    Guid ActorId,
    string[] ActorPermissions,
    Guid TripId) : IQuery<TripManifestResponse>;

public sealed record TripManifestItem(
    Guid BookingId,
    string BookingCode,
    string? RideCode,
    string PassengerName,
    int PartySize,
    string Status,
    DateTime CreatedAtUtc,
    string? PickupStopName = null,
    string? DropoffStopName = null);

public sealed record TripManifestResponse(
    Guid TripId,
    string TripCode,
    string RouteCode,
    string Status,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc,
    int ConfirmedSeats,
    IReadOnlyList<TripManifestItem> Items);
