namespace kecas.application.shifts.GetCheckInOptions;

public sealed record GetCheckInOptionsQuery(Guid ActorId) : IQuery<CheckInOptionsResponse>;

public sealed record CheckInOptionsResponse(
    bool DriverLinked,
    IReadOnlyList<CheckInVehicleOption> Vehicles,
    IReadOnlyList<CheckInStopOption> RankStops);

public sealed record CheckInVehicleOption(
    Guid Id,
    string Code,
    string PlateNumber,
    string Category,
    int Capacity);

public sealed record CheckInStopOption(
    Guid Id,
    string Code,
    string Name);
