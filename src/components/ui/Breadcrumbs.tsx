import { ChevronRightIcon } from "@/src/components/ui/icons";
import type { ComponentProps, ReactNode } from "react";
import { Breadcrumb, Breadcrumbs as AriaBreadcrumbs, Link } from "react-aria-components";
import type { BreadcrumbsProps } from "react-aria-components";
import { cn } from "@/src/lib/cn";

// Adapted from Intent UI's breadcrumbs.
export function Breadcrumbs<T extends object>({ "aria-label": label, className, ...props }: BreadcrumbsProps<T>) {
  return (
    <nav className={cn("breadcrumbs", className)} aria-label={label}>
      <AriaBreadcrumbs {...props} className="breadcrumb-list" render={(listProps) => <ol {...listProps} aria-label={undefined} role="list" />} />
    </nav>
  );
}

type BreadcrumbsItemProps = Omit<ComponentProps<typeof Breadcrumb>, "children"> & {
  children: ReactNode;
  count?: { value: number; label: string };
  href?: string;
  onClick?: ComponentProps<typeof Link>["onClick"];
};

export function BreadcrumbsItem({ children, className, count, href, onClick, ...props }: BreadcrumbsItemProps) {
  return (
    <Breadcrumb className={cn("breadcrumb-item", className)} data-slot="breadcrumb-item" {...props}>
      {({ isCurrent }) => (
        <>
          {!isCurrent && href ? <Link className="breadcrumb-link" href={href} onClick={onClick}>{children}</Link> : children}
          {isCurrent && count ? (
            <span className="breadcrumb-count" role="status">
              <span className="sr-only">{count.label}</span>
              <span aria-hidden="true">{count.value}</span>
            </span>
          ) : null}
          {!isCurrent && <ChevronRightIcon className="breadcrumb-separator" size={18} aria-hidden="true" />}
        </>
      )}
    </Breadcrumb>
  );
}
