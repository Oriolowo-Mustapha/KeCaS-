namespace kecas.application.shifts.ListMyShifts;

using kecas.application.shifts.ListShifts;

public sealed record ListMyShiftsQuery(
    Guid ActorId,
    int Page,
    int PageSize,
    bool? OpenOnly) : IQuery<ListShiftsResponse>;
