namespace kecas.application.fleet.CreateVehicle;

using FluentValidation;
using kecas.domain.common;

internal sealed class CreateVehicleCommandValidator : AbstractValidator<CreateVehicleCommand>
{
    public CreateVehicleCommandValidator()
    {
        RuleFor(c => c.Code)
            .MaximumLength(16)
            .Must(code => code!.Contains('-'))
            .WithMessage("A vehicle code must include its category prefix, e.g. KK-014.")
            .When(c => !string.IsNullOrWhiteSpace(c.Code));

        RuleFor(c => c.PlateNumber)
            .NotEmpty()
            .MaximumLength(16)
            .Must(plate => PlateNumber.Create(plate).IsSuccess)
            .WithMessage(c => PlateNumber.Create(c.PlateNumber).Error.Description);

        RuleFor(c => c.Capacity)
            .InclusiveBetween(1, 60);
    }
}
