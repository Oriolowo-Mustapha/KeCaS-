namespace kecas.application.public_.GetVehicleBoard;

using kecas.application.abstractions.clock;
using kecas.domain.bookings;
using kecas.domain.common;
using kecas.domain.fares;
using kecas.domain.fleet;
using kecas.domain.network;
using kecas.domain.trips;

public sealed record GetVehicleBoardQuery : IQuery<IReadOnlyList<VehicleBoardClassItem>>;

public sealed record LoadingVehicleItem(
    Guid TripId,
    string TripCode,
    string VehicleCode,
    string VehiclePlate,
    int SeatsTaken,
    int Capacity,
    int SeatsRemaining,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc,
    int? FareKobo);

public sealed record LocationFareItem(string Location, int FareKobo);

public sealed record VehicleBoardClassItem(
    string Category,
    string Label,
    int Capacity,
    int? FareKobo,
    int FreeVehiclesInQueue,
    IReadOnlyList<LoadingVehicleItem> LoadingVehicles,
    IReadOnlyList<LocationFareItem> LocationFares,
    int FullVehicles,
    int EnRouteVehicles);

internal sealed class GetVehicleBoardQueryHandler(
    IFareRepository fareRepository,
    ITripRepository tripRepository,
    IVehicleRepository vehicleRepository,
    IDriverRepository driverRepository,
    IBookingRepository bookingRepository,
    IDateTimeProvider dateTimeProvider)
    : IQueryHandler<GetVehicleBoardQuery, IReadOnlyList<VehicleBoardClassItem>>
{
    private static readonly (VehicleCategory Category, RouteCategory RouteCategory, string Label, int StandardCapacity)[] Classes =
    [
        (VehicleCategory.Keke, RouteCategory.Keke, "Keke", 4),
        (VehicleCategory.Cab, RouteCategory.Cab, "Cab", 4),
        (VehicleCategory.Shuttle, RouteCategory.Shuttle, "Shuttle", 8),
    ];

    public async Task<Result<IReadOnlyList<VehicleBoardClassItem>>> Handle(
        GetVehicleBoardQuery query,
        CancellationToken cancellationToken)
    {
        var nowUtc = dateTimeProvider.UtcNow;
        var today = DateOnly.FromDateTime(nowUtc);

        var publishedFares = await fareRepository.ListPublishedAsync(cancellationToken);
        var flatFareByCategory = publishedFares
            .Where(f => f.RouteId is null && f.FromZoneId is null && f.ToZoneId is null && f.LocationLabel is null && f.Category.HasValue)
            .ToDictionary(f => f.Category!.Value, f => f.Amount.AmountInKobo);
        var locationFaresByCategory = publishedFares
            .Where(f => f.RouteId is null && f.FromZoneId is null && f.ToZoneId is null && f.LocationLabel is not null && f.Category.HasValue)
            .GroupBy(f => f.Category!.Value)
            .ToDictionary(
                g => g.Key,
                g => (IReadOnlyList<LocationFareItem>)g
                    .Select(f => new LocationFareItem(f.LocationLabel!, f.Amount.AmountInKobo))
                    .OrderBy(x => x.Location, StringComparer.OrdinalIgnoreCase)
                    .ToList());

        var activeTrips = await tripRepository.ListActiveTripsAsync(nowUtc, cancellationToken);
        var allVehicles = await vehicleRepository.ListAllAsync(cancellationToken);
        var allDrivers = await driverRepository.ListAsync(1, 200, cancellationToken: cancellationToken);

        var loadingTrips = activeTrips
            .Where(t => t.Status == TripStatus.Scheduled && t.StartsAt > nowUtc && t.StartsAt <= nowUtc.AddMinutes(10))
            .ToList();
        var confirmedByTripId = await bookingRepository.SumConfirmedByTripIdsAsync(
            loadingTrips.Select(t => t.Id).ToList(), cancellationToken);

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

        var result = new List<VehicleBoardClassItem>(Classes.Length);
        foreach (var (category, routeCategory, label, standardCapacity) in Classes)
        {
            int? flatFareKobo = flatFareByCategory.TryGetValue(routeCategory, out var amt) ? amt : null;

            var loadingVehicles = new List<LoadingVehicleItem>();
            var fullVehicles = 0;
            foreach (var trip in loadingTrips.Where(t => t.VehicleId.HasValue))
            {
                if (!vehicleById.TryGetValue(trip.VehicleId!.Value, out var vehicle)
                    || vehicle.Status != VehicleStatus.Active
                    || vehicle.Category != category)
                {
                    continue;
                }

                var taken = confirmedByTripId.GetValueOrDefault(trip.Id, 0);
                var remaining = Math.Max(0, vehicle.Capacity - taken);
                if (remaining <= 0)
                {
                    fullVehicles++;
                    continue;
                }

                loadingVehicles.Add(new LoadingVehicleItem(
                    trip.Id,
                    trip.TripCode,
                    vehicle.Code.Value,
                    vehicle.PlateNumber.Value,
                    taken,
                    vehicle.Capacity,
                    remaining,
                    trip.StartsAt,
                    trip.EndsAt,
                    trip.FareKobo ?? flatFareKobo));
            }

            loadingVehicles = loadingVehicles
                .OrderBy(v => v.StartsAtUtc)
                .ThenByDescending(v => v.SeatsTaken)
                .ToList();

            var freeVehiclesForCategory = allVehicles.Count(v =>
                v.Status == VehicleStatus.Active
                && v.Category == category
                && !busyVehicleIds.Contains(v.Id));

            var enRouteVehicles = activeTrips
                .Where(t => (t.Status == TripStatus.InProgress ||
                    (t.Source == TripSource.Booking && t.Status == TripStatus.Scheduled && t.StartsAt <= nowUtc))
                    && t.VehicleId is { } id
                    && vehicleById.TryGetValue(id, out var vehicle) && vehicle.Category == category)
                .Select(t => t.VehicleId)
                .Distinct()
                .Count();

            result.Add(new VehicleBoardClassItem(
                category.ToStorageValue(),
                label,
                standardCapacity,
                flatFareKobo,
                Math.Min(freeVehiclesForCategory, freeDriversCount),
                loadingVehicles,
                locationFaresByCategory.GetValueOrDefault(routeCategory, []),
                fullVehicles,
                enRouteVehicles));
        }

        return Result.Success<IReadOnlyList<VehicleBoardClassItem>>(result);
    }
}
