/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import * as React from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@radix-ui/react-icons";
import { DayPicker } from "react-day-picker";

import { cn } from "./cn";
import { buttonVariants } from "./button";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("bg-cds-layer-01 p-2 text-cds-text-primary", className)}
      classNames={{
        // react-day-picker v9 class keys, styled as a Carbon date picker.
        months: "relative flex flex-col gap-4 sm:flex-row",
        month: "space-y-2",
        month_caption: "flex h-10 items-center justify-center",
        caption_label: "type-heading-compact-01 text-cds-text-primary",
        nav: "absolute inset-x-0 top-0 flex h-10 items-center justify-between",
        button_previous: cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "z-10 text-cds-icon-primary hover:text-cds-icon-primary",
        ),
        button_next: cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "z-10 text-cds-icon-primary hover:text-cds-icon-primary",
        ),
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday: "flex size-10 items-center justify-center type-label-01 text-cds-text-secondary",
        week: "flex w-full",
        day: cn(
          "relative size-10 p-0 text-center type-body-compact-01 focus-within:relative focus-within:z-20",
          props.mode === "range" &&
            "[&.day-range-middle]:bg-cds-highlight",
        ),
        day_button:
          "flex size-10 items-center justify-center text-cds-text-primary outline-none transition-colors duration-[70ms] ease-cds-standard hover:bg-cds-layer-hover-01 focus-visible:outline-2 focus-visible:outline-cds-focus focus-visible:-outline-offset-2",
        range_start: "day-range-start",
        range_end: "day-range-end",
        selected:
          "[&>button]:bg-cds-interactive [&>button]:text-cds-text-on-color [&>button:hover]:bg-cds-button-primary-hover",
        today:
          "[&>button]:font-semibold [&>button]:text-cds-link-primary after:pointer-events-none after:absolute after:bottom-[7px] after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:bg-cds-link-primary",
        outside:
          "day-outside [&>button]:text-cds-text-helper aria-selected:[&>button]:bg-cds-highlight aria-selected:[&>button]:text-cds-text-primary",
        disabled:
          "[&>button]:cursor-not-allowed [&>button]:text-cds-text-disabled [&>button:hover]:bg-transparent",
        range_middle:
          "day-range-middle bg-cds-highlight [&>button]:!bg-transparent [&>button]:!text-cds-text-primary",
        hidden: "invisible",
        dropdowns: "flex items-center gap-2",
        dropdown: "bg-cds-field-01 type-body-compact-01 text-cds-text-primary",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, ...props }) =>
          orientation === "left" ? (
            <ChevronLeftIcon className="size-4" />
          ) : (
            <ChevronRightIcon className="size-4" />
          ),
      }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };
