namespace kecas.infrastructure.Repositories;

using kecas.domain.payments;
using Microsoft.EntityFrameworkCore;

internal sealed class PaymentRepository(ApplicationDbContext context) : IPaymentRepository
{
    public Task<Payment?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
        context.Payments.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);

    public Task<Payment?> GetByReferenceAsync(string reference, CancellationToken cancellationToken = default) =>
        context.Payments.FirstOrDefaultAsync(p => p.Reference == reference, cancellationToken);

    public async Task<IReadOnlyList<Payment>> ListForBookingsAsync(
        IReadOnlyCollection<Guid> bookingIds,
        CancellationToken cancellationToken = default) =>
        bookingIds.Count == 0
            ? []
            : await context.Payments
                .AsNoTracking()
                .Where(p => p.BookingId != null && bookingIds.Contains(p.BookingId.Value))
                .OrderByDescending(p => p.RecordedAtUtc)
                .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Payment>> ListAsync(
        int page,
        int pageSize,
        PaymentStatus? status = null,
        Guid? bookingId = null,
        Guid? tripId = null,
        CancellationToken cancellationToken = default)
    {
        var payments = await Filter(status, bookingId, tripId)
            .AsNoTracking()
            .OrderByDescending(p => p.RecordedAtUtc)
            .ThenBy(p => p.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return payments;
    }

    public Task<int> CountAsync(
        PaymentStatus? status = null,
        Guid? bookingId = null,
        Guid? tripId = null,
        CancellationToken cancellationToken = default) =>
        Filter(status, bookingId, tripId).CountAsync(cancellationToken);

    public void Add(Payment payment) => context.Payments.Add(payment);

    private IQueryable<Payment> Filter(
        PaymentStatus? status,
        Guid? bookingId,
        Guid? tripId)
    {
        var query = context.Payments.AsQueryable();

        if (status.HasValue)
        {
            query = query.Where(p => p.Status == status.Value);
        }

        if (bookingId.HasValue)
        {
            query = query.Where(p => p.BookingId == bookingId.Value);
        }

        if (tripId.HasValue)
        {
            query = query.Where(p => p.TripId == tripId.Value);
        }

        return query;
    }
}
