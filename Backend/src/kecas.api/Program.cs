using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using kecas.api;
using kecas.api.Endpoints;
using kecas.application;
using kecas.infrastructure;
using kecas.infrastructure.Configuration;
using kecas.infrastructure.Seeding;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.OpenApi;
using Serilog;
using Serilog.Events;

// All environment variables load from the repo-root .env file.
// Real environment variables take precedence over .env values.
DotEnv.Load();

// `dotnet run --project src/kecas.api -- seed`: apply migrations and insert
// the seed data (Appendix A + §8.1), then exit. Never starts the web server.
if (args.Contains("seed"))
{
    await SeedRunner.RunAsync();
    return;
}

if (args.Contains("reset-data"))
{
    await DatabaseResetRunner.RunAsync();
    return;
}

// NFR-05: rewrite legacy plaintext licence numbers as AES-256-GCM ciphertext.
if (args.Contains("encrypt-licences"))
{
    await LicenceEncryptionRunner.RunAsync();
    return;
}

// Read-only status check of licence encryption (no DB writes).
if (args.Contains("check-licences"))
{
    await LicenceEncryptionRunner.CheckAsync();
    return;
}

var builder = WebApplication.CreateBuilder(args);

var portEnv = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(portEnv) && int.TryParse(portEnv, out var port))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
}

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});

// §11.4: structured logs with request IDs; no sensitive values in logs.
Log.Logger = new LoggerConfiguration()
    .MinimumLevel.Information()
    .MinimumLevel.Override("Microsoft.EntityFrameworkCore", LogEventLevel.Warning)
    .Enrich.FromLogContext()
    .WriteTo.Console()
    .CreateLogger();

builder.Host.UseSerilog();

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

// Enums travel as SCREAMING_SNAKE words matching the design doc storage
// values: KEKE, CAB, SHUTTLE, IN_PROGRESS, PENDING_APPROVAL, AUTO, ...
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(
        new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseUpper));
});

// Swagger UI for exploring and testing the endpoints while the team builds.
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "KeCaS API",
        Version = "v1",
        Description = "Keke, Cab and Shuttle Transportation Management System (FUNAAB). "
            + "Base path /api/v1 (design doc §6.1).",
    });
});

builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

// §8.2: plate verification is rate limited to 20 requests per hour per IP
// so nobody can scrape the vehicle registry (DD-12). Rejections are 429.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("verify-vehicle", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 20,
                Window = TimeSpan.FromHours(1),
                QueueLimit = 0,
            }));
    options.AddPolicy("auth-register", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromHours(1),
                QueueLimit = 0,
            }));
    options.AddPolicy("auth-login", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(15),
                QueueLimit = 0,
            }));
    options.AddPolicy("auth-reset", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(15),
                QueueLimit = 0,
            }));
    options.OnRejected = async (rejectContext, cancellationToken) =>
    {
        rejectContext.HttpContext.Response.StatusCode =
            StatusCodes.Status429TooManyRequests;
        await rejectContext.HttpContext.RequestServices
            .GetRequiredService<IProblemDetailsService>()
            .TryWriteAsync(new ProblemDetailsContext
            {
                HttpContext = rejectContext.HttpContext,
                ProblemDetails = new ProblemDetails
                {
                    Status = StatusCodes.Status429TooManyRequests,
                    Title = "Too many requests. Try again later.",
                    Extensions = new Dictionary<string, object?>
                    {
                        ["code"] = "RateLimiter.Limited",
                    },
                },
            });
    };
});

// DD-10: public GET responses are cached 60 seconds so cheap phones on weak
// connections get cheap, fast reads while staff data stays live.
builder.Services.AddOutputCache(options =>
{
    options.AddPolicy("public60", policy => policy
        .Expire(TimeSpan.FromSeconds(60))
        .SetVaryByRouteValue("*")
        .SetVaryByQuery("*"));
});

// The Next.js frontend calls the API from another origin (localhost:3000 in
// development) and must carry the session + CSRF cookies, so the configured
// origin is allowed with credentials. Set Cors__WebOrigin in the .env file
// (e.g. the deployed site's URL); localhost:3000 is the development default.
var webOrigins = (builder.Configuration["Cors:WebOrigin"] ?? "http://localhost:3000")
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
builder.Services.AddCors(options =>
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins(webOrigins)
            .AllowCredentials()
            .AllowAnyHeader()
            .AllowAnyMethod()));


var app = builder.Build();

app.UseForwardedHeaders();

app.Use(async (context, next) =>
{
    context.Response.Headers.TryAdd("X-Content-Type-Options", "nosniff");
    context.Response.Headers.TryAdd("X-Frame-Options", "DENY");
    context.Response.Headers.TryAdd("Referrer-Policy", "strict-origin-when-cross-origin");
    if (!app.Environment.IsDevelopment() && context.Request.IsHttps)
    {
        context.Response.Headers.TryAdd("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }

    await next();
});

app.UseSerilogRequestLogging();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/swagger/v1/swagger.json", "KeCaS API v1");
        options.DocumentTitle = "KeCaS API";
    });
}

app.UseExceptionHandler();

// Browser origins (Next.js dev server, the deployed site) get CORS headers
// before anything that could short-circuit a preflight (including HTTPS redirection).
app.UseCors();

if (!app.Environment.IsDevelopment())
{
    app.UseHttpsRedirection();
}

// §8.2 / NFR-03: CSRF double-submit token on state-changing requests.
app.UseMiddleware<CsrfMiddleware>();

// DD-12: the 20-per-hour-per-IP plate-check limit lives in the limiter above.
app.UseRateLimiter();

// The cache policy only touches the anonymous /public endpoints.
app.UseOutputCache();

// §11.4: /healthz checks the API and the database.
app.MapHealthChecks("/healthz");

app.MapVehicleEndpoints();

app.MapAuthEndpoints();

app.MapUserEndpoints();

app.MapDriverEndpoints();

app.MapAuditEndpoints();

app.MapNetworkEndpoints();

app.MapFareEndpoints();

app.MapShiftEndpoints();

app.MapTripEndpoints();

app.MapNoticeEndpoints();

app.MapBookingEndpoints();

app.MapPaymentEndpoints();
app.MapReportEndpoints();

app.MapFeedbackEndpoints();

app.MapPublicEndpoints();

app.MapEventEndpoints();

app.Run();
