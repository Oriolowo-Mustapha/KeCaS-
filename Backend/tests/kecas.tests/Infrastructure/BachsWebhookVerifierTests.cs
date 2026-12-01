using System.Security.Cryptography;
using System.Text;
using kecas.infrastructure.Payments;

namespace kecas.tests.Infrastructure;

public sealed class BachsWebhookVerifierTests
{
    private const string Secret = "whsec_test_secret_12345";

    [Fact]
    public void Verify_V1AndV2Signatures_Valid_Succeeds_AndRejectsTamperedOrStale()
    {
        var now = new DateTime(2026, 12, 1, 15, 0, 0, DateTimeKind.Utc);
        var ts = new DateTimeOffset(now).ToUnixTimeSeconds().ToString();
        const string body = "{\"type\":\"checkout.completed\",\"data\":{\"reference\":\"BACHS-123\"}}";

        var sigBytes = HMACSHA256.HashData(
            Encoding.UTF8.GetBytes(Secret),
            Encoding.UTF8.GetBytes($"{ts}.{body}"));
        var sigHex = Convert.ToHexStringLower(sigBytes);

        // V1 valid
        Assert.True(BachsWebhookVerifier.Verify(body, ts, sigHex, null, Secret, now.AddSeconds(10)));

        // V2 valid
        Assert.True(BachsWebhookVerifier.Verify(body, null, null, $"t={ts},v1={sigHex}", Secret, now.AddSeconds(10)));

        // Tampered body
        Assert.False(BachsWebhookVerifier.Verify(body + " ", ts, sigHex, null, Secret, now.AddSeconds(10)));

        // Stale timestamp (> 300s)
        Assert.False(BachsWebhookVerifier.Verify(body, ts, sigHex, null, Secret, now.AddSeconds(305)));
    }
}
