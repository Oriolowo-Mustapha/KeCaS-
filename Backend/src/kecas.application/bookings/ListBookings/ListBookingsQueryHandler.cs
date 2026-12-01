namespace kecas.application.bookings.ListBookings;

using kecas.domain.bookings;
using kecas.domain.fares;

internal sealed class ListBookingsQueryHandler(
    IBookingRepository bookingRepository,
    ITripRepository tripRepository,
    IRouteRepository routeRepository,
    IVehicleRepository vehicleRepository,
    IFareRepository fareRepository)
    : IQueryHandler<ListBookingsQuery, ListBookingsResponse>
{
    private const int MaxPageSize = 50;

    public async Task<Result<ListBookingsResponse>> Handle(
        ListBookingsQuery query,
        CancellationToken cancellationToken)
    {
        var page = Math.Max(1, query.Page);
        var pageSize = Math.Clamp(query.PageSize, 1, MaxPageSize);

        var bookings = await bookingRepository.ListAsync(
            page, pageSize, query.Status, query.PassengerId, query.TripId, cancellationToken);
        var total = await bookingRepository.CountAsync(
            query.Status, query.PassengerId, query.TripId, cancellationToken);

        var tripIds = bookings.Select(b => b.TripId).Distinct().ToList();
        var tripById = (await tripRepository.ListByIdsAsync(tripIds, cancellationToken))
            .ToDictionary(t => t.Id);

        var routeIds = tripById.Values.Where(t => t.RouteId.HasValue).Select(t => t.RouteId!.Value).Distinct().ToList();
        var routeById = routeIds.Count == 0
            ? new Dictionary<Guid, kecas.domain.network.Route>()
            : (await routeRepository.ListAsync(cancellationToken: cancellationToken))
                .Where(r => routeIds.Contains(r.Id))
                .ToDictionary(r => r.Id);

        var vehicleIds = tripById.Values
            .Where(t => t.VehicleId.HasValue)
            .Select(t => t.VehicleId!.Value)
            .Distinct()
            .ToList();
        var vehicleById = (await vehicleRepository.ListByIdsAsync(vehicleIds, cancellationToken))
            .ToDictionary(v => v.Id);

        var publishedFareByRouteId = new Dictionary<Guid, int>();
        foreach (var routeId in routeIds)
        {
            var fare = await fareRepository.FindPublishedForScopeAsync(routeId, null, null, cancellationToken);
            if (fare is not null)
            {
                publishedFareByRouteId[routeId] = fare.Amount.AmountInKobo;
            }
        }

        var publishedCategoryFares = (await fareRepository.ListPublishedAsync(cancellationToken))
            .Where(f => f.RouteId is null && f.FromZoneId is null && f.ToZoneId is null && f.LocationLabel is null && f.Category.HasValue)
            .ToDictionary(f => f.Category!.Value.ToString().ToUpperInvariant(), f => f.Amount.AmountInKobo);

        var items = bookings
            .Select(b =>
            {
                var trip = tripById.GetValueOrDefault(b.TripId);
                var route = trip?.RouteId is { } rid ? routeById.GetValueOrDefault(rid) : null;
                var vehicle = trip?.VehicleId is { } vid ? vehicleById.GetValueOrDefault(vid) : null;
                var catStorage = vehicle?.Category.ToStorageValue();
                int? farePerSeatKobo = trip is null
                    ? null
                    : trip.FareKobo
                        ?? (trip.RouteId is { } fareRid && publishedFareByRouteId.TryGetValue(fareRid, out var rf) ? (int?)rf : null)
                        ?? (catStorage is not null && publishedCategoryFares.TryGetValue(catStorage, out var cf) ? (int?)cf : null);

                return new BookingListItem(
                    b.Id,
                    b.BookingCode,
                    b.PassengerId,
                    b.TripId,
                    trip?.TripCode,
                    route?.Code ?? (catStorage is not null ? $"{catStorage} PARK" : null),
                    vehicle?.Code.Value,
                    vehicle?.PlateNumber.Value,
                    catStorage,
                    farePerSeatKobo,
                    b.PickupStopId,
                    b.DropoffStopId,
                    b.PartySize,
                    b.Status.ToStorageValue(),
                    b.RideCode,
                    b.DecisionReason,
                    b.CreatedAtUtc,
                    trip?.StartsAt,
                    b.BoardingDeadlineUtc ?? trip?.StartsAt);
            })
            .ToList();

        return Result.Success(new ListBookingsResponse(items, page, pageSize, total));
    }
}
