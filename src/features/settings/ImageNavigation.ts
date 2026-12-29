import { createContext } from "react";

// Settings, the image browser and item details share one modal focus scope.
export const ImageNavigation = createContext<{
  host: HTMLDivElement | null;
  setBrowsing: (active: boolean | "remove") => void;
  digestId: string | null;
  openDigest: (id: string | null) => void;
  itemId: string | null;
  openItem: (id: string | null) => void;
} | null>(null);
