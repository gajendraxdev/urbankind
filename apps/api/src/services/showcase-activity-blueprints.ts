/** Content only. These examples never represent a real meeting, payment or completed work. */
export const activityPlans = [
  {
    title: "Neighbourhood litter mapping",
    detail:
      "Map ordinary litter hotspots, discuss accessible walking routes and prepare a supervised cleanup checklist.",
    supply: "Reusable sorting gloves",
    unit: "pairs",
  },
  {
    title: "Community garden planning",
    detail:
      "Compare ideas for shared planters, choose locally appropriate plants and prepare a watering rota.",
    supply: "Small reusable planters",
    unit: "planters",
  },
  {
    title: "Accessible streets discussion",
    detail:
      "Review example footpath photographs and discuss how to document access barriers for qualified authorities.",
    supply: "Accessibility review support",
    unit: "hours",
  },
  {
    title: "Waste sorting orientation",
    detail:
      "Discuss dry-waste separation, reusable collection materials and clear instructions for neighbours.",
    supply: "Reusable sorting bags",
    unit: "bags",
  },
  {
    title: "Park care planning circle",
    detail:
      "Compare park care priorities and prepare an inclusive volunteer briefing without disturbing plants or wildlife.",
    supply: "Volunteer briefing support",
    unit: "hours",
  },
  {
    title: "Rain-ready neighbourhood briefing",
    detail:
      "Review sample drainage reports, safe alternative routes and contacts for responsible professional teams.",
    supply: "Community information design",
    unit: "hours",
  },
  {
    title: "First-time volunteer welcome",
    detail:
      "Prepare a welcoming introduction, discuss role choices and make a checklist for questions volunteers can ask organisers.",
    supply: "Welcome session support",
    unit: "hours",
  },
  {
    title: "Tree care learning circle",
    detail:
      "Learn how to document tree care needs and discuss appropriate maintenance with qualified local teams.",
    supply: "Learning session materials",
    unit: "kits",
  },
  {
    title: "Public space photo documentation",
    detail:
      "Discuss useful framing, privacy-aware photography and clear location notes for community reports.",
    supply: "Photo documentation guidance",
    unit: "hours",
  },
  {
    title: "Neighbourhood reuse exchange planning",
    detail:
      "Plan how neighbours could describe reusable materials, check their condition and coordinate a responsible exchange.",
    supply: "Reusable collection crates",
    unit: "crates",
  },
  {
    title: "Community notice design workshop",
    detail:
      "Draft readable notices with short instructions, accessible language and clear contact routes.",
    supply: "Notice design support",
    unit: "hours",
  },
  {
    title: "Shared walkway care checklist",
    detail:
      "Discuss ways to keep walking routes clear and document maintenance needs without carrying out repairs.",
    supply: "Reusable cleanup kits",
    unit: "kits",
  },
] as const;

export const updateMessages = [
  "Our planning notes focus on clear roles, an accessible route and a short orientation for first-time volunteers.",
  "We are sharing a materials checklist so neighbours can see what an organised community activity might need.",
  "This week’s discussion explores how useful photographs and precise location notes can make a report easier to understand.",
  "Our community checklist includes permission, safe access, suitable equipment and a named organiser before any real activity.",
  "We are comparing ways to welcome people with different skills, languages and availability into local volunteering.",
  "A simple progress update should explain the next step, who is responsible and what evidence will be shared.",
  "Our example resource plan separates reusable equipment from specialist work that should be handled by qualified teams.",
  "We are discussing how to keep community information concise while making contact details and participation choices easy to find.",
  "The planning circle is exploring how to document a public space respectfully without photographing people’s private information.",
  "We are reviewing an inclusive event briefing with a clear purpose, suitable volunteer roles and an accessible communication plan.",
  "Our shared notes highlight that a proposed fix needs permission and appropriate expertise before work can begin.",
  "We are gathering ideas for a neighbourhood care calendar that makes small, practical contributions easier to coordinate.",
] as const;

export const commentMessages = {
  issue: [
    "A closer view of the affected area would help distinguish the maintenance need from the surrounding street.",
    "Could the location notes mention the nearest recognisable entrance so the responsible team can find the spot?",
    "Please keep the walking route and any access barriers in the description when planning the next step.",
    "A short checklist of what needs assessment would make this report easier to hand over to the appropriate team.",
    "It would help to separate what neighbours can safely document from work that needs qualified professionals.",
    "Could the next update explain which permission or assessment is needed before anyone takes action?",
    "Clear location notes and one focused photo should make the community discussion easier to follow.",
    "Please record any access needs in the planning notes so an eventual response works for more neighbours.",
  ],
  mission: [
    "A short introduction for first-time volunteers would help people understand the proposed roles.",
    "Could the organiser share a simple equipment checklist before an actual activity is arranged?",
    "The plan would be easier to follow with one contact person and a clear explanation of each volunteer role.",
    "Please include an accessible participation option for neighbours who cannot join a walking activity.",
    "A brief safety orientation and clear stop-work conditions belong in any real event plan.",
    "The schedule could leave time for questions before volunteers choose what they can help with.",
    "It would be useful to explain how photographs and progress notes would be collected respectfully.",
    "A concise materials list helps people decide whether to contribute skills, equipment or time.",
  ],
  post: [
    "This checklist makes it easier to see the next practical step and the type of help an organiser might need.",
    "Could a future update include a short summary of the questions still waiting for an organiser’s decision?",
    "Keeping the instructions short and readable should help more neighbours participate in the discussion.",
    "The focus on an accessible route is useful. Please keep that consideration in the planning notes.",
    "A simple list of responsibilities would help distinguish volunteer roles from specialist work.",
    "The update could also explain how community feedback will be included in the next planning round.",
    "It is helpful to see materials and skills listed separately when considering different ways to contribute.",
    "A short caption explaining the illustrative photograph would make the update’s context even clearer.",
  ],
} as const;

export const replyMessages = [
  "Agreed. That point belongs in the planning checklist before any real activity is organised.",
  "Thanks for raising this. A clear note from the organiser would make the next step easier to understand.",
  "That is a useful distinction. We should keep documentation separate from work that requires specialist skills.",
  "An accessible alternative would help more neighbours take part in a future community activity.",
  "A short checklist sounds helpful, particularly for someone joining a community discussion for the first time.",
  "The next update could collect these questions in one place so the organiser can respond clearly.",
  "Keeping the location and proposed role clear should make the discussion more practical.",
  "Yes, permission and a suitable safety assessment should come before any real work is arranged.",
] as const;

export const budgetItems = [
  [
    { label: "Reusable gloves", estimate: 2400 },
    { label: "Sorting bags and crates", estimate: 1800 },
    { label: "Volunteer briefing materials", estimate: 1200 },
  ],
  [
    { label: "Locally appropriate plants", estimate: 3600 },
    { label: "Reusable planters", estimate: 2800 },
    { label: "Watering equipment", estimate: 1400 },
  ],
  [
    { label: "Accessible information materials", estimate: 1800 },
    { label: "Orientation supplies", estimate: 2200 },
    { label: "Reusable activity kits", estimate: 3000 },
  ],
  [
    { label: "Community notice materials", estimate: 1500 },
    { label: "Learning session supplies", estimate: 2500 },
    { label: "Shared reusable equipment", estimate: 4200 },
  ],
] as const;
