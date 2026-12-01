using kecas.domain.common;

namespace kecas.tests.Domain;

public sealed class PlateNumberTests
{
    [Theory]
    [InlineData("OGN-421-KA", "OGN421KA")]
    [InlineData("ogn 421 ka", "OGN421KA")]
    [InlineData("ABJ123XY", "ABJ123XY")]
    [InlineData("LAG1234AB", "LAG1234AB")]
    public void Create_ValidNigerianPlate_NormalizesAndSucceeds(string input, string expected)
    {
        var result = PlateNumber.Create(input);

        Assert.True(result.IsSuccess);
        Assert.Equal(expected, result.Value.Value);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("AB12")]
    [InlineData("ABCDEFGHIJ")]
    [InlineData("ABCDEF")]
    [InlineData("1234567")]
    [InlineData("OGN@421")]
    public void Create_InvalidPlate_ReturnsFailure(string input)
    {
        var result = PlateNumber.Create(input);

        Assert.True(result.IsFailure);
    }
}
