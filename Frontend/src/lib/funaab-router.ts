export type VehicleClass = "KEKE" | "CAB" | "SHUTTLE";

export interface FunaabStop {
  code: string;
  name: string;
  shortLabel: string;
  zoneCode: string;
  lat: number;
  lng: number;
  isRank: boolean;
  category: string;
}

export interface FunaabRoad {
  from: string;
  to: string;
  roadName: string;
  distanceMeters: number;
}

export interface PlannedStop {
  stopCode: string;
  stopName: string;
  lat: number;
  lng: number;
  seq: number;
  cumulativeDistanceMeters: number;
  minsFromStart: number;
}

export interface CampusRoutePlan {
  fromCode: string;
  toCode: string;
  category: VehicleClass;
  totalDistanceMeters: number;
  totalMinutes: number;
  roadNames: string[];
  stops: PlannedStop[];
}

export const FUNAAB_STOPS: readonly FunaabStop[] = [
  { code: "CAMP", name: "Camp Junction (Osiele)", shortLabel: "Camp", zoneCode: "Z-OFFC", lat: 7.1985, lng: 3.4075, isRank: true, category: "HUB" },
  { code: "OLUWO", name: "Oluwo Junction", shortLabel: "Oluwo", zoneCode: "Z-OFFC", lat: 7.2060, lng: 3.4150, isRank: false, category: "RESIDENTIAL" },
  { code: "KOFESU", name: "Kofesu Junction", shortLabel: "Kofesu", zoneCode: "Z-OFFC", lat: 7.2115, lng: 3.4215, isRank: false, category: "RESIDENTIAL" },
  { code: "HARM", name: "Harmony / Accord Gate", shortLabel: "Harmony", zoneCode: "Z-OFFC", lat: 7.2165, lng: 3.4275, isRank: false, category: "RESIDENTIAL" },
  { code: "GATE", name: "FUNAAB Main Gate", shortLabel: "Main Gate", zoneCode: "Z-GATE", lat: 7.2215, lng: 3.4335, isRank: true, category: "GATE" },
  { code: "HLTH", name: "University Health Centre", shortLabel: "Health Ctr", zoneCode: "Z-GATE", lat: 7.2242, lng: 3.4352, isRank: false, category: "SERVICE" },
  { code: "PARK", name: "Motion Ground / Main Car Park", shortLabel: "Motion Grd", zoneCode: "Z-ADMIN", lat: 7.2268, lng: 3.4368, isRank: true, category: "RANK" },
  { code: "CERM", name: "Ceremonial Building", shortLabel: "Ceremonial", zoneCode: "Z-ADMIN", lat: 7.2282, lng: 3.4362, isRank: false, category: "ADMIN" },
  { code: "SUB", name: "Student Union Building (SUB)", shortLabel: "SUB", zoneCode: "Z-HOSTEL", lat: 7.2286, lng: 3.4384, isRank: false, category: "STUDENT" },
  { code: "LIB", name: "'Nimbe Adedipe Library", shortLabel: "Library", zoneCode: "Z-ADMIN", lat: 7.2308, lng: 3.4366, isRank: false, category: "ACADEMIC" },
  { code: "SEN", name: "Senate Building", shortLabel: "Senate", zoneCode: "Z-ADMIN", lat: 7.2310, lng: 3.4378, isRank: false, category: "ADMIN" },
  { code: "CPHY", name: "COLPHYS (Physical Sciences)", shortLabel: "COLPHYS", zoneCode: "Z-ACAD", lat: 7.2292, lng: 3.4352, isRank: false, category: "COLLEGE" },
  { code: "CBIO", name: "COLBIOS (Biological Sciences)", shortLabel: "COLBIOS", zoneCode: "Z-ACAD", lat: 7.2298, lng: 3.4360, isRank: false, category: "COLLEGE" },
  { code: "CENG", name: "COLENG (Engineering)", shortLabel: "COLENG", zoneCode: "Z-ACAD", lat: 7.2325, lng: 3.4355, isRank: false, category: "COLLEGE" },
  { code: "CPLT", name: "COLPLANT (Plant Science)", shortLabel: "COLPLANT", zoneCode: "Z-ACAD", lat: 7.2320, lng: 3.4396, isRank: false, category: "COLLEGE" },
  { code: "CAMR", name: "COLAMRUD (Agric Mgmt)", shortLabel: "COLAMRUD", zoneCode: "Z-ACAD", lat: 7.2304, lng: 3.4398, isRank: false, category: "COLLEGE" },
  { code: "CVET", name: "COLVET (Veterinary Med)", shortLabel: "COLVET", zoneCode: "Z-FARM", lat: 7.2338, lng: 3.4418, isRank: false, category: "COLLEGE" },
  { code: "HSTL", name: "On-Campus Hostels (Tinubu/Kabir)", shortLabel: "Hostels", zoneCode: "Z-HOSTEL", lat: 7.2254, lng: 3.4408, isRank: true, category: "HOSTEL" },
  { code: "SPRT", name: "Sports Complex", shortLabel: "Sports", zoneCode: "Z-HOSTEL", lat: 7.2272, lng: 3.4422, isRank: false, category: "SPORTS" },
  { code: "ZOO", name: "FUNAAB Zoo Park / DUFARMS", shortLabel: "Zoo Park", zoneCode: "Z-FARM", lat: 7.2230, lng: 3.4435, isRank: false, category: "FARM" },
];

