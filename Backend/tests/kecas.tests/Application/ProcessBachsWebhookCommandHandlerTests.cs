using kecas.application.abstractions.data;
using kecas.application.payments.ProcessBachsWebhook;
using kecas.domain.abstractions;
using kecas.domain.common;
using kecas.domain.payments;
using kecas.domain.bookings;
using kecas.domain.trips;
using kecas.application.abstractions.clock;
using kecas.application.bookings.AutoAssignBooking;
using NSubstitute;

namespace kecas.tests.Application;

public sealed class ProcessBachsWebhookCommandHandlerTests
{
    private readonly IPaymentRepository _paymentRepository = Substitute.For<IPaymentRepository>();
    private readonly IAuditWriter _auditWriter = Substitute.For<IAuditWriter>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IBookingRepository _bookings = Substitute.For<IBookingRepository>();
    private readonly ITripRepository _trips = Substitute.For<ITripRepository>();
    private readonly IDateTimeProvider _clock = Substitute.For<IDateTimeProvider>();

    private ProcessBachsWebhookCommandHandler CreateHandler() => new(
        _paymentRepository,
        _auditWriter,
        _unitOfWork,
        _bookings,
        _trips,
        Substitute.For<IScheduledRideStore>(),
        _clock);

    [Fact]
    public async Task PaymentArrivingAfterHold_IsRecordedAndFlaggedWithoutRestoringTheSeat()
    {
        var now = DateTime.UtcNow;
        var trip = Trip.OpenFromBooking(null, Guid.NewGuid(), Guid.NewGuid(), now.AddMinutes(10),
            now.AddMinutes(30), () => "TRP-LATE", 10000, "dispatch").Value;
        var booking = Booking.Request(trip.Id, Guid.NewGuid(), null, null, 1, now, "BKG-LATE").Value;
        booking.Confirm(Guid.NewGuid(), "RIDE-LATE");
        var payment = Payment.Create(booking.Id, null, new Money(10000), PaymentMethod.Transfer,
            PaymentStatus.Pending, "BACHS-LATE", booking.PassengerId, now).Value;
        _bookings.GetByIdAsync(booking.Id, Arg.Any<CancellationToken>()).Returns(booking);
        _trips.GetByIdAsync(trip.Id, Arg.Any<CancellationToken>()).Returns(trip);
        _paymentRepository.GetByReferenceAsync("BACHS-LATE", Arg.Any<CancellationToken>()).Returns(payment);
        _paymentRepository.ListForBookingsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>()).Returns([payment]);
        _clock.UtcNow.Returns(now.Add(Trip.BookingPaymentHold));

        var result = await CreateHandler().Handle(new ProcessBachsWebhookCommand("collection.succeeded", "BACHS-LATE"),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(PaymentStatus.Successful, payment.Status);
        Assert.True(payment.RequiresReconciliation);
        Assert.Equal(BookingStatus.Cancelled, booking.Status);
    }

    [Fact]
    public async Task Handle_CollectionSucceeded_MarksPaymentSuccessful()
    {
        var payment = Payment.Create(
            Guid.NewGuid(),
            null,
            new Money(30000),
            PaymentMethod.Transfer,
            PaymentStatus.Pending,
            "BACHS-ABC123",
            Guid.NewGuid(),
            DateTime.UtcNow).Value;

        _paymentRepository.GetByReferenceAsync("BACHS-ABC123", Arg.Any<CancellationToken>()).Returns(payment);

        var result = await CreateHandler().Handle(
            new ProcessBachsWebhookCommand("collection.succeeded", "BACHS-ABC123"),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.NotNull(result.Value);
        Assert.Equal("SUCCESSFUL", result.Value!.Status);
        Assert.Equal(PaymentStatus.Successful, payment.Status);
        await _unitOfWork.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_UnknownReference_SucceedsIdempotentlyWithoutSaving()
    {
        _paymentRepository.GetByReferenceAsync("BACHS-UNKNOWN", Arg.Any<CancellationToken>())
            .Returns((Payment?)null);

        var result = await CreateHandler().Handle(
            new ProcessBachsWebhookCommand("checkout.completed", "BACHS-UNKNOWN"),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Null(result.Value);
        await _unitOfWork.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }
}
