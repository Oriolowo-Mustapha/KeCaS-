namespace kecas.application.bookings.AutoAssignBooking;

using System.Text.Json;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;
using kecas.domain.bookings;
using kecas.domain.common;
using kecas.domain.fares;
using kecas.domain.fleet;
using kecas.domain.network;
using kecas.domain.trips;

internal sealed class AutoAssignBookingCommandHandler(
    ITripRepository tripRepository,
    IRouteRepository routeRepository,
    IVehicleRepository vehicleRepository,
    IDriverRepository driverRepository,
    IShiftRepository shiftRepository,
    IBookingRepository bookingRepository,
    IFareRepository fareRepository,
    IStopRepository stopRepository,
    IDateTimeProvider dateTimeProvider,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork)
    : ICommandHandler<AutoAssignBookingCommand, AutoAssignBookingResult>
{
    public const string ModeFillingLoading = "FILLING_LOADING_VEHICLE";
    public const string ModeFifoNextDriver = "FIFO_NEXT_DRIVER";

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
        var publishedFare = await fareRepository.FindPublishedForScopeAsync(
            route.Id, null, null, cancellationToken);

        // Tier 1: Pool into an existing loading (SCHEDULED) vehicle on this same route,
        // prioritizing almost-full vehicles so rides fill and depart first.
        var candidates = await tripRepository.ListAssignableForRouteAsync(route.Code, nowUtc, cancellationToken);
        var confirmedByTripId = await bookingRepository.SumConfirmedByTripIdsAsync(
            candidates.Select(t => t.Id).ToList(), cancellationToken);

        var orderedCandidates = candidates
            .OrderByDescending(t => confirmedByTripId.GetValueOrDefault(t.Id, 0))
            .ThenBy(t => t.StartsAt)
            .ToList();

        var candidateVehicleIds = orderedCandidates
            .Where(t => t.VehicleId.HasValue)
            .Select(t => t.VehicleId!.Value)
            .Distinct()
            .ToList();
        var candidateVehicleById = (await vehicleRepository.ListByIdsAsync(candidateVehicleIds, cancellationToken))
            .ToDictionary(v => v.Id);

        await unitOfWork.BeginTransactionAsync(cancellationToken);
        try
        {
            foreach (var candidate in orderedCandidates)
            {
                if (candidate.VehicleId is not { } vehicleId
                    || !candidateVehicleById.TryGetValue(vehicleId, out var vehicle))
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
                        assignmentMode = ModeFillingLoading,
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
                    totalFareKobo,
                    ModeFillingLoading));
            }

            // Tier 2: No existing loading vehicle on this route has room.
            // Dispatch the next free vehicle + driver in FIFO order (time-based availability).
            var activeTrips = await tripRepository.ListActiveTripsAsync(nowUtc, cancellationToken);
            var busyVehicleIds = activeTrips
                .Where(t => t.VehicleId.HasValue)
                .Select(t => t.VehicleId!.Value)
                .ToHashSet();
            var busyDriverIds = activeTrips
                .Where(t => t.DriverId.HasValue)
                .Select(t => t.DriverId!.Value)
                .ToHashSet();

            var routeCategoryStorage = route.Category.ToString().ToUpperInvariant();
            var allVehicles = await vehicleRepository.ListAllAsync(cancellationToken);
            var freeVehicles = allVehicles
                .Where(v =>
                    v.Status == VehicleStatus.Active
                    && v.Category.ToStorageValue() == routeCategoryStorage
                    && (command.VehicleCategory is null || v.Category == command.VehicleCategory.Value)
                    && v.Capacity >= command.PartySize
                    && !busyVehicleIds.Contains(v.Id))
                .OrderBy(v => v.Code.Value, StringComparer.Ordinal)
                .ToList();

            var today = DateOnly.FromDateTime(nowUtc);
            var allDrivers = await driverRepository.ListAsync(1, 200, cancellationToken: cancellationToken);
            var freeDrivers = allDrivers
                .Where(d => d.CanCheckIn(today) && !busyDriverIds.Contains(d.Id))
                .ToList();

            if (freeVehicles.Count == 0 || freeDrivers.Count == 0)
            {
                await unitOfWork.RollbackTransactionAsync(cancellationToken);
                return Result.Failure<AutoAssignBookingResult>(BookingErrors.NoAvailableRide);
            }

            var freeVehicleById = freeVehicles.ToDictionary(v => v.Id);
            var freeDriverById = freeDrivers.ToDictionary(d => d.Id);
            var lastTripEndByDriver = await tripRepository.GetLastTripEndByDriverIdsAsync(
                freeDrivers.Select(d => d.Id).ToList(), cancellationToken);

            var originStopId = route.Stops.OrderBy(s => s.Seq).FirstOrDefault()?.StopId;
            var openShifts = await shiftRepository.ListOpenAsync(cancellationToken);

            Vehicle? selectedVehicle = null;
            Driver? selectedDriver = null;

            var rankedShift = openShifts
                .Where(s => freeVehicleById.ContainsKey(s.VehicleId) && freeDriverById.ContainsKey(s.DriverId))
                .OrderBy(s => originStopId.HasValue && s.RankStopId == originStopId.Value ? 0 : 1)
                .ThenBy(s =>
                {
                    var lastEnd = lastTripEndByDriver.GetValueOrDefault(s.DriverId, DateTime.MinValue);
                    return s.StartedAt > lastEnd ? s.StartedAt : lastEnd;
                })
                .FirstOrDefault();

            if (rankedShift is not null)
            {
                selectedVehicle = freeVehicleById[rankedShift.VehicleId];
                selectedDriver = freeDriverById[rankedShift.DriverId];
            }
            else
            {
                selectedDriver = freeDrivers
                    .OrderBy(d => lastTripEndByDriver.GetValueOrDefault(d.Id, DateTime.MinValue))
                    .ThenBy(d => d.Id)
                    .First();
                selectedVehicle = freeVehicles[0];
            }

            var routeMinutes = route.Stops.Count > 0 ? route.Stops.Max(s => s.MinsFromStart) : 15;
            var maxRideMinutes = Math.Clamp(routeMinutes + 10, 20, 45);
            var endsAtUtc = nowUtc.AddMinutes(maxRideMinutes);
            var tripCode = $"TRP-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";

            var tripResult = Trip.OpenFromBooking(
                route.Id,
                selectedVehicle.Id,
                selectedDriver.Id,
                nowUtc,
                endsAtUtc,
                () => tripCode,
                publishedFare?.Amount.AmountInKobo);
            if (tripResult.IsFailure)
            {
                await unitOfWork.RollbackTransactionAsync(cancellationToken);
                return Result.Failure<AutoAssignBookingResult>(tripResult.Error);
            }

            var newTrip = tripResult.Value;
            tripRepository.Add(newTrip);

            var newBookingCode = $"BKG-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";
            var newRideCode = $"RIDE-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";

            var newBookingResult = Booking.Request(
                newTrip.Id,
                command.ActorId,
                command.PickupStopId,
                command.DropoffStopId,
                command.PartySize,
                nowUtc,
                newBookingCode);
            if (newBookingResult.IsFailure)
            {
                await unitOfWork.RollbackTransactionAsync(cancellationToken);
                return Result.Failure<AutoAssignBookingResult>(newBookingResult.Error);
            }

            var newBooking = newBookingResult.Value;
            var confirmNew = newBooking.Confirm(command.ActorId, newRideCode);
            if (confirmNew.IsFailure)
            {
                await unitOfWork.RollbackTransactionAsync(cancellationToken);
                return Result.Failure<AutoAssignBookingResult>(confirmNew.Error);
            }

            bookingRepository.Add(newBooking);

            int? unitFareKobo = newTrip.FareKobo ?? publishedFare?.Amount.AmountInKobo;
            int? totalNewFareKobo = unitFareKobo.HasValue ? unitFareKobo.Value * command.PartySize : null;

            auditWriter.Append(
                command.ActorId,
                "trip.auto_opened",
                "trip",
                newTrip.Id.ToString(),
                after: JsonSerializer.Serialize(new
                {
                    tripCode = newTrip.TripCode,
                    routeId = newTrip.RouteId,
                    vehicleId = newTrip.VehicleId,
                    driverId = newTrip.DriverId,
                    source = newTrip.Source.ToStorageValue(),
                    startsAt = newTrip.StartsAt,
                    endsAt = newTrip.EndsAt,
                    fareKobo = newTrip.FareKobo,
                }));

            auditWriter.Append(
                command.ActorId,
                "booking.auto_assigned",
                "booking",
                newBooking.Id.ToString(),
                after: JsonSerializer.Serialize(new
                {
                    bookingCode = newBooking.BookingCode,
                    rideCode = newBooking.RideCode,
                    tripId = newTrip.Id,
                    tripCode = newTrip.TripCode,
                    vehicleCode = selectedVehicle.Code.Value,
                    partySize = newBooking.PartySize,
                    farePerSeatKobo = unitFareKobo,
                    assignmentMode = ModeFifoNextDriver,
                    status = newBooking.Status.ToStorageValue(),
                }));

            await unitOfWork.SaveChangesAsync(cancellationToken);
            await unitOfWork.CommitTransactionAsync(cancellationToken);

            var remaining = Math.Max(0, selectedVehicle.Capacity - command.PartySize);

            return Result.Success(new AutoAssignBookingResult(
                newBooking.Id,
                newBooking.BookingCode,
                newBooking.RideCode!,
                newBooking.Status.ToStorageValue(),
                newTrip.Id,
                newTrip.TripCode,
                route.Code,
                route.Name,
                selectedVehicle.Code.Value,
                selectedVehicle.PlateNumber.Value,
                selectedVehicle.Category.ToStorageValue(),
                selectedVehicle.Capacity,
                remaining,
                newTrip.StartsAt,
                newTrip.EndsAt,
                unitFareKobo,
                totalNewFareKobo,
                ModeFifoNextDriver));
        }
        catch
        {
            await unitOfWork.RollbackTransactionAsync(cancellationToken);
            throw;
        }
    }
}
