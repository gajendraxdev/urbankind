import type { Category, Severity, Status } from "@urbankind/shared";

export const showcaseIssueCounts = {
  reported: 55,
  action_planned: 35,
  in_progress: 35,
  resolution_submitted: 20,
  verified_resolved: 30,
  reopened: 5,
} as const satisfies Partial<Record<Status, number>>;

export type ShowcaseIssueStatus = keyof typeof showcaseIssueCounts;
export const showcaseIssueCategoryCounts = {
  waste: 67,
  parks: 63,
  roads: 20,
  flooding: 10,
  lighting: 10,
  access: 10,
} as const satisfies Partial<Record<Category, number>>;
type Topic = {
  key: string;
  category: Category;
  title: string;
  description: string;
  approach: string;
  severity?: Severity;
};

// Community-action examples concern ordinary litter and removable obstructions.
// Infrastructure examples remain reported and never imply volunteer repair authority.
const communityTopics: readonly Topic[] = [
  {
    key: "garden-entrance-litter",
    category: "waste",
    title: "Litter beside the community garden entrance",
    description:
      "Loose packaging is illustrated beside a shared walking route at the garden entrance.",
    approach: "Plan a supervised collection of ordinary litter while keeping the entrance clear.",
  },
  {
    key: "playground-perimeter",
    category: "parks",
    title: "Care needed around the playground perimeter",
    description:
      "The example shows a public-space edge that could benefit from a careful litter walk.",
    approach:
      "Walk the perimeter with an organiser, collecting only ordinary litter and leaving play equipment untouched.",
  },
  {
    key: "pathway-obstruction",
    category: "access",
    title: "Discarded packaging narrows a shared pathway",
    description:
      "Ordinary discarded packaging illustrates how a pedestrian route can become unnecessarily narrow.",
    approach:
      "Remove only loose ordinary packaging with permission, preserving an accessible route and avoiding construction work.",
  },
  {
    key: "market-corner-litter",
    category: "waste",
    title: "Packaging collecting near the market corner",
    description:
      "An illustrative market-side corner has loose wrappers and packaging beside the public route.",
    approach:
      "Coordinate a short supervised litter collection away from moving traffic and agree on lawful waste disposal.",
  },
  {
    key: "garden-seating",
    category: "parks",
    title: "Litter around the neighbourhood seating area",
    description: "The example seating area highlights the need for a tidy, welcoming shared space.",
    approach:
      "Organise an ordinary-litter pickup around the seating area without altering furniture or planting.",
  },
  {
    key: "walkway-cartons",
    category: "access",
    title: "Loose cartons obstruct the pedestrian approach",
    description:
      "Discarded lightweight cartons illustrate an avoidable obstruction on the approach to a public space.",
    approach:
      "Check permission and move only abandoned ordinary packaging, keeping an accessible route open throughout.",
  },
  {
    key: "recycling-point",
    category: "waste",
    title: "Ordinary litter beside the collection point",
    description:
      "The collection-point example shows loose non-hazardous litter outside the intended disposal area.",
    approach:
      "Arrange disposal with the collection team and collect only ordinary litter; leave sharps and unknown materials to trained staff.",
  },
  {
    key: "park-walk",
    category: "parks",
    title: "Shared park walking loop needs a litter sweep",
    description:
      "A walking-loop example illustrates scattered lightweight litter beside a common public-space route.",
    approach:
      "Plan a daylight litter walk with an organiser and maintain safe access for other park users.",
  },
  {
    key: "entry-wrappers",
    category: "access",
    title: "Discarded wrappers interrupt a clear entrance route",
    description:
      "An example entrance illustrates how scattered packaging can reduce the comfort of an accessible approach.",
    approach:
      "Clear ordinary litter with supervision and leave ramps, kerbs and permanent surfaces unchanged.",
  },
  {
    key: "public-square",
    category: "waste",
    title: "Loose litter at the edge of the public square",
    description:
      "This public-square example depicts small discarded items near a shared pedestrian space.",
    approach:
      "Agree on a small supervised pickup area and separate recyclable ordinary packaging where local collection permits it.",
  },
  {
    key: "garden-boundary",
    category: "parks",
    title: "Packaging caught along a community garden boundary",
    description:
      "The garden-boundary example shows ordinary packaging beside a place neighbours share.",
    approach:
      "Collect reachable ordinary litter from public access areas without entering private property or disturbing wildlife.",
  },
  {
    key: "pedestrian-rest-point",
    category: "access",
    title: "Lightweight litter obstructs a pedestrian rest point",
    description:
      "An illustrative rest point shows how discarded packaging can limit comfortable pedestrian access.",
    approach:
      "Use a supervised ordinary-litter pickup and keep the rest point available to pedestrians throughout.",
  },
];

