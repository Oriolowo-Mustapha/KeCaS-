using kecas.application.abstractions.data;
using kecas.application.payments.ProcessBachsWebhook;
using kecas.domain.abstractions;
using kecas.domain.common;
using kecas.domain.payments;
using NSubstitute;

namespace kecas.tests.Application;

public sealed class ProcessBachsWebhookCommandHandlerTests
{
    private readonly IPaymentRepository _paymentRepository = Substitute.For<IPaymentRepository>();
    private readonly IAuditWriter _auditWriter = Substitute.For<IAuditWriter>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();

    private ProcessBachsWebhookCommandHandler CreateHandler() => new(
        _paymentRepository,
        _auditWriter,
        _unitOfWork);

    [Fact]
    public async Task Handle_CollectionSucceeded_MarksPaymentSuccessful()
    {
        var payment = Payment.Create(
            Guid.NewGuid(),
            null,
            new Money(30000),
            PaymentMethod.Transfer,
            PaymentStatus.Pending,
            "BACHS-ABC123",
            Guid.NewGuid(),
            DateTime.UtcNow).Value;

        _paymentRepository.GetByReferenceAsync("BACHS-ABC123", Arg.Any<CancellationToken>()).Returns(payment);

        var result = await CreateHandler().Handle(
            new ProcessBachsWebhookCommand("collection.succeeded", "BACHS-ABC123"),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.NotNull(result.Value);
        Assert.Equal("SUCCESSFUL", result.Value!.Status);
        Assert.Equal(PaymentStatus.Successful, payment.Status);
        await _unitOfWork.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_UnknownReference_SucceedsIdempotentlyWithoutSaving()
    {
        _paymentRepository.GetByReferenceAsync("BACHS-UNKNOWN", Arg.Any<CancellationToken>())
            .Returns((Payment?)null);

        var result = await CreateHandler().Handle(
            new ProcessBachsWebhookCommand("checkout.completed", "BACHS-UNKNOWN"),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Null(result.Value);
        await _unitOfWork.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }
}
