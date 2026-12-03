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
using kecas.domain.users;
using NSubstitute;

namespace kecas.tests.Application;

public sealed class AutoAssignBookingCommandHandlerTests
{
    private readonly ITripRepository _tripRepository = Substitute.For<ITripRepository>();
    private readonly IRouteRepository _routeRepository = Substitute.For<IRouteRepository>();
    private readonly IVehicleRepository _vehicleRepository = Substitute.For<IVehicleRepository>();
    private readonly IDriverRepository _driverRepository = Substitute.For<IDriverRepository>();
    private readonly IUserRepository _userRepository = Substitute.For<IUserRepository>();
    private readonly IShiftRepository _shiftRepository = Substitute.For<IShiftRepository>();
    private readonly IBookingRepository _bookingRepository = Substitute.For<IBookingRepository>();
    private readonly IFareRepository _fareRepository = Substitute.For<IFareRepository>();
    private readonly IStopRepository _stopRepository = Substitute.For<IStopRepository>();
    private readonly IDateTimeProvider _dateTimeProvider = Substitute.For<IDateTimeProvider>();
    private readonly IAuditWriter _auditWriter = Substitute.For<IAuditWriter>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IScheduledRideStore _scheduled = Substitute.For<IScheduledRideStore>();

    private AutoAssignBookingCommandHandler CreateHandler() => new(
        _tripRepository,
        _routeRepository,
        _vehicleRepository,
        _driverRepository,
        _userRepository,
        _shiftRepository,
        _bookingRepository,
        _fareRepository,
        _stopRepository,
        _dateTimeProvider,
        _auditWriter,
        _unitOfWork,
        _scheduled);

    [Fact]
    public async Task Handle_AlmostFullLoadingTripOnSameRoute_PoolsIntoMostFilledVehicleFirst()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var passengerId = Guid.NewGuid();
        var route = Route.Create("KK-GATE-SEN", "Main Gate to Senate", RouteCategory.Keke).Value;
        var emptyVehicle = Vehicle.Create("KK-001", "OGN101AA", VehicleCategory.Keke, 4, Guid.NewGuid()).Value;
        var almostFullVehicle = Vehicle.Create("KK-014", "OGN421KA", VehicleCategory.Keke, 4, Guid.NewGuid()).Value;
        var driverUser = User.Create("Kemi Ade", "kemi@example.test", "test-hash").Value;
        var driver = Driver.Create(driverUser.Id, Guid.NewGuid(), "LIC-014", DateOnly.FromDateTime(DateTime.UtcNow.AddYears(1))).Value;

        var emptyTrip = Trip.Schedule(
            route.Id, emptyVehicle.Id, Guid.NewGuid(), now.AddMinutes(1), now.AddMinutes(30), () => "TRP-0001", fareKobo: 20000).Value;
        var almostFullTrip = Trip.Schedule(
            route.Id, almostFullVehicle.Id, driver.Id, now.AddMinutes(5), now.AddMinutes(35), () => "TRP-1001", fareKobo: 20000).Value;
        _driverRepository.GetByIdAsync(driver.Id, Arg.Any<CancellationToken>()).Returns(driver);
        _userRepository.GetByIdAsync(driverUser.Id, Arg.Any<CancellationToken>()).Returns(driverUser);

        _dateTimeProvider.UtcNow.Returns(now);
        _routeRepository.ListAsync(null, true, Arg.Any<CancellationToken>()).Returns([route]);
        _tripRepository.ListActiveTripsAsync(now, Arg.Any<CancellationToken>())
            .Returns([emptyTrip, almostFullTrip]);
        _bookingRepository.SumConfirmedByTripIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns(new Dictionary<Guid, int>
            {
                [emptyTrip.Id] = 0,
                [almostFullTrip.Id] = 2,
            });
        _vehicleRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns([emptyVehicle, almostFullVehicle]);
        _tripRepository.TryLockLoadingAsync(almostFullTrip.Id, now.Add(Trip.BookingPaymentHold), Arg.Any<CancellationToken>()).Returns(true);
        _bookingRepository.SumConfirmedPartySizeAsync(almostFullTrip.Id, Arg.Any<CancellationToken>()).Returns(2);

