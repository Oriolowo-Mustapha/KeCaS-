namespace kecas.api.Endpoints;

using System.Text.Json;
using kecas.application.abstractions.realtime;
using Microsoft.AspNetCore.Mvc;

public static class EventEndpoints
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static IEndpointRouteBuilder MapEventEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/v1/events/stream", async (
            HttpContext http,
            ITransitEventBus eventBus,
            [FromQuery] string? topics,
            CancellationToken cancellationToken) =>
        {
            var topicSet = string.IsNullOrWhiteSpace(topics)
                ? null
                : topics.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);

            http.Response.Headers.ContentType = "text/event-stream";
            http.Response.Headers.CacheControl = "no-cache, no-transform";
            http.Response.Headers["X-Accel-Buffering"] = "no";

            await http.Response.WriteAsync(": connected\n\n", cancellationToken);
            await http.Response.Body.FlushAsync(cancellationToken);

            using var heartbeatTimer = new PeriodicTimer(TimeSpan.FromSeconds(25));
            var enumerator = eventBus.SubscribeAsync(cancellationToken).GetAsyncEnumerator(cancellationToken);

            try
            {
                var moveNextTask = enumerator.MoveNextAsync().AsTask();
                var tickTask = heartbeatTimer.WaitForNextTickAsync(cancellationToken).AsTask();

                while (!cancellationToken.IsCancellationRequested)
                {
                    var completed = await Task.WhenAny(moveNextTask, tickTask);
                    if (completed == tickTask)
                    {
                        if (!await tickTask)
                        {
                            break;
                        }

                        await http.Response.WriteAsync(": ping\n\n", cancellationToken);
                        await http.Response.Body.FlushAsync(cancellationToken);
                        tickTask = heartbeatTimer.WaitForNextTickAsync(cancellationToken).AsTask();
                        continue;
                    }

                    if (!await moveNextTask)
                    {
                        break;
                    }

                    var evt = enumerator.Current;
                    if (topicSet is null || topicSet.Contains(evt.Topic))
                    {
                        var json = JsonSerializer.Serialize(evt, JsonOptions);
                        await http.Response.WriteAsync($"event: transit\ndata: {json}\n\n", cancellationToken);
                        await http.Response.Body.FlushAsync(cancellationToken);
                    }

                    moveNextTask = enumerator.MoveNextAsync().AsTask();
                }
            }
            catch (OperationCanceledException)
            {
                // Client disconnected cleanly.
            }
            finally
            {
                await enumerator.DisposeAsync();
            }
        })
        .RequireSession()
        .WithTags("Events");

        return app;
    }
}
