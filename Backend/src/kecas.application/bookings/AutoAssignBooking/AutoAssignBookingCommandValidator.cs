namespace kecas.application.bookings.AutoAssignBooking;

using FluentValidation;

internal sealed class AutoAssignBookingCommandValidator : AbstractValidator<AutoAssignBookingCommand>
{
    public AutoAssignBookingCommandValidator()
    {
        RuleFor(c => c.ActorId).NotEmpty();

        RuleFor(c => c.RouteCode)
            .NotEmpty()
            .WithMessage("Choose a vehicle type or provide a route code.")
            .When(c => c.VehicleCategory is null);

        RuleFor(c => c.PartySize)
            .InclusiveBetween(1, 20)
            .WithMessage("Party size must be between 1 and 20.");
    }
}
