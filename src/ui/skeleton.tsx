/** @jsxRuntime automatic @jsxImportSource react */
import { cn } from "./cn";

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-none bg-cds-skeleton-background", className)}
      {...props}
    />
  );
}

export { Skeleton };
