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
    IUnitOfWork unitOfWork,
    IResetLinkStore links)
    : ICommandHandler<ResetPasswordCommand>
{
    public static readonly Error InvalidResetToken = new(
        "Auth.ResetTokenInvalid",
        "This reset link is invalid or has expired.");
    public static readonly Error UsedResetToken = new("Auth.ResetTokenUsed", "This reset link has already been used.");

    public async Task<Result> Handle(ResetPasswordCommand command, CancellationToken cancellationToken)
    {
        if (!resetTokenService.TryParseToken(command.Token, out var userId, out _))
        {
            return Result.Failure(InvalidResetToken);
        }

        await unitOfWork.BeginTransactionAsync(cancellationToken);
        var committed = false;
        try
        {
            await links.LockUserAsync(userId, cancellationToken);
            var result = await ResetUnderLockAsync(command, userId, cancellationToken);
            if (result.IsFailure)
            {
                return result;
            }
            await unitOfWork.CommitTransactionAsync(cancellationToken);
            committed = true;
            return result;
        }
        finally
        {
            if (!committed)
            {
                await unitOfWork.RollbackTransactionAsync(CancellationToken.None);
            }
        }
    }

    private async Task<Result> ResetUnderLockAsync(ResetPasswordCommand command, Guid userId, CancellationToken cancellationToken)
    {
        var now = dateTimeProvider.UtcNow;
        var fingerprint = ResetLinkFingerprint.Create(command.Token);
        if (await links.WasUsedAsync(fingerprint, now, cancellationToken))
        {
            return Result.Failure(UsedResetToken);
        }

        var user = await userRepository.GetByIdAsync(userId, cancellationToken);
        if (user is not { Status: UserStatus.Active } ||
            !resetTokenService.VerifyToken(command.Token, user.Id, user.PasswordHash, now))
        {
            return Result.Failure(InvalidResetToken);
        }

        var changeResult = user.ChangePassword(passwordHasher.Hash(command.NewPassword));
        if (changeResult.IsFailure)
        {
            return changeResult;
        }

        await sessionRepository.RevokeAllForUserAsync(user.Id, now, cancellationToken);
        links.RecordUse(fingerprint, now);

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
