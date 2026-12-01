namespace kecas.application.network;

using kecas.domain.network;

public sealed record CampusZoneInfo(string Code, string Name);

public sealed record CampusStopGeo(
    string Code,
    string Name,
    string ZoneCode,
    double Lat,
    double Lng,
    bool IsRank,
    string Category);

public sealed record CampusRoadEdge(
    string FromCode,
    string ToCode,
    string RoadName,
    int DistanceMeters,
    string[] AllowedCategories);

public sealed record PlannedStopEstimate(
    string StopCode,
    string StopName,
    double Lat,
    double Lng,
    int Seq,
    int CumulativeDistanceMeters,
    int MinsFromStart);

public sealed record CampusRoutePlan(
    string FromCode,
    string ToCode,
    RouteCategory Category,
    int TotalDistanceMeters,
    int TotalMinutes,
    IReadOnlyList<string> RoadNames,
    IReadOnlyList<PlannedStopEstimate> Stops);

/// <summary>
/// Real FUNAAB (Federal University of Agriculture, Abeokuta) road network
/// and landmark coordinates along Alabata Road and the Permanent Site.
/// </summary>
public static class CampusRoadGraph
{
    public static readonly IReadOnlyList<CampusZoneInfo> Zones =
    [
        new("Z-OFFC", "Alabata & Off-Campus Corridor"),
        new("Z-GATE", "Main Gate & Health Zone"),
        new("Z-ADMIN", "Central Administration & Library"),
        new("Z-ACAD", "Colleges & Academic Core"),
        new("Z-HOSTEL", "Student Union, Hostels & Sports"),
        new("Z-FARM", "Vet, Farms & Zoo Park"),
    ];

    public static readonly IReadOnlyList<CampusStopGeo> Stops =
    [
        new("CAMP", "Camp Junction (Osiele)", "Z-OFFC", 7.1985, 3.4075, true, "HUB"),
        new("OLUWO", "Oluwo Junction", "Z-OFFC", 7.2060, 3.4150, false, "RESIDENTIAL"),
        new("KOFESU", "Kofesu Junction", "Z-OFFC", 7.2115, 3.4215, false, "RESIDENTIAL"),
        new("HARM", "Harmony / Accord Gate", "Z-OFFC", 7.2165, 3.4275, false, "RESIDENTIAL"),
        new("GATE", "FUNAAB Main Gate", "Z-GATE", 7.2215, 3.4335, true, "GATE"),
        new("HLTH", "University Health Centre", "Z-GATE", 7.2242, 3.4352, false, "SERVICE"),
        new("PARK", "Motion Ground / Main Car Park", "Z-ADMIN", 7.2268, 3.4368, true, "RANK"),
        new("CERM", "Ceremonial Building", "Z-ADMIN", 7.2282, 3.4362, false, "ADMIN"),
        new("SUB", "Student Union Building (SUB)", "Z-HOSTEL", 7.2286, 3.4384, false, "STUDENT"),
        new("LIB", "'Nimbe Adedipe Library", "Z-ADMIN", 7.2308, 3.4366, false, "ACADEMIC"),
        new("SEN", "Senate Building", "Z-ADMIN", 7.2310, 3.4378, false, "ADMIN"),
        new("CPHY", "COLPHYS (Physical Sciences)", "Z-ACAD", 7.2292, 3.4352, false, "COLLEGE"),
        new("CBIO", "COLBIOS (Biological Sciences)", "Z-ACAD", 7.2298, 3.4360, false, "COLLEGE"),
        new("CENG", "COLENG (Engineering)", "Z-ACAD", 7.2325, 3.4355, false, "COLLEGE"),
        new("CPLT", "COLPLANT (Plant Science)", "Z-ACAD", 7.2320, 3.4396, false, "COLLEGE"),
        new("CAMR", "COLAMRUD (Agric Mgmt)", "Z-ACAD", 7.2304, 3.4398, false, "COLLEGE"),
        new("CVET", "COLVET (Veterinary Med)", "Z-FARM", 7.2338, 3.4418, false, "COLLEGE"),
        new("HSTL", "On-Campus Hostels (Tinubu/Kabir)", "Z-HOSTEL", 7.2254, 3.4408, true, "HOSTEL"),
        new("SPRT", "Sports Complex", "Z-HOSTEL", 7.2272, 3.4422, false, "SPORTS"),
        new("ZOO", "FUNAAB Zoo Park / DUFARMS", "Z-FARM", 7.2230, 3.4435, false, "FARM"),
    ];

