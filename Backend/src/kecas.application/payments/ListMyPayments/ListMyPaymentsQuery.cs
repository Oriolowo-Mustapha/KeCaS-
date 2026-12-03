namespace kecas.application.payments.ListMyPayments;

public sealed record ListMyPaymentsQuery(Guid ActorId) : IQuery<IReadOnlyList<MyPaymentItem>>;

public sealed record MyPaymentItem(
    Guid Id,
    Guid BookingId,
    string BookingCode,
    int AmountKobo,
    string Method,
    string Status,
    string? Reference,
    DateTime RecordedAtUtc,
    bool RequiresReconciliation = false);
