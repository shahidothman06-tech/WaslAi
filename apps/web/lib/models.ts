"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import type { Dictionary } from "./i18n/dictionaries";

export type Model = { id: string; label: string; provider: string; tier: string; is_test: boolean };
export type Models = { default: string | null; models: Model[] };

export function modelLabel(t: Dictionary, m: Model): string {
  return m.is_test ? t.playground.testModel : m.label;
}

/** The models the server can use right now. */
export function useModels(): { models: Models | null; error: unknown } {
  const [models, setModels] = useState<Models | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let cancelled = false;
    api<Models>("/models")
      .then((m) => !cancelled && setModels(m))
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
    };
  }, []);
  return { models, error };
}
