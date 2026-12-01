namespace kecas.application.fares.CreateFare;

using System.Text.Json;
using kecas.application.abstractions.clock;
using kecas.application.abstractions.data;

internal sealed class CreateFareCommandHandler(
    IFareRepository fareRepository,
    IRouteRepository routeRepository,
    IZoneRepository zoneRepository,
    IDateTimeProvider dateTimeProvider,
    IAuditWriter auditWriter,
    IUnitOfWork unitOfWork)
    : ICommandHandler<CreateFareCommand, Guid>
{
    public async Task<Result<Guid>> Handle(CreateFareCommand command, CancellationToken cancellationToken)
    {
        if (command.RouteId is { } routeId && routeId != Guid.Empty)
        {
            if (await routeRepository.GetByIdAsync(routeId, cancellationToken) is null)
            {
                return Result.Failure<Guid>(NetworkErrors.RouteNotFound);
            }
        }

        if (command.FromZoneId is { } fromZoneId && fromZoneId != Guid.Empty
            && await zoneRepository.GetByIdAsync(fromZoneId, cancellationToken) is null)
        {
            return Result.Failure<Guid>(NetworkErrors.ZoneNotFound);
        }

        if (command.ToZoneId is { } toZoneId && toZoneId != Guid.Empty
            && await zoneRepository.GetByIdAsync(toZoneId, cancellationToken) is null)
        {
            return Result.Failure<Guid>(NetworkErrors.ZoneNotFound);
        }

        if (command.PublishImmediately && command.CanApproveFares)
        {
            var isCategoryOnly = (command.RouteId is null || command.RouteId == Guid.Empty)
                && (command.FromZoneId is null || command.FromZoneId == Guid.Empty)
                && (command.ToZoneId is null || command.ToZoneId == Guid.Empty)
                && command.Category is not null;

            var supersededFare = isCategoryOnly
                ? await fareRepository.FindPublishedForCategoryAsync(command.Category!.Value, command.LocationLabel, cancellationToken)
                : await fareRepository.FindPublishedForScopeAsync(
                    command.RouteId, command.FromZoneId, command.ToZoneId, cancellationToken);

            await unitOfWork.BeginTransactionAsync(cancellationToken);
            try
            {
                if (supersededFare is not null)
                {
                    var supersedeResult = supersededFare.Supersede(command.EffectiveFrom);
                    if (supersedeResult.IsFailure)
                    {
                        await unitOfWork.RollbackTransactionAsync(cancellationToken);
                        return Result.Failure<Guid>(supersedeResult.Error);
                    }

                    auditWriter.Append(
                        command.ActorId,
                        "fare.superseded",
                        "fare",
                        supersededFare.Id.ToString(),
                        before: JsonSerializer.Serialize(new { status = "PUBLISHED" }),
                        after: JsonSerializer.Serialize(new
                        {
                            status = "SUPERSEDED",
                            effectiveTo = supersededFare.EffectiveTo,
                        }));

                    await unitOfWork.SaveChangesAsync(cancellationToken);
                }

                var publishedResult = Fare.CreatePublished(
                    command.RouteId,
                    command.Category,
                    command.FromZoneId,
                    command.ToZoneId,
                    new Money(command.AmountKobo),
                    command.EffectiveFrom,
                    command.ActorId,
                    dateTimeProvider.UtcNow,
                    command.LocationLabel);
                if (publishedResult.IsFailure)
                {
                    await unitOfWork.RollbackTransactionAsync(cancellationToken);
                    return Result.Failure<Guid>(publishedResult.Error);
                }

                if (supersededFare is not null)
                {
                    publishedResult.Value.MarkSupersedes(supersededFare.Id);
                }

                fareRepository.Add(publishedResult.Value);

                auditWriter.Append(
                    command.ActorId,
                    "fare.published",
                    "fare",
                    publishedResult.Value.Id.ToString(),
                    after: JsonSerializer.Serialize(new
                    {
                        routeId = publishedResult.Value.RouteId,
                        category = publishedResult.Value.Category is { } pubCat
                            ? pubCat.ToString().ToUpperInvariant()
                            : null,
                        fromZoneId = publishedResult.Value.FromZoneId,
                        toZoneId = publishedResult.Value.ToZoneId,
                        amountKobo = publishedResult.Value.Amount.AmountInKobo,
                        effectiveFrom = publishedResult.Value.EffectiveFrom,
                        status = publishedResult.Value.Status.ToStorageValue(),
                    }));

                await unitOfWork.SaveChangesAsync(cancellationToken);
                await unitOfWork.CommitTransactionAsync(cancellationToken);

                return publishedResult.Value.Id;
            }
            catch
            {
                await unitOfWork.RollbackTransactionAsync(cancellationToken);
                throw;
            }
        }

        var fareResult = Fare.Create(
            command.RouteId,
            command.Category,
            command.FromZoneId,
            command.ToZoneId,
            new Money(command.AmountKobo),
            command.EffectiveFrom,
            command.ActorId,
            command.LocationLabel);
        if (fareResult.IsFailure)
        {
            return Result.Failure<Guid>(fareResult.Error);
        }

        fareRepository.Add(fareResult.Value);

        auditWriter.Append(
            command.ActorId,
            "fare.created",
            "fare",
            fareResult.Value.Id.ToString(),
            after: JsonSerializer.Serialize(new
            {
                routeId = fareResult.Value.RouteId,
                category = fareResult.Value.Category is { } category
                    ? category.ToString().ToUpperInvariant()
                    : null,
                fromZoneId = fareResult.Value.FromZoneId,
                toZoneId = fareResult.Value.ToZoneId,
                amountKobo = fareResult.Value.Amount.AmountInKobo,
                effectiveFrom = fareResult.Value.EffectiveFrom,
                status = fareResult.Value.Status.ToStorageValue(),
            }));

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return fareResult.Value.Id;
    }
}
