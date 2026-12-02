namespace kecas.application.fleet.CreateDriver;

using FluentValidation;

internal sealed class CreateDriverCommandValidator : AbstractValidator<CreateDriverCommand>
{
    public CreateDriverCommandValidator()
    {
        RuleFor(c => c.ActorId)
            .NotEmpty();

        RuleFor(c => c.LicenceNumber)
            .MaximumLength(50)
            .When(c => !string.IsNullOrWhiteSpace(c.LicenceNumber));

        RuleFor(c => c.LicenceExpiry)
            .NotEmpty();

        RuleFor(c => c.Name).MaximumLength(120);
        RuleFor(c => c.Email).MaximumLength(254).EmailAddress()
            .When(c => !string.IsNullOrWhiteSpace(c.Email));
        RuleFor(c => c.Phone).MaximumLength(32);
    }
}
