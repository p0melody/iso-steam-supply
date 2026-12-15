import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Number input that keeps local text while typing and syncs when the model changes. */
export function NumField({
  value,
  onValue,
  step,
  min,
  max,
  className,
  title,
  testId,
}: {
  value: number;
  onValue: (n: number) => void;
  step?: number;
  min?: number;
  max?: number;
  className?: string;
  title?: string;
  testId?: string;
}) {
  const [txt, setTxt] = useState(String(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setTxt(String(value));
  }, [value]);
  return (
    <input
      type="number"
      className={cn("field tight tnum-mono", className)}
      value={txt}
      step={step}
      min={min}
      max={max}
      title={title}
      data-testid={testId}
      onFocus={() => (focused.current = true)}
      onBlur={() => {
        focused.current = false;
        setTxt(String(value));
      }}
      onChange={(e) => {
        setTxt(e.target.value);
        onValue(+e.target.value || 0);
      }}
    />
  );
}

export function IconBtn({
  children,
  onClick,
  title,
  active,
  disabled,
  danger,
  className,
  testId,
}: {
  children: ReactNode;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  title?: string;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  className?: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
      className={cn(
        "inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-2 text-[12.5px] font-medium transition-[background-color,border-color,color,transform] duration-100 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-35",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : danger
            ? "border-border bg-card text-foreground hover:border-destructive hover:text-destructive"
            : "border-border bg-card text-foreground hover:border-primary/50 hover:bg-secondary",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Section({ title, children, aside, className }: { title: string; children: ReactNode; aside?: ReactNode; className?: string }) {
  return (
    <section className={cn("border-b border-border px-4 py-4 last:border-b-0", className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="panel-h">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Hint({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("mt-2.5 text-[11.5px] leading-relaxed text-muted-foreground", className)}>{children}</p>;
}
