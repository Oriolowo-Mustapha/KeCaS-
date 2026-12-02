using System.Net;
using System.Text;
using System.Text.Json;
using kecas.application.abstractions.payments;
using kecas.infrastructure.Payments;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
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
        var handler = new CheckoutHandler(expectedAmount);
        var factory = Substitute.For<IHttpClientFactory>();
        factory.CreateClient(Arg.Any<string>()).Returns(new HttpClient(handler));
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Bachs:SecretKey"] = "sk_sandbox_test_fixture",
        }).Build();
        var environment = Substitute.For<IHostEnvironment>();
        environment.EnvironmentName.Returns(Environments.Production);
        var client = new BachsClient(factory, config, environment, NullLogger<BachsClient>.Instance);
        var request = new BachsCheckoutRequest(
            "BACHS-TEST", amountKobo, "NGN", "rider@example.test", "Test Rider", "Test ride",
            "https://kecas.example.test/book?payment=success",
            "https://kecas.example.test/book?payment=cancelled",
            new Dictionary<string, string>());

        var result = await client.CreateCheckoutSessionAsync(request);

        Assert.True(result.IsSuccess, result.IsFailure ? result.Error.Code : null);
        Assert.Equal("chk_test", result.Value.SessionId);
        Assert.Equal("https://checkout.bachs.io/c/test", result.Value.CheckoutUrl);
    }

    private sealed class CheckoutHandler(string expectedAmount) : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Assert.Equal(HttpMethod.Post, request.Method);
            Assert.Equal("https://sandbox-api.bachs.io/v1/checkout-sessions", request.RequestUri?.ToString());
            using var document = JsonDocument.Parse(await request.Content!.ReadAsStringAsync(cancellationToken));
            var pricing = document.RootElement.GetProperty("pricing");
            var amount = pricing.GetProperty("amount");
            if (pricing.GetProperty("currency").GetString() != "NGN"
                || amount.ValueKind != JsonValueKind.String
                || amount.GetString() != expectedAmount)
            {
                return new HttpResponseMessage(HttpStatusCode.UnprocessableEntity);
            }

            return new HttpResponseMessage(HttpStatusCode.Created)
            {
                Content = new StringContent(
                    """{"checkout_id":"chk_test","checkout_url":"https://checkout.bachs.io/c/test"}""",
                    Encoding.UTF8,
                    "application/json"),
            };
        }
    }
}
