namespace kecas.application.payments.ProcessBachsWebhook;

using System.Text.Json;
using kecas.application.abstractions.data;
using kecas.domain.payments;

internal sealed class ProcessBachsWebhookCommandHandler(
    IPaymentRepository paymentRepository,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork)
    : ICommandHandler<ProcessBachsWebhookCommand, ProcessBachsWebhookResponse?>
{
    public async Task<Result<ProcessBachsWebhookResponse?>> Handle(
        ProcessBachsWebhookCommand command,
        CancellationToken cancellationToken)
    {
        Payment? payment = null;
        if (!string.IsNullOrWhiteSpace(command.Reference))
        {
            payment = await paymentRepository.GetByReferenceAsync(command.Reference.Trim(), cancellationToken);
        }

        if (payment is null && command.MetadataPaymentId is { } pid && pid != Guid.Empty)
        {
            payment = await paymentRepository.GetByIdAsync(pid, cancellationToken);
        }

        if (payment is null)
        {
            return Result.Success<ProcessBachsWebhookResponse?>(null);
        }

        var targetStatus = command.EventType.Trim().ToLowerInvariant() switch
        {
            "checkout.completed" or "collection.succeeded" => PaymentStatus.Successful,
            "checkout.failed" or "collection.failed" => PaymentStatus.Failed,
            "refund.succeeded" or "collection.refunded" => PaymentStatus.Refunded,
            _ => payment.Status,
        };
        if (targetStatus == payment.Status
            || payment.Status == PaymentStatus.Refunded
            || (payment.Status == PaymentStatus.Successful && targetStatus == PaymentStatus.Failed))
        {
            return Result.Success<ProcessBachsWebhookResponse?>(null);
        }

        var before = JsonSerializer.Serialize(new { status = payment.Status.ToStorageValue() });
        payment.UpdateStatus(targetStatus);

        auditWriter.Append(
            actorId: null,
            "payment.bachs_webhook_processed",
            "payment",
            payment.Id.ToString(),
            before,
            JsonSerializer.Serialize(new
            {
                eventType = command.EventType,
                status = payment.Status.ToStorageValue(),
                reference = payment.Reference,
            }));

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success<ProcessBachsWebhookResponse?>(
            new ProcessBachsWebhookResponse(payment.Id, payment.Status.ToStorageValue()));
    }
}
