namespace kecas.application.auth.Register;

using System.Text.Json;
using kecas.application.abstractions.authentication;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;
using kecas.application.auth.Login;

internal sealed class RegisterCommandHandler(
    IUserRepository userRepository,
    IRoleRepository roleRepository,
    ISessionRepository sessionRepository,
    IPasswordHasher passwordHasher,
    IExistenceChecker existenceChecker,
    IDateTimeProvider dateTimeProvider,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork)
    : ICommandHandler<RegisterCommand, LoginResponse>
{
    private const string DefaultRoleCode = "PASSENGER";

    public async Task<Result<LoginResponse>> Handle(RegisterCommand command, CancellationToken cancellationToken)
    {
        var emailResult = Email.Create(command.Email);
        if (emailResult.IsFailure)
        {
            return Result.Failure<LoginResponse>(emailResult.Error);
        }

        // NFR-07: email unique.
        if (await existenceChecker.UserEmailExistsAsync(emailResult.Value.Value, cancellationToken))
        {
            return Result.Failure<LoginResponse>(UserErrors.EmailDuplicate);
        }

        var passengerRole = await roleRepository.GetByCodeAsync(DefaultRoleCode, cancellationToken);
        if (passengerRole is null)
        {
            return Result.Failure<LoginResponse>(RoleErrors.NotFound);
        }

        var userResult = User.Create(
            command.FullName,
            emailResult.Value.Value,
            passwordHasher.Hash(command.Password),
            command.Phone);
        if (userResult.IsFailure)
        {
            return Result.Failure<LoginResponse>(userResult.Error);
        }

        var user = userResult.Value;
        user.AssignRole(passengerRole);

        var now = dateTimeProvider.UtcNow;
        user.RecordSuccessfulLogin(now);

        userRepository.Add(user);

        var token = SessionToken.New();
        var session = Session.Create(user.Id, token, now);
        sessionRepository.Add(session);

        auditWriter.Append(
            user.Id,
            "user.registered",
            "user",
            user.Id.ToString(),
            before: null,
            after: JsonSerializer.Serialize(new
            {
                email = user.Email.Value,
                fullName = user.FullName,
                status = user.Status.ToString(),
                roles = new[] { passengerRole.Code },
            }));

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success(new LoginResponse(
            user.Id,
            user.FullName,
            user.Email.Value,
            [.. user.Roles.Select(r => r.Code)],
            [.. user.Roles.SelectMany(r => r.Permissions).Select(p => p.Code).Distinct().OrderBy(c => c)],
            token.Raw,
            session.ExpiresAtUtc));
    }
}
