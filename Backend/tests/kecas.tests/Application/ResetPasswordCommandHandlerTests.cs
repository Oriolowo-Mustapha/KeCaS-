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
    private readonly IResetLinkStore _links = Substitute.For<IResetLinkStore>();

    private ResetPasswordCommandHandler CreateHandler() => new(
        _userRepository,
        _sessionRepository,
        _passwordHasher,
        _resetTokenService,
        _dateTimeProvider,
        _auditWriter,
        _unitOfWork,
        _links);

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
        _links.Received(1).RecordUse(ResetLinkFingerprint.Create("valid-token"), now);
        await _unitOfWork.Received(1).CommitTransactionAsync(Arg.Any<CancellationToken>());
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

    [Theory]
    [InlineData(true, false, "used")]
    [InlineData(false, false, "invalid")]
    [InlineData(false, true, "valid")]
    public async Task CheckResetLink_ClassifiesWithoutConsuming(bool used, bool verified, string status)
    {
        var user = User.Create("Ada Lovelace", "ada@example.test", "old-hash").Value;
        var now = DateTime.UtcNow;
        _dateTimeProvider.UtcNow.Returns(now);
        _resetTokenService.TryParseToken("fixture-link", out Arg.Any<Guid>(), out Arg.Any<long>())
            .Returns(call => { call[1] = user.Id; return true; });
        _links.WasUsedAsync(ResetLinkFingerprint.Create("fixture-link"), now, Arg.Any<CancellationToken>()).Returns(used);
        _userRepository.GetByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);
        _resetTokenService.VerifyToken("fixture-link", user.Id, "old-hash", now).Returns(verified);

        var result = await new CheckResetLinkQueryHandler(_userRepository, _resetTokenService, _links, _dateTimeProvider)
            .Handle(new CheckResetLinkQuery("fixture-link"), CancellationToken.None);

        Assert.Equal(status, result.Value);
        _links.DidNotReceive().RecordUse(Arg.Any<string>(), Arg.Any<DateTime>());
    }

    [Fact]
    public async Task ConcurrentSubmissions_SecondReadsUsedFingerprintAfterLock()
    {
        var user = User.Create("Ada Lovelace", "ada@example.test", "old-hash").Value;
        var now = DateTime.UtcNow;
        const string link = "fixture-link";
        var fingerprint = ResetLinkFingerprint.Create(link);
        var used = false;
        using var accountLock = new SemaphoreSlim(1);
        var firstSave = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var finishSave = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        _dateTimeProvider.UtcNow.Returns(now);
        _resetTokenService.TryParseToken(link, out Arg.Any<Guid>(), out Arg.Any<long>())
            .Returns(call => { call[1] = user.Id; return true; });
        _links.LockUserAsync(user.Id, Arg.Any<CancellationToken>())
            .Returns(call => accountLock.WaitAsync(call.Arg<CancellationToken>()));
        _links.WasUsedAsync(fingerprint, now, Arg.Any<CancellationToken>()).Returns(_ => used);
        _links.When(store => store.RecordUse(fingerprint, now)).Do(_ => used = true);
        _userRepository.GetByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);
        _resetTokenService.VerifyToken(link, user.Id, "old-hash", now).Returns(true);
        _passwordHasher.Hash("NewCampusPass2026!").Returns("new-hash");
        _unitOfWork.SaveChangesAsync(Arg.Any<CancellationToken>()).Returns(async _ =>
        {
            firstSave.SetResult();
            await finishSave.Task;
            return 1;
        });
        _unitOfWork.CommitTransactionAsync(Arg.Any<CancellationToken>()).Returns(_ =>
        {
            accountLock.Release();
            return Task.CompletedTask;
        });

        var command = new ResetPasswordCommand(link, "NewCampusPass2026!");
        var first = CreateHandler().Handle(command, CancellationToken.None);
        await firstSave.Task.WaitAsync(TimeSpan.FromSeconds(5));
        var second = CreateHandler().Handle(command, CancellationToken.None);
        Assert.False(second.IsCompleted);
        finishSave.SetResult();

        Assert.True((await first).IsSuccess);
        Assert.Equal(ResetPasswordCommandHandler.UsedResetToken, (await second).Error);
        _links.Received(1).RecordUse(fingerprint, now);
        await _unitOfWork.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }
}
