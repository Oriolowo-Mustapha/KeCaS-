namespace kecas.infrastructure.BackgroundServices;

using System.Text.Json;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;
using kecas.application.abstractions.realtime;
using kecas.application.bookings.AutoAssignBooking;
using kecas.domain.bookings;
using kecas.domain.payments;
using kecas.domain.trips;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using MediatR;

internal sealed class BookingTripSweeper(
    IServiceScopeFactory scopeFactory,
    IDateTimeProvider clock,
    ITransitEventBus eventBus,
    ILogger<BookingTripSweeper> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(30));
        do
        {
            try
            {
                await SweepAsync(stoppingToken);
            }
            catch (Exception exception) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogError(exception, "Automatic booking trips could not be updated this cycle.");
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    private async Task SweepAsync(CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var trips = scope.ServiceProvider.GetRequiredService<ITripRepository>();
        var audit = scope.ServiceProvider.GetRequiredService<IAuditWriter>();

        // 1. Expire unpaid seat holds older than 3 minutes on scheduled booking trips.
        var holdCutoff = now.Subtract(Trip.BookingPaymentHold);
        var expiredBookingIds = await db.Bookings.AsNoTracking()
            .Where(b => b.Status == BookingStatus.Confirmed
                && b.CreatedAtUtc <= holdCutoff
                && db.Trips.Any(t => t.Id == b.TripId
                    && t.Source == TripSource.Booking
                    && (t.BookingDispatchKey != null || t.Status == TripStatus.Scheduled && t.StartsAt > now))
                && !db.Payments.Any(p => p.BookingId == b.Id && p.Status == PaymentStatus.Successful && !p.RequiresReconciliation))
            .OrderBy(b => b.CreatedAtUtc)
            .Select(b => b.Id)
            .Take(100)
            .ToListAsync(cancellationToken);

        foreach (var bookingId in expiredBookingIds)
        {
            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            var tripId = await db.Bookings.AsNoTracking().Where(b => b.Id == bookingId)
                .Select(b => (Guid?)b.TripId).SingleOrDefaultAsync(cancellationToken);
            if (tripId is null || !await trips.TryLockAsync(tripId.Value, cancellationToken)
                || await db.Payments.AnyAsync(p => p.BookingId == bookingId && p.Status == PaymentStatus.Successful && !p.RequiresReconciliation, cancellationToken))
            {
                continue;
            }

            var booking = await db.Bookings.FirstOrDefaultAsync(b => b.Id == bookingId, cancellationToken);
            if (booking is null)
            {
                continue;
            }

            if (booking.ExpireUnpaid("Seat hold expired — payment was not completed within 3 minutes.").IsFailure)
            {
                continue;
            }

            audit.Append(
                null,
                "booking.hold_expired",
                "booking",
                booking.Id.ToString(),
                before: JsonSerializer.Serialize(new { status = "CONFIRMED" }),
                after: JsonSerializer.Serialize(new { status = "CANCELLED", reason = booking.DecisionReason }));
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            eventBus.Publish(new TransitEvent("bookings", "booking.cancelled", booking.Id.ToString(), now));
        }

        // 2. Auto-depart loading trips at StartsAt and auto-complete at EndsAt.
        var dueTripIds = await db.Trips.AsNoTracking()
            .Where(t => t.Source == TripSource.Booking
                && ((t.Status == TripStatus.Scheduled && t.StartsAt <= now)
                    || (t.Status == TripStatus.Scheduled && t.BookingDispatchKey != null)
                    || (t.Status == TripStatus.InProgress && t.EndsAt <= now)))
            .OrderBy(t => t.Status == TripStatus.InProgress || t.StartsAt <= now ? 0 : 1)
            .ThenBy(t => t.StartsAt)
            .ThenBy(t => t.Id)
            .Select(t => t.Id)
            .Take(100)
            .ToListAsync(cancellationToken);

        foreach (var id in dueTripIds)
        {
            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            if (!await trips.TryLockAsync(id, cancellationToken))
            {
                continue;
            }

            var trip = await trips.GetByIdAsync(id, cancellationToken);
            if (trip is null)
            {
                continue;
            }

            var previous = trip.Status.ToStorageValue();
            var activeRiders = db.Bookings.Where(b => b.TripId == id
                && (b.Status == BookingStatus.Requested || b.Status == BookingStatus.Confirmed
                    || b.Status == BookingStatus.Completed));
            var hasRiders = false;
            var allSeatsPaid = false;
            if (trip.Status == TripStatus.Scheduled && trip.BookingDispatchKey != null)
            {
                var paidSeats = await activeRiders
                    .Where(b => db.Payments.Any(p => p.BookingId == b.Id && p.Status == PaymentStatus.Successful &&
                        !p.RequiresReconciliation))
                    .SumAsync(b => b.PartySize, cancellationToken);
                hasRiders = paidSeats > 0;
                if (hasRiders && now < trip.StartsAt)
                {
                    var capacity = await db.Vehicles.Where(v => v.Id == trip.VehicleId)
                        .Select(v => v.Capacity).SingleOrDefaultAsync(cancellationToken);
                    allSeatsPaid = capacity > 0 && paidSeats >= capacity;
                }
            }
            else if (trip.Status == TripStatus.Scheduled)
            {
                hasRiders = await activeRiders.AnyAsync(cancellationToken);
            }
            if (!trip.AdvanceBookingWindow(now, hasRiders, allSeatsPaid))
            {
                continue;
            }

            var status = trip.Status.ToStorageValue();
            audit.Append(null, "trip.window_advanced", "trip", id.ToString(),
                before: JsonSerializer.Serialize(new { status = previous }),
                after: JsonSerializer.Serialize(new { status, cancelReason = trip.CancelReason }));
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            eventBus.Publish(new TransitEvent("trips", "trip.window_advanced", id.ToString(), now));
        }

        var scheduled = scope.ServiceProvider.GetRequiredService<IScheduledRideStore>();
        await using (var transaction = await db.Database.BeginTransactionAsync(cancellationToken))
        {
            await scheduled.LockDispatchAsync(cancellationToken);
            var expired = await db.Set<ScheduledRide>()
                .Where(r => !r.Expired && r.BookingId == null && r.ExpiresAtUtc <= now)
                .OrderBy(r => r.ExpiresAtUtc).Take(100)
                .ToListAsync(cancellationToken);
            foreach (var request in expired) request.Expire();
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            foreach (var request in expired)
                eventBus.Publish(new TransitEvent("bookings", "booking.schedule_expired", request.Id.ToString(), now));
        }

        foreach (var request in await scheduled.ListDueAsync(now, cancellationToken))
        {
            // Separate contexts prevent tracked snapshots from one request influencing the next.
            await using var assignmentScope = scopeFactory.CreateAsyncScope();
            try
            {
                var result = await assignmentScope.ServiceProvider.GetRequiredService<ISender>()
                    .Send(request.ToDispatchCommand(), cancellationToken);
                if (result.IsSuccess)
                {
                    eventBus.Publish(new TransitEvent("bookings", "booking.schedule_assigned", result.Value.BookingId.ToString(), now));
                    eventBus.Publish(new TransitEvent("trips", "trip.updated", result.Value.TripId.ToString(), now));
                }
            }
            catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
            {
                logger.LogError(exception, "Could not assign scheduled ride {RequestId}; it will be retried.", request.Id);
            }
        }
    }
}
