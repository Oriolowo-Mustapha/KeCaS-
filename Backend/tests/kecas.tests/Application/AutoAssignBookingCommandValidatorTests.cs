namespace kecas.tests.Application;

using kecas.application.bookings.AutoAssignBooking;
using kecas.domain.common;

public sealed class AutoAssignBookingCommandValidatorTests
{
    private readonly AutoAssignBookingCommandValidator _validator = new();

    [Fact]
    public void AcceptsVehicleFirstBookingWithoutRouteCode()
    {
        var command = new AutoAssignBookingCommand(
            Guid.NewGuid(), null, 2, VehicleCategory.Keke, DestinationLocation: "Motion Ground / Main Car Park");

        Assert.True(_validator.Validate(command).IsValid);
    }

    [Fact]
    public void AcceptsRouteCodeWithoutVehicleCategory()
    {
        var command = new AutoAssignBookingCommand(Guid.NewGuid(), "KK-GATE-SEN", 2);

        Assert.True(_validator.Validate(command).IsValid);
    }

    [Theory]
    [InlineData(null)]
    [InlineData(" ")]
    public void RejectsBookingWithoutRouteCodeOrVehicleCategory(string? routeCode)
    {
        var command = new AutoAssignBookingCommand(Guid.NewGuid(), routeCode, 2);

        Assert.Contains(_validator.Validate(command).Errors, error => error.PropertyName == "RouteCode");
    }
}
