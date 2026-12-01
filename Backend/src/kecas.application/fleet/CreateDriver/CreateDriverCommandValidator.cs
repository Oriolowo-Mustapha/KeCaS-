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
    }
}
