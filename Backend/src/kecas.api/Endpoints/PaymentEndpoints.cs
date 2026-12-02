namespace kecas.api.Endpoints;

using System.Text.Json;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.messaging;
using kecas.application.abstractions.realtime;
using kecas.application.payments.CreateBachsCheckout;
using kecas.application.payments.ListMyPayments;
using kecas.application.payments.ListPayments;
using kecas.application.payments.ProcessBachsWebhook;
using kecas.application.payments.RecordPayment;
using kecas.domain.abstractions;
using kecas.domain.payments;
using kecas.infrastructure.Payments;
using MediatR;
using Microsoft.AspNetCore.Mvc;

/// <summary>
/// Payment record endpoints (FR-18, DD-08), behind FeatureFlags:Payments.
/// Records only — the money moves outside the system (cash, transfer, POS).
/// </summary>
public static class PaymentEndpoints
{
    public static IEndpointRouteBuilder MapPaymentEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/v1/payments")
            .WithTags("Payments")
            .RequireFeature("Payments");

        // FR-18: record a payment that happened outside the system.
        group.MapPost("", async (
            RecordPaymentRequest request,
            ISender sender,
            ITransitEventBus eventBus,
            HttpContext http,
            CancellationToken cancellationToken) =>
        {
            var actor = RequirePermissionFilter.Principal(http);
            var result = await sender.Send(
                new RecordPaymentCommand(
                    actor.Id,
                    request.BookingId,
                    request.TripId,
                    request.AmountKobo,
                    request.Method,
                    request.Status,
                    request.Reference),
                cancellationToken);

            if (result.IsSuccess)
            {
                eventBus.Publish(new TransitEvent("payments", "payment.recorded", result.Value.ToString(), DateTime.UtcNow));
                return Results.Created($"/api/v1/payments/{result.Value}", new { id = result.Value });
            }

            return PaymentEndpoints.ErrorToProblem(result.Error);
        })
        .RequirePermission("payments:record")
        .Produces(StatusCodes.Status201Created)
        .ProducesProblem(StatusCodes.Status404NotFound)
        .ProducesProblem(StatusCodes.Status422UnprocessableEntity);

        // FR-18: the payment ledger with filters.
        group.MapGet("", async (
            ISender sender,
            CancellationToken cancellationToken,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 20,
            [FromQuery] string? status = null,
            [FromQuery] Guid? bookingId = null,
            [FromQuery] Guid? tripId = null) =>
        {
            var result = await sender.Send(
                new ListPaymentsQuery(
                    page,
                    pageSize,
                    EnumQueryParser.Parse<PaymentStatus>(status),
                    bookingId,
                    tripId),
                cancellationToken);

            return result.IsSuccess
                ? Results.Ok(result.Value)
                : PaymentEndpoints.ErrorToProblem(result.Error);
        })
        .RequirePermission("payments:record")
        .Produces(StatusCodes.Status200OK);

        // Passenger's own payment receipts.
        group.MapGet("/mine", async (
            ISender sender,
            HttpContext http,
            CancellationToken cancellationToken) =>
        {
            var actor = RequirePermissionFilter.Principal(http);
            var result = await sender.Send(new ListMyPaymentsQuery(actor.Id), cancellationToken);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : PaymentEndpoints.ErrorToProblem(result.Error);
        })
        .RequireRole("PASSENGER")
        .Produces<IReadOnlyList<MyPaymentItem>>(StatusCodes.Status200OK);

