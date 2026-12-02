namespace kecas.infrastructure.Authentication;

using System.Net.Http.Headers;
using System.Net.Http.Json;
using kecas.application.abstractions.authentication;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

internal sealed class ResendAccountEmailSender(
    IHttpClientFactory clientFactory,
    IConfiguration configuration,
    IHostEnvironment environment,
    ILogger<ResendAccountEmailSender> logger) : IAccountEmailSender
{
    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(configuration["Resend:ApiKey"])
        && !string.IsNullOrWhiteSpace(configuration["Resend:SenderEmail"])
        && FrontendOrigin() is not null
        && (environment.IsDevelopment() || Environment.GetEnvironmentVariable("Security__Reset_Key") is { Length: >= 32 });

    public async Task<bool> SendAsync(string email, string name, string? setupToken, bool driverWelcome,
        CancellationToken cancellationToken)
    {
        if (!IsConfigured)
        {
            return false;
        }

        var origin = FrontendOrigin();
        var signIn = $"{origin}/signin";
        var resetLink = setupToken is null ? null : $"{origin}/reset-password?token={Uri.EscapeDataString(setupToken)}";
        var subject = driverWelcome ? "Your KeCaS driver account" : "Reset your KeCaS password";
        var instructions = resetLink is null
            ? "Sign in with your existing password."
            : $"{(driverWelcome ? "Set your password" : "Reset your password")}: {resetLink}\nThis link expires in 15 minutes. If it expires, request a new one from the sign-in page.";
        var message = $"Hello {name},\n\nYour KeCaS sign-in email is {email}.\n{instructions}\n\nSign in: {signIn}";

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", configuration["Resend:ApiKey"]);
        var senderName = configuration["Resend:SenderName"];
        var senderEmail = configuration["Resend:SenderEmail"];
        var from = $"{(string.IsNullOrWhiteSpace(senderName) ? "KeCaS" : senderName)} <{senderEmail}>";
        request.Content = JsonContent.Create(new
        {
            from,
            to = new[] { email },
            subject,
            text = message,
        });

        using var client = clientFactory.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(10);
        try
        {
            using var response = await client.SendAsync(request, cancellationToken);
            if (response.IsSuccessStatusCode) return true;
            logger.LogWarning("Resend rejected an account email with HTTP {StatusCode}.", (int)response.StatusCode);
        }
        catch (HttpRequestException)
        {
            logger.LogWarning("Resend could not be reached to send an account email.");
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning("Resend timed out while sending an account email.");
        }

        return false;
    }

    private string? FrontendOrigin() =>
        Uri.TryCreate(configuration["Resend:FrontendUrl"], UriKind.Absolute, out var uri)
        && uri.Scheme == Uri.UriSchemeHttps && string.IsNullOrEmpty(uri.UserInfo)
            ? uri.GetLeftPart(UriPartial.Authority)
            : null;
}
