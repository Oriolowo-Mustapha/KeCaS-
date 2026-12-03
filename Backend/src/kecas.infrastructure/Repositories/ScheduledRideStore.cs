namespace kecas.infrastructure.Repositories;

using kecas.application.bookings.AutoAssignBooking;
using Microsoft.EntityFrameworkCore;

internal sealed class ScheduledRideStore(ApplicationDbContext db) : IScheduledRideStore
{
    public async Task LockDispatchAsync(CancellationToken cancellationToken) =>
        _ = await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(1262830401, 1)", cancellationToken);

    public Task<ScheduledRide?> GetAsync(Guid id, CancellationToken cancellationToken) =>
        db.Set<ScheduledRide>().SingleOrDefaultAsync(r => r.Id == id, cancellationToken);

    public async Task<IReadOnlyList<ScheduledRide>> ListDueAsync(DateTime now, CancellationToken cancellationToken) =>
        await db.Set<ScheduledRide>().AsNoTracking()
            .Where(r => !r.Expired && r.BookingId == null && r.PickupUtc <= now && r.ExpiresAtUtc > now)
            .OrderBy(r => r.PickupUtc).ThenBy(r => r.CreatedAtUtc).ThenBy(r => r.Id)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<ScheduledRideItem>> ListMineAsync(Guid passengerId, CancellationToken cancellationToken) =>
        (await db.Set<ScheduledRide>().AsNoTracking()
            .Where(r => r.PassengerId == passengerId && r.BookingId == null)
            .OrderByDescending(r => r.PickupUtc).Take(50).ToListAsync(cancellationToken)).Select(r => r.ToItem()).ToList();

    public void Add(ScheduledRide request) => db.Set<ScheduledRide>().Add(request);
}
