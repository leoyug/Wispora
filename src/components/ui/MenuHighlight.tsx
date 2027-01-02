import type { ReactNode } from "react";
import { CollectionRendererContext, DefaultCollectionRenderer, type CollectionRenderer } from "react-aria-components/CollectionBuilder";
import { SlidingHighlight } from "./SlidingHighlight";

// Render decoration inside the scroll viewport, outside React Aria's item collection.
const renderer: CollectionRenderer = {
  CollectionRoot(props) {
    return <>
      <DefaultCollectionRenderer.CollectionRoot {...props} />
      <SlidingHighlight selector=".select-menu-option, .menu-item" />
    </>;
  },
  CollectionBranch: DefaultCollectionRenderer.CollectionBranch,
};

export function MenuHighlight({ children, grid }: { children: ReactNode; grid?: boolean }) {
  if (grid) return children;
  return <CollectionRendererContext.Provider value={renderer}>{children}</CollectionRendererContext.Provider>;
}
