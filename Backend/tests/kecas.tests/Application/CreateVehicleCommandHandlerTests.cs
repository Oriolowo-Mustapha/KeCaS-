using kecas.application.abstractions.data;
using kecas.application.fleet.CreateVehicle;
using kecas.domain.abstractions;
using kecas.domain.common;
using kecas.domain.fleet;
using NSubstitute;

namespace kecas.tests.Application;

public sealed class CreateVehicleCommandHandlerTests
{
    private readonly IVehicleRepository _vehicleRepository = Substitute.For<IVehicleRepository>();
    private readonly IOperatorRepository _operatorRepository = Substitute.For<IOperatorRepository>();
    private readonly IExistenceChecker _existenceChecker = Substitute.For<IExistenceChecker>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();

    private CreateVehicleCommandHandler CreateHandler() => new(
        _vehicleRepository,
        _operatorRepository,
        _existenceChecker,
        _unitOfWork);

    [Fact]
    public async Task Handle_OmittedCode_AutoGeneratesSequentialCodePerCategory()
    {
        var opId = Guid.NewGuid();
        var existing1 = Vehicle.Create("KK-001", "OGN101AA", VehicleCategory.Keke, 4, opId).Value;
        var existing2 = Vehicle.Create("KK-002", "OGN102AA", VehicleCategory.Keke, 4, opId).Value;

        _vehicleRepository.ListAllAsync(Arg.Any<CancellationToken>()).Returns([existing1, existing2]);
        _operatorRepository.ExistsAsync(opId, Arg.Any<CancellationToken>()).Returns(true);

        var result = await CreateHandler().Handle(
            new CreateVehicleCommand(null, "OGN-421-KA", VehicleCategory.Keke, 4, opId),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal("KK-003", result.Value.Code);
        _vehicleRepository.Received(1).Add(Arg.Is<Vehicle>(v =>
            v.Code.Value == "KK-003" && v.PlateNumber.Value == "OGN421KA"));
    }

    [Fact]
    public async Task Handle_FirstShuttle_AutoGeneratesSH001()
    {
        var opId = Guid.NewGuid();
        _vehicleRepository.ListAllAsync(Arg.Any<CancellationToken>()).Returns([]);
        _operatorRepository.ExistsAsync(opId, Arg.Any<CancellationToken>()).Returns(true);

        var result = await CreateHandler().Handle(
            new CreateVehicleCommand(null, "FNA 100 SH", VehicleCategory.Shuttle, 8, opId),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal("SH-001", result.Value.Code);
    }

    [Fact]
    public async Task Handle_DigitsOnlyPlate_ReturnsFailure()
    {
        var opId = Guid.NewGuid();

        var result = await CreateHandler().Handle(
            new CreateVehicleCommand(null, "1234567", VehicleCategory.Cab, 4, opId),
            CancellationToken.None);

        Assert.True(result.IsFailure);
        Assert.Equal("PlateNumber.InvalidFormat", result.Error.Code);
    }
}
