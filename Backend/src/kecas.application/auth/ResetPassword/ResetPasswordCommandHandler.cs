namespace kecas.application.auth.ResetPassword;

using System.Text.Json;
using kecas.application.abstractions.authentication;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;

internal sealed class ResetPasswordCommandHandler(
    IUserRepository userRepository,
    ISessionRepository sessionRepository,
    IPasswordHasher passwordHasher,
    IPasswordResetTokenService resetTokenService,
    IDateTimeProvider dateTimeProvider,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork)
    : ICommandHandler<ResetPasswordCommand>
{
    public static readonly Error InvalidResetToken = new(
        "Auth.ResetTokenInvalid",
        "This reset link is invalid or has expired.");

    public async Task<Result> Handle(ResetPasswordCommand command, CancellationToken cancellationToken)
    {
        if (!resetTokenService.TryParseToken(command.Token, out var userId, out _))
        {
            return Result.Failure(InvalidResetToken);
        }

        var user = await userRepository.GetByIdAsync(userId, cancellationToken);
        if (user is null || user.Status != UserStatus.Active)
        {
            return Result.Failure(InvalidResetToken);
        }

        var now = dateTimeProvider.UtcNow;
        if (!resetTokenService.VerifyToken(command.Token, user.Id, user.PasswordHash, now))
        {
            return Result.Failure(InvalidResetToken);
        }

        var changeResult = user.ChangePassword(passwordHasher.Hash(command.NewPassword));
        if (changeResult.IsFailure)
        {
            return changeResult;
        }

        await sessionRepository.RevokeAllForUserAsync(user.Id, now, cancellationToken);

        auditWriter.Append(
            user.Id,
            "user.password_reset_completed",
            "user",
            user.Id.ToString(),
            before: null,
            after: JsonSerializer.Serialize(new { email = user.Email.Value }));

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
