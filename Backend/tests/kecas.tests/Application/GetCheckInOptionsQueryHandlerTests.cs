using kecas.application.shifts.GetCheckInOptions;
using kecas.domain.common;
using kecas.domain.fleet;
using kecas.domain.network;
using NSubstitute;

namespace kecas.tests.Application;

public sealed class GetCheckInOptionsQueryHandlerTests
{
    private readonly IDriverRepository _driverRepository = Substitute.For<IDriverRepository>();
    private readonly IVehicleRepository _vehicleRepository = Substitute.For<IVehicleRepository>();
    private readonly IShiftRepository _shiftRepository = Substitute.For<IShiftRepository>();
    private readonly IStopRepository _stopRepository = Substitute.For<IStopRepository>();

    private GetCheckInOptionsQueryHandler CreateHandler() => new(
        _driverRepository,
        _vehicleRepository,
        _shiftRepository,
        _stopRepository);

    [Fact]
    public async Task Handle_LinkedDriver_ReturnsOwnOperatorUnassignedActiveVehiclesAndRankStops()
    {
        var userId = Guid.NewGuid();
        var ownOperatorId = Guid.NewGuid();
        var otherOperatorId = Guid.NewGuid();
        var driver = Driver.Create(
            userId,
            ownOperatorId,
            "FUNAAB-DRV-001",
            DateOnly.FromDateTime(DateTime.UtcNow.AddYears(1))).Value;

        var freeOwnVehicle = Vehicle.Create("KK-010", "OGN110AA", VehicleCategory.Keke, 4, ownOperatorId).Value;
        var busyOwnVehicle = Vehicle.Create("KK-011", "OGN111AA", VehicleCategory.Keke, 4, ownOperatorId).Value;
        var inactiveOwnVehicle = Vehicle.Create("KK-012", "OGN112AA", VehicleCategory.Keke, 4, ownOperatorId).Value;
        inactiveOwnVehicle.ChangeStatus(VehicleStatus.Inactive, "Parked");
        var otherOperatorVehicle = Vehicle.Create("CB-020", "OGN220AA", VehicleCategory.Cab, 4, otherOperatorId).Value;

        var openShift = Shift.CheckIn(driver, busyOwnVehicle, DateTime.UtcNow).Value;
        var rankStop = Stop.Create("GATE", "Main Gate Rank", Guid.NewGuid(), isRank: true).Value;
        var nonRankStop = Stop.Create("LIB", "University Library", Guid.NewGuid(), isRank: false).Value;

        _driverRepository.GetByUserIdAsync(userId, Arg.Any<CancellationToken>()).Returns(driver);
        _vehicleRepository.ListAllAsync(Arg.Any<CancellationToken>())
            .Returns([freeOwnVehicle, busyOwnVehicle, inactiveOwnVehicle, otherOperatorVehicle]);
        _shiftRepository.ListOpenAsync(Arg.Any<CancellationToken>()).Returns([openShift]);
        _stopRepository.ListAsync(null, Arg.Any<CancellationToken>()).Returns([rankStop, nonRankStop]);

        var result = await CreateHandler().Handle(new GetCheckInOptionsQuery(userId), CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.True(result.Value.DriverLinked);
        var vehicle = Assert.Single(result.Value.Vehicles);
        Assert.Equal(freeOwnVehicle.Id, vehicle.Id);
        Assert.Equal("KK-010", vehicle.Code);
        var stop = Assert.Single(result.Value.RankStops);
        Assert.Equal(rankStop.Id, stop.Id);
        Assert.Equal("GATE", stop.Code);
    }

    [Fact]
    public async Task Handle_UnlinkedUser_ReturnsDriverLinkedFalseWithAvailableVehiclesAndRankStops()
    {
        var userId = Guid.NewGuid();
        var availableVehicle = Vehicle.Create("KK-030", "OGN330AA", VehicleCategory.Keke, 4, Guid.NewGuid()).Value;
        var rankStop = Stop.Create("PARK", "Motion Ground Park", Guid.NewGuid(), isRank: true).Value;

        _driverRepository.GetByUserIdAsync(userId, Arg.Any<CancellationToken>()).Returns((Driver?)null);
        _vehicleRepository.ListAllAsync(Arg.Any<CancellationToken>()).Returns([availableVehicle]);
        _shiftRepository.ListOpenAsync(Arg.Any<CancellationToken>()).Returns([]);
        _stopRepository.ListAsync(null, Arg.Any<CancellationToken>()).Returns([rankStop]);

        var result = await CreateHandler().Handle(new GetCheckInOptionsQuery(userId), CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.False(result.Value.DriverLinked);
        Assert.Single(result.Value.Vehicles);
        Assert.Single(result.Value.RankStops);
    }
}
