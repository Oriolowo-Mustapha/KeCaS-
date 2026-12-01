namespace kecas.application.abstractions.authentication;

public interface IPasswordResetTokenService
{
    string GenerateToken(Guid userId, string passwordHash, DateTime nowUtc);

    bool TryParseToken(string token, out Guid userId, out long expiresUnix);

    bool VerifyToken(string token, Guid userId, string passwordHash, DateTime nowUtc);
}
