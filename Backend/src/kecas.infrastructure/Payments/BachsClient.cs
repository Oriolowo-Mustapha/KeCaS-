namespace kecas.infrastructure.Payments;

using System.Globalization;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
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
            customer = new
            {
                email = request.CustomerEmail,
                name = request.CustomerName,
            },
            description = request.Description,
            reference = request.Reference,
            success_url = request.SuccessUrl,
            cancel_url = request.CancelUrl,
            metadata = request.Metadata,
        };

        try
        {
            using var response = await client.PostAsJsonAsync("/v1/checkout-sessions", payload, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning(
                    "Bachs checkout creation returned HTTP {StatusCode} for reference {Reference}",
                    (int)response.StatusCode,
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

    private static string? TryGetString(JsonElement element, string propertyName) =>
        element.TryGetProperty(propertyName, out var prop) && prop.ValueKind == JsonValueKind.String
            ? prop.GetString()
            : null;
}
