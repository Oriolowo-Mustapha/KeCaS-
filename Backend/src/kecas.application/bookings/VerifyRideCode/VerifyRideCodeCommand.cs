namespace kecas.application.bookings.VerifyRideCode;

public sealed record VerifyRideCodeCommand(
    Guid ActorId,
    string[] ActorPermissions,
    string Code,
    Guid? TripId = null,
    bool MarkBoarded = false) : ICommand<VerifyRideCodeResponse>;

public sealed record VerifyRideCodeResponse(
    bool Valid,
    Guid BookingId,
    string BookingCode,
    string? RideCode,
    string PassengerName,
    int PartySize,
    string Status,
    Guid TripId,
    string TripCode,
    string RouteCode,
    DateTime StartsAtUtc,
    bool BoardedNow,
    bool TripIsLive = false);
