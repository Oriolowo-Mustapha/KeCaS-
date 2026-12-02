namespace kecas.infrastructure.BackgroundServices;

using System.Text.Json;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;
using kecas.application.abstractions.realtime;
using kecas.domain.bookings;
using kecas.domain.payments;
using kecas.domain.trips;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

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
        var holdCutoff = now.AddMinutes(-3);
        var expiredBookingIds = await db.Bookings.AsNoTracking()
            .Where(b => b.Status == BookingStatus.Confirmed
                && b.CreatedAtUtc <= holdCutoff
                && db.Trips.Any(t => t.Id == b.TripId
                    && t.Source == TripSource.Booking
                    && t.Status == TripStatus.Scheduled
                    && t.StartsAt > now)
                && !db.Payments.Any(p => p.BookingId == b.Id && p.Status == PaymentStatus.Successful))
            .OrderBy(b => b.CreatedAtUtc)
            .Select(b => b.Id)
            .Take(100)
            .ToListAsync(cancellationToken);

        foreach (var bookingId in expiredBookingIds)
        {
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
            eventBus.Publish(new TransitEvent("bookings", "booking.cancelled", booking.Id.ToString(), now));
        }

        // 2. Auto-depart loading trips at StartsAt and auto-complete at EndsAt.
        var dueTripIds = await db.Trips.AsNoTracking()
            .Where(t => t.Source == TripSource.Booking
                && ((t.Status == TripStatus.Scheduled && t.StartsAt <= now)
                    || (t.Status == TripStatus.InProgress && t.EndsAt <= now)))
            .OrderBy(t => t.StartsAt)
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
            var hasRiders = await db.Bookings.AnyAsync(b => b.TripId == id
                && (b.Status == BookingStatus.Requested || b.Status == BookingStatus.Confirmed
                    || b.Status == BookingStatus.Completed), cancellationToken);
            if (!trip.AdvanceBookingWindow(now, hasRiders))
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
    }
}
