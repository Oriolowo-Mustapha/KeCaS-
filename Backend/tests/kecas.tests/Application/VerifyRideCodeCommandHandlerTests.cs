using kecas.application.abstractions.data;
using kecas.application.bookings.VerifyRideCode;
using kecas.domain.abstractions;
using kecas.domain.bookings;
using kecas.domain.fleet;
using kecas.domain.network;
using kecas.domain.trips;
using kecas.domain.users;
using kecas.domain.payments;
using kecas.application.abstractions.clock;
using NSubstitute;

namespace kecas.tests.Application;

public sealed class VerifyRideCodeCommandHandlerTests
{
    private readonly IBookingRepository _bookingRepository = Substitute.For<IBookingRepository>();
    private readonly ITripRepository _tripRepository = Substitute.For<ITripRepository>();
    private readonly IRouteRepository _routeRepository = Substitute.For<IRouteRepository>();
    private readonly IDriverRepository _driverRepository = Substitute.For<IDriverRepository>();
    private readonly IUserRepository _userRepository = Substitute.For<IUserRepository>();
    private readonly IAuditWriter _auditWriter = Substitute.For<IAuditWriter>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();

    private VerifyRideCodeCommandHandler CreateHandler() => new(
        _bookingRepository,
        _tripRepository,
        _routeRepository,
        _driverRepository,
        _userRepository,
        _auditWriter,
        _unitOfWork,
        Substitute.For<IPaymentRepository>(),
        Substitute.For<IDateTimeProvider>());

    [Fact]
    public async Task Handle_QrPayloadByBookingsManager_MarksBoardedAndReturnsDetails()
    {
        var now = new DateTime(2026, 12, 1, 14, 0, 0, DateTimeKind.Utc);
        var routeId = Guid.NewGuid();
        var trip = Trip.Schedule(
            routeId,
            Guid.NewGuid(),
            Guid.NewGuid(),
            now.AddHours(1),
            now.AddHours(2),
            () => "TRP-1001").Value;
        var passenger = User.Create("Tunde Bakare", "tunde@funaab.edu.ng", "hash").Value;
        var booking = Booking.Request(trip.Id, passenger.Id, null, null, 2, now, "BKG-ABCD1234").Value;
        booking.Confirm(Guid.NewGuid(), "RIDE-9911");

        _bookingRepository.GetByRideCodeAsync("RIDE-9911", Arg.Any<CancellationToken>()).Returns(booking);
        _tripRepository.GetByIdAsync(trip.Id, Arg.Any<CancellationToken>()).Returns(trip);
        _userRepository.GetByIdAsync(passenger.Id, Arg.Any<CancellationToken>()).Returns(passenger);

        var actorId = Guid.NewGuid();
        var result = await CreateHandler().Handle(
            new VerifyRideCodeCommand(
                actorId,
                ["bookings:manage"],
                "KECAS|BKG-ABCD1234|RIDE-9911",
                trip.Id,
                MarkBoarded: true),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.True(result.Value.Valid);
        Assert.True(result.Value.BoardedNow);
        Assert.Equal("COMPLETED", result.Value.Status);
        Assert.Equal("Tunde Bakare", result.Value.PassengerName);
        Assert.Equal(2, result.Value.PartySize);
        await _unitOfWork.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_UnauthorizedUserWithoutDriverMatch_ReturnsPermissionDenied()
    {
        var now = new DateTime(2026, 12, 1, 14, 0, 0, DateTimeKind.Utc);
        var trip = Trip.Schedule(
            Guid.NewGuid(),
            Guid.NewGuid(),
            Guid.NewGuid(),
            now.AddHours(1),
            now.AddHours(2),
            () => "TRP-1002").Value;
        var booking = Booking.Request(trip.Id, Guid.NewGuid(), null, null, 1, now, "BKG-1111").Value;
        booking.Confirm(Guid.NewGuid(), "RIDE-2222");

        _bookingRepository.GetByRideCodeAsync("RIDE-2222", Arg.Any<CancellationToken>()).Returns(booking);
        _tripRepository.GetByIdAsync(trip.Id, Arg.Any<CancellationToken>()).Returns(trip);
        _driverRepository.GetByUserIdAsync(Arg.Any<Guid>(), Arg.Any<CancellationToken>()).Returns((Driver?)null);

        var result = await CreateHandler().Handle(
            new VerifyRideCodeCommand(Guid.NewGuid(), [], "RIDE-2222"),
            CancellationToken.None);

        Assert.True(result.IsFailure);
        Assert.Equal(AuthErrors.PermissionDenied, result.Error);
    }
}
