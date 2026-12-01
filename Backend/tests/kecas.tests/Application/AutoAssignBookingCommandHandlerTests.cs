using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;
using kecas.application.bookings.AutoAssignBooking;
using kecas.domain.abstractions;
using kecas.domain.bookings;
using kecas.domain.common;
using kecas.domain.fares;
using kecas.domain.fleet;
using kecas.domain.network;
using kecas.domain.trips;
using NSubstitute;

namespace kecas.tests.Application;

public sealed class AutoAssignBookingCommandHandlerTests
{
    private readonly ITripRepository _tripRepository = Substitute.For<ITripRepository>();
    private readonly IRouteRepository _routeRepository = Substitute.For<IRouteRepository>();
    private readonly IVehicleRepository _vehicleRepository = Substitute.For<IVehicleRepository>();
    private readonly IBookingRepository _bookingRepository = Substitute.For<IBookingRepository>();
    private readonly IFareRepository _fareRepository = Substitute.For<IFareRepository>();
    private readonly IStopRepository _stopRepository = Substitute.For<IStopRepository>();
    private readonly IDateTimeProvider _dateTimeProvider = Substitute.For<IDateTimeProvider>();
    private readonly IAuditWriter _auditWriter = Substitute.For<IAuditWriter>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();

    private AutoAssignBookingCommandHandler CreateHandler() => new(
        _tripRepository,
        _routeRepository,
        _vehicleRepository,
        _bookingRepository,
        _fareRepository,
        _stopRepository,
        _dateTimeProvider,
        _auditWriter,
        _unitOfWork);

    [Fact]
    public async Task Handle_AvailableScheduledTrip_AssignsRideConfirmsAndUsesTripFare()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var passengerId = Guid.NewGuid();
        var route = Route.Create("KK-GATE-SEN", "Main Gate to Senate", RouteCategory.Keke).Value;
        var vehicle = Vehicle.Create("KK-014", "OGN421KA", VehicleCategory.Keke, 3, Guid.NewGuid()).Value;
        var trip = Trip.Schedule(
            route.Id,
            vehicle.Id,
            Guid.NewGuid(),
            now.AddMinutes(5),
            now.AddMinutes(35),
            () => "TRP-1001",
            fareKobo: 20000).Value;

        _dateTimeProvider.UtcNow.Returns(now);
        _routeRepository.ListAsync(null, true, Arg.Any<CancellationToken>())
            .Returns([route]);
        _tripRepository.ListAssignableForRouteAsync(route.Code, now, Arg.Any<CancellationToken>())
            .Returns([trip]);
        _vehicleRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns([vehicle]);
        _tripRepository.TryLockAsync(trip.Id, Arg.Any<CancellationToken>()).Returns(true);
        _bookingRepository.SumConfirmedPartySizeAsync(trip.Id, Arg.Any<CancellationToken>()).Returns(1);

        var result = await CreateHandler().Handle(
            new AutoAssignBookingCommand(passengerId, "kk-gate-sen", 2),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal("CONFIRMED", result.Value.Status);
        Assert.StartsWith("RIDE-", result.Value.RideCode);
        Assert.Equal("KK-014", result.Value.VehicleCode);
        Assert.Equal("OGN421KA", result.Value.VehiclePlate);
        Assert.Equal(20000, result.Value.FarePerSeatKobo);
        Assert.Equal(40000, result.Value.TotalFareKobo);
        Assert.Equal(0, result.Value.SeatsRemaining);

        _bookingRepository.Received(1).Add(Arg.Is<Booking>(b =>
            b.TripId == trip.Id
            && b.PassengerId == passengerId
            && b.PartySize == 2
            && b.Status == BookingStatus.Confirmed));
        await _unitOfWork.Received(1).CommitTransactionAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_FirstTripFull_SkipsToNextAvailableScheduledVehicle()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var route = Route.Create("KK-GATE-SEN", "Main Gate to Senate", RouteCategory.Keke).Value;
        var v1 = Vehicle.Create("KK-001", "OGN101AA", VehicleCategory.Keke, 3, Guid.NewGuid()).Value;
        var v2 = Vehicle.Create("KK-002", "OGN102AA", VehicleCategory.Keke, 3, Guid.NewGuid()).Value;

        var fullTrip = Trip.Schedule(
            route.Id, v1.Id, Guid.NewGuid(), now.AddMinutes(5), now.AddMinutes(30), () => "TRP-FULL").Value;
        var openTrip = Trip.Schedule(
            route.Id, v2.Id, Guid.NewGuid(), now.AddMinutes(10), now.AddMinutes(35), () => "TRP-OPEN", fareKobo: 15000).Value;

        _dateTimeProvider.UtcNow.Returns(now);
        _routeRepository.ListAsync(null, true, Arg.Any<CancellationToken>()).Returns([route]);
        _tripRepository.ListAssignableForRouteAsync(route.Code, now, Arg.Any<CancellationToken>())
            .Returns([fullTrip, openTrip]);
        _vehicleRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns([v1, v2]);
        _tripRepository.TryLockAsync(fullTrip.Id, Arg.Any<CancellationToken>()).Returns(true);
        _tripRepository.TryLockAsync(openTrip.Id, Arg.Any<CancellationToken>()).Returns(true);
        _bookingRepository.SumConfirmedPartySizeAsync(fullTrip.Id, Arg.Any<CancellationToken>()).Returns(3);
        _bookingRepository.SumConfirmedPartySizeAsync(openTrip.Id, Arg.Any<CancellationToken>()).Returns(0);

        var result = await CreateHandler().Handle(
            new AutoAssignBookingCommand(Guid.NewGuid(), route.Code, 1),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal("TRP-OPEN", result.Value.TripCode);
        Assert.Equal("KK-002", result.Value.VehicleCode);
        Assert.Equal(2, result.Value.SeatsRemaining);
    }

    [Fact]
    public async Task Handle_AllScheduledTripsFull_ReturnsNoAvailableRide()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var route = Route.Create("KK-GATE-SEN", "Main Gate to Senate", RouteCategory.Keke).Value;
        var vehicle = Vehicle.Create("KK-001", "OGN101AA", VehicleCategory.Keke, 3, Guid.NewGuid()).Value;
        var trip = Trip.Schedule(
            route.Id, vehicle.Id, Guid.NewGuid(), now.AddMinutes(5), now.AddMinutes(30), () => "TRP-FULL").Value;

        _dateTimeProvider.UtcNow.Returns(now);
        _routeRepository.ListAsync(null, true, Arg.Any<CancellationToken>()).Returns([route]);
        _tripRepository.ListAssignableForRouteAsync(route.Code, now, Arg.Any<CancellationToken>())
            .Returns([trip]);
        _vehicleRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns([vehicle]);
        _tripRepository.TryLockAsync(trip.Id, Arg.Any<CancellationToken>()).Returns(true);
        _bookingRepository.SumConfirmedPartySizeAsync(trip.Id, Arg.Any<CancellationToken>()).Returns(3);

        var result = await CreateHandler().Handle(
            new AutoAssignBookingCommand(Guid.NewGuid(), route.Code, 1),
            CancellationToken.None);

        Assert.True(result.IsFailure);
        Assert.Equal(BookingErrors.NoAvailableRide, result.Error);
        await _unitOfWork.Received(1).RollbackTransactionAsync(Arg.Any<CancellationToken>());
    }
}
