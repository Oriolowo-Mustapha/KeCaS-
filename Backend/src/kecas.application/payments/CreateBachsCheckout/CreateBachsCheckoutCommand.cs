namespace kecas.application.payments.CreateBachsCheckout;

public sealed record CreateBachsCheckoutCommand(
    Guid ActorId,
    Guid BookingId,
    string ReturnBaseUrl) : ICommand<CreateBachsCheckoutResponse>;

public sealed record CreateBachsCheckoutResponse(
    Guid PaymentId,
    string Reference,
    int AmountKobo,
    string CheckoutUrl,
    bool IsSimulated);
