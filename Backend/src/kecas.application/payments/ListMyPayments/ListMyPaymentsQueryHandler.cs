namespace kecas.application.payments.ListMyPayments;

using kecas.domain.bookings;
using kecas.domain.payments;

internal sealed class ListMyPaymentsQueryHandler(
    IBookingRepository bookingRepository,
    IPaymentRepository paymentRepository)
    : IQueryHandler<ListMyPaymentsQuery, IReadOnlyList<MyPaymentItem>>
{
    public async Task<Result<IReadOnlyList<MyPaymentItem>>> Handle(
        ListMyPaymentsQuery query,
        CancellationToken cancellationToken)
    {
        var bookings = await bookingRepository.ListAsync(
            page: 1,
            pageSize: 50,
            status: null,
            passengerId: query.ActorId,
            tripId: null,
            cancellationToken: cancellationToken);

        var bookingsById = bookings.ToDictionary(b => b.Id, b => b.BookingCode);
        var payments = await paymentRepository.ListForBookingsAsync(bookingsById.Keys.ToList(), cancellationToken);

        var items = payments
            .Where(p => p.BookingId is not null)
            .Select(p => new MyPaymentItem(
                p.Id,
                p.BookingId!.Value,
                bookingsById.TryGetValue(p.BookingId.Value, out var code) ? code : "—",
                p.Amount.AmountInKobo,
                p.Method.ToStorageValue(),
                p.Status.ToStorageValue(),
                p.Reference,
                p.RecordedAtUtc,
                p.RequiresReconciliation))
            .ToList();

        return Result.Success<IReadOnlyList<MyPaymentItem>>(items);
    }
}
