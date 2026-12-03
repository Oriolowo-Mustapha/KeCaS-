using kecas.application.fleet.ListDrivers;
using kecas.domain.fleet;
using kecas.domain.users;
using NSubstitute;

namespace kecas.tests.Application;

public sealed class ListDriversQueryHandlerTests
{
    [Theory]
    [InlineData(true, "contact@example.test", "contact@example.test")]
    [InlineData(true, null, "login@example.test")]
    [InlineData(false, "contact@example.test", null)]
    public async Task Handle_ExposesEmailOnlyForAuthorizedDriverLists(
        bool includeEmail, string? contactEmail, string? expected)
    {
        var user = User.Create("Test Driver", "login@example.test", "hashed-password").Value;
        var driver = Driver.Create(user.Id, Guid.NewGuid(), "FUNAAB-DRV-123",
            DateOnly.FromDateTime(DateTime.UtcNow.AddYears(1)), contactEmail: contactEmail).Value;
        var driverRepository = Substitute.For<IDriverRepository>();
        driverRepository.ListAsync(1, 20, null, CancellationToken.None).Returns([driver]);
        var userRepository = Substitute.For<IUserRepository>();
        userRepository.ListByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), CancellationToken.None).Returns([user]);
        var handler = new ListDriversQueryHandler(driverRepository, userRepository);

        var result = await handler.Handle(new ListDriversQuery(IncludeEmail: includeEmail), CancellationToken.None);

        var item = Assert.Single(result.Value.Items);
        Assert.Equal("Test Driver", item.Name);
        Assert.Equal(expected, item.Email);
        Assert.NotEqual(driver.LicenceNumber, item.LicenceMasked);
    }
}
