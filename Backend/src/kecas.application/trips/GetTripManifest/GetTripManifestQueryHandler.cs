namespace kecas.application.trips.GetTripManifest;

using kecas.domain.bookings;

internal sealed class GetTripManifestQueryHandler(
    ITripRepository tripRepository,
    IRouteRepository routeRepository,
    IDriverRepository driverRepository,
    IBookingRepository bookingRepository,
    IUserRepository userRepository,
    IStopRepository stopRepository)
    : IQueryHandler<GetTripManifestQuery, TripManifestResponse>
{
    public async Task<Result<TripManifestResponse>> Handle(
        GetTripManifestQuery query,
        CancellationToken cancellationToken)
    {
        var trip = await tripRepository.GetByIdAsync(query.TripId, cancellationToken);
        if (trip is null)
        {
            return Result.Failure<TripManifestResponse>(TripErrors.NotFound);
        }

        var canManage = query.ActorPermissions.Contains("trips:manage")
            || query.ActorPermissions.Contains("bookings:manage");

        if (!canManage)
        {
            var driver = await driverRepository.GetByUserIdAsync(query.ActorId, cancellationToken);
            if (driver is null || trip.DriverId != driver.Id)
            {
                return Result.Failure<TripManifestResponse>(AuthErrors.PermissionDenied);
            }
        }

        var route = trip.RouteId is { } rid ? await routeRepository.GetByIdAsync(rid, cancellationToken) : null;
        var bookings = await bookingRepository.ListAsync(
            page: 1,
            pageSize: 100,
            status: null,
            passengerId: null,
            tripId: trip.Id,
            cancellationToken: cancellationToken);

        var passengerIds = bookings.Select(b => b.PassengerId).Distinct().ToList();
        var passengers = await userRepository.ListByIdsAsync(passengerIds, cancellationToken);
        var passengerNames = passengers.ToDictionary(u => u.Id, u => u.FullName);

        var stopIds = bookings
            .SelectMany(b => new[] { b.PickupStopId, b.DropoffStopId })
            .Where(id => id.HasValue)
            .Select(id => id!.Value)
            .Distinct()
            .ToList();
        var stopNames = stopIds.Count == 0
            ? new Dictionary<Guid, string>()
            : (await stopRepository.ListByIdsAsync(stopIds, cancellationToken))
                .ToDictionary(s => s.Id, s => s.Name);

        var items = bookings
            .OrderBy(b => b.CreatedAtUtc)
            .Select(b => new TripManifestItem(
                b.Id,
                b.BookingCode,
                b.RideCode,
                passengerNames.TryGetValue(b.PassengerId, out var name) ? name : "Passenger",
                b.PartySize,
                b.Status.ToStorageValue(),
                b.CreatedAtUtc,
                b.PickupStopId is { } pid && stopNames.TryGetValue(pid, out var pName) ? pName : null,
                b.DropoffStopId is { } did && stopNames.TryGetValue(did, out var dName) ? dName : null))
            .ToList();

        var confirmedSeats = bookings
            .Where(b => b.Status is BookingStatus.Confirmed or BookingStatus.Completed)
            .Sum(b => b.PartySize);

        return Result.Success(new TripManifestResponse(
            trip.Id,
            trip.TripCode,
            route?.Code ?? "—",
            trip.Status.ToStorageValue(),
            trip.StartsAt,
            trip.EndsAt,
            confirmedSeats,
            items));
    }
}
