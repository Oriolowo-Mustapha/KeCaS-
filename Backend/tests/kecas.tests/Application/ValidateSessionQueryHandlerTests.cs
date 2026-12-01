using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;
using kecas.application.auth.CurrentUser;
using kecas.domain.abstractions;
using kecas.domain.users;
using NSubstitute;

namespace kecas.tests.Application;

public sealed class ValidateSessionQueryHandlerTests
{
    private readonly ISessionRepository _sessionRepository = Substitute.For<ISessionRepository>();
    private readonly IUserRepository _userRepository = Substitute.For<IUserRepository>();
    private readonly IDateTimeProvider _dateTimeProvider = Substitute.For<IDateTimeProvider>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();

    private ValidateSessionQueryHandler CreateHandler() => new(
        _sessionRepository,
        _userRepository,
        _dateTimeProvider,
        _unitOfWork);

    [Fact]
    public async Task Handle_ActiveThreeDaySession_ReturnsPrincipalWithExpiry()
    {
        var created = new DateTime(2026, 12, 1, 10, 0, 0, DateTimeKind.Utc);
        var now = created.AddDays(2);
        var token = SessionToken.New();
        var user = User.Create("Passenger One", "p1@funaab.edu.ng", "hash").Value;
        user.AssignRole(Role.Create("PASSENGER", "Passenger").Value);
        var session = Session.Create(user.Id, token, created);

        _dateTimeProvider.UtcNow.Returns(now);
        _sessionRepository.GetByTokenHashAsync(token.Hash, Arg.Any<CancellationToken>()).Returns(session);
        _userRepository.GetByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);

        var result = await CreateHandler().Handle(
            new ValidateSessionQuery(token.Raw, null, ["PASSENGER"]),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(created.AddDays(3), result.Value.ExpiresAtUtc);
        Assert.Contains("PASSENGER", result.Value.Roles);
    }

    [Fact]
    public async Task Handle_ExpiredSessionAfterThreeDays_ReturnsSessionInvalid()
    {
        var created = new DateTime(2026, 12, 1, 10, 0, 0, DateTimeKind.Utc);
        var now = created.AddDays(3).AddSeconds(1);
        var token = SessionToken.New();
        var session = Session.Create(Guid.NewGuid(), token, created);

        _dateTimeProvider.UtcNow.Returns(now);
        _sessionRepository.GetByTokenHashAsync(token.Hash, Arg.Any<CancellationToken>()).Returns(session);

        var result = await CreateHandler().Handle(
            new ValidateSessionQuery(token.Raw, null),
            CancellationToken.None);

        Assert.True(result.IsFailure);
        Assert.Equal(AuthErrors.SessionInvalid, result.Error);
    }

    [Fact]
    public async Task Handle_AllowedRolesGate_RejectsDisallowedRole()
    {
        var created = new DateTime(2026, 12, 1, 10, 0, 0, DateTimeKind.Utc);
        var token = SessionToken.New();
        var passenger = User.Create("Passenger One", "p1@funaab.edu.ng", "hash").Value;
        passenger.AssignRole(Role.Create("PASSENGER", "Passenger").Value);
        var session = Session.Create(passenger.Id, token, created);

        _dateTimeProvider.UtcNow.Returns(created.AddHours(1));
        _sessionRepository.GetByTokenHashAsync(token.Hash, Arg.Any<CancellationToken>()).Returns(session);
        _userRepository.GetByIdAsync(passenger.Id, Arg.Any<CancellationToken>()).Returns(passenger);

        var staffOnlyResult = await CreateHandler().Handle(
            new ValidateSessionQuery(token.Raw, null, ["ADMIN", "MANAGER"]),
            CancellationToken.None);

        Assert.True(staffOnlyResult.IsFailure);
        Assert.Equal(AuthErrors.PermissionDenied, staffOnlyResult.Error);

        var admin = User.Create("Admin One", "admin@kecas.test", "hash").Value;
        admin.AssignRole(Role.Create("ADMIN", "Administrator").Value);
        var adminSession = Session.Create(admin.Id, token, created);
        _sessionRepository.GetByTokenHashAsync(token.Hash, Arg.Any<CancellationToken>()).Returns(adminSession);
        _userRepository.GetByIdAsync(admin.Id, Arg.Any<CancellationToken>()).Returns(admin);

        var passengerOnlyResult = await CreateHandler().Handle(
            new ValidateSessionQuery(token.Raw, null, ["PASSENGER"]),
            CancellationToken.None);

        Assert.True(passengerOnlyResult.IsFailure);
        Assert.Equal(AuthErrors.PermissionDenied, passengerOnlyResult.Error);
    }
}