export const FUNAAB_ROADS: readonly FunaabRoad[] = [
  { from: "CAMP", to: "OLUWO", roadName: "Alabata Road", distanceMeters: 1180 },
  { from: "OLUWO", to: "KOFESU", roadName: "Alabata Road", distanceMeters: 980 },
  { from: "KOFESU", to: "HARM", roadName: "Alabata Road", distanceMeters: 920 },
  { from: "HARM", to: "GATE", roadName: "Alabata Road", distanceMeters: 910 },

  { from: "GATE", to: "HLTH", roadName: "Ceremonial Road", distanceMeters: 390 },
  { from: "HLTH", to: "PARK", roadName: "Ceremonial Road", distanceMeters: 360 },
  { from: "PARK", to: "CERM", roadName: "Ceremonial Road", distanceMeters: 210 },
  { from: "CERM", to: "LIB", roadName: "Ceremonial Road", distanceMeters: 340 },
  { from: "LIB", to: "SEN", roadName: "Ceremonial Road", distanceMeters: 180 },

  { from: "GATE", to: "ZOO", roadName: "Zoo Perimeter Road", distanceMeters: 1150 },
  { from: "HLTH", to: "HSTL", roadName: "Fadama Hostel Link", distanceMeters: 650 },
  { from: "PARK", to: "SUB", roadName: "SUB Link Road", distanceMeters: 290 },
  { from: "SUB", to: "HSTL", roadName: "Fadama Road", distanceMeters: 460 },
  { from: "HSTL", to: "SPRT", roadName: "Fadama Road", distanceMeters: 290 },
  { from: "SPRT", to: "ZOO", roadName: "DUFARMS Road", distanceMeters: 520 },

  { from: "CERM", to: "CPHY", roadName: "College Crescent", distanceMeters: 200 },
  { from: "CPHY", to: "CBIO", roadName: "Academic Core Drive", distanceMeters: 140 },
  { from: "CBIO", to: "LIB", roadName: "Colamrud Path", distanceMeters: 160 },
  { from: "LIB", to: "CENG", roadName: "Engineering Drive", distanceMeters: 270 },
  { from: "CENG", to: "CPLT", roadName: "North Academic Loop", distanceMeters: 490 },
  { from: "SEN", to: "CAMR", roadName: "Colamrud Path", distanceMeters: 260 },
  { from: "SUB", to: "CAMR", roadName: "Colamrud Path", distanceMeters: 280 },
  { from: "CAMR", to: "CPLT", roadName: "Agric Avenue", distanceMeters: 220 },
  { from: "CPLT", to: "CVET", roadName: "Vet & Farm Road", distanceMeters: 340 },
];

const STOP_MAP = new Map<string, FunaabStop>(
  FUNAAB_STOPS.map((s) => [s.code, s]),
);

function metersPerMinute(category: VehicleClass): number {
  switch (category) {
    case "CAB":
      return 433;
    case "SHUTTLE":
      return 300;
    default:
      return 333;
  }
}

export function getFunaabStop(code: string): FunaabStop | undefined {
  return STOP_MAP.get(code.trim().toUpperCase());
}

export function findShortestCampusRoute(
  fromCode: string,
  toCode: string,
  category: VehicleClass = "KEKE",
): CampusRoutePlan | null {
  const start = getFunaabStop(fromCode);
  const goal = getFunaabStop(toCode);
  if (!start || !goal) return null;

  const adj = new Map<string, { next: string; road: FunaabRoad }[]>();
  for (const r of FUNAAB_ROADS) {
    if (!adj.has(r.from)) adj.set(r.from, []);
    if (!adj.has(r.to)) adj.set(r.to, []);
    adj.get(r.from)!.push({ next: r.to, road: r });
    adj.get(r.to)!.push({ next: r.from, road: r });
  }

  const dist = new Map<string, number>([[start.code, 0]]);
  const prev = new Map<string, { from: string; road: FunaabRoad }>();
  const unvisited = new Set<string>(FUNAAB_STOPS.map((s) => s.code));

  while (unvisited.size > 0) {
    let current: string | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const code of unvisited) {
      const d = dist.get(code) ?? Number.POSITIVE_INFINITY;
      if (d < best) {
        best = d;
        current = code;
      }
    }

    if (!current || best === Number.POSITIVE_INFINITY) break;
    unvisited.delete(current);
    if (current === goal.code) break;

    for (const edge of adj.get(current) ?? []) {
      const alt = best + edge.road.distanceMeters;
      if (alt < (dist.get(edge.next) ?? Number.POSITIVE_INFINITY)) {
        dist.set(edge.next, alt);
        prev.set(edge.next, { from: current, road: edge.road });
      }
    }
  }

  const totalDistanceMeters = dist.get(goal.code);
  if (totalDistanceMeters === undefined) return null;

  const codes: string[] = [];
  const roadNames: string[] = [];
  let cursor = goal.code;
  while (true) {
    codes.push(cursor);
    if (cursor === start.code) break;
    const step = prev.get(cursor);
    if (!step) break;
    if (roadNames.length === 0 || roadNames[roadNames.length - 1] !== step.road.roadName) {
      roadNames.push(step.road.roadName);
    }
    cursor = step.from;
  }

  codes.reverse();
  roadNames.reverse();

  const speed = metersPerMinute(category);
  const stops: PlannedStop[] = codes.map((code, idx) => {
    const s = STOP_MAP.get(code)!;
    const cum = dist.get(code) ?? 0;
    const mins = idx === 0 ? 0 : Math.max(1, Math.ceil(cum / speed + (idx - 1) * 0.5));
    return {
      stopCode: s.code,
      stopName: s.name,
      lat: s.lat,
      lng: s.lng,
      seq: idx + 1,
      cumulativeDistanceMeters: cum,
      minsFromStart: mins,
    };
  });

  return {
    fromCode: start.code,
    toCode: goal.code,
    category,
    totalDistanceMeters,
    totalMinutes: stops[stops.length - 1]?.minsFromStart ?? 0,
    roadNames,
    stops,
  };
}

