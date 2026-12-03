namespace kecas.application.auth.ResetPassword;

using System.Security.Cryptography;
using System.Text;
using kecas.application.abstractions.authentication;
using kecas.application.abstractions.clock;

public sealed record CheckResetLinkQuery(string Token) : IQuery<string>;

internal sealed class CheckResetLinkQueryHandler(
    IUserRepository users, IPasswordResetTokenService tokens, IResetLinkStore links, IDateTimeProvider clock)
    : IQueryHandler<CheckResetLinkQuery, string>
{
    public async Task<Result<string>> Handle(CheckResetLinkQuery query, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(query.Token) || query.Token.Length > 512 ||
            !tokens.TryParseToken(query.Token, out var userId, out _))
        {
            return Result.Success("invalid");
        }

        var now = clock.UtcNow;
        if (await links.WasUsedAsync(ResetLinkFingerprint.Create(query.Token), now, cancellationToken))
        {
            return Result.Success("used");
        }

        var user = await users.GetByIdAsync(userId, cancellationToken);
        return Result.Success(user is { Status: UserStatus.Active } &&
            tokens.VerifyToken(query.Token, user.Id, user.PasswordHash, now) ? "valid" : "invalid");
    }
}

internal static class ResetLinkFingerprint
{
    public static string Create(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token.Trim().TrimEnd('='))));
}
