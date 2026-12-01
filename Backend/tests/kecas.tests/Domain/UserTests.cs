using kecas.domain.users;

namespace kecas.tests.Domain;

public sealed class UserTests
{
    private static readonly DateTime Now = new(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void Create_ValidInput_NormalizesEmailAndTrimsFields()
    {
        var result = User.Create("  Ada Lovelace  ", "  ADA@FUNAAB.EDU.NG ", "hash-123", "  08012345678  ");

        Assert.True(result.IsSuccess);
        Assert.Equal("Ada Lovelace", result.Value.FullName);
        Assert.Equal("ada@funaab.edu.ng", result.Value.Email.Value);
        Assert.Equal("08012345678", result.Value.Phone);
        Assert.Equal(UserStatus.Active, result.Value.Status);
    }

    [Fact]
    public void RecordFailedLogin_LocksOutOnFifthAttempt_AndClearsOnSuccess()
    {
        var user = User.Create("Test User", "test@funaab.edu.ng", "hash").Value;

        for (var i = 0; i < User.LockoutThreshold - 1; i++)
        {
            Assert.True(user.RecordFailedLogin(Now).IsSuccess);
            Assert.False(user.IsLockedOut(Now));
        }

        Assert.True(user.RecordFailedLogin(Now).IsSuccess);
        Assert.True(user.IsLockedOut(Now.AddMinutes(1)));
        Assert.False(user.IsLockedOut(Now.AddMinutes(16)));
        Assert.Equal(0, user.FailedLoginCount);

        Assert.True(user.RecordSuccessfulLogin(Now.AddMinutes(20)).IsSuccess);
        Assert.Null(user.LockoutUntil);
        Assert.Equal(0, user.FailedLoginCount);
    }

    [Fact]
    public void DeactivateAndActivate_AndRolePermissions_WorkCorrectly()
    {
        var user = User.Create("Staff User", "staff@funaab.edu.ng", "hash").Value;
        var role = Role.Create("MANAGER", "Transport Manager").Value;
        var perm = Permission.Create("fares:approve", "Approve proposed fares").Value;
        Assert.True(role.GrantPermission(perm).IsSuccess);
        Assert.True(user.AssignRole(role).IsSuccess);

        Assert.True(user.HasPermission("fares:approve"));
        Assert.False(user.HasPermission("users:manage"));

        Assert.True(user.Deactivate().IsSuccess);
        Assert.Equal(UserStatus.Disabled, user.Status);
        Assert.Equal(UserErrors.Disabled, user.RecordSuccessfulLogin(Now).Error);

        Assert.True(user.Activate().IsSuccess);
        Assert.Equal(UserStatus.Active, user.Status);
    }

    [Fact]
    public void Session_Create_PersistsForThreeDays()
    {
        var token = SessionToken.New();
        var session = Session.Create(Guid.NewGuid(), token, Now);

        Assert.Equal(Now.AddDays(3), session.ExpiresAtUtc);
        Assert.Equal(Now.AddDays(3), session.IdleExpiresAtUtc);
        Assert.True(session.IsAlive(Now.AddDays(2).AddHours(23)));
        Assert.False(session.IsAlive(Now.AddDays(3).AddMinutes(1)));
    }
}
