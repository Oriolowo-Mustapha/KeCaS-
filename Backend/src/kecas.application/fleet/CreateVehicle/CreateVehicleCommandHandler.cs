namespace kecas.application.fleet.CreateVehicle;

using kecas.application.abstractions.data;
using kecas.domain.fleet;

internal sealed class CreateVehicleCommandHandler(
    IVehicleRepository vehicleRepository,
    IOperatorRepository operatorRepository,
    IExistenceChecker existenceChecker,
    IUnitOfWork unitOfWork)
    : ICommandHandler<CreateVehicleCommand, CreateVehicleResult>
{
    public async Task<Result<CreateVehicleResult>> Handle(CreateVehicleCommand command, CancellationToken cancellationToken)
    {
        var plateResult = PlateNumber.Create(command.PlateNumber);
        if (plateResult.IsFailure)
        {
            return Result.Failure<CreateVehicleResult>(plateResult.Error);
        }

        var resolvedCode = string.IsNullOrWhiteSpace(command.Code)
            ? await GenerateNextCodeAsync(command.Category, cancellationToken)
            : command.Code.Trim().ToUpperInvariant();

        var codeResult = VehicleCode.Create(resolvedCode, command.Category);
        if (codeResult.IsFailure)
        {
            return Result.Failure<CreateVehicleResult>(codeResult.Error);
        }

        // NFR-07: vehicle identifiers must not be duplicated.
        if (await existenceChecker.VehiclePlateNumberExistsAsync(plateResult.Value.Value, cancellationToken))
        {
            return Result.Failure<CreateVehicleResult>(VehicleErrors.PlateDuplicate);
        }

        if (await existenceChecker.VehicleCodeExistsAsync(codeResult.Value.Value, cancellationToken))
        {
            return Result.Failure<CreateVehicleResult>(VehicleErrors.CodeDuplicate);
        }

        Guid resolvedOperatorId;
        if (command.OperatorId is { } opId && opId != Guid.Empty)
        {
            if (!await operatorRepository.ExistsAsync(opId, cancellationToken))
            {
                return Result.Failure<CreateVehicleResult>(OperatorErrors.NotFound);
            }
            resolvedOperatorId = opId;
        }
        else
        {
            var operators = await operatorRepository.ListAllAsync(cancellationToken);
            var defaultOperator = operators.FirstOrDefault(o => o.IsActive) ?? operators.FirstOrDefault();
            if (defaultOperator is null)
            {
                return Result.Failure<CreateVehicleResult>(OperatorErrors.NotFound);
            }
            resolvedOperatorId = defaultOperator.Id;
        }

        var vehicleResult = Vehicle.Create(
            codeResult.Value.Value,
            plateResult.Value.Value,
            command.Category,
            command.Capacity,
            resolvedOperatorId);

        if (vehicleResult.IsFailure)
        {
            return Result.Failure<CreateVehicleResult>(vehicleResult.Error);
        }

        vehicleRepository.Add(vehicleResult.Value);

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success(new CreateVehicleResult(vehicleResult.Value.Id, vehicleResult.Value.Code.Value));
    }

    private async Task<string> GenerateNextCodeAsync(VehicleCategory category, CancellationToken cancellationToken)
    {
        var prefix = VehicleCode.PrefixFor(category);
        var expectedPrefix = $"{prefix}-";
        var existing = await vehicleRepository.ListAllAsync(cancellationToken);

        var maxNumber = 0;
        foreach (var v in existing)
        {
            var code = v.Code.Value;
            if (code.StartsWith(expectedPrefix, StringComparison.OrdinalIgnoreCase)
                && int.TryParse(code[expectedPrefix.Length..], out var num)
                && num > maxNumber)
            {
                maxNumber = num;
            }
        }

        var next = maxNumber + 1;
        while (true)
        {
            var candidate = $"{prefix}-{next:D3}";
            if (!await existenceChecker.VehicleCodeExistsAsync(candidate, cancellationToken))
            {
                return candidate;
            }
            next++;
        }
    }
}
