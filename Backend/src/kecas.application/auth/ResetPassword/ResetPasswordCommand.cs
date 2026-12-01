namespace kecas.application.auth.ResetPassword;

public sealed record ResetPasswordCommand(string Token, string NewPassword) : ICommand;
