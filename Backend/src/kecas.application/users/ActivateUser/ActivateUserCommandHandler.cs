namespace kecas.application.users.ActivateUser;

using System.Text.Json;
using kecas.application.abstractions.data;

internal sealed class ActivateUserCommandHandler(
    IUserRepository userRepository,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork)
    : ICommandHandler<ActivateUserCommand>
{
    public async Task<Result> Handle(ActivateUserCommand command, CancellationToken cancellationToken)
    {
        var user = await userRepository.GetByIdAsync(command.UserId, cancellationToken);
        if (user is null)
        {
            return Result.Failure(UserErrors.NotFound);
        }

        var before = JsonSerializer.Serialize(new { status = user.Status.ToString() });

        var result = user.Activate();
        if (result.IsFailure)
        {
            return result;
        }

        auditWriter.Append(
            command.ActorId,
            "user.activated",
            "user",
            user.Id.ToString(),
            before,
            JsonSerializer.Serialize(new { status = user.Status.ToString() }));

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
