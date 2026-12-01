namespace kecas.application.abstractions.payments;

public sealed record BachsCheckoutRequest(
    string Reference,
    int AmountKobo,
    string Currency,
    string CustomerEmail,
    string CustomerName,
    string Description,
    string SuccessUrl,
    string CancelUrl,
    IReadOnlyDictionary<string, string> Metadata);

public sealed record BachsCheckoutSession(
    string SessionId,
    string CheckoutUrl,
    bool IsSimulated);

public interface IBachsClient
{
    Task<Result<BachsCheckoutSession>> CreateCheckoutSessionAsync(
        BachsCheckoutRequest request,
        CancellationToken cancellationToken = default);
}