    private static readonly string[] AllClasses = ["KEKE", "CAB", "SHUTTLE"];

    public static readonly IReadOnlyList<CampusRoadEdge> Roads =
    [
        // Alabata Road (external corridor -> Main Gate)
        new("CAMP", "OLUWO", "Alabata Road", 1180, AllClasses),
        new("OLUWO", "KOFESU", "Alabata Road", 980, AllClasses),
        new("KOFESU", "HARM", "Alabata Road", 920, AllClasses),
        new("HARM", "GATE", "Alabata Road", 910, AllClasses),

        // Ceremonial Road (Main Gate -> Senate Building)
        new("GATE", "HLTH", "Ceremonial Road", 390, AllClasses),
        new("HLTH", "PARK", "Ceremonial Road", 360, AllClasses),
        new("PARK", "CERM", "Ceremonial Road", 210, AllClasses),
        new("CERM", "LIB", "Ceremonial Road", 340, AllClasses),
        new("LIB", "SEN", "Ceremonial Road", 180, AllClasses),

        // Fadama / Hostel Road
        new("GATE", "ZOO", "Zoo Perimeter Road", 1150, AllClasses),
        new("HLTH", "HSTL", "Fadama Hostel Link", 650, AllClasses),
        new("PARK", "SUB", "SUB Link Road", 290, AllClasses),
        new("SUB", "HSTL", "Fadama Road", 460, AllClasses),
        new("HSTL", "SPRT", "Fadama Road", 290, AllClasses),
        new("SPRT", "ZOO", "DUFARMS Road", 520, AllClasses),

        // Academic Core & Colamrud Path
        new("CERM", "CPHY", "College Crescent", 200, AllClasses),
        new("CPHY", "CBIO", "Academic Core Drive", 140, AllClasses),
        new("CBIO", "LIB", "Colamrud Path", 160, AllClasses),
        new("LIB", "CENG", "Engineering Drive", 270, AllClasses),
        new("CENG", "CPLT", "North Academic Loop", 490, AllClasses),
        new("SEN", "CAMR", "Colamrud Path", 260, AllClasses),
        new("SUB", "CAMR", "Colamrud Path", 280, AllClasses),
        new("CAMR", "CPLT", "Agric Avenue", 220, AllClasses),
        new("CPLT", "CVET", "Vet & Farm Road", 340, AllClasses),
    ];

    private static readonly Dictionary<string, CampusStopGeo> StopsByCode =
        Stops.ToDictionary(s => s.Code, StringComparer.OrdinalIgnoreCase);

    public static CampusStopGeo? GetStop(string code) =>
        string.IsNullOrWhiteSpace(code)
            ? null
            : StopsByCode.GetValueOrDefault(code.Trim().ToUpperInvariant());

    public static CampusRoutePlan? FindShortestPath(
        string fromCode,
        string toCode,
        RouteCategory category = RouteCategory.Keke)
    {
        var start = GetStop(fromCode);
        var goal = GetStop(toCode);
        if (start is null || goal is null)
        {
            return null;
        }

        var catKey = category.ToString().ToUpperInvariant();
        var adjacency = BuildAdjacency(catKey);

        var dist = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var prev = new Dictionary<string, (string From, CampusRoadEdge Edge)>(StringComparer.OrdinalIgnoreCase);
        var visited = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var queue = new PriorityQueue<string, int>();

        dist[start.Code] = 0;
        queue.Enqueue(start.Code, 0);

        while (queue.TryDequeue(out var current, out var currentDist))
        {
            if (!visited.Add(current))
            {
                continue;
            }

            if (string.Equals(current, goal.Code, StringComparison.OrdinalIgnoreCase))
            {
                break;
            }

            if (currentDist > dist.GetValueOrDefault(current, int.MaxValue))
            {
                continue;
            }

            if (!adjacency.TryGetValue(current, out var edges))
            {
                continue;
            }

            foreach (var (next, edge) in edges)
            {
                var alt = currentDist + edge.DistanceMeters;
                if (alt < dist.GetValueOrDefault(next, int.MaxValue))
                {
                    dist[next] = alt;
                    prev[next] = (current, edge);
                    queue.Enqueue(next, alt);
                }
            }
        }

        if (!dist.TryGetValue(goal.Code, out var totalMeters))
        {
            return null;
        }

        var pathCodes = new List<string>();
        var roadNames = new List<string>();
        var cursor = goal.Code;
        while (true)
        {
            pathCodes.Add(cursor);
            if (string.Equals(cursor, start.Code, StringComparison.OrdinalIgnoreCase))
            {
                break;
            }

            var step = prev[cursor];
            if (roadNames.Count == 0 || !string.Equals(roadNames[^1], step.Edge.RoadName, StringComparison.Ordinal))
            {
                roadNames.Add(step.Edge.RoadName);
            }

            cursor = step.From;
        }

        pathCodes.Reverse();
        roadNames.Reverse();

        var metersPerMin = MetersPerMinute(category);
        var plannedStops = new List<PlannedStopEstimate>(pathCodes.Count);

        for (var i = 0; i < pathCodes.Count; i++)
        {
            var stop = StopsByCode[pathCodes[i]];
            var cumMeters = dist[stop.Code];
            var mins = i == 0
                ? 0
                : Math.Max(1, (int)Math.Ceiling(cumMeters / metersPerMin + (i - 1) * 0.5));
            plannedStops.Add(new PlannedStopEstimate(
                stop.Code,
                stop.Name,
                stop.Lat,
                stop.Lng,
                i + 1,
                cumMeters,
                mins));
        }

        return new CampusRoutePlan(
            start.Code,
            goal.Code,
            category,
            totalMeters,
            plannedStops[^1].MinsFromStart,
            roadNames,
            plannedStops);
    }

