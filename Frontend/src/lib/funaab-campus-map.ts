export const CAMPUS_IMAGE = {
  url: "/assets/kecas-campus-atlas.svg",
  width: 1247,
  height: 834,
};

export type MapPoint = readonly [x: number, y: number];

// Road centrelines use the campus atlas coordinate system. Thin walkways connect
// landmarks to the nearest road access point, separate from vehicle routing.
const junctions = {
  gate: [836, 765], lowerBend: [842, 690], sport: [837, 622], health: [825, 610],
  centre: [826, 509], park: [745, 499], parkWest: [690, 508], left: [598, 501], zoo: [447, 498],
  southWest: [165, 477], senate: [924, 506], right: [1076, 476], marble: [1125, 466],
  southEast: [1178, 463], westCross: [616, 323], sub: [565, 245], hostel: [398, 241],
  hostelWest: [226, 241], phys: [676, 323], bios: [755, 323], library: [840, 323],
  plant: [955, 323], eastCross: [1056, 323], vet: [1059, 405], eastBend: [1051, 223],
  northEast: [983, 127], eastArc: [1028, 171], north: [840, 102], engineering: [744, 117],
  iyat: [822, 103], ukHostel: [881, 103],
  northWest: [645, 179], westApproach: [615, 415], westBend: [620, 257], southGate: [989, 789],
  westGate: [613, 771], schoolRoad: [215, 724],
  libraryNorth: [840, 156], healthRoad: [611, 638],
} satisfies Record<string, MapPoint>;

type Junction = keyof typeof junctions;

const roadChains = [
  ["schoolRoad", "westGate", "gate", "southGate"],
  ["gate", "lowerBend", "sport", "health", "centre"],
  ["healthRoad", "sport"],
  ["southWest", "zoo", "left", "parkWest", "park", "centre", "senate", "right", "marble", "southEast"],
  ["left", "westApproach", "westCross", "westBend", "northWest", "engineering", "iyat", "north", "ukHostel", "northEast", "eastArc", "eastBend", "eastCross", "vet", "right"],
  ["hostelWest", "hostel", "sub", "westBend"],
  ["westCross", "phys", "bios", "library", "plant", "eastCross"],
  ["library", "libraryNorth", "north"],
] as const satisfies readonly (readonly Junction[])[];

interface Landmark {
  code: string;
  name: string;
  pin: MapPoint;
  access: Junction;
}

export const CAMPUS_LANDMARKS: readonly Landmark[] = [
  { code: "GATE", name: "School Gate", pin: [836, 746], access: "gate" },
  { code: "HLTH", name: "Health Center", pin: [774, 607], access: "health" },
  { code: "PARK", name: "Motion Ground", pin: [834, 421], access: "centre" },
  { code: "CERM", name: "Ceremonial Building", pin: [934, 691], access: "lowerBend" },
  { code: "SUB", name: "Student Union Building", pin: [565, 273], access: "sub" },
  { code: "LIB", name: "Nimbe Adedipe Library", pin: [840, 322], access: "library" },
  { code: "SEN", name: "Senate Building", pin: [898, 394], access: "senate" },
  { code: "CPHY", name: "Old COLPHY", pin: [676, 365], access: "phys" },
  { code: "CBIO", name: "COLBIOS", pin: [755, 386], access: "bios" },
  { code: "CENG", name: "COLENG", pin: [747, 157], access: "engineering" },
  { code: "CPLT", name: "COLPLANT", pin: [955, 361], access: "plant" },
  { code: "CAMR", name: "COLAMRUD", pin: [709, 216], access: "northWest" },
  { code: "CVET", name: "COLVET", pin: [1084, 405], access: "vet" },
  { code: "HSTL", name: "Hostel area", pin: [398, 241], access: "hostel" },
  { code: "SPRT", name: "Sport Center", pin: [919, 618], access: "sport" },
  { code: "ZOO", name: "FUNAAB Zoo", pin: [449, 660], access: "zoo" },
  { code: "AUD3", name: "Auditorium 3", pin: [798, 157], access: "libraryNorth" },
  { code: "IYAT", name: "IYAT", pin: [822, 69], access: "iyat" },
  { code: "UKH", name: "UK Hostel", pin: [881, 69], access: "ukHostel" },
  { code: "MARBLE", name: "Marble Hostel", pin: [1125, 499], access: "marble" },
];

const landmarks = new Map(CAMPUS_LANDMARKS.map(landmark => [landmark.code, landmark]));

export function campusLandmark(code: string) {
  return landmarks.get(({ S01: "GATE", S02: "LIB" } as Record<string, string>)[code] ?? code);
}

const neighbours = new Map<Junction, Junction[]>();
for (const chain of roadChains) {
  for (let index = 1; index < chain.length; index++) {
    const from = chain[index - 1];
    const to = chain[index];
    neighbours.set(from, [...(neighbours.get(from) ?? []), to]);
    neighbours.set(to, [...(neighbours.get(to) ?? []), from]);
  }
}

export function traceCampusLeg(fromCode: string, toCode: string): MapPoint[] {
  const start = campusLandmark(fromCode)?.access;
  const end = campusLandmark(toCode)?.access;
  if (!start || !end) return [];

  const distances = new Map([[start, 0]]);
  const previous = new Map<Junction, Junction>();
  const remaining = new Set(neighbours.keys());
  while (remaining.size) {
    let current: Junction | undefined;
    let shortest = Infinity;
    for (const key of remaining) {
      const distance = distances.get(key) ?? Infinity;
      if (distance < shortest) {
        current = key;
        shortest = distance;
      }
    }
    if (!current || current === end) break;
    remaining.delete(current);
    const [x, y] = junctions[current];
    for (const next of neighbours.get(current) ?? []) {
      const [nextX, nextY] = junctions[next];
      const distance = shortest + Math.hypot(nextX - x, nextY - y);
      if (distance < (distances.get(next) ?? Infinity)) {
        distances.set(next, distance);
        previous.set(next, current);
      }
    }
  }

  if (!distances.has(end)) return [];
  const path = [junctions[end]];
  for (let cursor = previous.get(end); cursor; cursor = previous.get(cursor)) {
    path.push(junctions[cursor]);
  }
  return path.reverse();
}

export function traceCampusStops(stopCodes: readonly string[]) {
  return stopCodes.slice(1).flatMap((code, index) => {
    const leg = traceCampusLeg(stopCodes[index], code);
    return leg.length > 1 ? [leg] : [];
  });
}
