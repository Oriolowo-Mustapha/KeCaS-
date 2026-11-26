namespace kecas.application.auth.Register;

using FluentValidation;

internal sealed class RegisterCommandValidator : AbstractValidator<RegisterCommand>
{
    /// <summary>
    /// NFR-04 / §8.2: minimum 10 characters, letters and digits, and a small
    /// blocklist of the most-guessed passwords.
    /// </summary>
    private static readonly string[] CommonPasswords =
    [
        "password", "password1", "password123", "1234567890", "123456789",
        "qwertyuiop", "qwerty123", "abc123456", "iloveyou1", "admin12345",
        "letmein123", "welcome123", "monkey12345", "football10", "princess1",
        "kecas", "kecas12345", "funaab12345", "funaab2026",
    ];

    public RegisterCommandValidator()
    {
        RuleFor(c => c.FullName)
            .NotEmpty()
            .MaximumLength(120);

        RuleFor(c => c.Email)
            .NotEmpty()
            .EmailAddress();

        RuleFor(c => c.Phone)
            .MaximumLength(20)
            .When(c => !string.IsNullOrWhiteSpace(c.Phone));

        RuleFor(c => c.Password)
            .NotEmpty()
            .MinimumLength(10)
            .Matches("[A-Za-z]").WithMessage("The password must contain at least one letter.")
            .Matches("[0-9]").WithMessage("The password must contain at least one digit.")
            .Must(NotBeCommon)
            .WithMessage("The password is too common. Choose something harder to guess.");
    }

    private static bool NotBeCommon(string password) =>
        string.IsNullOrWhiteSpace(password)
        || !CommonPasswords.Contains(password.Trim().ToLowerInvariant());
}
