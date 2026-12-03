namespace kecas.application.payments.CreateBachsCheckout;

using System.Text.Json;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;
using kecas.application.abstractions.payments;
using kecas.domain.bookings;
using kecas.domain.common;
using kecas.domain.fares;
using kecas.domain.payments;
using kecas.domain.trips;

internal sealed class CreateBachsCheckoutCommandHandler(
    IBookingRepository bookingRepository,
    ITripRepository tripRepository,
    IRouteRepository routeRepository,
    IVehicleRepository vehicleRepository,
    IFareRepository fareRepository,
    IUserRepository userRepository,
    IPaymentRepository paymentRepository,
    IBachsClient bachsClient,
    IDateTimeProvider dateTimeProvider,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork)
    : ICommandHandler<CreateBachsCheckoutCommand, CreateBachsCheckoutResponse>
{
    public static readonly Error BookingNotPayable = new(
        "Payments.BookingNotPayable",
        "Only active or confirmed bookings can be paid.");

    public static readonly Error FareNotConfigured = new(
        "Payments.FareNotConfigured",
        "No published fare is configured for this route.");

    public async Task<Result<CreateBachsCheckoutResponse>> Handle(
        CreateBachsCheckoutCommand command,
        CancellationToken cancellationToken)
    {
        var booking = await bookingRepository.GetByIdAsync(command.BookingId, cancellationToken);
        if (booking is null)
        {
            return Result.Failure<CreateBachsCheckoutResponse>(BookingErrors.NotFound);
        }

        if (booking.PassengerId != command.ActorId)
        {
            return Result.Failure<CreateBachsCheckoutResponse>(BookingErrors.PermissionDenied);
        }

        if (booking.Status is BookingStatus.Cancelled or BookingStatus.Rejected or BookingStatus.NoShow)
        {
            return Result.Failure<CreateBachsCheckoutResponse>(BookingNotPayable);
        }

        var trip = await tripRepository.GetByIdAsync(booking.TripId, cancellationToken);
        if (trip is null)
        {
            return Result.Failure<CreateBachsCheckoutResponse>(TripErrors.NotFound);
        }

        if (trip.BookingDispatchKey != null &&
            (booking.Status != BookingStatus.Confirmed || trip.Status != TripStatus.Scheduled ||
             dateTimeProvider.UtcNow >= booking.CreatedAtUtc.Add(Trip.BookingPaymentHold) ||
             dateTimeProvider.UtcNow >= trip.StartsAt ||
             (await paymentRepository.ListForBookingsAsync([booking.Id], cancellationToken))
                 .Any(p => p.Status == PaymentStatus.Successful)))
        {
            return Result.Failure<CreateBachsCheckoutResponse>(BookingNotPayable);
        }

        int? unitFareKobo = trip.FareKobo;
        kecas.domain.fleet.Vehicle? vehicle = null;
        if (trip.VehicleId is { } vid)
        {
            vehicle = await vehicleRepository.GetByIdAsync(vid, cancellationToken);
        }

        if (unitFareKobo is null && vehicle is not null)
        {
            var routeCategory = vehicle.Category switch
            {
                kecas.domain.common.VehicleCategory.Keke => kecas.domain.network.RouteCategory.Keke,
                kecas.domain.common.VehicleCategory.Cab => kecas.domain.network.RouteCategory.Cab,
                kecas.domain.common.VehicleCategory.Shuttle => kecas.domain.network.RouteCategory.Shuttle,
                _ => kecas.domain.network.RouteCategory.Keke,
            };
            var catFare = await fareRepository.FindPublishedForCategoryAsync(routeCategory, null, cancellationToken);
            unitFareKobo = catFare?.Amount.AmountInKobo;
        }

        if (unitFareKobo is null && trip.RouteId is { } rid)
        {
            var fare = await fareRepository.FindPublishedForScopeAsync(rid, null, null, cancellationToken);
            unitFareKobo = fare?.Amount.AmountInKobo;
        }

        if (unitFareKobo is null)
        {
            return Result.Failure<CreateBachsCheckoutResponse>(FareNotConfigured);
        }

        var amountKobo = unitFareKobo.Value * booking.PartySize;
        var passenger = await userRepository.GetByIdAsync(command.ActorId, cancellationToken);
        var route = trip.RouteId is { } routeId ? await routeRepository.GetByIdAsync(routeId, cancellationToken) : null;

        var reference = $"BACHS-{Guid.NewGuid():N}"[..18].ToUpperInvariant();
        var baseReturn = command.ReturnBaseUrl.TrimEnd('/');
        var scopeLabel = route?.Code ?? vehicle?.Category.ToStorageValue() ?? "PARK";

        var sessionResult = await bachsClient.CreateCheckoutSessionAsync(
            new BachsCheckoutRequest(
                reference,
                amountKobo,
                "NGN",
                passenger?.Email.Value ?? "passenger@kecas.test",
                passenger?.FullName ?? "KeCaS Passenger",
                $"KeCaS Seat Pass ({scopeLabel} · {booking.BookingCode})",
                $"{baseReturn}/book?payment=success&ref={Uri.EscapeDataString(reference)}",
                $"{baseReturn}/book?payment=cancelled&ref={Uri.EscapeDataString(reference)}",
                new Dictionary<string, string>
                {
                    ["bookingId"] = booking.Id.ToString(),
                    ["bookingCode"] = booking.BookingCode,
                    ["reference"] = reference,
                }),
            cancellationToken);

        if (sessionResult.IsFailure)
        {
            return Result.Failure<CreateBachsCheckoutResponse>(sessionResult.Error);
        }

        var paymentResult = Payment.Create(
            booking.Id,
            tripId: null,
            new Money(amountKobo),
            PaymentMethod.Transfer,
            PaymentStatus.Pending,
            reference,
            command.ActorId,
            dateTimeProvider.UtcNow);

        if (paymentResult.IsFailure)
        {
            return Result.Failure<CreateBachsCheckoutResponse>(paymentResult.Error);
        }

        paymentRepository.Add(paymentResult.Value);

        auditWriter.Append(
            command.ActorId,
            "payment.bachs_checkout_created",
            "payment",
            paymentResult.Value.Id.ToString(),
            after: JsonSerializer.Serialize(new
            {
                bookingId = booking.Id,
                amountKobo,
                reference,
                simulated = sessionResult.Value.IsSimulated,
            }));

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success(new CreateBachsCheckoutResponse(
            paymentResult.Value.Id,
            reference,
            amountKobo,
            sessionResult.Value.CheckoutUrl,
            sessionResult.Value.IsSimulated));
    }
}
