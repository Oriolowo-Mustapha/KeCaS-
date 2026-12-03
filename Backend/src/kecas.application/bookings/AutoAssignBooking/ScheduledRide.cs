namespace kecas.application.bookings.AutoAssignBooking;

using kecas.domain.common;

public sealed class ScheduledRide
{
    private ScheduledRide() { }

    public ScheduledRide(AutoAssignBookingCommand command, VehicleCategory category, DateTime pickupUtc, DateTime now)
    {
        Id = Guid.NewGuid();
        PassengerId = command.ActorId;
        RouteCode = command.RouteCode;
        VehicleCategory = category;
        PartySize = command.PartySize;
        PickupStopId = command.PickupStopId;
        DropoffStopId = command.DropoffStopId;
        DestinationLocation = command.DestinationLocation;
        PickupUtc = pickupUtc;
        CreatedAtUtc = now;
        ExpiresAtUtc = pickupUtc.AddMinutes(15);
    }

    public Guid Id { get; private set; }
    public Guid PassengerId { get; private set; }
    public string? RouteCode { get; private set; }
    public VehicleCategory VehicleCategory { get; private set; }
    public int PartySize { get; private set; }
    public Guid? PickupStopId { get; private set; }
    public Guid? DropoffStopId { get; private set; }
    public string? DestinationLocation { get; private set; }
    public DateTime PickupUtc { get; private set; }
    public DateTime CreatedAtUtc { get; private set; }
    public DateTime ExpiresAtUtc { get; private set; }
    public Guid? BookingId { get; private set; }
    public bool Expired { get; private set; }

    public void Assign(Guid bookingId) => BookingId = bookingId;
    public void Expire() => Expired = true;

    public AutoAssignBookingCommand ToDispatchCommand() => new(PassengerId, RouteCode, PartySize, VehicleCategory,
        PickupStopId, DropoffStopId, DestinationLocation: DestinationLocation, DispatchRequestId: Id);

    public ScheduledRideItem ToItem() => new(Id, VehicleCategory.ToStorageValue(), PartySize, DestinationLocation,
        PickupUtc, ExpiresAtUtc, Expired ? "EXPIRED" : BookingId.HasValue ? "ASSIGNED" : "PENDING");
}

public sealed record ScheduledRideItem(Guid Id, string VehicleCategory, int PartySize, string? DestinationLocation,
    DateTime PickupUtc, DateTime ExpiresAtUtc, string Status);

public interface IScheduledRideStore
{
    Task LockDispatchAsync(CancellationToken cancellationToken);
    Task<ScheduledRide?> GetAsync(Guid id, CancellationToken cancellationToken);
    Task<IReadOnlyList<ScheduledRide>> ListDueAsync(DateTime now, CancellationToken cancellationToken);
    Task<IReadOnlyList<ScheduledRideItem>> ListMineAsync(Guid passengerId, CancellationToken cancellationToken);
    void Add(ScheduledRide request);
}
