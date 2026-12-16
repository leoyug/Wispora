import type { ComponentProps } from "react";
import { cn } from "@/src/lib/cn";

type CardProps = ComponentProps<"div"> & { interactive?: boolean };

export function Card({ className, interactive, ...props }: CardProps) {
  return <div className={cn("card", interactive && "card-interactive", className)} {...props} />;
}
