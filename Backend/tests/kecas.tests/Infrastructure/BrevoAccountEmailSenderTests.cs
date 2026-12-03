using System.Net;
using System.Text.Json;
using kecas.infrastructure.Authentication;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using NSubstitute;

namespace kecas.tests.Infrastructure;

public sealed class BrevoAccountEmailSenderTests
{
    [Theory]
    [InlineData(HttpStatusCode.Created, true, true, "Your KeCaS driver account", "Set your password", "token+/?")]
    [InlineData(HttpStatusCode.Forbidden, false, true, "Your KeCaS driver account", "Set your password", "token+/?")]
    [InlineData(HttpStatusCode.Created, true, false, "Reset your KeCaS password", "Reset your password", "token+/?")]
    [InlineData(HttpStatusCode.Created, true, true, "Your KeCaS driver account", "Sign in", null)]
    public async Task AccountEmail_SendsHtmlActionButtonAndPlainTextFallback(
        HttpStatusCode status, bool expected, bool driverWelcome, string subject, string linkLabel, string? token)
    {
        var actionUrl = token is null
            ? "https://kecas.example.test/signin"
            : "https://kecas.example.test/reset-password#token=token%2B%2F%3F";
        var factory = Substitute.For<IHttpClientFactory>();
        factory.CreateClient(Arg.Any<string>()).Returns(new HttpClient(new EmailHandler(status, subject, linkLabel, actionUrl)));
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Brevo:ApiKey"] = "fixture-key",
            ["Brevo:SenderEmail"] = "welcome@example.test",
            ["Brevo:FrontendUrl"] = "https://kecas.example.test/ignored-path",
        }).Build();
        var environment = Substitute.For<IHostEnvironment>();
        environment.EnvironmentName.Returns(Environments.Development);
        var sender = new BrevoAccountEmailSender(factory, config, environment, NullLogger<BrevoAccountEmailSender>.Instance);

        Assert.Equal(expected, await sender.SendAsync("driver@example.test", "Test <Driver>", token,
            driverWelcome, CancellationToken.None));
    }

    private sealed class EmailHandler(HttpStatusCode status, string subject, string linkLabel, string actionUrl) : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Assert.Equal(HttpMethod.Post, request.Method);
            Assert.Equal("https://api.brevo.com/v3/smtp/email", request.RequestUri?.AbsoluteUri);
            Assert.Equal("fixture-key", Assert.Single(request.Headers.GetValues("api-key")));
            using var content = JsonDocument.Parse(await request.Content!.ReadAsStringAsync(cancellationToken));
            var message = content.RootElement;
            Assert.Equal("welcome@example.test", message.GetProperty("sender").GetProperty("email").GetString());
            Assert.Equal("KeCaS", message.GetProperty("sender").GetProperty("name").GetString());
            Assert.Equal("driver@example.test", message.GetProperty("to")[0].GetProperty("email").GetString());
            Assert.Equal(subject, message.GetProperty("subject").GetString());
            var body = message.GetProperty("textContent").GetString();
            Assert.Contains("Your KeCaS sign-in email is driver@example.test", body);
            Assert.Contains("https://kecas.example.test/signin", body);
            Assert.Contains($"{linkLabel}: {actionUrl}", body);
            var html = message.GetProperty("htmlContent").GetString();
            Assert.Contains("Test &lt;Driver&gt;", html);
            Assert.DoesNotContain("Test <Driver>", html);
            Assert.Contains($"<a href=\"{actionUrl}\" style=", html);
            Assert.Contains($">{linkLabel}</a>", html);
            return new HttpResponseMessage(status);
        }
    }
}
