namespace kecas.infrastructure.Payments;

using System.Security.Cryptography;
using System.Text;

/// <summary>
/// Verifies Bachs webhook signatures using HMAC-SHA256 over "{timestamp}.{rawBody}".
/// Supports v1 headers (X-Bachs-Timestamp + X-Bachs-Signature) and v2 (X-Bachs-Signature-V2).
/// </summary>
public static class BachsWebhookVerifier
{
    public const int ToleranceSeconds = 300;

    public static bool Verify(
        string rawBody,
        string? timestampHeader,
        string? signatureHeader,
        string? signatureV2Header,
        string? webhookSecret,
        DateTime nowUtc)
    {
        if (string.IsNullOrWhiteSpace(webhookSecret))
        {
            return false;
        }

        string? timestamp = timestampHeader;
        string? signature = signatureHeader;

        if ((string.IsNullOrWhiteSpace(timestamp) || string.IsNullOrWhiteSpace(signature))
            && !string.IsNullOrWhiteSpace(signatureV2Header))
        {
            foreach (var part in signatureV2Header.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                if (part.StartsWith("t=", StringComparison.OrdinalIgnoreCase))
                {
                    timestamp = part[2..];
                }
                else if (part.StartsWith("v1=", StringComparison.OrdinalIgnoreCase))
                {
                    signature = part[3..];
                }
            }
        }

        if (string.IsNullOrWhiteSpace(timestamp) || string.IsNullOrWhiteSpace(signature))
        {
            return false;
        }

        if (!long.TryParse(timestamp.Trim(), out var tsSeconds))
        {
            return false;
        }

        var nowSeconds = new DateTimeOffset(nowUtc).ToUnixTimeSeconds();
        if (Math.Abs(nowSeconds - tsSeconds) > ToleranceSeconds)
        {
            return false;
        }

        var payloadToSign = $"{timestamp.Trim()}.{rawBody}";
        var keyBytes = Encoding.UTF8.GetBytes(webhookSecret);
        var computed = HMACSHA256.HashData(keyBytes, Encoding.UTF8.GetBytes(payloadToSign));
        var expectedHex = Convert.ToHexStringLower(computed);

        var actualBytes = Encoding.UTF8.GetBytes(signature.Trim().ToLowerInvariant());
        var expectedBytes = Encoding.UTF8.GetBytes(expectedHex);

        return actualBytes.Length == expectedBytes.Length
            && CryptographicOperations.FixedTimeEquals(actualBytes, expectedBytes);
    }
}
