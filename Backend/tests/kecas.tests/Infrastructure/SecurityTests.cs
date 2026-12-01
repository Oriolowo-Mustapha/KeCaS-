using kecas.infrastructure.Authentication;
using kecas.infrastructure.Security;

namespace kecas.tests.Infrastructure;

[Collection("EnvVarTests")]
public sealed class SecurityTests
{
    [Fact]
    public void Argon2PasswordHasher_HashAndVerify_Works()
    {
        var hasher = new Argon2PasswordHasher();

        var hash = hasher.Hash("CampusPass2026!");

        Assert.StartsWith("$argon2id$", hash, StringComparison.Ordinal);
        Assert.True(hasher.Verify(hash, "CampusPass2026!"));
        Assert.False(hasher.Verify(hash, "WrongPass2026!"));
        Assert.False(hasher.Verify(string.Empty, "CampusPass2026!"));
    }

    [Fact]
    public void AesGcmLicenceProtector_RoundtripIdempotencyAndValidation_Work()
    {
        const string envVarName = "Security__Licence_Key";
        var original = Environment.GetEnvironmentVariable(envVarName);

        try
        {
            Environment.SetEnvironmentVariable(envVarName, AesGcmLicenceProtector.NewKey());
            var protector = new AesGcmLicenceProtector();

            var encrypted = protector.Encrypt("OGN-12345-AB");
            Assert.StartsWith("enc1:", encrypted, StringComparison.Ordinal);
            Assert.Equal(encrypted, protector.Encrypt(encrypted));
            Assert.Equal("OGN-12345-AB", protector.Decrypt(encrypted));
            Assert.Equal("LEGACY-PLAIN", protector.Decrypt("LEGACY-PLAIN"));

            Environment.SetEnvironmentVariable(envVarName, null);
            Assert.Throws<InvalidOperationException>(() => new AesGcmLicenceProtector());

            Environment.SetEnvironmentVariable(envVarName, Convert.ToBase64String(new byte[16]));
            Assert.Throws<InvalidOperationException>(() => new AesGcmLicenceProtector());
        }
        finally
        {
            Environment.SetEnvironmentVariable(envVarName, original);
        }
    }
}
