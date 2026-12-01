namespace kecas.application.fleet.CreateDriver;

using System.Text.Json;
using kecas.application.abstractions.data;

internal sealed class CreateDriverCommandHandler(
    IDriverRepository driverRepository,
    IOperatorRepository operatorRepository,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork)
    : ICommandHandler<CreateDriverCommand, Guid>
{
    public async Task<Result<Guid>> Handle(CreateDriverCommand command, CancellationToken cancellationToken)
    {
        Guid resolvedOperatorId;
        if (command.OperatorId is { } opId && opId != Guid.Empty)
        {
            if (!await operatorRepository.ExistsAsync(opId, cancellationToken))
            {
                return Result.Failure<Guid>(OperatorErrors.NotFound);
            }
            resolvedOperatorId = opId;
        }
        else
        {
            var operators = await operatorRepository.ListAllAsync(cancellationToken);
            var defaultOperator = operators.FirstOrDefault(o => o.IsActive) ?? operators.FirstOrDefault();
            if (defaultOperator is null)
            {
                return Result.Failure<Guid>(OperatorErrors.NotFound);
            }
            resolvedOperatorId = defaultOperator.Id;
        }

        var driverResult = Driver.Create(
            command.UserId,
            resolvedOperatorId,
            command.LicenceNumber,
            command.LicenceExpiry);
        if (driverResult.IsFailure)
        {
            return Result.Failure<Guid>(driverResult.Error);
        }

        var driver = driverResult.Value;
        driverRepository.Add(driver);

        auditWriter.Append(
            command.ActorId,
            "driver.created",
            "driver",
            driver.Id.ToString(),
            before: null,
            // FR-05/NFR-05: the licence number never appears in audit output.
            after: JsonSerializer.Serialize(new
            {
                operatorId = driver.OperatorId,
                licenceMasked = LicenceMasker.Mask(driver.LicenceNumber),
                licenceExpiry = driver.LicenceExpiry.ToString("yyyy-MM-dd"),
                status = driver.Status.ToString(),
            }));

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return driver.Id;
    }
}
