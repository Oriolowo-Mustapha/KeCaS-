namespace kecas.application.fleet.ListOperators;

using kecas.domain.fleet;

public sealed record ListOperatorsQuery : IQuery<ListOperatorsResponse>;

public sealed record OperatorItem(Guid Id, string Name, string Kind, bool IsActive);

public sealed record ListOperatorsResponse(IReadOnlyList<OperatorItem> Items);

internal sealed class ListOperatorsQueryHandler(IOperatorRepository operatorRepository)
    : IQueryHandler<ListOperatorsQuery, ListOperatorsResponse>
{
    public async Task<Result<ListOperatorsResponse>> Handle(
        ListOperatorsQuery query,
        CancellationToken cancellationToken)
    {
        var operators = await operatorRepository.ListAllAsync(cancellationToken);
        var items = operators
            .Select(o => new OperatorItem(
                o.Id,
                o.Name,
                o.Kind.ToString().ToUpperInvariant(),
                o.IsActive))
            .ToList();

        return Result.Success(new ListOperatorsResponse(items));
    }
}
