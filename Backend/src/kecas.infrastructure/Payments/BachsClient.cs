namespace kecas.infrastructure.Payments;

using System.Globalization;
using System.Net.Mail;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using kecas.application.abstractions.payments;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

internal sealed class BachsClient(
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    IHostEnvironment environment,
    ILogger<BachsClient> logger)
    : IBachsClient
{
    private static readonly JsonSerializerOptions CheckoutJsonOptions = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    public static readonly Error GatewayNotConfigured = new(
        "Payments.GatewayNotConfigured",
        "Bachs payment gateway is not configured.");

    public static readonly Error GatewayUnavailable = new(
        "Payments.GatewayUnavailable",
        "Could not create a Bachs checkout session right now.");

    public async Task<Result<BachsCheckoutSession>> CreateCheckoutSessionAsync(
        BachsCheckoutRequest request,
        CancellationToken cancellationToken = default)
    {
        var secretKey = configuration["Bachs:SecretKey"];
        var allowDemo = environment.IsDevelopment() || configuration.GetValue<bool>("Bachs:AllowDemoSimulation");

        if (string.IsNullOrWhiteSpace(secretKey))
        {
            if (allowDemo)
            {
                return Result.Success(new BachsCheckoutSession(
                    "sim_" + request.Reference,
                    $"/book?payment_demo={Uri.EscapeDataString(request.Reference)}",
                    IsSimulated: true));
            }

            return Result.Failure<BachsCheckoutSession>(GatewayNotConfigured);
        }

        var configuredBase = configuration["Bachs:BaseUrl"];
        var baseUrl = !string.IsNullOrWhiteSpace(configuredBase)
            ? configuredBase.TrimEnd('/')
            : secretKey.StartsWith("sk_live_", StringComparison.Ordinal)
                ? "https://api.bachs.io"
                : "https://sandbox-api.bachs.io";

        using var client = httpClientFactory.CreateClient();
        client.BaseAddress = new Uri(baseUrl);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", secretKey);

        var payload = new
        {
            pricing = new
            {
                amount = (request.AmountKobo / 100m).ToString("F2", CultureInfo.InvariantCulture),
                currency = request.Currency,
            },
            customer = CanPrefillCustomer(request.CustomerEmail) ? new
            {
                email = request.CustomerEmail,
                name = request.CustomerName,
            } : null,
            description = request.Description,
            reference = request.Reference,
            success_url = request.SuccessUrl,
            cancel_url = request.CancelUrl,
            metadata = request.Metadata,
        };

        try
        {
            using var response = await client.PostAsJsonAsync(
                "/v1/checkout-sessions", payload, CheckoutJsonOptions, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                var providerErrorCode = await ReadErrorCodeAsync(response.Content, cancellationToken);
                logger.LogWarning(
                    "Bachs checkout creation returned HTTP {StatusCode} with error code {ProviderErrorCode} for reference {Reference}",
                    (int)response.StatusCode,
                    providerErrorCode ?? "unavailable",
                    request.Reference);
                return Result.Failure<BachsCheckoutSession>(GatewayUnavailable);
            }

            using var doc = await JsonDocument.ParseAsync(
                await response.Content.ReadAsStreamAsync(cancellationToken),
                cancellationToken: cancellationToken);

            var root = doc.RootElement;
            var data = root.TryGetProperty("data", out var dataProp) && dataProp.ValueKind == JsonValueKind.Object
                ? dataProp
                : root;

            var checkoutUrl = TryGetString(data, "checkout_url")
                ?? TryGetString(data, "url")
                ?? TryGetString(root, "checkout_url");
            var sessionId = TryGetString(data, "checkout_id")
                ?? TryGetString(data, "id")
                ?? TryGetString(root, "checkout_id")
                ?? TryGetString(root, "id")
                ?? request.Reference;

            if (string.IsNullOrWhiteSpace(checkoutUrl))
            {
                return Result.Failure<BachsCheckoutSession>(GatewayUnavailable);
            }

            return Result.Success(new BachsCheckoutSession(sessionId, checkoutUrl, IsSimulated: false));
        }
        catch
        {
            return Result.Failure<BachsCheckoutSession>(GatewayUnavailable);
        }
    }

    private static bool CanPrefillCustomer(string email)
    {
        if (!MailAddress.TryCreate(email, out var address))
        {
            return false;
        }

        var domain = address.Host.TrimEnd('.').ToLowerInvariant();
        var lastDot = domain.LastIndexOf('.');
        if (lastDot < 0 || domain.StartsWith('['))
        {
            return false;
        }

        var topLevelDomain = domain[(lastDot + 1)..];
        return topLevelDomain is not ("test" or "example" or "invalid" or "localhost" or "local" or "internal" or "onion")
            && domain is not ("example.com" or "example.net" or "example.org")
            && !domain.EndsWith(".example.com", StringComparison.Ordinal)
            && !domain.EndsWith(".example.net", StringComparison.Ordinal)
            && !domain.EndsWith(".example.org", StringComparison.Ordinal);
    }

    private static async Task<string?> ReadErrorCodeAsync(HttpContent content, CancellationToken cancellationToken)
    {
        try
        {
            using var document = await JsonDocument.ParseAsync(
                await content.ReadAsStreamAsync(cancellationToken),
                cancellationToken: cancellationToken);
            var errorCode = TryGetString(document.RootElement, "error_code");
            return errorCode is { Length: > 0 and <= 80 }
                && errorCode.All(character => char.IsAsciiLetterUpper(character) || char.IsAsciiDigit(character) || character == '_')
                ? errorCode
                : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string? TryGetString(JsonElement element, string propertyName) =>
        element.ValueKind == JsonValueKind.Object
            && element.TryGetProperty(propertyName, out var prop) && prop.ValueKind == JsonValueKind.String
            ? prop.GetString()
            : null;
}
