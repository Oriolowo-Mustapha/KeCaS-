namespace kecas.application.payments.ProcessBachsWebhook;

public sealed record ProcessBachsWebhookCommand(
    string EventType,
    string? Reference,
    Guid? MetadataPaymentId = null) : ICommand<ProcessBachsWebhookResponse?>;

public sealed record ProcessBachsWebhookResponse(
    Guid PaymentId,
    string Status);
