namespace kecas.infrastructure.Authentication;

using System.Security.Cryptography;
using System.Text;
using kecas.application.abstractions.authentication;

/// <summary>
/// Stateless, single-use password reset token signed with HMAC-SHA256.
/// Including the user's current password hash in the MAC ensures that once
/// the password is changed, any outstanding reset token becomes invalid.
/// </summary>
internal sealed class HmacPasswordResetTokenService : IPasswordResetTokenService
{
    public static readonly TimeSpan TokenLifetime = TimeSpan.FromMinutes(15);

    private readonly byte[] _key;

    public HmacPasswordResetTokenService()
    {
        var secret = Environment.GetEnvironmentVariable("Security__Reset_Key")
            ?? Environment.GetEnvironmentVariable("Security__Licence_Key")
            ?? "dev-only-kecas-reset-key";
        _key = SHA256.HashData(Encoding.UTF8.GetBytes("kecas-password-reset-v1:" + secret));
    }

    internal HmacPasswordResetTokenService(byte[] key)
    {
        _key = key;
    }

    public string GenerateToken(Guid userId, string passwordHash, DateTime nowUtc)
    {
        var expiresUnix = new DateTimeOffset(nowUtc.Add(TokenLifetime)).ToUnixTimeSeconds();
        var mac = ComputeMac(userId, expiresUnix, passwordHash);
        var payload = $"{userId:N}|{expiresUnix}|{Base64UrlEncode(mac)}";
        return Base64UrlEncode(Encoding.UTF8.GetBytes(payload));
    }

    public bool TryParseToken(string token, out Guid userId, out long expiresUnix)
    {
        userId = Guid.Empty;
        expiresUnix = 0;

        if (string.IsNullOrWhiteSpace(token))
        {
            return false;
        }

        try
        {
            var decoded = Encoding.UTF8.GetString(Base64UrlDecode(token.Trim()));
            var parts = decoded.Split('|');
            if (parts.Length != 3)
            {
                return false;
            }

            if (!Guid.TryParseExact(parts[0], "N", out userId))
            {
                return false;
            }

            if (!long.TryParse(parts[1], out expiresUnix))
            {
                return false;
            }

            return !string.IsNullOrWhiteSpace(parts[2]);
        }
        catch
        {
            return false;
        }
    }

    public bool VerifyToken(string token, Guid userId, string passwordHash, DateTime nowUtc)
    {
        if (!TryParseToken(token, out var parsedUserId, out var expiresUnix))
        {
            return false;
        }

        if (parsedUserId != userId)
        {
            return false;
        }

        var nowUnix = new DateTimeOffset(nowUtc).ToUnixTimeSeconds();
        if (expiresUnix < nowUnix)
        {
            return false;
        }

        try
        {
            var decoded = Encoding.UTF8.GetString(Base64UrlDecode(token.Trim()));
            var parts = decoded.Split('|');
            if (parts.Length != 3)
            {
                return false;
            }

            var actualMac = Base64UrlDecode(parts[2]);
            var expectedMac = ComputeMac(userId, expiresUnix, passwordHash);
            return CryptographicOperations.FixedTimeEquals(actualMac, expectedMac);
        }
        catch
        {
            return false;
        }
    }

    private byte[] ComputeMac(Guid userId, long expiresUnix, string passwordHash)
    {
        var message = Encoding.UTF8.GetBytes($"{userId:N}|{expiresUnix}|{passwordHash}");
        return HMACSHA256.HashData(_key, message);
    }

    private static string Base64UrlEncode(byte[] data) =>
        Convert.ToBase64String(data)
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');

    private static byte[] Base64UrlDecode(string input)
    {
        var padded = input.Replace('-', '+').Replace('_', '/');
        var mod = padded.Length % 4;
        if (mod == 2) padded += "==";
        else if (mod == 3) padded += "=";
        else if (mod != 0) throw new FormatException("Invalid base64url string.");
        return Convert.FromBase64String(padded);
    }
}
