import { CheckboxListDetailLine } from "./checkbox-list-detail-line";
import { Grid1 } from "./grid-1";
import { ListBullet } from "./list-bullet";
import { Masonry } from "./masonry";

const layouts = {
  cards: Grid1,
  masonry: Masonry,
  list: CheckboxListDetailLine,
  "compact-list": ListBullet,
} as const;

export function LayoutIcon({ mode }: { mode: keyof typeof layouts }) {
  const Icon = layouts[mode];
  return <Icon strokeWidth={1.75} focusable="false" aria-hidden="true" />;
}
