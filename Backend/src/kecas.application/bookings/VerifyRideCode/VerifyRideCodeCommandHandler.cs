namespace kecas.application.bookings.VerifyRideCode;

using System.Text.Json;
using kecas.application.abstractions.data;
using kecas.application.abstractions.clock;
using kecas.domain.bookings;
using kecas.domain.payments;

internal sealed class VerifyRideCodeCommandHandler(
    IBookingRepository bookingRepository,
    ITripRepository tripRepository,
    IRouteRepository routeRepository,
    IDriverRepository driverRepository,
    IUserRepository userRepository,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork,
    IPaymentRepository payments,
    IDateTimeProvider clock)
    : ICommandHandler<VerifyRideCodeCommand, VerifyRideCodeResponse>
{
    public static readonly Error WrongTrip = new(
        "Booking.WrongTrip",
        "This boarding pass belongs to a different trip.");

    public static readonly Error CodeRequired = new(
        "Booking.CodeRequired",
        "Enter or scan a ride code or booking code.");

    public static readonly Error BoardingClosed = new(
        "Booking.BoardingClosed",
        "Boarding is closed for this trip.");
    public static readonly Error BoardingRequiresPayment = new("Booking.BoardingRequiresPayment",
        "Payment is required before this booking can board.");

    public async Task<Result<VerifyRideCodeResponse>> Handle(
        VerifyRideCodeCommand command,
        CancellationToken cancellationToken)
    {
        var raw = command.Code?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(raw))
        {
            return Result.Failure<VerifyRideCodeResponse>(CodeRequired);
        }

        string? bookingCode = null;
        string? rideCode = null;

        if (raw.StartsWith("KECAS|", StringComparison.OrdinalIgnoreCase))
        {
            var parts = raw.Split('|', StringSplitOptions.TrimEntries);
            if (parts.Length >= 3)
            {
                bookingCode = parts[1].ToUpperInvariant();
                rideCode = parts[2].ToUpperInvariant();
            }
        }
        else if (raw.StartsWith("BKG-", StringComparison.OrdinalIgnoreCase))
        {
            bookingCode = raw.ToUpperInvariant();
        }
        else
        {
            rideCode = raw.ToUpperInvariant();
        }

        Booking? booking = null;
        if (!string.IsNullOrWhiteSpace(rideCode))
        {
            booking = await bookingRepository.GetByRideCodeAsync(rideCode, cancellationToken);
        }

        if (booking is null && !string.IsNullOrWhiteSpace(bookingCode))
        {
            booking = await bookingRepository.GetByCodeAsync(bookingCode, cancellationToken);
        }

        if (booking is null)
        {
            return Result.Failure<VerifyRideCodeResponse>(BookingErrors.NotFound);
        }

        var trip = await tripRepository.GetByIdAsync(booking.TripId, cancellationToken);
        if (trip is null)
        {
            return Result.Failure<VerifyRideCodeResponse>(TripErrors.NotFound);
        }

        var canManage = command.ActorPermissions.Contains("bookings:manage");
        if (!canManage)
        {
            var driver = await driverRepository.GetByUserIdAsync(command.ActorId, cancellationToken);
            if (driver is null || trip.DriverId != driver.Id)
            {
                return Result.Failure<VerifyRideCodeResponse>(AuthErrors.PermissionDenied);
            }
        }

        if (command.TripId is { } expectedTripId && expectedTripId != Guid.Empty && booking.TripId != expectedTripId)
        {
            return Result.Failure<VerifyRideCodeResponse>(WrongTrip);
        }

        if (trip.BookingDispatchKey != null && booking.Status == BookingStatus.Confirmed)
        {
            if (!trip.IsLive || trip.EndsAt <= clock.UtcNow)
                return Result.Failure<VerifyRideCodeResponse>(BoardingClosed);
            if (!(await payments.ListForBookingsAsync([booking.Id], cancellationToken)).Any(p =>
                    p.Status == PaymentStatus.Successful && !p.RequiresReconciliation))
                return Result.Failure<VerifyRideCodeResponse>(BoardingRequiresPayment);
        }

        var boardedNow = false;
        if (command.MarkBoarded && booking.Status == BookingStatus.Confirmed)
        {
            if (!trip.IsLive)
            {
                return Result.Failure<VerifyRideCodeResponse>(BoardingClosed);
            }

            var completeResult = booking.Complete(command.ActorId);
            if (completeResult.IsFailure)
            {
                return Result.Failure<VerifyRideCodeResponse>(completeResult.Error);
            }

            boardedNow = true;
            auditWriter.Append(
                command.ActorId,
                "booking.boarded_via_code",
                "booking",
                booking.Id.ToString(),
                before: JsonSerializer.Serialize(new { status = "CONFIRMED" }),
                after: JsonSerializer.Serialize(new { status = booking.Status.ToStorageValue(), rideCode = booking.RideCode }));

            await unitOfWork.SaveChangesAsync(cancellationToken);
        }

        var passenger = await userRepository.GetByIdAsync(booking.PassengerId, cancellationToken);
        var route = trip.RouteId is { } rid ? await routeRepository.GetByIdAsync(rid, cancellationToken) : null;

        var isValid = booking.Status is BookingStatus.Confirmed or BookingStatus.Completed;

        return Result.Success(new VerifyRideCodeResponse(
            isValid,
            booking.Id,
            booking.BookingCode,
            booking.RideCode,
            passenger?.FullName ?? "Passenger",
            booking.PartySize,
            booking.Status.ToStorageValue(),
            trip.Id,
            trip.TripCode,
            route?.Code ?? "—",
            trip.StartsAt,
            boardedNow,
            trip.IsLive));
    }
}
