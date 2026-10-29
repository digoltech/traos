"use client";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
} from "react";
import type { LocationSuggestion } from "../lib/india-locations";
import "../styles/location-input.css";

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "onSelect"
> & {
  value: string;
  onValueChange: (value: string) => void;
  kind?: "city" | "state";
};
export function LocationInput({
  value,
  onValueChange,
  kind = "city",
  onFocus,
  onBlur,
  onKeyDown,
  ...props
}: Props) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(-1);
  const [result, setResult] = useState<{
    query: string;
    options: LocationSuggestion[];
    message: string;
    attribution?: string;
  } | null>(null);
  const query = value.trim();
  const options = result?.query === query ? result.options : [];
  const open =
    focused &&
    !dismissed &&
    query.length >= 2 &&
    !props.readOnly &&
    !props.disabled;
  useEffect(() => {
    if (open && active >= 0)
      document
        .getElementById(`${id}-${active}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [active, open, id]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/india-cities?q=${encodeURIComponent(query)}&kind=${kind}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("Lookup failed");
        const data = await response.json();
        if (!controller.signal.aborted)
          setResult({
            query,
            options: data.locations ?? [],
            attribution: data.attribution,
            message: data.unavailable
              ? "Location lookup is unavailable. Try again or enter the location manually."
              : /^\d{1,5}$/.test(query)
                ? "Enter all 6 digits of the pincode."
                : "No matches. You can enter the location manually.",
          });
      } catch {
        if (!controller.signal.aborted)
          setResult({
            query,
            options: [],
            message:
              "Location lookup is unavailable. Try again or enter the location manually.",
          });
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, kind, open]);
  function choose(option: LocationSuggestion) {
    onValueChange(kind === "state" || option.kind === "state" ? option.state : option.city || option.state);
    setDismissed(true);
    setActive(-1);
    inputRef.current?.focus();
  }
  return (
    <span className="location-input">
      <input
        {...props}
        ref={inputRef}
        value={value}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={
          open && active >= 0 && options[active] ? `${id}-${active}` : undefined
        }
        placeholder={
          props.placeholder ??
          (kind === "state"
            ? "Search state"
            : "Search city, state, or 6-digit pincode")
        }
        onChange={(event) => {
          onValueChange(event.target.value);
          setDismissed(false);
          setActive(-1);
        }}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented) return;
          if (event.key === "Escape") {
            setDismissed(true);
            return;
          }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setDismissed(false);
            setActive((index) =>
              options.length
                ? index < 0
                  ? event.key === "ArrowDown"
                    ? 0
                    : options.length - 1
                  : (index +
                      (event.key === "ArrowDown" ? 1 : -1) +
                      options.length) %
                    options.length
                : -1,
            );
          } else if (
            event.key === "Enter" &&
            open &&
            active >= 0 &&
            options[active]
          ) {
            event.preventDefault();
            choose(options[active]);
          }
        }}
      />
      {open && (
        <span
          id={`${id}-list`}
          className="location-options"
          role="listbox"
          aria-label="Location suggestions"
        >
          {options.length ? (
            options.map((option, index) => (
              <span
                key={`${option.label}-${index}`}
                id={`${id}-${index}`}
                role="option"
                aria-selected={active === index}
                className="location-option"
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => setActive(index)}
                onClick={(event) => {
                  event.preventDefault();
                  choose(option);
                }}
              >
                <strong>{kind === "state" || option.kind === "state" ? option.state : option.city}</strong>
                {option.kind === "state" && <small className="location-kind">State</small>}
                <span>{option.label}</span>
              </span>
            ))
          ) : (
            <span className="location-empty" role="status">
              {result?.query === query
                ? result.message
                : "Searching locations…"}
            </span>
          )}
          {result?.query === query && result.attribution && <small className="location-attribution">{result.attribution}</small>}
        </span>
      )}
    </span>
  );
}
