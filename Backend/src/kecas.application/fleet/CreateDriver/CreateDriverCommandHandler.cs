namespace kecas.application.fleet.CreateDriver;

using System.Security.Cryptography;
using System.Text.Json;
using kecas.application.abstractions.authentication;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;

internal sealed class CreateDriverCommandHandler(
    IDriverRepository driverRepository,
    IOperatorRepository operatorRepository,
    IUserRepository userRepository,
    IRoleRepository roleRepository,
    IPasswordHasher passwordHasher,
    IPasswordResetTokenService resetTokens,
    IDateTimeProvider clock,
    IAccountEmailSender emailSender,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork)
    : ICommandHandler<CreateDriverCommand, CreateDriverResult>
{
    private const string LicencePrefix = "FUNAAB-DRV-";
    private static readonly Error EmailUnavailable = new(
        "Driver.OnboardingEmailUnavailable", "Driver invitations are unavailable. Ask an administrator to configure email delivery.");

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
        User? driverUser = null;
        var isNewAccount = false;
        if (userId is null && !string.IsNullOrWhiteSpace(command.Email))
        {
            var address = Email.Create(command.Email);
            if (address.IsFailure)
            {
                return Result.Failure<CreateDriverResult>(address.Error);
            }

            driverUser = await userRepository.GetByEmailAsync(address.Value.Value, cancellationToken);
            if (driverUser is not null && !driverUser.Roles.Any(role => role.Code == "DRIVER"))
            {
                return Result.Failure<CreateDriverResult>(UserErrors.EmailDuplicate);
            }

            if (driverUser is null)
            {
                if (!emailSender.IsConfigured)
                {
                    return Result.Failure<CreateDriverResult>(EmailUnavailable);
                }

                var driverRole = await roleRepository.GetByCodeAsync("DRIVER", cancellationToken);
                if (driverRole is null)
                {
                    return Result.Failure<CreateDriverResult>(RoleErrors.NotFound);
                }

                var userResult = User.Create(command.Name ?? string.Empty, address.Value.Value,
                    passwordHasher.Hash(Convert.ToHexString(RandomNumberGenerator.GetBytes(32))), command.Phone);
                if (userResult.IsFailure)
                {
                    return Result.Failure<CreateDriverResult>(userResult.Error);
                }

                driverUser = userResult.Value;
                driverUser.AssignRole(driverRole);
                isNewAccount = true;
            }

            userId = driverUser.Id;
        }
        else if (userId is { } existingId && !string.IsNullOrWhiteSpace(command.Email))
        {
            driverUser = await userRepository.GetByIdAsync(existingId, cancellationToken);
        }

        if (!isNewAccount && userId is { } linkedId && await driverRepository.GetByUserIdAsync(linkedId, cancellationToken) is not null)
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
        if (isNewAccount)
        {
            userRepository.Add(driverUser!);
        }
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

        bool? welcomeEmailSent = null;
        if (driverUser is { Status: UserStatus.Active } && driverUser.Roles.Any(role => role.Code == "DRIVER"))
        {
            var token = isNewAccount
                ? resetTokens.GenerateToken(driverUser.Id, driverUser.PasswordHash, clock.UtcNow)
                : null;
            welcomeEmailSent = await emailSender.SendAsync(driverUser.Email.Value, driverUser.FullName, token,
                driverWelcome: true, CancellationToken.None);
        }

        return Result.Success(new CreateDriverResult(driver.Id, driver.LicenceNumber, welcomeEmailSent));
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
