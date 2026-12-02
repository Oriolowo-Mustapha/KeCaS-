using kecas.domain.trips;

namespace kecas.tests.Domain;

public sealed class BookingTripWindowTests
{
    private static readonly DateTime Departure = new(2026, 12, 2, 12, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Return = Departure.AddMinutes(30);

    [Fact]
    public void BookingTripStartsAtDepartureAndCompletesAtExpectedReturn()
    {
        var trip = CreateTrip();

        Assert.False(trip.AdvanceBookingWindow(Departure.AddSeconds(-1), hasRiders: true));
        Assert.Equal(TripStatus.Scheduled, trip.Status);
        Assert.True(trip.AdvanceBookingWindow(Departure, hasRiders: true));
        Assert.Equal(TripStatus.InProgress, trip.Status);
        Assert.False(trip.AdvanceBookingWindow(Return.AddSeconds(-1), hasRiders: true));
        Assert.True(trip.AdvanceBookingWindow(Return, hasRiders: true));
        Assert.Equal(TripStatus.Completed, trip.Status);
        Assert.Equal(Return, trip.EndsAt);
        Assert.False(trip.AdvanceBookingWindow(Return.AddMinutes(1), hasRiders: true));
    }

    [Fact]
    public void ADelayedSweepClosesRunAtItsOriginalReturnTime()
    {
        var trip = CreateTrip();

        Assert.True(trip.AdvanceBookingWindow(Return.AddMinutes(5), hasRiders: true));
        Assert.Equal(TripStatus.Completed, trip.Status);
        Assert.Equal(Return, trip.EndsAt);
    }

    [Fact]
    public void EmptyBookingTripIsCancelledAndManualTripIsUnchanged()
    {
        var trip = CreateTrip();
        var manual = Trip.Schedule(null, Guid.NewGuid(), Guid.NewGuid(), Departure, Return, () => "TRP-MANUAL").Value;

        Assert.True(trip.AdvanceBookingWindow(Departure, hasRiders: false));
        Assert.Equal(TripStatus.Cancelled, trip.Status);
        Assert.False(manual.AdvanceBookingWindow(Return, hasRiders: false));
        Assert.Equal(TripStatus.Scheduled, manual.Status);
    }

    private static Trip CreateTrip() =>
        Trip.OpenFromBooking(null, Guid.NewGuid(), Guid.NewGuid(), Departure, Return, () => "TRP-BOOKING").Value;
}
