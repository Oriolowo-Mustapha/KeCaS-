namespace kecas.application.bookings.AutoAssignBooking;

using FluentValidation;

internal sealed class AutoAssignBookingCommandValidator : AbstractValidator<AutoAssignBookingCommand>
{
    public AutoAssignBookingCommandValidator()
    {
        RuleFor(c => c.ActorId).NotEmpty();

        RuleFor(c => c.RouteCode)
            .NotEmpty()
            .WithMessage("Route code is required.");

        RuleFor(c => c.PartySize)
            .InclusiveBetween(1, 20)
            .WithMessage("Party size must be between 1 and 20.");
    }
}