        var result = await CreateHandler().Handle(
            new AutoAssignBookingCommand(passengerId, "kk-gate-sen", 2),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal("CONFIRMED", result.Value.Status);
        Assert.Equal(AutoAssignBookingCommandHandler.ModeFillingLoading, result.Value.AssignmentMode);
        Assert.Equal("KK-014", result.Value.VehicleCode);
        Assert.Equal("Kemi", result.Value.DriverFirstName);
        Assert.Equal(0, result.Value.SeatsRemaining);
        Assert.Equal(40000, result.Value.TotalFareKobo);
    }

    [Fact]
    public async Task Handle_NoLoadingRoom_DispatchesEarliestFreeDriverInFifoOrder()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var route = Route.Create("KK-GATE-SEN", "Main Gate to Senate", RouteCategory.Keke).Value;
        var v1 = Vehicle.Create("KK-001", "OGN101AA", VehicleCategory.Keke, 4, Guid.NewGuid()).Value;
        var v2 = Vehicle.Create("KK-002", "OGN102AA", VehicleCategory.Keke, 4, Guid.NewGuid()).Value;
        var expiry = DateOnly.FromDateTime(now.AddMonths(6));
        var driverUser = User.Create("Tunde Bello", "tunde@example.test", "test-hash").Value;
        var d1 = Driver.Create(driverUser.Id, Guid.NewGuid(), "LIC-001", expiry).Value;
        var d2 = Driver.Create(null, Guid.NewGuid(), "LIC-002", expiry).Value;
        _userRepository.GetByIdAsync(driverUser.Id, Arg.Any<CancellationToken>()).Returns(driverUser);

        var shift1 = Shift.CheckIn(d1, v1, now.AddHours(-2)).Value;
        var shift2 = Shift.CheckIn(d2, v2, now.AddHours(-1)).Value;

        _dateTimeProvider.UtcNow.Returns(now);
        _routeRepository.ListAsync(null, true, Arg.Any<CancellationToken>()).Returns([route]);
        _tripRepository.ListAssignableForRouteAsync(route.Code, now, Arg.Any<CancellationToken>())
            .Returns([]);
        _bookingRepository.SumConfirmedByTripIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns(new Dictionary<Guid, int>());
        _vehicleRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns([]);

