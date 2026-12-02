using System.Net;
using System.Text;
using System.Text.Json;
using kecas.application.abstractions.payments;
using kecas.infrastructure.Payments;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using NSubstitute;

namespace kecas.tests.Infrastructure;

public sealed class BachsClientTests
{
    [Theory]
    [InlineData(25000, "250.00")]
    [InlineData(25005, "250.05")]
    public async Task CreateCheckoutSession_SendsNairaAsDecimalString(int amountKobo, string expectedAmount)
    {
        var client = CreateClient(new CheckoutHandler(expectedAmount), NullLogger<BachsClient>.Instance);

        var result = await client.CreateCheckoutSessionAsync(CreateRequest(amountKobo));

        Assert.True(result.IsSuccess, result.IsFailure ? result.Error.Code : null);
        Assert.Equal("chk_test", result.Value.SessionId);
        Assert.Equal("https://checkout.bachs.io/c/test", result.Value.CheckoutUrl);
    }

    [Theory]
    [InlineData("passenger@kecas.test", null)]
    [InlineData("passenger@demo.example.com", null)]
    [InlineData("passenger@localhost", null)]
    [InlineData("kecas-checkout-fixture@gmail.com", "kecas-checkout-fixture@gmail.com")]
    public async Task CreateCheckoutSession_PrefillsOnlyDeliverableDomains(string accountEmail, string? expectedEmail)
    {
        var handler = new CheckoutHandler("250.00", expectedEmail: expectedEmail);
        var client = CreateClient(handler, NullLogger<BachsClient>.Instance);

        var result = await client.CreateCheckoutSessionAsync(CreateRequest(25000) with { CustomerEmail = accountEmail });

        Assert.True(result.IsSuccess, result.IsFailure ? result.Error.Code : null);
    }

    [Theory]
    [InlineData("""{"error_code":"CHECKOUT_HAS_NO_PAYMENT_METHOD","detail":"rider@example.test"}""", "CHECKOUT_HAS_NO_PAYMENT_METHOD")]
    [InlineData("""{"error_code":"rider@example.test"}""", "unavailable")]
    [InlineData("Not JSON", "unavailable")]
    public async Task CreateCheckoutSession_LogsSafeErrorCodeWithoutProviderDetail(string response, string expectedCode)
    {
        var logger = new RecordingLogger();
        var client = CreateClient(new CheckoutHandler("250.00", response), logger);

        var result = await client.CreateCheckoutSessionAsync(CreateRequest(25000));

        Assert.True(result.IsFailure);
        Assert.Equal(BachsClient.GatewayUnavailable, result.Error);
        var message = Assert.Single(logger.Warnings);
        Assert.Contains($"HTTP 400 with error code {expectedCode} for reference BACHS-TEST", message);
        Assert.DoesNotContain("rider@example.test", message);
    }

    private static BachsClient CreateClient(HttpMessageHandler handler, ILogger<BachsClient> logger)
    {
        var factory = Substitute.For<IHttpClientFactory>();
        factory.CreateClient(Arg.Any<string>()).Returns(new HttpClient(handler));
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Bachs:SecretKey"] = "sk_sandbox_test_fixture",
        }).Build();
        var environment = Substitute.For<IHostEnvironment>();
        environment.EnvironmentName.Returns(Environments.Production);
        return new BachsClient(factory, config, environment, logger);
    }

    private static BachsCheckoutRequest CreateRequest(int amountKobo) =>
        new(
            "BACHS-TEST", amountKobo, "NGN", "rider@example.test", "Test Rider", "Test ride",
            "https://kecas.example.test/book?payment=success",
            "https://kecas.example.test/book?payment=cancelled",
            new Dictionary<string, string>());

    private sealed class RecordingLogger : ILogger<BachsClient>
    {
        public List<string> Warnings { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => logLevel == LogLevel.Warning;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            if (IsEnabled(logLevel))
            {
                Warnings.Add(formatter(state, exception));
            }
        }
    }

    private sealed class CheckoutHandler(string expectedAmount, string? rejection = null, string? expectedEmail = null) : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Assert.Equal(HttpMethod.Post, request.Method);
            Assert.Equal("https://sandbox-api.bachs.io/v1/checkout-sessions", request.RequestUri?.ToString());
            using var document = JsonDocument.Parse(await request.Content!.ReadAsStringAsync(cancellationToken));
            var includesCustomer = document.RootElement.TryGetProperty("customer", out var customer);
            if (expectedEmail is null ? includesCustomer
                : !includesCustomer || customer.GetProperty("email").GetString() != expectedEmail)
            {
                return new HttpResponseMessage(HttpStatusCode.BadRequest);
            }

            var pricing = document.RootElement.GetProperty("pricing");
            var amount = pricing.GetProperty("amount");
            if (pricing.GetProperty("currency").GetString() != "NGN"
                || amount.ValueKind != JsonValueKind.String
                || amount.GetString() != expectedAmount)
            {
                return new HttpResponseMessage(HttpStatusCode.UnprocessableEntity);
            }

            return new HttpResponseMessage(rejection is null ? HttpStatusCode.Created : HttpStatusCode.BadRequest)
            {
                Content = new StringContent(
                    rejection ?? """{"checkout_id":"chk_test","checkout_url":"https://checkout.bachs.io/c/test"}""",
                    Encoding.UTF8,
                    "application/json"),
            };
        }
    }
}