const reportingTopics: readonly Topic[] = [
  {
    key: "uneven-road",
    category: "roads",
    title: "Uneven road surface along the neighbourhood approach",
    description:
      "An illustrative road photograph introduces a report about an uneven section of roadway.",
    approach:
      "Ask the responsible road authority to assess the surface; neighbours should not attempt road repairs.",
    severity: "medium",
  },
  {
    key: "drainage-route",
    category: "flooding",
    title: "Waterlogging affects an example walking route",
    description:
      "A waterlogging photograph illustrates how standing water can interrupt a pedestrian route.",
    approach:
      "Discuss safe alternatives and request assessment by the responsible drainage team; do not enter floodwater.",
    severity: "medium",
  },
  {
    key: "streetlight-check",
    category: "lighting",
    title: "Streetlight assessment requested near the shared route",
    description:
      "This example introduces a request for the responsible lighting team to assess a public-space approach.",
    approach:
      "Report the location to qualified lighting staff; do not touch electrical equipment or attempt repairs.",
    severity: "medium",
  },
  {
    key: "road-edge",
    category: "roads",
    title: "Road-edge damage needs a qualified assessment",
    description:
      "This road-surface example illustrates why damage beside a pedestrian approach should be documented clearly.",
    approach:
      "Request an assessment from the responsible road team and avoid entering the carriageway to inspect or repair it.",
    severity: "medium",
  },
  {
    key: "pothole-approach",
    category: "roads",
    title: "Pothole assessment requested on the local approach road",
    description:
      "An illustrative road photograph introduces a request to assess an uneven approach used by neighbours.",
    approach:
      "Share location details with qualified road staff. Do not direct traffic or attempt to fill a pothole.",
    severity: "medium",
  },
  {
    key: "rainwater-corner",
    category: "flooding",
    title: "Rainwater pooling near a neighbourhood corner",
    description:
      "This example uses an illustrative waterlogging scene to explain a potential interruption to public access.",
    approach:
      "Ask the drainage authority to inspect the location and keep clear of standing water and open drains.",
    severity: "medium",
  },
  {
    key: "lighting-approach",
    category: "lighting",
    title: "Lighting review needed along a pedestrian approach",
    description:
      "An illustrative public-lighting scene introduces a request for an official lighting inspection.",
    approach:
      "Describe the approach for qualified lighting staff without climbing poles or touching electrical equipment.",
    severity: "medium",
  },
  ...communityTopics,
];

export type ShowcaseIssueBlueprint = Topic & {
  status: ShowcaseIssueStatus;
  index: number;
};

/** Fixed, reviewable counts. The owning transaction supplies identities, locations and assets. */
export function showcaseIssueBlueprints(): ShowcaseIssueBlueprint[] {
  const result: ShowcaseIssueBlueprint[] = [];
  const reportedCategories: readonly Category[] = [
    ...Array<Category>(20).fill("roads"),
    ...Array<Category>(10).fill("flooding"),
    ...Array<Category>(10).fill("lighting"),
    ...Array<Category>(10).fill("access"),
    ...Array<Category>(5).fill("waste"),
  ];
  for (const [status, count] of Object.entries(showcaseIssueCounts) as [
    ShowcaseIssueStatus,
    number,
  ][]) {
    for (let i = 0; i < count; i++) {
      const progressedIndex = result.length - showcaseIssueCounts.reported;
      const category =
        status === "reported"
          ? reportedCategories[i]
          : progressedIndex % 2 === 0
            ? "parks"
            : "waste";
      const topics = (status === "reported" ? reportingTopics : communityTopics).filter(
        (topic) => topic.category === category,
      );
      const topicIndex = status === "reported" ? i : Math.floor(progressedIndex / 2);
      result.push({ ...topics[topicIndex % topics.length], status, index: result.length });
    }
  }
  return result;
}
