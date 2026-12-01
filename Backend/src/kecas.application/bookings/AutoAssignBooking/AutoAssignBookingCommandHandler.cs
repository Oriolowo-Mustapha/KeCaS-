namespace kecas.application.bookings.AutoAssignBooking;

using System.Text.Json;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;
using kecas.domain.bookings;
using kecas.domain.fares;
using kecas.domain.fleet;
using kecas.domain.network;
using kecas.domain.trips;

internal sealed class AutoAssignBookingCommandHandler(
    ITripRepository tripRepository,
    IRouteRepository routeRepository,
    IVehicleRepository vehicleRepository,
    IBookingRepository bookingRepository,
    IFareRepository fareRepository,
    IStopRepository stopRepository,
    IDateTimeProvider dateTimeProvider,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork)
    : ICommandHandler<AutoAssignBookingCommand, AutoAssignBookingResult>
{
    public async Task<Result<AutoAssignBookingResult>> Handle(
        AutoAssignBookingCommand command,
        CancellationToken cancellationToken)
    {
        if (command.PickupStopId is { } pickup
            && await stopRepository.GetByIdAsync(pickup, cancellationToken) is null)
        {
            return Result.Failure<AutoAssignBookingResult>(BookingErrors.StopNotFound);
        }

        if (command.DropoffStopId is { } dropoff
            && await stopRepository.GetByIdAsync(dropoff, cancellationToken) is null)
        {
            return Result.Failure<AutoAssignBookingResult>(BookingErrors.StopNotFound);
        }

        var normalizedCode = command.RouteCode.Trim().ToUpperInvariant();
        var activeRoutes = await routeRepository.ListAsync(isActive: true, cancellationToken: cancellationToken);
        var route = activeRoutes.FirstOrDefault(r => r.Code == normalizedCode);
        if (route is null)
        {
            return Result.Failure<AutoAssignBookingResult>(NetworkErrors.RouteNotFound);
        }

        var nowUtc = dateTimeProvider.UtcNow;
        var candidates = await tripRepository.ListAssignableForRouteAsync(route.Code, nowUtc, cancellationToken);
        if (candidates.Count == 0)
        {
            return Result.Failure<AutoAssignBookingResult>(BookingErrors.NoAvailableRide);
        }

        var vehicleIds = candidates
            .Where(t => t.VehicleId.HasValue)
            .Select(t => t.VehicleId!.Value)
            .Distinct()
            .ToList();
        var vehicleById = (await vehicleRepository.ListByIdsAsync(vehicleIds, cancellationToken))
            .ToDictionary(v => v.Id);

        var publishedFare = await fareRepository.FindPublishedForScopeAsync(
            route.Id, null, null, cancellationToken);

        await unitOfWork.BeginTransactionAsync(cancellationToken);
        try
        {
            foreach (var candidate in candidates)
            {
                if (candidate.VehicleId is not { } vehicleId
                    || !vehicleById.TryGetValue(vehicleId, out var vehicle))
                {
                    continue;
                }

                if (vehicle.Status != VehicleStatus.Active)
                {
                    continue;
                }

                if (command.VehicleCategory is { } requiredCategory && vehicle.Category != requiredCategory)
                {
                    continue;
                }

                if (!await tripRepository.TryLockAsync(candidate.Id, cancellationToken))
                {
                    continue;
                }

                var confirmedSeats = await bookingRepository.SumConfirmedPartySizeAsync(
                    candidate.Id, cancellationToken);
                if (confirmedSeats + command.PartySize > vehicle.Capacity)
                {
                    continue;
                }

                var bookingCode = $"BKG-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";
                var rideCode = $"RIDE-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";

                var created = Booking.Request(
                    candidate.Id,
                    command.ActorId,
                    command.PickupStopId,
                    command.DropoffStopId,
                    command.PartySize,
                    nowUtc,
                    bookingCode);
                if (created.IsFailure)
                {
                    await unitOfWork.RollbackTransactionAsync(cancellationToken);
                    return Result.Failure<AutoAssignBookingResult>(created.Error);
                }

                var booking = created.Value;
                var confirmed = booking.Confirm(command.ActorId, rideCode);
                if (confirmed.IsFailure)
                {
                    await unitOfWork.RollbackTransactionAsync(cancellationToken);
                    return Result.Failure<AutoAssignBookingResult>(confirmed.Error);
                }

                bookingRepository.Add(booking);

                int? farePerSeatKobo = candidate.FareKobo ?? publishedFare?.Amount.AmountInKobo;
                int? totalFareKobo = farePerSeatKobo.HasValue
                    ? farePerSeatKobo.Value * command.PartySize
                    : null;

                auditWriter.Append(
                    command.ActorId,
                    "booking.auto_assigned",
                    "booking",
                    booking.Id.ToString(),
                    after: JsonSerializer.Serialize(new
                    {
                        bookingCode = booking.BookingCode,
                        rideCode = booking.RideCode,
                        tripId = candidate.Id,
                        tripCode = candidate.TripCode,
                        vehicleCode = vehicle.Code.Value,
                        partySize = booking.PartySize,
                        farePerSeatKobo,
                        status = booking.Status.ToStorageValue(),
                    }));

                await unitOfWork.SaveChangesAsync(cancellationToken);
                await unitOfWork.CommitTransactionAsync(cancellationToken);

                var seatsRemaining = Math.Max(0, vehicle.Capacity - (confirmedSeats + command.PartySize));

                return Result.Success(new AutoAssignBookingResult(
                    booking.Id,
                    booking.BookingCode,
                    booking.RideCode!,
                    booking.Status.ToStorageValue(),
                    candidate.Id,
                    candidate.TripCode,
                    route.Code,
                    route.Name,
                    vehicle.Code.Value,
                    vehicle.PlateNumber.Value,
                    vehicle.Category.ToStorageValue(),
                    vehicle.Capacity,
                    seatsRemaining,
                    candidate.StartsAt,
                    candidate.EndsAt,
                    farePerSeatKobo,
                    totalFareKobo));
            }

            await unitOfWork.RollbackTransactionAsync(cancellationToken);
            return Result.Failure<AutoAssignBookingResult>(BookingErrors.NoAvailableRide);
        }
        catch
        {
            await unitOfWork.RollbackTransactionAsync(cancellationToken);
            throw;
        }
    }
}
