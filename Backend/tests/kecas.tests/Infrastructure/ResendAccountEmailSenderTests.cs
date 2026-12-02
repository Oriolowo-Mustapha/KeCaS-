using System.Net;
using System.Text.Json;
using kecas.infrastructure.Authentication;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using NSubstitute;

namespace kecas.tests.Infrastructure;

public sealed class ResendAccountEmailSenderTests
{
    [Theory]
    [InlineData(HttpStatusCode.OK, true, true, "Your KeCaS driver account", "Set your password")]
    [InlineData(HttpStatusCode.Forbidden, false, true, "Your KeCaS driver account", "Set your password")]
    [InlineData(HttpStatusCode.OK, true, false, "Reset your KeCaS password", "Reset your password")]
    public async Task AccountEmail_SendsSignInAddressAndEncodedPasswordLink(
        HttpStatusCode status, bool expected, bool driverWelcome, string subject, string linkLabel)
    {
        var factory = Substitute.For<IHttpClientFactory>();
        factory.CreateClient(Arg.Any<string>()).Returns(new HttpClient(new EmailHandler(status, subject, linkLabel)));
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Resend:ApiKey"] = "fixture-key",
            ["Resend:SenderEmail"] = "welcome@example.test",
            ["Resend:FrontendUrl"] = "https://kecas.example.test/ignored-path",
        }).Build();
        var environment = Substitute.For<IHostEnvironment>();
        environment.EnvironmentName.Returns(Environments.Development);
        var sender = new ResendAccountEmailSender(factory, config, environment, NullLogger<ResendAccountEmailSender>.Instance);

        Assert.Equal(expected, await sender.SendAsync("driver@example.test", "Test Driver", "token+/?",
            driverWelcome, CancellationToken.None));
    }

    private sealed class EmailHandler(HttpStatusCode status, string subject, string linkLabel) : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Assert.Equal(HttpMethod.Post, request.Method);
            Assert.Equal("https://api.resend.com/emails", request.RequestUri?.AbsoluteUri);
            Assert.Equal("Bearer fixture-key", request.Headers.Authorization?.ToString());
            using var content = JsonDocument.Parse(await request.Content!.ReadAsStringAsync(cancellationToken));
            var message = content.RootElement;
            Assert.Equal("KeCaS <welcome@example.test>", message.GetProperty("from").GetString());
            Assert.Equal("driver@example.test", message.GetProperty("to")[0].GetString());
            Assert.Equal(subject, message.GetProperty("subject").GetString());
            var body = message.GetProperty("text").GetString();
            Assert.Contains("Your KeCaS sign-in email is driver@example.test", body);
            Assert.Contains("https://kecas.example.test/signin", body);
            Assert.Contains($"{linkLabel}: https://kecas.example.test/reset-password?token=token%2B%2F%3F", body);
            return new HttpResponseMessage(status);
        }
    }
}
