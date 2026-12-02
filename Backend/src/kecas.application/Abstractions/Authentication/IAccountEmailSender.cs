namespace kecas.application.abstractions.authentication;

public interface IAccountEmailSender
{
    bool IsConfigured { get; }

    Task<bool> SendAsync(string email, string name, string? setupToken, bool driverWelcome,
        CancellationToken cancellationToken);
}
