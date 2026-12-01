namespace kecas.application.bookings.ListBookableTrips;

using kecas.application.abstractions.clock;
using kecas.domain.bookings;
using kecas.domain.common;
using kecas.domain.fares;
using kecas.domain.fleet;

public sealed record ListBookableTripsQuery(string RouteCode) : IQuery<IReadOnlyList<BookableTripItem>>;

public sealed record BookableTripItem(
    Guid Id,
    string TripCode,
    DateTime StartsAt,
    DateTime EndsAt,
    string? VehicleCode,
    string? VehiclePlate,
    string? VehicleCategory,
    int Capacity,
    int ConfirmedSeats,
    int AvailableSeats,
    int? FareKobo);

internal sealed class ListBookableTripsQueryHandler(
    ITripRepository tripRepository,
    IVehicleRepository vehicleRepository,
    IBookingRepository bookingRepository,
    IFareRepository fareRepository,
    IDateTimeProvider dateTimeProvider)
    : IQueryHandler<ListBookableTripsQuery, IReadOnlyList<BookableTripItem>>
{
    public async Task<Result<IReadOnlyList<BookableTripItem>>> Handle(
        ListBookableTripsQuery query,
        CancellationToken cancellationToken)
    {
        var trips = await tripRepository.ListUpcomingForRouteAsync(
            query.RouteCode, dateTimeProvider.UtcNow, cancellationToken);

        if (trips.Count == 0)
        {
            return Result.Success<IReadOnlyList<BookableTripItem>>([]);
        }

        var vehicleIds = trips
            .Where(t => t.VehicleId.HasValue)
            .Select(t => t.VehicleId!.Value)
            .Distinct()
            .ToList();
        var vehicleById = (await vehicleRepository.ListByIdsAsync(vehicleIds, cancellationToken))
            .ToDictionary(v => v.Id);

        var confirmedByTripId = await bookingRepository.SumConfirmedByTripIdsAsync(
            trips.Select(t => t.Id).ToList(), cancellationToken);

        var routeId = trips[0].RouteId;
        var publishedFare = routeId is { } rid
            ? await fareRepository.FindPublishedForScopeAsync(rid, null, null, cancellationToken)
            : null;

        var items = trips
            .Select(trip =>
            {
                var vehicle = trip.VehicleId is { } vid ? vehicleById.GetValueOrDefault(vid) : null;
                var capacity = vehicle?.Capacity ?? 0;
                var confirmed = confirmedByTripId.GetValueOrDefault(trip.Id, 0);
                var available = Math.Max(0, capacity - confirmed);
                return new BookableTripItem(
                    trip.Id,
                    trip.TripCode,
                    trip.StartsAt,
                    trip.EndsAt,
                    vehicle?.Code.Value,
                    vehicle?.PlateNumber.Value,
                    vehicle?.Category.ToStorageValue(),
                    capacity,
                    confirmed,
                    available,
                    trip.FareKobo ?? publishedFare?.Amount.AmountInKobo);
            })
            .Where(item => item.AvailableSeats > 0)
            .ToList();

        return Result.Success<IReadOnlyList<BookableTripItem>>(items);
    }
}
