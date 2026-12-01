using kecas.application.abstractions.realtime;
using kecas.infrastructure.Realtime;

namespace kecas.tests.Infrastructure;

public sealed class TransitEventBusTests
{
    [Fact]
    public async Task Publish_DeliversEventToActiveSubscriber()
    {
        var bus = new InMemoryTransitEventBus();
        using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(2));

        var enumerator = bus.SubscribeAsync(cts.Token).GetAsyncEnumerator(cts.Token);
        var moveTask = enumerator.MoveNextAsync().AsTask();

        var expected = new TransitEvent("bookings", "booking.confirmed", "bkg-1", DateTime.UtcNow);
        bus.Publish(expected);

        Assert.True(await moveTask);
        Assert.Equal(expected, enumerator.Current);

        await cts.CancelAsync();
        await enumerator.DisposeAsync();
    }
}
