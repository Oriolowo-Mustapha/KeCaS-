using kecas.application.auth.Register;

namespace kecas.tests.Application;

public sealed class RegisterCommandValidatorTests
{
    private readonly RegisterCommandValidator _validator = new();

    [Fact]
    public void Validate_ValidCommand_Passes()
    {
        var command = new RegisterCommand(
            "Oluwaseun Adeyemi",
            "seun@funaab.edu.ng",
            "CampusTransit2026!",
            "+2348012345678");

        var result = _validator.Validate(command);

        Assert.True(result.IsValid);
    }

    [Theory]
    [InlineData("", "user@funaab.edu.ng", "StrongPass12")]
    [InlineData("Valid Name", "not-an-email", "StrongPass12")]
    [InlineData("Valid Name", "user@funaab.edu.ng", "short1A")]
    [InlineData("Valid Name", "user@funaab.edu.ng", "allletterspassword")]
    [InlineData("Valid Name", "user@funaab.edu.ng", "123456789012")]
    [InlineData("Valid Name", "user@funaab.edu.ng", "kecas12345")]
    [InlineData("Valid Name", "user@funaab.edu.ng", "funaab2026")]
    [InlineData("Valid Name", "user@funaab.edu.ng", "password123")]
    public void Validate_InvalidCommand_Fails(string fullName, string email, string password)
    {
        var command = new RegisterCommand(fullName, email, password);

        var result = _validator.Validate(command);

        Assert.False(result.IsValid);
    }
}
