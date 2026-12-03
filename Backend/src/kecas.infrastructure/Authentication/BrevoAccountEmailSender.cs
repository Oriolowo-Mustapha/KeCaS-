namespace kecas.infrastructure.Authentication;

using System.Net;
using System.Net.Http.Json;
using kecas.application.abstractions.authentication;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

internal sealed class BrevoAccountEmailSender(
    IHttpClientFactory clientFactory,
    IConfiguration configuration,
    IHostEnvironment environment,
    ILogger<BrevoAccountEmailSender> logger) : IAccountEmailSender
{
    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(configuration["Brevo:ApiKey"])
        && !string.IsNullOrWhiteSpace(configuration["Brevo:SenderEmail"])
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
        var subject = driverWelcome ? "Your KeCaS driver account" : "Reset your KeCaS password";
        var actionUrl = setupToken is null ? signIn : $"{origin}/reset-password?token={Uri.EscapeDataString(setupToken)}";
        var actionLabel = setupToken is null ? "Sign in" : driverWelcome ? "Set your password" : "Reset your password";
        var instructions = setupToken is null
            ? "Sign in with your existing password."
            : "This link expires in 15 minutes. If it expires, request a new one from the sign-in page.";
        var signInFallback = setupToken is null ? string.Empty : $"\n\nSign in: {signIn}";
        var textContent = $"Hello {name},\n\nYour KeCaS sign-in email is {email}.\n\n{actionLabel}: {actionUrl}\n\n{instructions}{signInFallback}";
        var htmlContent = $"""
            <!doctype html>
            <html lang="en">
              <body style="font-family:Arial,sans-serif;color:#17392f;line-height:1.5">
                <h1 style="font-size:24px">{subject}</h1>
                <p>Hello {WebUtility.HtmlEncode(name)},</p>
                <p>Your KeCaS sign-in email is <strong>{WebUtility.HtmlEncode(email)}</strong>.</p>
                <p><a href="{WebUtility.HtmlEncode(actionUrl)}" style="display:inline-block;background:#17392f;color:#ffffff;padding:12px 20px;border-radius:6px;font-weight:bold;text-decoration:none">{actionLabel}</a></p>
                <p>{instructions}</p>
              </body>
            </html>
            """;

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.brevo.com/v3/smtp/email");
        request.Headers.Add("api-key", configuration["Brevo:ApiKey"]);
        var senderName = configuration["Brevo:SenderName"];
        request.Content = JsonContent.Create(new
        {
            sender = new
            {
                email = configuration["Brevo:SenderEmail"],
                name = string.IsNullOrWhiteSpace(senderName) ? "KeCaS" : senderName,
            },
            to = new[] { new { email, name } },
            subject,
            textContent,
            htmlContent,
        });

        using var client = clientFactory.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(10);
        try
        {
            using var response = await client.SendAsync(request, cancellationToken);
            if (response.IsSuccessStatusCode) return true;
            logger.LogWarning("Brevo rejected an account email with HTTP {StatusCode}.", (int)response.StatusCode);
        }
        catch (HttpRequestException)
        {
            logger.LogWarning("Brevo could not be reached to send an account email.");
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning("Brevo timed out while sending an account email.");
        }

        return false;
    }

    private string? FrontendOrigin() =>
        Uri.TryCreate(configuration["Brevo:FrontendUrl"], UriKind.Absolute, out var uri)
        && uri.Scheme == Uri.UriSchemeHttps && string.IsNullOrEmpty(uri.UserInfo)
            ? uri.GetLeftPart(UriPartial.Authority)
            : null;
}
