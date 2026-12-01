namespace kecas.application.public_.GetRouteQueue;

using kecas.application.abstractions.clock;
using kecas.domain.bookings;
using kecas.domain.common;
using kecas.domain.fleet;
using kecas.domain.network;
using kecas.domain.trips;

public sealed record GetRouteQueueQuery : IQuery<IReadOnlyList<RouteQueueItem>>;

public sealed record RouteQueueItem(
    string RouteCode,
    int LoadingVehicles,
    int OpenLoadingSeats,
    int FreeVehiclesInQueue);

internal sealed class GetRouteQueueQueryHandler(
    IRouteRepository routeRepository,
    ITripRepository tripRepository,
    IVehicleRepository vehicleRepository,
    IDriverRepository driverRepository,
    IBookingRepository bookingRepository,
    IDateTimeProvider dateTimeProvider)
    : IQueryHandler<GetRouteQueueQuery, IReadOnlyList<RouteQueueItem>>
{
    public async Task<Result<IReadOnlyList<RouteQueueItem>>> Handle(
        GetRouteQueueQuery query,
        CancellationToken cancellationToken)
    {
        var nowUtc = dateTimeProvider.UtcNow;
        var today = DateOnly.FromDateTime(nowUtc);

        var activeRoutes = await routeRepository.ListAsync(isActive: true, cancellationToken: cancellationToken);
        var activeTrips = await tripRepository.ListActiveTripsAsync(nowUtc, cancellationToken);
        var allVehicles = await vehicleRepository.ListAllAsync(cancellationToken);
        var allDrivers = await driverRepository.ListAsync(1, 200, cancellationToken: cancellationToken);

        var scheduledTripIds = activeTrips
            .Where(t => t.Status == TripStatus.Scheduled)
            .Select(t => t.Id)
            .ToList();
        var confirmedByTripId = await bookingRepository.SumConfirmedByTripIdsAsync(
            scheduledTripIds, cancellationToken);

        var vehicleById = allVehicles.ToDictionary(v => v.Id);
        var busyVehicleIds = activeTrips
            .Where(t => t.VehicleId.HasValue)
            .Select(t => t.VehicleId!.Value)
            .ToHashSet();
        var busyDriverIds = activeTrips
            .Where(t => t.DriverId.HasValue)
            .Select(t => t.DriverId!.Value)
            .ToHashSet();

        var freeDriversCount = allDrivers.Count(d => d.CanCheckIn(today) && !busyDriverIds.Contains(d.Id));

        var items = new List<RouteQueueItem>(activeRoutes.Count);
        foreach (var route in activeRoutes)
        {
            var routeLoadingTrips = activeTrips
                .Where(t => t.RouteId == route.Id && t.Status == TripStatus.Scheduled && t.VehicleId.HasValue)
                .ToList();

            var loadingVehicles = 0;
            var openLoadingSeats = 0;
            foreach (var trip in routeLoadingTrips)
            {
                if (!vehicleById.TryGetValue(trip.VehicleId!.Value, out var v) || v.Status != VehicleStatus.Active)
                {
                    continue;
                }

                var open = Math.Max(0, v.Capacity - confirmedByTripId.GetValueOrDefault(trip.Id, 0));
                if (open > 0)
                {
                    loadingVehicles++;
                    openLoadingSeats += open;
                }
            }

            var catStorage = route.Category.ToString().ToUpperInvariant();
            var freeVehiclesForCategory = allVehicles.Count(v =>
                v.Status == VehicleStatus.Active
                && v.Category.ToStorageValue() == catStorage
                && !busyVehicleIds.Contains(v.Id));

            items.Add(new RouteQueueItem(
                route.Code,
                loadingVehicles,
                openLoadingSeats,
                Math.Min(freeVehiclesForCategory, freeDriversCount)));
        }

        return Result.Success<IReadOnlyList<RouteQueueItem>>(items);
    }
}
