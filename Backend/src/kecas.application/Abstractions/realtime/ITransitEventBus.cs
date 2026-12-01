namespace kecas.application.abstractions.realtime;

public sealed record TransitEvent(
    string Topic,
    string EventType,
    string EntityId,
    DateTime OccurredAtUtc);

public interface ITransitEventBus
{
    void Publish(TransitEvent transitEvent);

    IAsyncEnumerable<TransitEvent> SubscribeAsync(CancellationToken cancellationToken);
}
