import { prefersReducedMotion } from "@/src/lib/reducedMotion";
import { MorphIcon } from "morphicons/react";

const filter2 = "M4 6C9.3333 6 14.6667 6 20 6M6 12C10 12 14 12 18 12M9 18C11 18 13 18 15 18";
const filter2Check = "M4 6C9.3333 6 14.6667 6 20 6M6 12C10 12 14 12 18 12M9 18C9.6667 18 10.3333 18 11 18M15 18C15.6667 18.6667 16.3333 19.3333 17 20C18.3333 18.6667 19.6667 17.3333 21 16";

// Aria Icons Morph export for tabler:filter-2 and tabler:filter-2-check.
export function FilterIcon({ active }: { active: boolean }) {
  return (
    <MorphIcon
      icon={active ? filter2Check : filter2}
      spring="snappy"
      reducedMotion={prefersReducedMotion() ? "always" : "user"}
      size={20}
      strokeWidth={1.75}
      color="currentColor"
      focusable="false"
      aria-hidden="true"
    />
  );
}
