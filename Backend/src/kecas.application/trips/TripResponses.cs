namespace kecas.application.trips;

using kecas.domain.network;
using kecas.domain.trips;

/// <summary>Shared response shapes for the trips module (FR-10/14/15).</summary>
public sealed record TripListItem(
    Guid Id,
    string TripCode,
    Guid? RouteId,
    string RouteCode,
    Guid? VehicleId,
    string? VehicleCode,
    string? VehiclePlate,
    int? VehicleCapacity,
    int ConfirmedSeats,
    Guid? DriverId,
    string Source,
    string Status,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc,
    string? CancelReason,
    int? FareKobo);

public sealed record ListTripsResponse(IReadOnlyList<TripListItem> Items, int Page, int PageSize, int Total);

/// <summary>Maps a Trip aggregate to its API shape with route/vehicle codes resolved.</summary>
public static class TripMapper
{
    public static TripListItem ToListItem(
        Trip trip,
        IReadOnlyDictionary<Guid, Route> routeById,
        IReadOnlyDictionary<Guid, Vehicle> vehicleById,
        IReadOnlyDictionary<Guid, int>? confirmedSeatsByTripId = null)
    {
        var route = trip.RouteId is { } rid ? routeById.GetValueOrDefault(rid) : null;
        var vehicle = trip.VehicleId is { } vehicleId ? vehicleById.GetValueOrDefault(vehicleId) : null;
        var confirmedSeats = confirmedSeatsByTripId?.GetValueOrDefault(trip.Id, 0) ?? 0;

        return new TripListItem(
            trip.Id,
            trip.TripCode,
            trip.RouteId,
            route?.Code ?? (vehicle is not null ? $"{vehicle.Category.ToStorageValue()} PARK" : "PARK"),
            trip.VehicleId,
            vehicle?.Code.Value,
            vehicle?.PlateNumber.Value,
            vehicle?.Capacity,
            confirmedSeats,
            trip.DriverId,
            trip.Source.ToStorageValue(),
            trip.Status.ToStorageValue(),
            trip.StartsAt,
            trip.EndsAt,
            trip.CancelReason,
            trip.FareKobo);
    }
}
