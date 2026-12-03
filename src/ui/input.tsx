/** @jsxRuntime automatic @jsxImportSource react */
import * as React from "react";

import { cn } from "./cn";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full px-4 py-0 bg-cds-field-01 border-0 border-b border-cds-border-strong-01 text-cds-text-primary type-body-compact-01 placeholder:text-cds-text-placeholder outline-2 outline-transparent -outline-offset-2 transition-[outline-color] duration-[70ms] ease-cds-standard focus-visible:outline-cds-focus aria-invalid:outline-cds-support-error disabled:cursor-not-allowed disabled:border-transparent disabled:text-cds-text-disabled disabled:placeholder:text-cds-text-disabled file:mr-4 file:h-full file:border-0 file:bg-transparent file:type-body-compact-01 file:font-semibold file:text-cds-link-primary",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