export function estimateMultiStopRoute(
  stopCodes: readonly string[],
  category: VehicleClass = "KEKE",
): CampusRoutePlan | null {
  if (stopCodes.length === 0) return null;
  const first = getFunaabStop(stopCodes[0]);
  if (!first) return null;

  if (stopCodes.length === 1) {
    return {
      fromCode: first.code,
      toCode: first.code,
      category,
      totalDistanceMeters: 0,
      totalMinutes: 0,
      roadNames: [],
      stops: [
        {
          stopCode: first.code,
          stopName: first.name,
          lat: first.lat,
          lng: first.lng,
          seq: 1,
          cumulativeDistanceMeters: 0,
          minsFromStart: 0,
        },
      ],
    };
  }

  const speed = metersPerMinute(category);
  const stops: PlannedStop[] = [
    {
      stopCode: first.code,
      stopName: first.name,
      lat: first.lat,
      lng: first.lng,
      seq: 1,
      cumulativeDistanceMeters: 0,
      minsFromStart: 0,
    },
  ];
  const roadNames: string[] = [];
  let cumMeters = 0;

  for (let i = 1; i < stopCodes.length; i++) {
    const leg = findShortestCampusRoute(stopCodes[i - 1], stopCodes[i], category);
    if (!leg) return null;
    cumMeters += leg.totalDistanceMeters;
    for (const r of leg.roadNames) {
      if (roadNames.length === 0 || roadNames[roadNames.length - 1] !== r) {
        roadNames.push(r);
      }
    }
    const target = getFunaabStop(stopCodes[i])!;
    const mins = Math.max(
      stops[stops.length - 1].minsFromStart + 1,
      Math.ceil(cumMeters / speed + (i - 1) * 0.5),
    );
    stops.push({
      stopCode: target.code,
      stopName: target.name,
      lat: target.lat,
      lng: target.lng,
      seq: i + 1,
      cumulativeDistanceMeters: cumMeters,
      minsFromStart: mins,
    });
  }

  return {
    fromCode: first.code,
    toCode: stops[stops.length - 1].stopCode,
    category,
    totalDistanceMeters: cumMeters,
    totalMinutes: stops[stops.length - 1].minsFromStart,
    roadNames,
    stops,
  };
}

export interface GeoBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export const FUNAAB_FULL_BOUNDS: GeoBounds = {
  minLat: 7.1965,
  maxLat: 7.2355,
  minLng: 3.4055,
  maxLng: 3.4455,
};

export const FUNAAB_CORE_BOUNDS: GeoBounds = {
  minLat: 7.2202,
  maxLat: 7.2350,
  minLng: 3.4322,
  maxLng: 3.4450,
};

export function projectGeoToSvg(
  lat: number,
  lng: number,
  bounds: GeoBounds,
  width = 760,
  height = 420,
  padding = 36,
): { x: number; y: number } {
  const usableW = Math.max(10, width - padding * 2);
  const usableH = Math.max(10, height - padding * 2);
  const lngSpan = Math.max(0.0001, bounds.maxLng - bounds.minLng);
  const latSpan = Math.max(0.0001, bounds.maxLat - bounds.minLat);

  const x = padding + ((lng - bounds.minLng) / lngSpan) * usableW;
  const y = padding + ((bounds.maxLat - lat) / latSpan) * usableH;

  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

export function buildGoogleMapsDirectionsUrl(fromCode: string, toCode: string): string | null {
  const from = getFunaabStop(fromCode);
  const to = getFunaabStop(toCode);
  if (!from || !to) return null;
  return `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=driving`;
}
