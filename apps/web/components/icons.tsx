const paths: Record<string, string> = {
  menu: "M4 6h16M4 12h16M4 18h16",
  home: "m3 10 9-7 9 7v10H3V10Zm6 10v-7h6v7",
  map: "m9 3-6 3v15l6-3 6 3 6-3V3l-6 3-6-3Zm0 0v15m6-12v15",
  plus: "M12 5v14M5 12h14",
  community:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8 0a4 4 0 0 1 0 8",
  flag: "M4 22V3m0 0c6-4 10 4 16 0v12c-6 4-10-4-16 0",
  building: "M3 21h18M6 21V5h12v16M9 8h1m4 0h1M9 12h1m4 0h1m-5 9v-5h4v5",
  heart:
    "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z",
  chart: "M4 3v17h17M8 16v-4m5 4V7m5 9v-7",
  briefcase: "M3 7h18v13H3V7Zm5 0V3h8v4M3 12c6 3 12 3 18 0m-9 1v3",
  shield: "m12 3 9 4v6c0 5-9 9-9 9s-9-4-9-9V7l9-4Zm-4 9 3 3 5-6",
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1 1-3Z",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Zm-8 13h4",
  user: "M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21v-2a8 8 0 0 1 16 0v2",
  chevron: "m9 5 7 7-7 7",
  check: "m5 12 4 4L19 6",
  search: "M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM16 16l5 5",
  upload: "M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Zm-8-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  spark: "m12 3 3 6 6 3-6 3-3 6-3-6-6-3 6-3 3-6",
  logout: "M10 3H3v18h7m5-14 5 5-5 5m-7-5h12",
};
export function Icon({ name, className = "" }: { name: string; className?: string }) {
  return (
    <svg
      className={`icon ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name] ?? paths.spark} />
    </svg>
  );
}
