namespace kecas.application.fleet.ListDrivers;

using kecas.application.abstractions.data;

internal sealed class ListDriversQueryHandler(IDriverRepository driverRepository, IUserRepository userRepository)
    : IQueryHandler<ListDriversQuery, ListDriversResponse>
{
    private const int MaxPageSize = 50;

    public async Task<Result<ListDriversResponse>> Handle(
        ListDriversQuery query,
        CancellationToken cancellationToken)
    {
        var page = Math.Max(1, query.Page);
        var pageSize = Math.Clamp(query.PageSize, 1, MaxPageSize);

        var drivers = await driverRepository.ListAsync(page, pageSize, query.OperatorId, cancellationToken);
        var total = await driverRepository.CountAsync(query.OperatorId, cancellationToken);

        var userIds = drivers.Where(d => d.UserId.HasValue).Select(d => d.UserId!.Value).Distinct().ToList();
        var users = (await userRepository.ListByIdsAsync(userIds, cancellationToken)).ToDictionary(u => u.Id);
        var items = drivers.Select(driver =>
        {
            var user = driver.UserId is { } id ? users.GetValueOrDefault(id) : null;
            return new DriverListItem(driver.Id, driver.UserId, driver.OperatorId,
                LicenceMasker.Mask(driver.LicenceNumber), driver.LicenceExpiry, driver.Status.ToString(),
                driver.Name ?? user?.FullName,
                query.IncludeEmail ? (driver.ContactEmail ?? user?.Email.Value) : null);
        }).ToList();

        return Result.Success(new ListDriversResponse(items, page, pageSize, total));
    }
}