        // Initiate a Bachs hosted checkout session for a passenger booking.
        group.MapPost("/bachs/checkout", async (
            CreateBachsCheckoutRequest request,
            ISender sender,
            HttpContext http,
            CancellationToken cancellationToken) =>
        {
            var actor = RequirePermissionFilter.Principal(http);
            var origin = http.Request.Headers.Origin.FirstOrDefault()
                ?? $"{http.Request.Scheme}://{http.Request.Host}";

            var result = await sender.Send(
                new CreateBachsCheckoutCommand(actor.Id, request.BookingId, origin),
                cancellationToken);

            return result.IsSuccess
                ? Results.Ok(result.Value)
                : PaymentEndpoints.ErrorToProblem(result.Error);
        })
        .RequireRole("PASSENGER")
        .Produces<CreateBachsCheckoutResponse>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status403Forbidden)
        .ProducesProblem(StatusCodes.Status404NotFound)
        .ProducesProblem(StatusCodes.Status422UnprocessableEntity);

        // Bachs signed webhook (HMAC-SHA256 verified against raw body).
        group.MapPost("/bachs/webhook", async (
            ISender sender,
            ITransitEventBus eventBus,
            IConfiguration configuration,
            IDateTimeProvider dateTimeProvider,
            HttpContext http,
            CancellationToken cancellationToken) =>
        {
            using var reader = new StreamReader(http.Request.Body);
            var rawBody = await reader.ReadToEndAsync(cancellationToken);

            var valid = BachsWebhookVerifier.Verify(
                rawBody,
                http.Request.Headers["X-Bachs-Timestamp"].FirstOrDefault(),
                http.Request.Headers["X-Bachs-Signature"].FirstOrDefault(),
                http.Request.Headers["X-Bachs-Signature-V2"].FirstOrDefault(),
                configuration["Bachs:WebhookSecret"],
                dateTimeProvider.UtcNow);

            if (!valid)
            {
                return Results.Unauthorized();
            }

            using var doc = JsonDocument.Parse(rawBody);
            var root = doc.RootElement;
            var eventType = root.TryGetProperty("type", out var typeProp) && typeProp.ValueKind == JsonValueKind.String
                ? typeProp.GetString() ?? string.Empty
                : string.Empty;

            var data = root.TryGetProperty("data", out var dataProp) && dataProp.ValueKind == JsonValueKind.Object
                ? dataProp
                : root;
            if (eventType.Equals("checkout.completed", StringComparison.OrdinalIgnoreCase)
                && (!data.TryGetProperty("payment_status", out var paymentStatus)
                    || paymentStatus.ValueKind != JsonValueKind.String
                    || !string.Equals(paymentStatus.GetString(), "paid", StringComparison.OrdinalIgnoreCase)))
            {
                return Results.Ok(new { received = true });
            }


            var reference = data.TryGetProperty("reference", out var refProp) && refProp.ValueKind == JsonValueKind.String
                ? refProp.GetString()
                : null;

            Guid? paymentId = null;
            if (data.TryGetProperty("metadata", out var metaProp) && metaProp.ValueKind == JsonValueKind.Object)
            {
                if (reference is null && metaProp.TryGetProperty("reference", out var mRef) && mRef.ValueKind == JsonValueKind.String)
                {
                    reference = mRef.GetString();
                }

                if (metaProp.TryGetProperty("paymentId", out var mPid)
                    && mPid.ValueKind == JsonValueKind.String
                    && Guid.TryParse(mPid.GetString(), out var parsedPid))
                {
                    paymentId = parsedPid;
                }
            }

            var result = await sender.Send(
                new ProcessBachsWebhookCommand(eventType, reference, paymentId),
                cancellationToken);

            if (result.IsSuccess && result.Value is { } updated)
            {
                eventBus.Publish(new TransitEvent(
                    "payments",
                    $"payment.{updated.Status.ToLowerInvariant()}",
                    updated.PaymentId.ToString(),
                    DateTime.UtcNow));
            }

            return Results.Ok(new { received = true });
        })
        .AllowAnonymous()
        .Produces(StatusCodes.Status200OK)
        .Produces(StatusCodes.Status401Unauthorized);

        // Development / demo helper when Bachs keys are not configured.
        group.MapPost("/bachs/simulate-complete", async (
            SimulateBachsPaymentRequest request,
            ISender sender,
            ITransitEventBus eventBus,
            IHostEnvironment env,
            IConfiguration configuration,
            CancellationToken cancellationToken) =>
        {
            if (!env.IsDevelopment() && !configuration.GetValue<bool>("Bachs:AllowDemoSimulation"))
            {
                return Results.NotFound();
            }

            var result = await sender.Send(
                new ProcessBachsWebhookCommand("checkout.completed", request.Reference),
                cancellationToken);

            if (result.IsSuccess && result.Value is { } updated)
            {
                eventBus.Publish(new TransitEvent("payments", "payment.successful", updated.PaymentId.ToString(), DateTime.UtcNow));
                return Results.Ok(updated);
            }

            return Results.NotFound();
        })
        .RequireRole("PASSENGER")
        .Produces(StatusCodes.Status200OK)
        .Produces(StatusCodes.Status404NotFound);

        return app;
    }

    internal static IResult ErrorToProblem(Error error) =>
        VehicleEndpoints.ErrorToProblem(error);
}

public sealed record RecordPaymentRequest(
    Guid? BookingId,
    Guid? TripId,
    int AmountKobo,
    PaymentMethod Method,
    PaymentStatus Status,
    string? Reference);

public sealed record CreateBachsCheckoutRequest(Guid BookingId);

public sealed record SimulateBachsPaymentRequest(string Reference);
