namespace kecas.application.bookings.ListBookableTrips;

using kecas.application.abstractions.clock;

public sealed record ListBookableTripsQuery(string RouteCode) : IQuery<IReadOnlyList<BookableTripItem>>;

public sealed record BookableTripItem(Guid Id, string TripCode, DateTime StartsAt);

internal sealed class ListBookableTripsQueryHandler(
    ITripRepository tripRepository,
    IDateTimeProvider dateTimeProvider)
    : IQueryHandler<ListBookableTripsQuery, IReadOnlyList<BookableTripItem>>
{
    public async Task<Result<IReadOnlyList<BookableTripItem>>> Handle(
        ListBookableTripsQuery query,
        CancellationToken cancellationToken)
    {
        var trips = await tripRepository.ListUpcomingForRouteAsync(
            query.RouteCode, dateTimeProvider.UtcNow, cancellationToken);

        return Result.Success<IReadOnlyList<BookableTripItem>>(
            trips.Select(trip => new BookableTripItem(trip.Id, trip.TripCode, trip.StartsAt)).ToList());
    }
}
