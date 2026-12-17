/** The themes to choose from. Their colours, swatches included, live in tokens.css. */
export interface Theme {
  id: string;
  name: string;
  note: string;
}

export const THEMES: Theme[] = [
  { id: "night-shift", name: "Night Shift", note: "The original: deep navy, built for long sessions" },
  { id: "departures", name: "Departures", note: "An airport board at night: black and flap-board amber" },
  { id: "blueprint", name: "Blueprint", note: "Cobalt drafting paper with chalk-white lines" },
  { id: "island-dusk", name: "Island Dusk", note: "Plum sky, coral and mango, the hour after sunset" },
  { id: "terminal", name: "Terminal", note: "Green phosphor, monospace everything" },
  { id: "paper", name: "Paper", note: "Light. Warm newsprint and black ink" },
  { id: "glacier", name: "Glacier", note: "Light. White ice, slate ink, deep-water blue" },
];
