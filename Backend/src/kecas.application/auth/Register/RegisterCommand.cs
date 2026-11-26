namespace kecas.application.auth.Register;

using kecas.application.auth.Login;

public sealed record RegisterCommand(
    string FullName,
    string Email,
    string Password,
    string? Phone = null)
    : ICommand<LoginResponse>;
