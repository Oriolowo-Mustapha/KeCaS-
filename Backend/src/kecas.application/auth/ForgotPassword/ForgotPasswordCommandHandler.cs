namespace kecas.application.auth.ForgotPassword;

using System.Text.Json;
using kecas.application.abstractions.authentication;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;

internal sealed class ForgotPasswordCommandHandler(
    IUserRepository userRepository,
    IPasswordResetTokenService resetTokenService,
    IAccountEmailSender emailSender,
    IDateTimeProvider dateTimeProvider,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork)
    : ICommandHandler<ForgotPasswordCommand, ForgotPasswordResponse>
{
    private const string GenericMessage =
        "If an account exists for that email, reset instructions have been issued.";

    public async Task<Result<ForgotPasswordResponse>> Handle(
        ForgotPasswordCommand command,
        CancellationToken cancellationToken)
    {
        var emailResult = Email.Create(command.Email);
        if (emailResult.IsFailure)
        {
            return Result.Failure<ForgotPasswordResponse>(emailResult.Error);
        }

        var user = await userRepository.GetByEmailAsync(emailResult.Value.Value, cancellationToken);
        if (user is null || user.Status != UserStatus.Active)
        {
            return Result.Success(new ForgotPasswordResponse(GenericMessage, null));
        }

        var now = dateTimeProvider.UtcNow;
        var token = resetTokenService.GenerateToken(user.Id, user.PasswordHash, now);

        auditWriter.Append(
            user.Id,
            "user.password_reset_requested",
            "user",
            user.Id.ToString(),
            before: null,
            after: JsonSerializer.Serialize(new { email = user.Email.Value }));

        await unitOfWork.SaveChangesAsync(cancellationToken);

        if (emailSender.IsConfigured)
        {
            await emailSender.SendAsync(user.Email.Value, user.FullName, token, driverWelcome: false, cancellationToken);
            return Result.Success(new ForgotPasswordResponse(GenericMessage, null));
        }

        return Result.Success(new ForgotPasswordResponse(GenericMessage, token));
    }
}
