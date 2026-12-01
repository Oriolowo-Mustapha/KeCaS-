using kecas.application.abstractions.authentication;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;
using kecas.application.auth.ResetPassword;
using kecas.domain.abstractions;
using kecas.domain.users;
using NSubstitute;

namespace kecas.tests.Application;

public sealed class ResetPasswordCommandHandlerTests
{
    private readonly IUserRepository _userRepository = Substitute.For<IUserRepository>();
    private readonly ISessionRepository _sessionRepository = Substitute.For<ISessionRepository>();
    private readonly IPasswordHasher _passwordHasher = Substitute.For<IPasswordHasher>();
    private readonly IPasswordResetTokenService _resetTokenService = Substitute.For<IPasswordResetTokenService>();
    private readonly IDateTimeProvider _dateTimeProvider = Substitute.For<IDateTimeProvider>();
    private readonly IAuditWriter _auditWriter = Substitute.For<IAuditWriter>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();

    private ResetPasswordCommandHandler CreateHandler() => new(
        _userRepository,
        _sessionRepository,
        _passwordHasher,
        _resetTokenService,
        _dateTimeProvider,
        _auditWriter,
        _unitOfWork);

    [Fact]
    public async Task Handle_ValidToken_ChangesPasswordRevokesSessionsAndAudits()
    {
        var now = new DateTime(2026, 12, 1, 14, 0, 0, DateTimeKind.Utc);
        var user = User.Create("Ada Lovelace", "ada@funaab.edu.ng", "old-hash").Value;

        _resetTokenService.TryParseToken("valid-token", out Arg.Any<Guid>(), out Arg.Any<long>())
            .Returns(call =>
            {
                call[1] = user.Id;
                call[2] = 9999999999L;
                return true;
            });
        _userRepository.GetByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);
        _dateTimeProvider.UtcNow.Returns(now);
        _resetTokenService.VerifyToken("valid-token", user.Id, "old-hash", now).Returns(true);
        _passwordHasher.Hash("NewCampusPass2026!").Returns("new-hash");

        var result = await CreateHandler().Handle(
            new ResetPasswordCommand("valid-token", "NewCampusPass2026!"),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal("new-hash", user.PasswordHash);
        await _sessionRepository.Received(1).RevokeAllForUserAsync(user.Id, now, Arg.Any<CancellationToken>());
        _auditWriter.Received(1).Append(
            user.Id,
            "user.password_reset_completed",
            "user",
            user.Id.ToString(),
            Arg.Is<string?>(s => s == null),
            Arg.Any<string?>());
        await _unitOfWork.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_InvalidToken_ReturnsFailureWithoutSaving()
    {
        _resetTokenService.TryParseToken("bad-token", out Arg.Any<Guid>(), out Arg.Any<long>())
            .Returns(false);

        var result = await CreateHandler().Handle(
            new ResetPasswordCommand("bad-token", "NewCampusPass2026!"),
            CancellationToken.None);

        Assert.True(result.IsFailure);
        Assert.Equal(ResetPasswordCommandHandler.InvalidResetToken, result.Error);
        await _unitOfWork.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }
}
