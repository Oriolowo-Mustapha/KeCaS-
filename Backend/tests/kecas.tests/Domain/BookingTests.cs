using kecas.domain.bookings;

namespace kecas.tests.Domain;

public sealed class BookingTests
{
    private static readonly DateTime Now = new(2026, 12, 1, 10, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void Request_ValidInput_CreatesRequestedBooking()
    {
        var tripId = Guid.NewGuid();
        var passengerId = Guid.NewGuid();
        var pickupId = Guid.NewGuid();

        var result = Booking.Request(
            tripId,
            passengerId,
            pickupId,
            Guid.Empty,
            2,
            Now,
            "BKG-1A2B3C4D");

        Assert.True(result.IsSuccess);
        Assert.Equal(BookingStatus.Requested, result.Value.Status);
        Assert.Equal(tripId, result.Value.TripId);
        Assert.Equal(passengerId, result.Value.PassengerId);
        Assert.Equal(pickupId, result.Value.PickupStopId);
        Assert.Null(result.Value.DropoffStopId);
        Assert.Equal(2, result.Value.PartySize);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(21)]
    public void Request_InvalidPartySize_Fails(int partySize)
    {
        var result = Booking.Request(
            Guid.NewGuid(),
            Guid.NewGuid(),
            null,
            null,
            partySize,
            Now,
            "BKG-1A2B3C4D");

        Assert.True(result.IsFailure);
        Assert.Equal(BookingErrors.PartySizeInvalid, result.Error);
    }

    [Fact]
    public void Request_EmptyTripOrPassengerOrCode_Fails()
    {
        var emptyTrip = Booking.Request(Guid.Empty, Guid.NewGuid(), null, null, 1, Now, "BKG-1");
        var emptyPassenger = Booking.Request(Guid.NewGuid(), Guid.Empty, null, null, 1, Now, "BKG-1");
        var blankCode = Booking.Request(Guid.NewGuid(), Guid.NewGuid(), null, null, 1, Now, "  ");

        Assert.Equal(BookingErrors.ScopeInvalid, emptyTrip.Error);
        Assert.Equal(BookingErrors.ScopeInvalid, emptyPassenger.Error);
        Assert.Equal(BookingErrors.ScopeInvalid, blankCode.Error);
    }

    [Fact]
    public void Confirm_FromRequested_SetsConfirmedAndRideCode()
    {
        var booking = Booking.Request(Guid.NewGuid(), Guid.NewGuid(), null, null, 1, Now, "BKG-1").Value;
        var deciderId = Guid.NewGuid();

        var confirmResult = booking.Confirm(deciderId, "RIDE-8899");

        Assert.True(confirmResult.IsSuccess);
        Assert.Equal(BookingStatus.Confirmed, booking.Status);
        Assert.Equal("RIDE-8899", booking.RideCode);
        Assert.Equal(deciderId, booking.DecidedBy);

        var secondConfirm = booking.Confirm(deciderId, "RIDE-9900");
        Assert.True(secondConfirm.IsFailure);
        Assert.Equal(BookingErrors.NotConfirmable, secondConfirm.Error);
    }

    [Fact]
    public void Reject_FromRequested_TrimsReasonAndRejectsFurtherChanges()
    {
        var booking = Booking.Request(Guid.NewGuid(), Guid.NewGuid(), null, null, 1, Now, "BKG-2").Value;
        var deciderId = Guid.NewGuid();

        var rejectResult = booking.Reject(deciderId, "  Rank capacity full  ");

        Assert.True(rejectResult.IsSuccess);
        Assert.Equal(BookingStatus.Rejected, booking.Status);
        Assert.Equal("Rank capacity full", booking.DecisionReason);
        Assert.Equal(BookingErrors.NotDecidable, booking.Reject(deciderId, "again").Error);
    }

    [Fact]
    public void Cancel_OnlyAllowedWhileRequested()
    {
        var booking = Booking.Request(Guid.NewGuid(), Guid.NewGuid(), null, null, 1, Now, "BKG-3").Value;
        Assert.True(booking.Cancel().IsSuccess);
        Assert.Equal(BookingStatus.Cancelled, booking.Status);

        var confirmed = Booking.Request(Guid.NewGuid(), Guid.NewGuid(), null, null, 1, Now, "BKG-4").Value;
        confirmed.Confirm(Guid.NewGuid(), "RIDE-1");
        Assert.Equal(BookingErrors.NotCancellable, confirmed.Cancel().Error);
    }

    [Fact]
    public void CompleteAndMarkNoShow_RequireConfirmedStatus()
    {
        var requested = Booking.Request(Guid.NewGuid(), Guid.NewGuid(), null, null, 1, Now, "BKG-5").Value;
        Assert.Equal(BookingErrors.NotCompletable, requested.Complete(Guid.NewGuid()).Error);
        Assert.Equal(BookingErrors.NotDecidable, requested.MarkNoShow(Guid.NewGuid(), "late").Error);

        var confirmedForComplete = Booking.Request(Guid.NewGuid(), Guid.NewGuid(), null, null, 1, Now, "BKG-6").Value;
        confirmedForComplete.Confirm(Guid.NewGuid(), "RIDE-2");
        Assert.True(confirmedForComplete.Complete(Guid.NewGuid()).IsSuccess);
        Assert.Equal(BookingStatus.Completed, confirmedForComplete.Status);

        var confirmedForNoShow = Booking.Request(Guid.NewGuid(), Guid.NewGuid(), null, null, 1, Now, "BKG-7").Value;
        confirmedForNoShow.Confirm(Guid.NewGuid(), "RIDE-3");
        Assert.True(confirmedForNoShow.MarkNoShow(Guid.NewGuid(), "  Did not board ").IsSuccess);
        Assert.Equal(BookingStatus.NoShow, confirmedForNoShow.Status);
        Assert.Equal("Did not board", confirmedForNoShow.DecisionReason);
    }
}
