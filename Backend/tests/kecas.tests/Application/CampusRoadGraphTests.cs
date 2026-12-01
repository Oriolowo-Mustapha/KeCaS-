using kecas.application.network;
using kecas.domain.network;

namespace kecas.tests.Application;

public sealed class CampusRoadGraphTests
{
    [Fact]
    public void FindShortestPath_CampToColeng_UsesAlabataAndCeremonialRoads()
    {
        var plan = CampusRoadGraph.FindShortestPath("CAMP", "CENG", RouteCategory.Keke);

        Assert.NotNull(plan);
        Assert.Equal("CAMP", plan!.FromCode);
        Assert.Equal("CENG", plan.ToCode);
        Assert.True(plan.TotalDistanceMeters > 4500);
        Assert.True(plan.TotalMinutes > 0);
        Assert.Contains("Alabata Road", plan.RoadNames);
        Assert.Contains("Ceremonial Road", plan.RoadNames);
        Assert.Equal(0, plan.Stops[0].MinsFromStart);
        for (var i = 1; i < plan.Stops.Count; i++)
        {
            Assert.True(plan.Stops[i].MinsFromStart >= plan.Stops[i - 1].MinsFromStart);
        }
    }

    [Fact]
    public void FindShortestPath_GateToHostel_TakesShorterHealthCentreCorridor()
    {
        var plan = CampusRoadGraph.FindShortestPath("GATE", "HSTL", RouteCategory.Keke);

        Assert.NotNull(plan);
        Assert.Equal(["GATE", "HLTH", "HSTL"], plan!.Stops.Select(s => s.StopCode).ToArray());
        Assert.Equal(1040, plan.TotalDistanceMeters);
    }

    [Fact]
    public void EstimateSequence_MultiStop_ComputesMonotonicMinutes()
    {
        var plan = CampusRoadGraph.EstimateSequence(["GATE", "PARK", "SEN"], RouteCategory.Shuttle);

        Assert.NotNull(plan);
        Assert.Equal(3, plan!.Stops.Count);
        Assert.Equal(0, plan.Stops[0].MinsFromStart);
        Assert.True(plan.Stops[1].MinsFromStart > 0);
        Assert.True(plan.Stops[2].MinsFromStart > plan.Stops[1].MinsFromStart);
    }

    [Fact]
    public void FindShortestPath_UnknownStop_ReturnsNull()
    {
        Assert.Null(CampusRoadGraph.FindShortestPath("NOPE", "GATE", RouteCategory.Keke));
    }
}
