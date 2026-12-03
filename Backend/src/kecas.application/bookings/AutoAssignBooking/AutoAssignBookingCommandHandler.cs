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
using kecas.domain.users;

internal sealed class AutoAssignBookingCommandHandler(
    ITripRepository tripRepository,
    IRouteRepository routeRepository,
    IVehicleRepository vehicleRepository,
    IDriverRepository driverRepository,
    IUserRepository userRepository,
    IShiftRepository shiftRepository,
    IBookingRepository bookingRepository,
    IFareRepository fareRepository,
    IStopRepository stopRepository,
    IDateTimeProvider dateTimeProvider,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork,
    IScheduledRideStore scheduledRides)
    : ICommandHandler<AutoAssignBookingCommand, AutoAssignBookingResult>
{
    public const string ModeSelectedLoading = "SELECTED_LOADING_VEHICLE";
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

        var nowUtc = dateTimeProvider.UtcNow;

        if (command.ScheduledForUtc is { } scheduled
            && (scheduled < nowUtc.AddMinutes(-2) || scheduled > nowUtc.AddHours(24)))
        {
            return Result.Failure<AutoAssignBookingResult>(BookingErrors.ScheduleWindowInvalid);
        }

        Route? route = null;
        if (!string.IsNullOrWhiteSpace(command.RouteCode))
        {
            var normalizedCode = command.RouteCode.Trim().ToUpperInvariant();
            var activeRoutes = await routeRepository.ListAsync(isActive: true, cancellationToken: cancellationToken);
            route = activeRoutes.FirstOrDefault(r => r.Code == normalizedCode);
            if (route is null)
            {
                return Result.Failure<AutoAssignBookingResult>(NetworkErrors.RouteNotFound);
            }
        }

        var targetCategory = command.VehicleCategory
            ?? (route is not null ? MapRouteCategoryToVehicle(route.Category) : (VehicleCategory?)null);

        if (targetCategory is null)
        {
            return Result.Failure<AutoAssignBookingResult>(BookingErrors.ScopeInvalid);
        }

        var targetRouteCategory = MapVehicleToRouteCategory(targetCategory.Value);
        var locationFare = !string.IsNullOrWhiteSpace(command.DestinationLocation)
            ? await fareRepository.FindPublishedForCategoryAsync(targetRouteCategory, command.DestinationLocation, cancellationToken)
            : null;
        var categoryFare = await fareRepository.FindPublishedForCategoryAsync(targetRouteCategory, null, cancellationToken);
        var routeFare = route is not null
            ? await fareRepository.FindPublishedForScopeAsync(route.Id, null, null, cancellationToken)
            : null;
        var defaultFareKobo = locationFare?.Amount.AmountInKobo ?? categoryFare?.Amount.AmountInKobo ?? routeFare?.Amount.AmountInKobo;

        await unitOfWork.BeginTransactionAsync(cancellationToken);
        try
        {
            await scheduledRides.LockDispatchAsync(cancellationToken);
            nowUtc = dateTimeProvider.UtcNow;
            if (command.ScheduledForUtc is { } pickupAt)
            {
                var scheduledRide = new ScheduledRide(command, targetCategory.Value, pickupAt.ToUniversalTime(), nowUtc);
                scheduledRides.Add(scheduledRide);
                await unitOfWork.SaveChangesAsync(cancellationToken);
                await unitOfWork.CommitTransactionAsync(cancellationToken);
                return Result.Success(AutoAssignBookingResult.Pending(scheduledRide.ToItem()));
            }

            ScheduledRide? pending = null;
            if (command.DispatchRequestId is { } requestId)
            {
                pending = await scheduledRides.GetAsync(requestId, cancellationToken);
                if (pending is null || pending.BookingId.HasValue || pending.Expired ||
                    pending.PickupUtc > nowUtc || pending.ExpiresAtUtc <= nowUtc)
                {
                    await unitOfWork.RollbackTransactionAsync(cancellationToken);
                    return Result.Failure<AutoAssignBookingResult>(BookingErrors.NoAvailableRide);
                }
            }

            var activeTrips = await tripRepository.ListActiveTripsAsync(nowUtc, cancellationToken);
            var openShifts = await shiftRepository.ListOpenAsync(cancellationToken);
            var dispatchKey = JsonSerializer.Serialize(new
            {
                routeId = route?.Id,
                command.PickupStopId,
                command.DropoffStopId,
                destination = command.DestinationLocation?.Trim().ToUpperInvariant(),
                fare = defaultFareKobo,
            });
            var onShiftDrivers = await driverRepository.ListByIdsAsync(
                openShifts.Select(s => s.DriverId).Distinct().ToList(), cancellationToken);
            var eligibleDriverIds = onShiftDrivers.Where(d => d.CanCheckIn(DateOnly.FromDateTime(nowUtc)))
                .Select(d => d.Id).ToHashSet();
            var eligiblePairs = openShifts.Where(s => eligibleDriverIds.Contains(s.DriverId))
                .Select(s => (s.VehicleId, s.DriverId)).ToHashSet();
            bool CanJoin(Trip trip) =>
                (trip.BookingDispatchKey is null
                    ? trip.RouteId == route?.Id && command.PickupStopId is null && command.DropoffStopId is null &&
                        string.IsNullOrWhiteSpace(command.DestinationLocation)
                    : trip.BookingDispatchKey == dispatchKey)
                && (trip.BookingDispatchKey is null && pending is null ||
                    trip.VehicleId is { } v && trip.DriverId is { } d && eligiblePairs.Contains((v, d)));
            var minDeparture = nowUtc.Add(Trip.BookingPaymentHold);

            // Tier 0: Passenger explicitly picked a live loading vehicle.
            if (command.PreferredTripId is { } preferredTripId && preferredTripId != Guid.Empty)
            {
                var preferredTrip = await tripRepository.GetByIdAsync(preferredTripId, cancellationToken);
                if (preferredTrip is null
                    || preferredTrip.Status != TripStatus.Scheduled
                    || preferredTrip.StartsAt < minDeparture
                    || !CanJoin(preferredTrip)
                    || preferredTrip.VehicleId is not { } prefVehicleId)
                {
                    await unitOfWork.RollbackTransactionAsync(cancellationToken);
                    return Result.Failure<AutoAssignBookingResult>(BookingErrors.VehicleFull);
                }

                var prefVehicle = await vehicleRepository.GetByIdAsync(prefVehicleId, cancellationToken);
                if (prefVehicle is null
                    || prefVehicle.Status != VehicleStatus.Active
                    || prefVehicle.Category != targetCategory.Value)
                {
                    await unitOfWork.RollbackTransactionAsync(cancellationToken);
                    return Result.Failure<AutoAssignBookingResult>(BookingErrors.VehicleFull);
                }

                if (!await tripRepository.TryLockLoadingAsync(preferredTrip.Id,
                        dateTimeProvider.UtcNow.Add(Trip.BookingPaymentHold), cancellationToken))
                {
                    await unitOfWork.RollbackTransactionAsync(cancellationToken);
                    return Result.Failure<AutoAssignBookingResult>(BookingErrors.VehicleFull);
                }

                var prefConfirmed = await bookingRepository.SumConfirmedPartySizeAsync(preferredTrip.Id, cancellationToken);
                if (prefConfirmed + command.PartySize > prefVehicle.Capacity)
                {
                    await unitOfWork.RollbackTransactionAsync(cancellationToken);
                    return Result.Failure<AutoAssignBookingResult>(BookingErrors.VehicleFull);
                }

                return await ConfirmExistingTripAsync(
                    preferredTrip,
                    prefVehicle,
                    route,
                    prefConfirmed,
                    defaultFareKobo,
                    ModeSelectedLoading,
                    command,
                    pending,
                    nowUtc,
                    cancellationToken);
            }

            // Tier 1: Board-now request (no future schedule) pools into the most-filled
            // loading vehicle of the same vehicle category so rides fill and depart first.
            {
                var scheduledTrips = activeTrips
                    .Where(t => t.Status == TripStatus.Scheduled && t.VehicleId.HasValue
                        && t.StartsAt >= minDeparture && t.StartsAt <= nowUtc.Add(Trip.BookingLoadingWindow))
                    .ToList();

                var confirmedByTripId = await bookingRepository.SumConfirmedByTripIdsAsync(
                    scheduledTrips.Select(t => t.Id).ToList(), cancellationToken);

                var candidateVehicleIds = scheduledTrips
                    .Select(t => t.VehicleId!.Value)
                    .Distinct()
                    .ToList();
                var candidateVehicleById = (await vehicleRepository.ListByIdsAsync(candidateVehicleIds, cancellationToken))
                    .ToDictionary(v => v.Id);

                var orderedCandidates = scheduledTrips
                    .Where(CanJoin)
                    .OrderByDescending(t => confirmedByTripId.GetValueOrDefault(t.Id, 0))
                    .ThenBy(t => t.StartsAt)
                    .ToList();

                foreach (var candidate in orderedCandidates)
                {
                    if (!candidateVehicleById.TryGetValue(candidate.VehicleId!.Value, out var vehicle)
                        || vehicle.Status != VehicleStatus.Active
                        || vehicle.Category != targetCategory.Value)
                    {
                        continue;
                    }

                    if (!await tripRepository.TryLockLoadingAsync(candidate.Id,
                            dateTimeProvider.UtcNow.Add(Trip.BookingPaymentHold), cancellationToken))
                    {
                        continue;
                    }

                    var confirmedSeats = await bookingRepository.SumConfirmedPartySizeAsync(
                        candidate.Id, cancellationToken);
                    if (confirmedSeats + command.PartySize > vehicle.Capacity)
                    {
                        continue;
                    }

                    return await ConfirmExistingTripAsync(
                        candidate,
                        vehicle,
                        route,
                        confirmedSeats,
                        defaultFareKobo,
                        ModeFillingLoading,
                        command,
                        pending,
                        nowUtc,
                        cancellationToken);
                }
            }

            // Tier 2: Dispatch the next free vehicle + driver in FIFO order.
            var startsAtUtc = nowUtc.Add(Trip.BookingLoadingWindow);
            var endsAtUtc = nowUtc.AddMinutes(Trip.BookingRoundTripMinutes);

            var busyVehicleIds = activeTrips
                .Where(t => t.VehicleId.HasValue && t.EndsAt > nowUtc &&
                    (t.StartsAt < endsAtUtc || t.Source == TripSource.Booking && t.StartsAt.Add(-Trip.BookingLoadingWindow) < endsAtUtc))
                .Select(t => t.VehicleId!.Value)
                .ToHashSet();
            var busyDriverIds = activeTrips
                .Where(t => t.DriverId.HasValue && t.EndsAt > nowUtc &&
                    (t.StartsAt < endsAtUtc || t.Source == TripSource.Booking && t.StartsAt.Add(-Trip.BookingLoadingWindow) < endsAtUtc))
                .Select(t => t.DriverId!.Value)
                .ToHashSet();

            var allVehicles = await vehicleRepository.ListAllAsync(cancellationToken);
            var freeVehicles = allVehicles
                .Where(v =>
                    v.Status == VehicleStatus.Active
                    && v.Category == targetCategory.Value
                    && v.Capacity >= command.PartySize
                    && !busyVehicleIds.Contains(v.Id))
                .OrderBy(v => v.Code.Value, StringComparer.Ordinal)
                .ToList();

            var freeDrivers = onShiftDrivers
                .Where(d => eligibleDriverIds.Contains(d.Id) && !busyDriverIds.Contains(d.Id))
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

            var originStopId = command.PickupStopId ?? route?.Stops.OrderBy(s => s.Seq).FirstOrDefault()?.StopId;
            var rankedShift = openShifts
                .Where(s => freeVehicleById.ContainsKey(s.VehicleId) && freeDriverById.ContainsKey(s.DriverId))
                .OrderBy(s => originStopId.HasValue && s.RankStopId == originStopId.Value ? 0 : 1)
                .ThenBy(s =>
                {
                    var lastEnd = lastTripEndByDriver.GetValueOrDefault(s.DriverId, DateTime.MinValue);
                    return s.StartedAt > lastEnd ? s.StartedAt : lastEnd;
                })
                .ThenBy(s => s.Id)
                .FirstOrDefault();
            if (rankedShift is null)
            {
                await unitOfWork.RollbackTransactionAsync(cancellationToken);
                return Result.Failure<AutoAssignBookingResult>(BookingErrors.NoAvailableRide);
            }
            var selectedVehicle = freeVehicleById[rankedShift.VehicleId];
            var selectedDriver = freeDriverById[rankedShift.DriverId];

            var tripCode = $"TRP-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";

            var tripResult = Trip.OpenFromBooking(
                route?.Id,
                selectedVehicle.Id,
                selectedDriver.Id,
                startsAtUtc,
                endsAtUtc,
                () => tripCode,
                defaultFareKobo, dispatchKey);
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
                newBookingCode,
                newTrip.StartsAt);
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
            pending?.Assign(newBooking.Id);

            int? unitFareKobo = newTrip.FareKobo ?? defaultFareKobo;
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
                    boardingDeadlineUtc = newBooking.BoardingDeadlineUtc,
                    status = newBooking.Status.ToStorageValue(),
                }));

            var driverName = await GetDriverNameAsync(selectedDriver, cancellationToken);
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
                route?.Code ?? $"{selectedVehicle.Category.ToStorageValue()} PARK",
                route?.Name ?? (!string.IsNullOrWhiteSpace(command.DestinationLocation)
                    ? $"{selectedVehicle.Category.ToStorageValue()} → {command.DestinationLocation.Trim()}"
                    : $"Park Dispatch ({selectedVehicle.Category.ToStorageValue()})"),
                selectedVehicle.Code.Value,
                selectedVehicle.PlateNumber.Value,
                selectedVehicle.Category.ToStorageValue(),
                selectedVehicle.Capacity,
                remaining,
                newTrip.StartsAt,
                newTrip.EndsAt,
                unitFareKobo,
                totalNewFareKobo,
                ModeFifoNextDriver,
                newBooking.BoardingDeadlineUtc,
                driverName?.Split(' ', 2)[0],
                driverName));
        }
        catch
        {
            await unitOfWork.RollbackTransactionAsync(cancellationToken);
            throw;
        }
    }

    private async Task<Result<AutoAssignBookingResult>> ConfirmExistingTripAsync(
        Trip candidate,
        Vehicle vehicle,
        Route? route,
        int confirmedSeats,
        int? defaultFareKobo,
        string mode,
        AutoAssignBookingCommand command,
        ScheduledRide? pending,
        DateTime nowUtc,
        CancellationToken cancellationToken)
    {
        var bookingCode = $"BKG-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";
        var rideCode = $"RIDE-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";

        var created = Booking.Request(
            candidate.Id,
            command.ActorId,
            command.PickupStopId,
            command.DropoffStopId,
            command.PartySize,
            nowUtc,
            bookingCode,
            candidate.StartsAt);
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
        pending?.Assign(booking.Id);

        int? farePerSeatKobo = candidate.FareKobo ?? defaultFareKobo;
        int? totalFareKobo = farePerSeatKobo.HasValue ? farePerSeatKobo.Value * command.PartySize : null;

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
                assignmentMode = mode,
                boardingDeadlineUtc = booking.BoardingDeadlineUtc,
                status = booking.Status.ToStorageValue(),
            }));

        var driver = candidate.DriverId is { } driverId
            ? await driverRepository.GetByIdAsync(driverId, cancellationToken)
            : null;
        var driverName = await GetDriverNameAsync(driver, cancellationToken);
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
            route?.Code ?? $"{vehicle.Category.ToStorageValue()} PARK",
            route?.Name ?? (!string.IsNullOrWhiteSpace(command.DestinationLocation)
                ? $"{vehicle.Category.ToStorageValue()} → {command.DestinationLocation.Trim()}"
                : $"Park Dispatch ({vehicle.Category.ToStorageValue()})"),
            vehicle.Code.Value,
            vehicle.PlateNumber.Value,
            vehicle.Category.ToStorageValue(),
            vehicle.Capacity,
            seatsRemaining,
            candidate.StartsAt,
            candidate.EndsAt,
            farePerSeatKobo,
            totalFareKobo,
            mode,
            booking.BoardingDeadlineUtc,
            driverName?.Split(' ', 2)[0],
            driverName));
    }

    private async Task<string?> GetDriverNameAsync(Driver? driver, CancellationToken cancellationToken)
    {
        if (driver?.Name is { } name)
        {
            return name;
        }

        if (driver?.UserId is not { } userId)
        {
            return null;
        }

        var user = await userRepository.GetByIdAsync(userId, cancellationToken);
        return user?.FullName;
    }

    private static VehicleCategory MapRouteCategoryToVehicle(RouteCategory category) => category switch
    {
        RouteCategory.Keke => VehicleCategory.Keke,
        RouteCategory.Cab => VehicleCategory.Cab,
        RouteCategory.Shuttle => VehicleCategory.Shuttle,
        _ => VehicleCategory.Keke,
    };

    private static RouteCategory MapVehicleToRouteCategory(VehicleCategory category) => category switch
    {
        VehicleCategory.Keke => RouteCategory.Keke,
        VehicleCategory.Cab => RouteCategory.Cab,
        VehicleCategory.Shuttle => RouteCategory.Shuttle,
        _ => RouteCategory.Keke,
    };
}
