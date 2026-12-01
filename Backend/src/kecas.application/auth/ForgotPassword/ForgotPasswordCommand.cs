namespace kecas.application.auth.ForgotPassword;

public sealed record ForgotPasswordCommand(string Email) : ICommand<ForgotPasswordResponse>;

public sealed record ForgotPasswordResponse(string Message, string? ResetToken);
