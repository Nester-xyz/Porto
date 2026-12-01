import * as React from "react";
import { CalendarIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { TDateRange } from "@/types/render";

function formatDate(date: Date | undefined) {
  if (!date) return "";
  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function isValidDate(date: Date | undefined) {
  return !!date && !isNaN(date.getTime());
}

function SingleDatePicker({
  id,
  label,
  date: initialDate,
  onDateChange,
}: {
  id: string;
  label: string;
  date: Date;
  onDateChange: (date: Date) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [date, setDate] = React.useState<Date | undefined>(initialDate);
  const [month, setMonth] = React.useState<Date | undefined>(initialDate);
  const [value, setValue] = React.useState(formatDate(initialDate));
  const [prevInitialDate, setPrevInitialDate] = React.useState(initialDate);

  // Sync local state when the parent passes a new date.
  if (prevInitialDate !== initialDate) {
    setPrevInitialDate(initialDate);
    setDate(initialDate);
    setMonth(initialDate);
    setValue(formatDate(initialDate));
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label
        htmlFor={id}
        className="text-[13px] font-semibold text-muted-foreground"
      >
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          value={value}
          placeholder="Jun 1, 2025"
          className="pr-11"
          onChange={(e) => {
            const parsed = new Date(e.target.value);
            setValue(e.target.value);
            if (isValidDate(parsed)) {
              setDate(parsed);
              setMonth(parsed);
              onDateChange(parsed);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
            }
          }}
        />
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-0 right-0"
              aria-label={`Pick the ${label.toLowerCase()} date`}
            >
              <CalendarIcon />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className="w-auto overflow-hidden p-0"
            align="end"
            sideOffset={8}
          >
            <Calendar
              mode="single"
              selected={date}
              captionLayout="dropdown"
              month={month}
              onMonthChange={setMonth}
              onSelect={(picked) => {
                if (!picked) return;
                setDate(picked);
                setValue(formatDate(picked));
                onDateChange(picked);
                setOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}

export function Calendar28({
  onDateChange,
  initialDate,
}: {
  onDateChange: (range: TDateRange) => void;
  initialDate: TDateRange;
}) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 p-0 text-sm font-extrabold">
        Tweets posted between
      </legend>
      <div className="grid grid-cols-2 gap-3">
        <SingleDatePicker
          id="date-from"
          label="From"
          date={initialDate.min_date!}
          onDateChange={(date) =>
            onDateChange({ ...initialDate, min_date: date })
          }
        />
        <SingleDatePicker
          id="date-to"
          label="To"
          date={initialDate.max_date!}
          onDateChange={(date) =>
            onDateChange({ ...initialDate, max_date: date })
          }
        />
      </div>
    </fieldset>
  );
}
