namespace kecas.application.payments.ProcessBachsWebhook;

using System.Text.Json;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;
using kecas.application.bookings.AutoAssignBooking;
using kecas.domain.bookings;
using kecas.domain.payments;
using kecas.domain.trips;

internal sealed class ProcessBachsWebhookCommandHandler(
    IPaymentRepository paymentRepository,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork,
    IBookingRepository bookings,
    ITripRepository trips,
    IScheduledRideStore dispatch,
    IDateTimeProvider clock)
    : ICommandHandler<ProcessBachsWebhookCommand, ProcessBachsWebhookResponse?>
{
    public async Task<Result<ProcessBachsWebhookResponse?>> Handle(
        ProcessBachsWebhookCommand command,
        CancellationToken cancellationToken)
    {
        await unitOfWork.BeginTransactionAsync(cancellationToken);
        var committed = false;
        try
        {
            await dispatch.LockDispatchAsync(cancellationToken);
            var result = await ProcessAsync(command, cancellationToken);
            await unitOfWork.CommitTransactionAsync(cancellationToken);
            committed = true;
            return result;
        }
        finally
        {
            if (!committed) await unitOfWork.RollbackTransactionAsync(CancellationToken.None);
        }
    }

    private async Task<Result<ProcessBachsWebhookResponse?>> ProcessAsync(
        ProcessBachsWebhookCommand command, CancellationToken cancellationToken)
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

        if (targetStatus == PaymentStatus.Successful && payment.BookingId is { } bookingId &&
            await bookings.GetByIdAsync(bookingId, cancellationToken) is { } initialBooking)
        {
            await trips.TryLockAsync(initialBooking.TripId, cancellationToken);
            var trip = await trips.GetByIdAsync(initialBooking.TripId, cancellationToken);
            if (trip?.BookingDispatchKey != null)
            {
                var alreadyPaid = (await paymentRepository.ListForBookingsAsync([bookingId], cancellationToken))
                    .Any(p => p.Id != payment.Id && p.Status == PaymentStatus.Successful && !p.RequiresReconciliation);
                if (alreadyPaid || initialBooking.Status != BookingStatus.Confirmed ||
                    trip.Status != TripStatus.Scheduled || clock.UtcNow >= trip.StartsAt ||
                    clock.UtcNow >= initialBooking.CreatedAtUtc.Add(Trip.BookingPaymentHold))
                {
                    payment.FlagForReconciliation();
                    if (!alreadyPaid) initialBooking.ExpireUnpaid("Payment arrived after the seat hold expired.");
                }
            }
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
                payment.RequiresReconciliation,
            }));

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success<ProcessBachsWebhookResponse?>(
            new ProcessBachsWebhookResponse(payment.Id, payment.Status.ToStorageValue()));
    }
}
