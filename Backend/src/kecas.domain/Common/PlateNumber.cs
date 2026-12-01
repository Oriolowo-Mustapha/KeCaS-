namespace kecas.domain.common;

/// <summary>
/// A Nigerian plate number, stored upper-case with no spaces (design doc §4.2).
/// </summary>
public sealed record PlateNumber
{
    internal PlateNumber(string value)
    {
        Value = value;
    }

    public string Value { get; }

    public static Result<PlateNumber> Create(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return Result.Failure<PlateNumber>(new Error("PlateNumber.Empty", "A plate number is required."));
        }

        var normalized = value.Trim().ToUpperInvariant().Replace(" ", string.Empty).Replace("-", string.Empty);

        if (!normalized.All(char.IsLetterOrDigit))
        {
            return Result.Failure<PlateNumber>(new Error(
                "PlateNumber.InvalidCharacters",
                "Plate number may only contain letters, digits, spaces, or hyphens (e.g. OGN-421-KA)."));
        }

        if (normalized.Length is < 6 or > 9)
        {
            return Result.Failure<PlateNumber>(new Error(
                "PlateNumber.InvalidLength",
                "Plate number must be 6 to 9 letters and digits (e.g. OGN-421-KA)."));
        }

        if (!normalized.Any(char.IsLetter) || !normalized.Any(char.IsDigit))
        {
            return Result.Failure<PlateNumber>(new Error(
                "PlateNumber.InvalidFormat",
                "Plate number must include both letters and digits (e.g. OGN-421-KA)."));
        }

        return new PlateNumber(normalized);
    }

    public override string ToString() => Value;
}
