namespace kecas.application.users.ActivateUser;

public sealed record ActivateUserCommand(Guid ActorId, Guid UserId) : ICommand;
