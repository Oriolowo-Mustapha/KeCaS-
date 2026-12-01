using kecas.application.abstractions.authentication;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;
using kecas.application.auth.Register;
using kecas.domain.abstractions;
using kecas.domain.users;
using NSubstitute;

namespace kecas.tests.Application;

public sealed class RegisterCommandHandlerTests
{
    private readonly IUserRepository _userRepository = Substitute.For<IUserRepository>();
    private readonly IRoleRepository _roleRepository = Substitute.For<IRoleRepository>();
    private readonly ISessionRepository _sessionRepository = Substitute.For<ISessionRepository>();
    private readonly IPasswordHasher _passwordHasher = Substitute.For<IPasswordHasher>();
    private readonly IExistenceChecker _existenceChecker = Substitute.For<IExistenceChecker>();
    private readonly IDateTimeProvider _dateTimeProvider = Substitute.For<IDateTimeProvider>();
    private readonly IAuditWriter _auditWriter = Substitute.For<IAuditWriter>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();

    private RegisterCommandHandler CreateHandler() => new(
        _userRepository,
        _roleRepository,
        _sessionRepository,
        _passwordHasher,
        _existenceChecker,
        _dateTimeProvider,
        _auditWriter,
        _unitOfWork);

    [Fact]
    public async Task Handle_NewPassenger_CreatesUserSessionAuditAndReturnsToken()
    {
        var now = new DateTime(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc);
        var passengerRole = Role.Create("PASSENGER", "Passenger").Value;
        passengerRole.GrantPermission(Permission.Create("bookings:create", "Create bookings").Value);

        _existenceChecker.UserEmailExistsAsync("ada@funaab.edu.ng", Arg.Any<CancellationToken>())
            .Returns(false);
        _roleRepository.GetByCodeAsync("PASSENGER", Arg.Any<CancellationToken>())
            .Returns(passengerRole);
        _passwordHasher.Hash("CampusPass2026").Returns("$argon2id$hashed");
        _dateTimeProvider.UtcNow.Returns(now);

        var handler = CreateHandler();
        var result = await handler.Handle(
            new RegisterCommand("Ada Lovelace", "ADA@funaab.edu.ng", "CampusPass2026", "08012345678"),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal("Ada Lovelace", result.Value.FullName);
        Assert.Equal("ada@funaab.edu.ng", result.Value.Email);
        Assert.Equal(["PASSENGER"], result.Value.Roles);
        Assert.Equal(["bookings:create"], result.Value.Permissions);
        Assert.False(string.IsNullOrWhiteSpace(result.Value.Token));

        _userRepository.Received(1).Add(Arg.Is<User>(u => u.Email.Value == "ada@funaab.edu.ng"));
        _sessionRepository.Received(1).Add(Arg.Any<Session>());
        _auditWriter.Received(1).Append(
            Arg.Any<Guid?>(),
            "user.registered",
            "user",
            Arg.Any<string>(),
            Arg.Is<string?>(s => s == null),
            Arg.Any<string?>());
        await _unitOfWork.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_DuplicateEmail_ReturnsEmailDuplicateWithoutSaving()
    {
        _existenceChecker.UserEmailExistsAsync("ada@funaab.edu.ng", Arg.Any<CancellationToken>())
            .Returns(true);

        var handler = CreateHandler();
        var result = await handler.Handle(
            new RegisterCommand("Ada Lovelace", "ada@funaab.edu.ng", "CampusPass2026"),
            CancellationToken.None);

        Assert.True(result.IsFailure);
        Assert.Equal(UserErrors.EmailDuplicate, result.Error);
        _userRepository.DidNotReceive().Add(Arg.Any<User>());
        await _unitOfWork.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }
}
