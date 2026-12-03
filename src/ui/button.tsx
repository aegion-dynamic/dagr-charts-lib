/** @jsxRuntime automatic @jsxImportSource react */
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "./cn";

const buttonVariants = cva(
  "inline-flex items-center justify-between gap-2 whitespace-nowrap text-left type-body-compact-01 border border-transparent outline-none transition-colors duration-[70ms] ease-cds-standard focus-visible:focus-cds-inset disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-transparent disabled:bg-cds-button-disabled disabled:text-cds-text-on-color-disabled [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-cds-button-primary text-cds-text-on-color hover:bg-cds-button-primary-hover active:bg-cds-button-primary-active",
        destructive:
          "bg-cds-button-danger-primary text-cds-text-on-color hover:bg-cds-button-danger-hover active:bg-cds-button-danger-hover",
        outline:
          "bg-transparent border-cds-button-tertiary text-cds-button-tertiary hover:bg-cds-button-tertiary-hover hover:text-cds-text-inverse focus-visible:bg-cds-button-tertiary focus-visible:text-cds-text-inverse disabled:bg-transparent disabled:border-cds-button-disabled disabled:text-cds-text-disabled",
        tertiary:
          "bg-transparent border-cds-button-tertiary text-cds-button-tertiary hover:bg-cds-button-tertiary-hover hover:text-cds-text-inverse focus-visible:bg-cds-button-tertiary focus-visible:text-cds-text-inverse disabled:bg-transparent disabled:border-cds-button-disabled disabled:text-cds-text-disabled",
        secondary:
          "bg-cds-button-secondary text-cds-text-on-color hover:bg-cds-button-secondary-hover",
        ghost:
          "bg-transparent text-cds-link-primary hover:bg-cds-background-hover hover:text-cds-link-primary-hover active:bg-cds-background-active disabled:bg-transparent disabled:text-cds-text-disabled",
        link: "h-auto border-0 bg-transparent px-0 text-cds-link-primary hover:text-cds-link-primary-hover hover:underline focus-visible:shadow-none focus-visible:outline-1 focus-visible:outline-cds-focus disabled:bg-transparent disabled:text-cds-text-disabled",
        "danger-tertiary":
          "bg-transparent border-cds-button-danger-secondary text-cds-button-danger-secondary hover:border-cds-button-danger-hover hover:bg-cds-button-danger-hover hover:text-cds-text-on-color disabled:bg-transparent disabled:border-cds-button-disabled disabled:text-cds-text-disabled",
        "danger-ghost":
          "bg-transparent text-cds-button-danger-secondary hover:bg-cds-button-danger-hover hover:text-cds-text-on-color disabled:bg-transparent disabled:text-cds-text-disabled",
      },
      size: {
        default: "h-10 px-4",
        xs: "h-6 gap-1 px-2 type-label-01 [&_svg]:size-3.5",
        sm: "h-8 px-3",
        lg: "h-12 px-4",
        xl: "h-16 items-start px-4 pt-[14px]",
        "icon-xs": "size-6 justify-center p-0 [&_svg]:size-3.5",
        icon: "size-10 justify-center p-0",
        "icon-sm": "size-8 justify-center p-0",
        "icon-lg": "size-12 justify-center p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        data-slot="button"
        data-variant={variant ?? "default"}
        data-size={size ?? "default"}
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
