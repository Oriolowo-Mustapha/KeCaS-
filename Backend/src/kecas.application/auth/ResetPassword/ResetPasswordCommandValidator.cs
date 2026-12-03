namespace kecas.application.auth.ResetPassword;

using FluentValidation;

internal sealed class ResetPasswordCommandValidator : AbstractValidator<ResetPasswordCommand>
{
    private static readonly string[] CommonPasswords =
    [
        "password", "password1", "password123", "1234567890", "123456789",
        "qwertyuiop", "qwerty123", "abc123456", "iloveyou1", "admin12345",
        "letmein123", "welcome123", "monkey12345", "football10", "princess1",
        "kecas", "kecas12345", "funaab12345", "funaab2026",
    ];

    public ResetPasswordCommandValidator()
    {
        RuleFor(c => c.Token)
            .NotEmpty()
            .MaximumLength(512);

        RuleFor(c => c.NewPassword)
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
