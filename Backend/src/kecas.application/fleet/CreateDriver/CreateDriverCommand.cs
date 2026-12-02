namespace kecas.application.fleet.CreateDriver;

/// <summary>
/// Register a driver (FR-06 / UC-03). Licence expiry must be in the future;
/// the optional UserId links a signed-in account to the driver record.
/// </summary>
public sealed record CreateDriverCommand(
    Guid ActorId,
    Guid? UserId,
    Guid? OperatorId,
    string? LicenceNumber,
    DateOnly LicenceExpiry,
    string? Name = null,
    string? Email = null,
    string? Phone = null) : ICommand<CreateDriverResult>;

public sealed record CreateDriverResult(Guid Id, string LicenceNumber, bool? WelcomeEmailSent = null);
