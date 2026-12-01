using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;
using kecas.application.abstractions.payments;
using kecas.application.payments.CreateBachsCheckout;
using kecas.domain.abstractions;
using kecas.domain.bookings;
using kecas.domain.common;
using kecas.domain.fares;
using kecas.domain.fleet;
using kecas.domain.network;
using kecas.domain.payments;
using kecas.domain.trips;
using kecas.domain.users;
using NSubstitute;

namespace kecas.tests.Application;

public sealed class CreateBachsCheckoutCommandHandlerTests
{
    private readonly IBookingRepository _bookingRepository = Substitute.For<IBookingRepository>();
    private readonly ITripRepository _tripRepository = Substitute.For<ITripRepository>();
    private readonly IRouteRepository _routeRepository = Substitute.For<IRouteRepository>();
    private readonly IVehicleRepository _vehicleRepository = Substitute.For<IVehicleRepository>();
    private readonly IFareRepository _fareRepository = Substitute.For<IFareRepository>();
    private readonly IUserRepository _userRepository = Substitute.For<IUserRepository>();
    private readonly IPaymentRepository _paymentRepository = Substitute.For<IPaymentRepository>();
    private readonly IBachsClient _bachsClient = Substitute.For<IBachsClient>();
    private readonly IDateTimeProvider _dateTimeProvider = Substitute.For<IDateTimeProvider>();
    private readonly IAuditWriter _auditWriter = Substitute.For<IAuditWriter>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();

    private CreateBachsCheckoutCommandHandler CreateHandler() => new(
        _bookingRepository,
        _tripRepository,
        _routeRepository,
        _vehicleRepository,
        _fareRepository,
        _userRepository,
        _paymentRepository,
        _bachsClient,
        _dateTimeProvider,
        _auditWriter,
        _unitOfWork);

    [Fact]
    public async Task Handle_ValidOwnerBooking_ComputesFareTimesPartySizeAndCreatesPendingPayment()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var passenger = User.Create("Ada Lovelace", "ada@funaab.edu.ng", "hash").Value;
        var routeId = Guid.NewGuid();
        var trip = Trip.Schedule(
            routeId,
            Guid.NewGuid(),
            Guid.NewGuid(),
            now.AddHours(1),
            now.AddHours(2),
            () => "TRP-1001").Value;
        var booking = Booking.Request(trip.Id, passenger.Id, null, null, 3, now, "BKG-11223344").Value;
        var fare = Fare.Create(routeId, null, null, null, new Money(15000), DateOnly.FromDateTime(now), Guid.NewGuid()).Value;
        fare.SubmitForApproval();
        fare.Approve(Guid.NewGuid(), now);

        _bookingRepository.GetByIdAsync(booking.Id, Arg.Any<CancellationToken>()).Returns(booking);
        _tripRepository.GetByIdAsync(trip.Id, Arg.Any<CancellationToken>()).Returns(trip);
        _fareRepository.FindPublishedForScopeAsync(routeId, null, null, Arg.Any<CancellationToken>()).Returns(fare);
        _userRepository.GetByIdAsync(passenger.Id, Arg.Any<CancellationToken>()).Returns(passenger);
        _dateTimeProvider.UtcNow.Returns(now);
        _bachsClient.CreateCheckoutSessionAsync(Arg.Any<BachsCheckoutRequest>(), Arg.Any<CancellationToken>())
            .Returns(Result.Success(new BachsCheckoutSession("cs_123", "https://checkout.bachs.io/cs_123", false)));

        var result = await CreateHandler().Handle(
            new CreateBachsCheckoutCommand(passenger.Id, booking.Id, "https://kecas.vercel.app"),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(45000, result.Value.AmountKobo);
        Assert.Equal("https://checkout.bachs.io/cs_123", result.Value.CheckoutUrl);
        Assert.False(result.Value.IsSimulated);

        _paymentRepository.Received(1).Add(Arg.Is<Payment>(p =>
            p.BookingId == booking.Id
            && p.Amount.AmountInKobo == 45000
            && p.Status == PaymentStatus.Pending
            && p.Method == PaymentMethod.Transfer));
        await _unitOfWork.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_TripHasCustomFare_UsesTripFareOverRouteFare()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var passenger = User.Create("Ada Lovelace", "ada@funaab.edu.ng", "hash").Value;
        var routeId = Guid.NewGuid();
        var trip = Trip.Schedule(
            routeId,
            Guid.NewGuid(),
            Guid.NewGuid(),
            now.AddHours(1),
            now.AddHours(2),
            () => "TRP-2002",
            fareKobo: 25000).Value;
        var booking = Booking.Request(trip.Id, passenger.Id, null, null, 2, now, "BKG-22334455").Value;

        _bookingRepository.GetByIdAsync(booking.Id, Arg.Any<CancellationToken>()).Returns(booking);
        _tripRepository.GetByIdAsync(trip.Id, Arg.Any<CancellationToken>()).Returns(trip);
        _userRepository.GetByIdAsync(passenger.Id, Arg.Any<CancellationToken>()).Returns(passenger);
        _dateTimeProvider.UtcNow.Returns(now);
        _bachsClient.CreateCheckoutSessionAsync(Arg.Any<BachsCheckoutRequest>(), Arg.Any<CancellationToken>())
            .Returns(Result.Success(new BachsCheckoutSession("cs_456", "https://checkout.bachs.io/cs_456", false)));

        var result = await CreateHandler().Handle(
            new CreateBachsCheckoutCommand(passenger.Id, booking.Id, "https://kecas.vercel.app"),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(50000, result.Value.AmountKobo);
        await _fareRepository.DidNotReceive()
            .FindPublishedForScopeAsync(Arg.Any<Guid?>(), Arg.Any<Guid?>(), Arg.Any<Guid?>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_DifferentPassenger_ReturnsPermissionDenied()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var booking = Booking.Request(Guid.NewGuid(), Guid.NewGuid(), null, null, 1, now, "BKG-9999").Value;
        _bookingRepository.GetByIdAsync(booking.Id, Arg.Any<CancellationToken>()).Returns(booking);

        var result = await CreateHandler().Handle(
            new CreateBachsCheckoutCommand(Guid.NewGuid(), booking.Id, "http://localhost:3000"),
            CancellationToken.None);

        Assert.True(result.IsFailure);
        Assert.Equal(BookingErrors.PermissionDenied, result.Error);
    }
}