        _tripRepository.ListActiveTripsAsync(now, Arg.Any<CancellationToken>()).Returns([]);
        _vehicleRepository.ListAllAsync(Arg.Any<CancellationToken>()).Returns([v1, v2]);
        _driverRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>()).Returns([d1, d2]);
        _shiftRepository.ListOpenAsync(Arg.Any<CancellationToken>()).Returns([shift2, shift1]);
        _tripRepository.GetLastTripEndByDriverIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns(new Dictionary<Guid, DateTime>());

        var result = await CreateHandler().Handle(
            new AutoAssignBookingCommand(Guid.NewGuid(), route.Code, 2),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(AutoAssignBookingCommandHandler.ModeFifoNextDriver, result.Value.AssignmentMode);
        Assert.Equal("KK-001", result.Value.VehicleCode);
        Assert.Equal("Tunde", result.Value.DriverFirstName);
        Assert.Equal(2, result.Value.SeatsRemaining);
        Assert.Equal(now.AddMinutes(30), result.Value.EndsAtUtc);
        _tripRepository.Received(1).Add(Arg.Is<Trip>(t =>
            t.RouteId == route.Id
            && t.VehicleId == v1.Id
            && t.DriverId == d1.Id
            && t.Source == TripSource.Booking));
    }

    [Fact]
    public async Task Handle_NoOpenShifts_DoesNotAssignUncheckedInPair()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var route = Route.Create("SH-GATE-SEN", "Main Gate to Senate", RouteCategory.Shuttle).Value;
        var shuttle = Vehicle.Create("SH-001", "SH001FN", VehicleCategory.Shuttle, 8, Guid.NewGuid()).Value;
        var driver = Driver.Create(null, Guid.NewGuid(), "LIC-SH1", DateOnly.FromDateTime(now.AddMonths(6))).Value;

        _dateTimeProvider.UtcNow.Returns(now);
        _routeRepository.ListAsync(null, true, Arg.Any<CancellationToken>()).Returns([route]);
        _tripRepository.ListAssignableForRouteAsync(route.Code, now, Arg.Any<CancellationToken>()).Returns([]);
        _bookingRepository.SumConfirmedByTripIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns(new Dictionary<Guid, int>());
        _vehicleRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>()).Returns([]);
        _tripRepository.ListActiveTripsAsync(now, Arg.Any<CancellationToken>()).Returns([]);
        _vehicleRepository.ListAllAsync(Arg.Any<CancellationToken>()).Returns([shuttle]);
        _driverRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>()).Returns([driver]);
        _shiftRepository.ListOpenAsync(Arg.Any<CancellationToken>()).Returns([]);
        _tripRepository.GetLastTripEndByDriverIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns(new Dictionary<Guid, DateTime>());

        var result = await CreateHandler().Handle(
            new AutoAssignBookingCommand(Guid.NewGuid(), route.Code, 3),
            CancellationToken.None);

        Assert.True(result.IsFailure);
        Assert.Equal(BookingErrors.NoAvailableRide, result.Error);
    }

    [Fact]
    public async Task Handle_AllVehiclesAndDriversBusy_ReturnsNoAvailableRide()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var route = Route.Create("KK-GATE-SEN", "Main Gate to Senate", RouteCategory.Keke).Value;
        var vehicle = Vehicle.Create("KK-001", "OGN101AA", VehicleCategory.Keke, 4, Guid.NewGuid()).Value;
        var driver = Driver.Create(null, Guid.NewGuid(), "LIC-001", DateOnly.FromDateTime(now.AddMonths(6))).Value;
        var fullTrip = Trip.Schedule(
            route.Id, vehicle.Id, driver.Id, now.AddMinutes(-5), now.AddMinutes(25), () => "TRP-BUSY").Value;

        _dateTimeProvider.UtcNow.Returns(now);
        _routeRepository.ListAsync(null, true, Arg.Any<CancellationToken>()).Returns([route]);
        _tripRepository.ListAssignableForRouteAsync(route.Code, now, Arg.Any<CancellationToken>())
            .Returns([fullTrip]);
        _bookingRepository.SumConfirmedByTripIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns(new Dictionary<Guid, int> { [fullTrip.Id] = 4 });
        _vehicleRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns([vehicle]);
        _tripRepository.TryLockLoadingAsync(fullTrip.Id, now.Add(Trip.BookingPaymentHold), Arg.Any<CancellationToken>()).Returns(true);
        _bookingRepository.SumConfirmedPartySizeAsync(fullTrip.Id, Arg.Any<CancellationToken>()).Returns(4);

        _tripRepository.ListActiveTripsAsync(now, Arg.Any<CancellationToken>()).Returns([fullTrip]);
        _vehicleRepository.ListAllAsync(Arg.Any<CancellationToken>()).Returns([vehicle]);
        _driverRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>()).Returns([driver]);

        var result = await CreateHandler().Handle(
            new AutoAssignBookingCommand(Guid.NewGuid(), route.Code, 1),
            CancellationToken.None);

        Assert.True(result.IsFailure);
        Assert.Equal(BookingErrors.NoAvailableRide, result.Error);
        await _unitOfWork.Received(1).RollbackTransactionAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_VehicleCategoryWithoutRoute_DispatchesWithCategoryFlatFare()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var cab = Vehicle.Create("CB-001", "OGN201CB", VehicleCategory.Cab, 4, Guid.NewGuid()).Value;
        var driver = Driver.Create(null, Guid.NewGuid(), "LIC-CB1", DateOnly.FromDateTime(now.AddMonths(6))).Value;
        var cabFare = Fare.CreatePublished(
            null, RouteCategory.Cab, null, null, new Money(50000), DateOnly.FromDateTime(now), Guid.NewGuid(), now).Value;

        _dateTimeProvider.UtcNow.Returns(now);
        _fareRepository.FindPublishedForCategoryAsync(RouteCategory.Cab, null, Arg.Any<CancellationToken>()).Returns(cabFare);
        _tripRepository.ListActiveTripsAsync(now, Arg.Any<CancellationToken>()).Returns([]);
        _vehicleRepository.ListAllAsync(Arg.Any<CancellationToken>()).Returns([cab]);
        _driverRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>()).Returns([driver]);
        _shiftRepository.ListOpenAsync(Arg.Any<CancellationToken>()).Returns([Shift.CheckIn(driver, cab, now).Value]);
        _tripRepository.GetLastTripEndByDriverIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns(new Dictionary<Guid, DateTime>());

        var result = await CreateHandler().Handle(
            new AutoAssignBookingCommand(Guid.NewGuid(), null, 2, VehicleCategory.Cab),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal("CB-001", result.Value.VehicleCode);
        Assert.Equal(50000, result.Value.FarePerSeatKobo);
        Assert.Equal(100000, result.Value.TotalFareKobo);
        Assert.Equal(now.AddMinutes(10), result.Value.BoardingDeadlineUtc);
    }

    [Fact]
    public async Task Handle_PreferredTripId_AssignsExactLoadingVehicle()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var v1 = Vehicle.Create("KK-001", "OGN101AA", VehicleCategory.Keke, 4, Guid.NewGuid()).Value;
        var v2 = Vehicle.Create("KK-002", "OGN102AA", VehicleCategory.Keke, 4, Guid.NewGuid()).Value;
        var trip1 = Trip.Schedule(null, v1.Id, Guid.NewGuid(), now.AddMinutes(5), now.AddMinutes(25), () => "TRP-1", 15000).Value;
        var trip2 = Trip.Schedule(null, v2.Id, Guid.NewGuid(), now.AddMinutes(8), now.AddMinutes(28), () => "TRP-2", 15000).Value;

        _dateTimeProvider.UtcNow.Returns(now);
        _tripRepository.ListActiveTripsAsync(now, Arg.Any<CancellationToken>()).Returns([trip1, trip2]);
        _tripRepository.GetByIdAsync(trip2.Id, Arg.Any<CancellationToken>()).Returns(trip2);
        _vehicleRepository.GetByIdAsync(v2.Id, Arg.Any<CancellationToken>()).Returns(v2);
        _tripRepository.TryLockLoadingAsync(trip2.Id, now.Add(Trip.BookingPaymentHold), Arg.Any<CancellationToken>()).Returns(true);
        _bookingRepository.SumConfirmedPartySizeAsync(trip2.Id, Arg.Any<CancellationToken>()).Returns(1);

        var result = await CreateHandler().Handle(
            new AutoAssignBookingCommand(Guid.NewGuid(), null, 1, VehicleCategory.Keke, PreferredTripId: trip2.Id),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(AutoAssignBookingCommandHandler.ModeSelectedLoading, result.Value.AssignmentMode);
        Assert.Equal("KK-002", result.Value.VehicleCode);
        Assert.Equal(2, result.Value.SeatsRemaining);
    }

    [Fact]
    public async Task Handle_ScheduledForUtc_QueuesWithoutReservingVehicleOrSeats()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var scheduledFor = now.AddMinutes(30);
        _dateTimeProvider.UtcNow.Returns(now);

        var result = await CreateHandler().Handle(
            new AutoAssignBookingCommand(Guid.NewGuid(), null, 3, VehicleCategory.Shuttle, ScheduledForUtc: scheduledFor),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        var pending = Assert.IsType<ScheduledRideItem>(result.Value.ScheduledRequest);
        Assert.Equal(scheduledFor, pending.PickupUtc);
        Assert.Equal(scheduledFor.AddMinutes(15), pending.ExpiresAtUtc);
        Assert.Equal("PENDING", pending.Status);
        _tripRepository.DidNotReceive().Add(Arg.Any<Trip>());
        _bookingRepository.DidNotReceive().Add(Arg.Any<Booking>());
        await _vehicleRepository.DidNotReceive().ListAllAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_DestinationLocation_UsesLocationFareOverrideWhenPublished()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var keke = Vehicle.Create("KK-001", "OGN101AA", VehicleCategory.Keke, 4, Guid.NewGuid()).Value;
        var driver = Driver.Create(null, Guid.NewGuid(), "LIC-KK1", DateOnly.FromDateTime(now.AddMonths(6))).Value;
        var normalFare = Fare.CreatePublished(
            null, RouteCategory.Keke, null, null, new Money(15000), DateOnly.FromDateTime(now), Guid.NewGuid(), now).Value;
        var campFare = Fare.CreatePublished(
            null, RouteCategory.Keke, null, null, new Money(35000), DateOnly.FromDateTime(now), Guid.NewGuid(), now, "Camp Junction").Value;

        _dateTimeProvider.UtcNow.Returns(now);
        _fareRepository.FindPublishedForCategoryAsync(RouteCategory.Keke, "Camp Junction", Arg.Any<CancellationToken>())
            .Returns(campFare);
        _fareRepository.FindPublishedForCategoryAsync(RouteCategory.Keke, null, Arg.Any<CancellationToken>())
            .Returns(normalFare);
        _tripRepository.ListActiveTripsAsync(now, Arg.Any<CancellationToken>()).Returns([]);
        _vehicleRepository.ListAllAsync(Arg.Any<CancellationToken>()).Returns([keke]);
        _driverRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>()).Returns([driver]);
        _shiftRepository.ListOpenAsync(Arg.Any<CancellationToken>()).Returns([Shift.CheckIn(driver, keke, now).Value]);
        _tripRepository.GetLastTripEndByDriverIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns(new Dictionary<Guid, DateTime>());

        var result = await CreateHandler().Handle(
            new AutoAssignBookingCommand(Guid.NewGuid(), null, 2, VehicleCategory.Keke, DestinationLocation: "Camp Junction"),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(35000, result.Value.FarePerSeatKobo);
        Assert.Equal(70000, result.Value.TotalFareKobo);
        Assert.Equal("KEKE → Camp Junction", result.Value.RouteName);
    }

    [Fact]
    public async Task Handle_FillingLastSeatWithUnpaidHold_LeavesTripLoading()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var keke = Vehicle.Create("KK-099", "OGN999AA", VehicleCategory.Keke, 4, Guid.NewGuid()).Value;
        var driver = Driver.Create(null, Guid.NewGuid(), "LIC-099", DateOnly.FromDateTime(now.AddMonths(6))).Value;
        var trip = Trip.Schedule(
            null, keke.Id, driver.Id, now.AddMinutes(5), now.AddMinutes(35), () => "TRP-0099").Value;

        _dateTimeProvider.UtcNow.Returns(now);
        _tripRepository.ListActiveTripsAsync(now, Arg.Any<CancellationToken>()).Returns([trip]);
        _bookingRepository.SumConfirmedByTripIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns(new Dictionary<Guid, int> { [trip.Id] = 2 });
        _vehicleRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns([keke]);
        _tripRepository.TryLockLoadingAsync(trip.Id, now.Add(Trip.BookingPaymentHold), Arg.Any<CancellationToken>()).Returns(true);
        _bookingRepository.SumConfirmedPartySizeAsync(trip.Id, Arg.Any<CancellationToken>()).Returns(2);
        _driverRepository.GetByIdAsync(driver.Id, Arg.Any<CancellationToken>()).Returns(driver);

        var result = await CreateHandler().Handle(
            new AutoAssignBookingCommand(Guid.NewGuid(), null, 2, VehicleCategory.Keke),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(0, result.Value.SeatsRemaining);
        Assert.Equal(TripStatus.Scheduled, trip.Status);
        Assert.Equal(now.AddMinutes(35), trip.EndsAt);
    }

    [Theory]
    [InlineData(-1, false)]
    [InlineData(0, true)]
    [InlineData(14, true)]
    [InlineData(15, false)]
    public async Task DispatchScheduledRide_AssignsOnlyWithinGracePeriod(int minutesAfterPickup, bool assign)
    {
        var pickup = new DateTime(2026, 12, 3, 14, 0, 0, DateTimeKind.Utc);
        var now = pickup.AddMinutes(minutesAfterPickup);
        var passengerId = Guid.NewGuid();
        var pending = new ScheduledRide(new AutoAssignBookingCommand(passengerId, null, 1, VehicleCategory.Keke),
            VehicleCategory.Keke, pickup, pickup.AddHours(-1));
        var vehicle = Vehicle.Create("KK-001", "OGN101AA", VehicleCategory.Keke, 4, Guid.NewGuid()).Value;
        var driver = Driver.Create(null, Guid.NewGuid(), "LIC-KK1", DateOnly.FromDateTime(DateTime.UtcNow.AddYears(1))).Value;
        _dateTimeProvider.UtcNow.Returns(now);
        _scheduled.GetAsync(pending.Id, Arg.Any<CancellationToken>()).Returns(pending);
        _tripRepository.ListActiveTripsAsync(now, Arg.Any<CancellationToken>()).Returns([]);
        _vehicleRepository.ListAllAsync(Arg.Any<CancellationToken>()).Returns([vehicle]);
        _driverRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>()).Returns([driver]);
        _shiftRepository.ListOpenAsync(Arg.Any<CancellationToken>()).Returns([Shift.CheckIn(driver, vehicle, pickup.AddHours(-1)).Value]);
        _tripRepository.GetLastTripEndByDriverIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
            .Returns(new Dictionary<Guid, DateTime>());

        var result = await CreateHandler().Handle(pending.ToDispatchCommand(), CancellationToken.None);

        Assert.Equal(assign, result.IsSuccess);
        if (!assign)
        {
            _bookingRepository.DidNotReceive().Add(Arg.Any<Booking>());
            Assert.Null(pending.BookingId);
            return;
        }
        Assert.Equal(result.Value.BookingId, pending.BookingId);
        Assert.Equal(now.AddMinutes(30), result.Value.EndsAtUtc);
        _bookingRepository.Received(1).Add(Arg.Is<Booking>(b => b.CreatedAtUtc == now));
        var retry = await CreateHandler().Handle(pending.ToDispatchCommand(), CancellationToken.None);
        Assert.True(retry.IsFailure);
        _bookingRepository.Received(1).Add(Arg.Any<Booking>());
    }

    [Fact]
    public void Booking_ExpireUnpaid_CancelsConfirmedAndRejectsNonConfirmed()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var booking = Booking.Request(Guid.NewGuid(), Guid.NewGuid(), null, null, 1, now, "BKG-HOLD1").Value;
        booking.Confirm(Guid.NewGuid(), "RIDE-1001");

        var expired = booking.ExpireUnpaid("Seat hold expired.");
        Assert.True(expired.IsSuccess);
        Assert.Equal(BookingStatus.Cancelled, booking.Status);
        Assert.Equal("Seat hold expired.", booking.DecisionReason);

        var secondAttempt = booking.ExpireUnpaid("Again");
        Assert.True(secondAttempt.IsFailure);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void DispatchWindow_FullAndPartiallyPaidTripsReleaseAtSameThirtyMinuteDeadline(bool allSeatsPaid)
    {
        var firstHold = DateTime.UtcNow;
        var trip = Trip.OpenFromBooking(null, Guid.NewGuid(), Guid.NewGuid(), firstHold.AddMinutes(10),
            firstHold.AddMinutes(30), () => "TRP-WINDOW").Value;

        Assert.Equal(allSeatsPaid, trip.AdvanceBookingWindow(firstHold.AddMinutes(4), true, allSeatsPaid));
        Assert.Equal(!allSeatsPaid, trip.AdvanceBookingWindow(firstHold.AddMinutes(10), true, allSeatsPaid));
        Assert.Equal(TripStatus.InProgress, trip.Status);
        Assert.False(trip.AdvanceBookingWindow(firstHold.AddMinutes(29), true, allSeatsPaid));
        Assert.True(trip.AdvanceBookingWindow(firstHold.AddMinutes(30), true, allSeatsPaid));
        Assert.Equal(TripStatus.Completed, trip.Status);
        Assert.Equal(firstHold.AddMinutes(30), trip.EndsAt);
    }

    [Fact]
    public void DispatchWindow_NoPaidRidersFreesTripAtBoardingCutoff()
    {
        var now = DateTime.UtcNow;
        var trip = Trip.OpenFromBooking(null, Guid.NewGuid(), Guid.NewGuid(), now.AddMinutes(10),
            now.AddMinutes(30), () => "TRP-EMPTY").Value;
        Assert.False(trip.AdvanceBookingWindow(now.AddMinutes(9), false));
        Assert.True(trip.AdvanceBookingWindow(now.AddMinutes(10), false));
        Assert.Equal(TripStatus.Cancelled, trip.Status);
    }
}
