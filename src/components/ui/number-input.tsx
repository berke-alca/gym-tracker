"use client";

import { useState, type InputHTMLAttributes } from "react";
import { parseDecimal } from "@/lib/utils";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "inputMode"> & {
  value: number | null;
  onChange: (v: number | null) => void;
  /** Kommazahlen erlauben (Gewicht). */
  decimal?: boolean;
  min?: number;
  max?: number;
  /**
   * Wert, der beim Verlassen eines leeren Feldes eingesetzt wird
   * (z. B. 1 bei „Sätze“). Während des Tippens darf das Feld leer sein.
   */
  emptyFallback?: number | null;
  /**
   * Beim Antippen leeren: Der bisherige Wert bleibt als grauer Platzhalter
   * sichtbar, die erste Ziffer ersetzt ihn. Wird nichts getippt, bleibt der
   * alte Wert erhalten. (iOS markiert Text beim Fokus nicht zuverlässig.)
   */
  clearOnFocus?: boolean;
};

const fmt = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));

/**
 * Zahlenfeld mit eigenem Text-Zustand: lässt sich komplett leeren,
 * behält „62,“ beim Tippen und übernimmt erst gültige Zahlen.
 */
export function NumberInput({ value, onChange, decimal, min = 0, max = 1000, emptyFallback = null, clearOnFocus, placeholder, onFocus, onBlur, ...rest }: Props) {
  const [text, setText] = useState<string | null>(null);
  // Wert beim Antippen – zum Wiederherstellen, falls nichts getippt wird
  const [before, setBefore] = useState<number | null>(null);
  const editing = text !== null;
  const shown = editing ? text : fmt(value);
  const hint = editing && clearOnFocus && text === "" && before !== null ? fmt(before) : placeholder;

  return (
    <input
      {...rest}
      inputMode={decimal ? "decimal" : "numeric"}
      autoComplete="off"
      value={shown}
      placeholder={hint}
      onFocus={(e) => {
        setBefore(value);
        setText(clearOnFocus ? "" : fmt(value));
        if (!clearOnFocus) {
          const el = e.currentTarget;
          // iOS ignoriert select() direkt im Fokus-Event
          requestAnimationFrame(() => el.setSelectionRange(0, el.value.length));
        }
        onFocus?.(e);
      }}
      onChange={(e) => {
        let raw = e.target.value.replace(/[^\d.,]/g, "");
        if (!decimal) raw = raw.replace(/[.,]/g, "");
        setText(raw);
        const n = decimal ? parseDecimal(raw) : raw === "" ? null : parseInt(raw, 10);
        if (n === null) {
          if (raw === "") onChange(null);
        } else if (Number.isFinite(n) && n >= min && n <= max) {
          onChange(n);
        }
      }}
      onBlur={(e) => {
        if (text === "" || text === null) {
          // Nichts eingegeben → alten Wert behalten bzw. Ersatzwert setzen
          const keep = clearOnFocus && text === "" ? before : null;
          const next = keep ?? emptyFallback;
          if (next !== value) onChange(next);
        } else {
          const n = decimal ? parseDecimal(text) : parseInt(text, 10);
          if (n === null || !Number.isFinite(n) || n < min || n > max) onChange(before ?? emptyFallback);
        }
        setText(null);
        onBlur?.(e);
      }}
    />
  );
}
