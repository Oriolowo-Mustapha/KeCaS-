namespace kecas.api.Endpoints;

using kecas.application.abstractions.messaging;
using kecas.application.auth.ChangePassword;
using kecas.application.auth.CurrentUser;
using kecas.application.auth.ForgotPassword;
using kecas.application.auth.Login;
using kecas.application.auth.Logout;
using kecas.application.auth.Register;
using kecas.application.auth.ResetPassword;
using MediatR;

/// <summary>
/// FR-01 auth module: /auth/register, /auth/login, /auth/logout, /auth/me,
/// /auth/change-password. The session travels in an httpOnly, SameSite=Lax
/// cookie (§6.1); only its hash is stored in the database.
/// </summary>
public static class AuthEndpoints
{
    public const string CookieName = "kecas_session";

    private static readonly TimeSpan CookieLifetime = TimeSpan.FromDays(3);

    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/v1/auth")
            .WithTags("Auth");

        group.MapPost("/register", async (
            RegisterRequest request,
            ISender sender,
            HttpContext http,
            CancellationToken cancellationToken) =>
        {
            var result = await sender.Send(
                new RegisterCommand(request.FullName, request.Email, request.Password, request.Phone),
                cancellationToken);
            if (result.IsFailure)
            {
                return VehicleEndpoints.ErrorToProblem(result.Error);
            }

            var user = result.Value;
            SetSessionCookies(http, user.Token);

            return Results.Created($"/api/v1/users/{user.Id}", new
            {
                id = user.Id,
                fullName = user.FullName,
                email = user.Email,
                roles = user.Roles,
                permissions = user.Permissions,
                expiresAtUtc = user.ExpiresAtUtc,
            });
        })
        .AllowAnonymous()
        .RequireRateLimiting("auth-register")
        .Produces(StatusCodes.Status201Created)
        .Produces(StatusCodes.Status400BadRequest)
        .Produces(StatusCodes.Status409Conflict)
        .Produces(StatusCodes.Status422UnprocessableEntity)
        .Produces(StatusCodes.Status429TooManyRequests);

        group.MapPost("/login", async (
            LoginCommand command,
            ISender sender,
            HttpContext http,
            CancellationToken cancellationToken) =>
        {
            var result = await sender.Send(command, cancellationToken);
            if (result.IsFailure)
            {
                return VehicleEndpoints.ErrorToProblem(result.Error);
            }

            var user = result.Value;
            SetSessionCookies(http, user.Token);

            return Results.Ok(new
            {
                id = user.Id,
                fullName = user.FullName,
                email = user.Email,
                roles = user.Roles,
                permissions = user.Permissions,
                expiresAtUtc = user.ExpiresAtUtc,
            });
        })
        .AllowAnonymous()
        .RequireRateLimiting("auth-login")
        .Produces(StatusCodes.Status200OK)
        .Produces(StatusCodes.Status401Unauthorized)
        .Produces(StatusCodes.Status429TooManyRequests);

        group.MapPost("/logout", async (
            ISender sender,
            HttpContext http,
            CancellationToken cancellationToken) =>
        {
            var principal = (SessionPrincipal)http.Items[RequirePermissionFilter.PrincipalKey]!;
            var result = await sender.Send(
                new LogoutCommand(principal.Id, principal.TokenHash), cancellationToken);

            http.Response.Cookies.Delete(CookieName, BuildSessionCookieOptions(http));

            return result.IsSuccess
                ? Results.NoContent()
                : VehicleEndpoints.ErrorToProblem(result.Error);
        })
        .RequireSession()
        .Produces(StatusCodes.Status204NoContent)
        .Produces(StatusCodes.Status401Unauthorized);

        group.MapGet("/me", (HttpContext http) =>
        {
            var principal = (SessionPrincipal)http.Items[RequirePermissionFilter.PrincipalKey]!;
            return Results.Ok(new
            {
                id = principal.Id,
                fullName = principal.FullName,
                email = principal.Email,
                roles = principal.Roles,
                permissions = principal.Permissions,
                expiresAtUtc = principal.ExpiresAtUtc,
            });
        })
        .RequireSession()
        .Produces(StatusCodes.Status200OK)
        .Produces(StatusCodes.Status401Unauthorized);