    public static CampusRoutePlan? EstimateSequence(
        IReadOnlyList<string> stopCodes,
        RouteCategory category = RouteCategory.Keke)
    {
        if (stopCodes.Count == 0)
        {
            return null;
        }

        var first = GetStop(stopCodes[0]);
        if (first is null)
        {
            return null;
        }

        if (stopCodes.Count == 1)
        {
            return new CampusRoutePlan(
                first.Code,
                first.Code,
                category,
                0,
                0,
                [],
                [new PlannedStopEstimate(first.Code, first.Name, first.Lat, first.Lng, 1, 0, 0)]);
        }

        var metersPerMin = MetersPerMinute(category);
        var resultStops = new List<PlannedStopEstimate>
        {
            new(first.Code, first.Name, first.Lat, first.Lng, 1, 0, 0),
        };
        var roadNames = new List<string>();
        var cumMeters = 0;

        for (var i = 1; i < stopCodes.Count; i++)
        {
            var leg = FindShortestPath(stopCodes[i - 1], stopCodes[i], category);
            if (leg is null)
            {
                return null;
            }

            cumMeters += leg.TotalDistanceMeters;
            foreach (var road in leg.RoadNames)
            {
                if (roadNames.Count == 0 || !string.Equals(roadNames[^1], road, StringComparison.Ordinal))
                {
                    roadNames.Add(road);
                }
            }

            var target = GetStop(stopCodes[i])!;
            var mins = Math.Max(
                resultStops[^1].MinsFromStart + 1,
                (int)Math.Ceiling(cumMeters / metersPerMin + (i - 1) * 0.5));
            resultStops.Add(new PlannedStopEstimate(
                target.Code,
                target.Name,
                target.Lat,
                target.Lng,
                i + 1,
                cumMeters,
                mins));
        }

        return new CampusRoutePlan(
            first.Code,
            resultStops[^1].StopCode,
            category,
            cumMeters,
            resultStops[^1].MinsFromStart,
            roadNames,
            resultStops);
    }

    private static double MetersPerMinute(RouteCategory category) => category switch
    {
        RouteCategory.Cab => 433.0,
        RouteCategory.Shuttle => 300.0,
        _ => 333.0,
    };

    private static Dictionary<string, List<(string Next, CampusRoadEdge Edge)>> BuildAdjacency(string categoryKey)
    {
        var map = new Dictionary<string, List<(string Next, CampusRoadEdge Edge)>>(StringComparer.OrdinalIgnoreCase);
        foreach (var edge in Roads)
        {
            if (!edge.AllowedCategories.Contains(categoryKey, StringComparer.OrdinalIgnoreCase))
            {
                continue;
            }

            if (!map.TryGetValue(edge.FromCode, out var fromList))
            {
                fromList = [];
                map[edge.FromCode] = fromList;
            }
            fromList.Add((edge.ToCode, edge));

            if (!map.TryGetValue(edge.ToCode, out var toList))
            {
                toList = [];
                map[edge.ToCode] = toList;
            }
            toList.Add((edge.FromCode, edge));
        }

        return map;
    }
}
