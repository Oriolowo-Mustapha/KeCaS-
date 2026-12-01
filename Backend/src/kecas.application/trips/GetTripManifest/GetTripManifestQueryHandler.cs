namespace kecas.application.trips.GetTripManifest;

using kecas.domain.bookings;

internal sealed class GetTripManifestQueryHandler(
    ITripRepository tripRepository,
    IRouteRepository routeRepository,
    IDriverRepository driverRepository,
    IBookingRepository bookingRepository,
    IUserRepository userRepository)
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

        var items = bookings
            .OrderBy(b => b.CreatedAtUtc)
            .Select(b => new TripManifestItem(
                b.Id,
                b.BookingCode,
                b.RideCode,
                passengerNames.TryGetValue(b.PassengerId, out var name) ? name : "Passenger",
                b.PartySize,
                b.Status.ToStorageValue(),
                b.CreatedAtUtc))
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
