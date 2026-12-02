namespace kecas.application.shifts.GetCheckInOptions;

using kecas.domain.fleet;
using kecas.domain.network;

internal sealed class GetCheckInOptionsQueryHandler(
    IDriverRepository driverRepository,
    IVehicleRepository vehicleRepository,
    IShiftRepository shiftRepository,
    IStopRepository stopRepository)
    : IQueryHandler<GetCheckInOptionsQuery, CheckInOptionsResponse>
{
    public async Task<Result<CheckInOptionsResponse>> Handle(
        GetCheckInOptionsQuery query,
        CancellationToken cancellationToken)
    {
        var driver = await driverRepository.GetByUserIdAsync(query.ActorId, cancellationToken);
        var allVehicles = await vehicleRepository.ListAllAsync(cancellationToken);
        var openShifts = await shiftRepository.ListOpenAsync(cancellationToken);
        var openVehicleIds = openShifts.Select(s => s.VehicleId).ToHashSet();

        var available = allVehicles
            .Where(v => v.CanBeAssigned && !openVehicleIds.Contains(v.Id))
            .ToList();

        if (driver is not null)
        {
            var ownOperatorVehicles = available
                .Where(v => v.OperatorId == driver.OperatorId)
                .ToList();
            if (ownOperatorVehicles.Count > 0)
            {
                available = ownOperatorVehicles;
            }
        }

        var vehicles = available
            .OrderBy(v => v.Code.Value, StringComparer.OrdinalIgnoreCase)
            .Select(v => new CheckInVehicleOption(
                v.Id,
                v.Code.Value,
                v.PlateNumber.Value,
                v.Category.ToString().ToUpperInvariant(),
                v.Capacity))
            .ToList();

        var stops = await stopRepository.ListAsync(cancellationToken: cancellationToken);
        var rankStops = stops
            .Where(s => s.IsRank)
            .OrderBy(s => s.Name, StringComparer.OrdinalIgnoreCase)
            .Select(s => new CheckInStopOption(s.Id, s.Code, s.Name))
            .ToList();

        return Result.Success(new CheckInOptionsResponse(driver is not null, vehicles, rankStops));
    }
}
