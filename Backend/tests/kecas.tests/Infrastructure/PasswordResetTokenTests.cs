using kecas.infrastructure.Authentication;

namespace kecas.tests.Infrastructure;

public sealed class PasswordResetTokenTests
{
    private static readonly byte[] TestKey = new byte[32];

    [Fact]
    public void GenerateAndVerify_ValidToken_Succeeds_AndInvalidatesOnPasswordChange()
    {
        var service = new HmacPasswordResetTokenService(TestKey);
        var userId = Guid.NewGuid();
        var now = new DateTime(2026, 12, 1, 14, 0, 0, DateTimeKind.Utc);
        const string oldHash = "$argon2id$v=19$m=65536,t=3,p=4$salt$oldhash";

        var token = service.GenerateToken(userId, oldHash, now);

        Assert.True(service.TryParseToken(token, out var parsedId, out _));
        Assert.Equal(userId, parsedId);
        Assert.True(service.VerifyToken(token, userId, oldHash, now.AddMinutes(5)));

        // Expired after 15 minutes
        Assert.False(service.VerifyToken(token, userId, oldHash, now.AddMinutes(16)));

        // Wrong user
        Assert.False(service.VerifyToken(token, Guid.NewGuid(), oldHash, now.AddMinutes(1)));

        // Invalidated when password hash changes (single-use)
        Assert.False(service.VerifyToken(token, userId, "$argon2id$v=19$m=65536,t=3,p=4$salt$newhash", now.AddMinutes(1)));

        // Tampered token
        Assert.False(service.VerifyToken(token + "A", userId, oldHash, now.AddMinutes(1)));
    }
}
