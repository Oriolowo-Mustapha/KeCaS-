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

public sealed class VerifyRideCodeWindowTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task BoardsOnceAndOnlyWhileTripIsLive(bool tripCompleted)
    {
        var now = DateTime.UtcNow;
        var driverId = Guid.NewGuid();
        var vehicleId = Guid.NewGuid();
        var trip = Trip.OpenFromBooking(null, vehicleId, driverId, now.AddMinutes(5), now.AddMinutes(35), () => "TRP-001").Value;
        if (tripCompleted)
        {
            Assert.True(trip.AdvanceBookingWindow(trip.EndsAt, hasRiders: true));
        }

        var actor = Guid.NewGuid();
        var booking = Booking.Request(trip.Id, Guid.NewGuid(), null, null, 2, now, "BKG-001", trip.StartsAt).Value;
        Assert.True(booking.Confirm(actor, "RIDE-001").IsSuccess);
        var bookings = Substitute.For<IBookingRepository>();
        var trips = Substitute.For<ITripRepository>();
        var work = Substitute.For<IUnitOfWork>();
        bookings.GetByRideCodeAsync("RIDE-001", Arg.Any<CancellationToken>()).Returns(booking);
        trips.GetByIdAsync(trip.Id, Arg.Any<CancellationToken>()).Returns(trip);
        var handler = new VerifyRideCodeCommandHandler(bookings, trips, Substitute.For<IRouteRepository>(),
            Substitute.For<IDriverRepository>(), Substitute.For<IUserRepository>(), Substitute.For<IAuditWriter>(), work,
            Substitute.For<IPaymentRepository>(), Substitute.For<IDateTimeProvider>());
        var command = new VerifyRideCodeCommand(actor, ["bookings:manage"], "KECAS|BKG-001|RIDE-001", trip.Id, true);

        var result = await handler.Handle(command, CancellationToken.None);

        if (tripCompleted)
        {
            Assert.Equal(VerifyRideCodeCommandHandler.BoardingClosed, result.Error);
            Assert.Equal(BookingStatus.Confirmed, booking.Status);
            return;
        }

        Assert.True(result.Value.BoardedNow);
        Assert.True(result.Value.TripIsLive);
        Assert.Equal(BookingStatus.Completed, booking.Status);
        Assert.False((await handler.Handle(command, CancellationToken.None)).Value.BoardedNow);
        await work.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }
}
