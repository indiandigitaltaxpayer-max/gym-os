export const gymThemes = [
  { id: "classic-red", name: "Classic Red", accent: "#D41514", background: "#f5f2ef", sidebar: "#080808", description: "Warm neutrals with a bold red accent." },
  { id: "black-amber", name: "Black & Amber", accent: "#FFB000", background: "#171717", sidebar: "#080808", description: "Dark workspace with high-contrast amber accents." },
  { id: "ocean-blue", name: "Ocean Blue", accent: "#1769AA", background: "#eff5fa", sidebar: "#102a43", description: "Cool blue surfaces and a deep navy sidebar." },
] as const;

export type GymBranding = { brandName: string; brandColor: string; brandTheme: string; brandLogoDataUrl: string | null };

export function accentTextColor(color: string) {
  const rgb = [1, 3, 5].map(start => parseInt(color.slice(start, start + 2), 16));
  return rgb[0]! * .299 + rgb[1]! * .587 + rgb[2]! * .114 > 150 ? "#171717" : "#ffffff";
}
