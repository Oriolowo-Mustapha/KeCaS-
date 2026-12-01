using kecas.domain.common;
using kecas.domain.fares;
using kecas.domain.network;

namespace kecas.tests.Domain;

public sealed class FareTests
{
    private static readonly DateOnly Today = new(2026, 12, 1);

    [Fact]
    public void Create_RouteFare_Valid_StartsAsDraft()
    {
        var routeId = Guid.NewGuid();
        var proposerId = Guid.NewGuid();

        var result = Fare.Create(
            routeId,
            category: null,
            fromZoneId: null,
            toZoneId: null,
            new Money(15000),
            Today,
            proposerId);

        Assert.True(result.IsSuccess);
        Assert.Equal(FareStatus.Draft, result.Value.Status);
        Assert.Equal(routeId, result.Value.RouteId);
        Assert.Null(result.Value.Category);
    }

    [Fact]
    public void Create_ScopeAndAmountValidation_Enforced()
    {
        var routeId = Guid.NewGuid();
        var z1 = Guid.NewGuid();
        var z2 = Guid.NewGuid();
        var proposerId = Guid.NewGuid();

        // Both route and zone pair -> ScopeInvalid
        Assert.Equal(
            FareErrors.ScopeInvalid,
            Fare.Create(routeId, null, z1, z2, new Money(10000), Today, proposerId).Error);

        // Route fare with category -> ScopeInvalid
        Assert.Equal(
            FareErrors.ScopeInvalid,
            Fare.Create(routeId, RouteCategory.Keke, null, null, new Money(10000), Today, proposerId).Error);

        // Zone-pair fare without category -> ScopeInvalid
        Assert.Equal(
            FareErrors.ScopeInvalid,
            Fare.Create(null, null, z1, z2, new Money(10000), Today, proposerId).Error);

        // Same from/to zone -> ZonePairInvalid
        Assert.Equal(
            FareErrors.ZonePairInvalid,
            Fare.Create(null, RouteCategory.Cab, z1, z1, new Money(10000), Today, proposerId).Error);

        // Zero amount -> AmountInvalid
        Assert.Equal(
            FareErrors.AmountInvalid,
            Fare.Create(routeId, null, null, null, Money.Zero, Today, proposerId).Error);

        // Negative Money throws
        Assert.Throws<ArgumentOutOfRangeException>(() => new Money(-1));
    }

    [Fact]
    public void Approve_SelfApprovalBlocked_DistinctApproverPublishes()
    {
        var proposerId = Guid.NewGuid();
        var approverId = Guid.NewGuid();
        var fare = Fare.Create(Guid.NewGuid(), null, null, null, new Money(12000), Today, proposerId).Value;

        Assert.True(fare.SubmitForApproval().IsSuccess);
        Assert.Equal(FareStatus.PendingApproval, fare.Status);

        var selfApprove = fare.Approve(proposerId, DateTime.UtcNow);
        Assert.True(selfApprove.IsFailure);
        Assert.Equal(FareErrors.SelfApproval, selfApprove.Error);

        var approve = fare.Approve(approverId, DateTime.UtcNow);
        Assert.True(approve.IsSuccess);
        Assert.Equal(FareStatus.Published, fare.Status);
        Assert.Equal(approverId, fare.ApprovedBy);
    }

    [Fact]
    public void Supersede_PublishedFare_ValidatesEffectiveTo()
    {
        var fare = Fare.Create(Guid.NewGuid(), null, null, null, new Money(12000), Today, Guid.NewGuid()).Value;
        fare.SubmitForApproval();
        fare.Approve(Guid.NewGuid(), DateTime.UtcNow);

        var invalidDate = fare.Supersede(Today.AddDays(-1));
        Assert.Equal(FareErrors.EffectiveToBeforeFrom, invalidDate.Error);

        var valid = fare.Supersede(Today.AddDays(1));
        Assert.True(valid.IsSuccess);
        Assert.Equal(FareStatus.Superseded, fare.Status);
        Assert.Equal(Today.AddDays(1), fare.EffectiveTo);
    }

    [Fact]
    public void CreatePublished_AdminOrManager_PublishesImmediately()
    {
        var actorId = Guid.NewGuid();
        var now = new DateTime(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc);
        var result = Fare.CreatePublished(
            Guid.NewGuid(),
            null,
            null,
            null,
            new Money(20000),
            Today,
            actorId,
            now);

        Assert.True(result.IsSuccess);
        Assert.Equal(FareStatus.Published, result.Value.Status);
        Assert.Equal(actorId, result.Value.ProposedBy);
        Assert.Equal(actorId, result.Value.ApprovedBy);
        Assert.Equal(now, result.Value.ApprovedAtUtc);
    }
}
