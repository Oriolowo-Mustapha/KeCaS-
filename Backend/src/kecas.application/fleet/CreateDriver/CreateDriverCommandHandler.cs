namespace kecas.application.fleet.CreateDriver;

using System.Text.Json;
using kecas.application.abstractions.data;

internal sealed class CreateDriverCommandHandler(
    IDriverRepository driverRepository,
    IOperatorRepository operatorRepository,
    IUserRepository userRepository,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork)
    : ICommandHandler<CreateDriverCommand, CreateDriverResult>
{
    private const string LicencePrefix = "FUNAAB-DRV-";

    public async Task<Result<CreateDriverResult>> Handle(CreateDriverCommand command, CancellationToken cancellationToken)
    {
        Guid resolvedOperatorId;
        if (command.OperatorId is { } opId && opId != Guid.Empty)
        {
            if (!await operatorRepository.ExistsAsync(opId, cancellationToken))
            {
                return Result.Failure<CreateDriverResult>(OperatorErrors.NotFound);
            }
            resolvedOperatorId = opId;
        }
        else
        {
            var operators = await operatorRepository.ListAllAsync(cancellationToken);
            var defaultOperator = operators.FirstOrDefault(o => o.IsActive) ?? operators.FirstOrDefault();
            if (defaultOperator is null)
            {
                return Result.Failure<CreateDriverResult>(OperatorErrors.NotFound);
            }
            resolvedOperatorId = defaultOperator.Id;
        }

        var resolvedLicence = string.IsNullOrWhiteSpace(command.LicenceNumber)
            ? await GenerateNextLicenceNumberAsync(cancellationToken)
            : command.LicenceNumber.Trim().ToUpperInvariant();

        var userId = command.UserId;
        if (userId is null && !string.IsNullOrWhiteSpace(command.Email))
        {
            var user = await userRepository.GetByEmailAsync(command.Email.Trim().ToLowerInvariant(), cancellationToken);
            if (user?.Roles.Any(role => role.Code == "DRIVER") == true)
            {
                userId = user.Id;
            }
        }

        if (userId is { } linkedId && await driverRepository.GetByUserIdAsync(linkedId, cancellationToken) is not null)
        {
            return Result.Failure<CreateDriverResult>(DriverErrors.AccountAlreadyLinked);
        }

        var driverResult = Driver.Create(
            userId,
            resolvedOperatorId,
            resolvedLicence,
            command.LicenceExpiry,
            command.Name,
            command.Email,
            command.Phone);
        if (driverResult.IsFailure)
        {
            return Result.Failure<CreateDriverResult>(driverResult.Error);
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

        return Result.Success(new CreateDriverResult(driver.Id, driver.LicenceNumber));
    }

    private async Task<string> GenerateNextLicenceNumberAsync(CancellationToken cancellationToken)
    {
        var existing = await driverRepository.ListAsync(1, 500, cancellationToken: cancellationToken);
        var maxNumber = 0;
        foreach (var d in existing)
        {
            var lic = d.LicenceNumber ?? string.Empty;
            if (lic.StartsWith(LicencePrefix, StringComparison.OrdinalIgnoreCase)
                && int.TryParse(lic[LicencePrefix.Length..], out var num)
                && num > maxNumber)
            {
                maxNumber = num;
            }
        }

        var next = Math.Max(maxNumber + 1, existing.Count + 1);
        return $"{LicencePrefix}{next:D3}";
    }
}