        group.MapPost("/change-password", async (
            ChangePasswordRequest request,
            ISender sender,
            HttpContext http,
            CancellationToken cancellationToken) =>
        {
            var principal = (SessionPrincipal)http.Items[RequirePermissionFilter.PrincipalKey]!;
            var command = new ChangePasswordCommand(
                principal.Id,
                request.CurrentPassword,
                request.NewPassword,
                principal.TokenHash);

            var result = await sender.Send(command, cancellationToken);
            if (result.IsFailure)
            {
                return VehicleEndpoints.ErrorToProblem(result.Error);
            }

            // The current session stays valid; every other session was revoked.
            return Results.NoContent();
        })
        .RequireSession()
        .Produces(StatusCodes.Status204NoContent)
        .Produces(StatusCodes.Status400BadRequest)
        .Produces(StatusCodes.Status401Unauthorized)
        .Produces(StatusCodes.Status422UnprocessableEntity);

        group.MapPost("/forgot-password", async (
            ForgotPasswordRequest request,
            ISender sender,
            IHostEnvironment env,
            IConfiguration config,
            CancellationToken cancellationToken) =>
        {
            var result = await sender.Send(new ForgotPasswordCommand(request.Email), cancellationToken);
            if (result.IsFailure)
            {
                return VehicleEndpoints.ErrorToProblem(result.Error);
            }

            var returnToken = env.IsDevelopment() || config.GetValue<bool>("Auth:ReturnResetTokenInResponse");
            if (returnToken && !string.IsNullOrEmpty(result.Value.ResetToken))
            {
                return Results.Ok(new
                {
                    message = result.Value.Message,
                    devResetToken = result.Value.ResetToken,
                    devResetUrl = $"/reset-password?token={Uri.EscapeDataString(result.Value.ResetToken)}",
                });
            }

            return Results.Ok(new { message = result.Value.Message });
        })
        .AllowAnonymous()
        .RequireRateLimiting("auth-reset")
        .Produces(StatusCodes.Status200OK)
        .Produces(StatusCodes.Status400BadRequest)
        .Produces(StatusCodes.Status429TooManyRequests);

        group.MapPost("/reset-password", async (
            ResetPasswordRequest request,
            ISender sender,
            CancellationToken cancellationToken) =>
        {
            var result = await sender.Send(
                new ResetPasswordCommand(request.Token, request.NewPassword),
                cancellationToken);
            return result.IsSuccess
                ? Results.NoContent()
                : VehicleEndpoints.ErrorToProblem(result.Error);
        })
        .AllowAnonymous()
        .RequireRateLimiting("auth-reset")
        .Produces(StatusCodes.Status204NoContent)
        .Produces(StatusCodes.Status400BadRequest)
        .Produces(StatusCodes.Status422UnprocessableEntity)
        .Produces(StatusCodes.Status429TooManyRequests);

        return app;
    }

    private static CookieOptions BuildSessionCookieOptions(HttpContext http, TimeSpan? maxAge = null)
    {
        var crossSite = http.RequestServices
            .GetRequiredService<IConfiguration>()
            .GetValue<bool>("Auth:CrossSiteCookies");
        var isHttps = http.Request.IsHttps;

        return new CookieOptions
        {
            HttpOnly = true,
            SameSite = crossSite && isHttps ? SameSiteMode.None : SameSiteMode.Lax,
            // Secure when served over HTTPS; relaxed over plain HTTP for localhost.
            Secure = isHttps,
            MaxAge = maxAge,
            Path = "/",
            IsEssential = true,
        };
    }

    private static void SetSessionCookies(HttpContext http, string token)
    {
        http.Response.Cookies.Append(
            CookieName,
            token,
            BuildSessionCookieOptions(http, CookieLifetime));

        // §8.2: the CSRF token is per-session — rotate it on sign-in or sign-up.
        CsrfMiddleware.AppendTokenCookie(
            http, CsrfMiddleware.NewToken());
    }
}

public sealed record RegisterRequest(string FullName, string Email, string Password, string? Phone);

public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public sealed record ForgotPasswordRequest(string Email);

public sealed record ResetPasswordRequest(string Token, string NewPassword);
