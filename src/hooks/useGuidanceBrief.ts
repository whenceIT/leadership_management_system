'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import type { GuidanceEngineInput } from '@/types/managerGuidance';
import type { GuidanceBriefResponse } from '@/app/api/ai/guidance-brief/route';

export type { GuidanceBriefResponse };

export interface UseGuidanceBriefResult {
  brief: GuidanceBriefResponse | null;
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

/**
 * Fetches an AI-generated guidance brief from /api/ai/guidance-brief.
 * Fires once when `input` stabilises (after a 600ms debounce) and re-fires
 * whenever the consultant list changes.
 *
 * Returns gracefully when the API key is absent — the route returns a stub.
 */
export function useGuidanceBrief(input: GuidanceEngineInput | null): UseGuidanceBriefResult {
  const [brief, setBrief]       = useState<GuidanceBriefResponse | null>(null);
  const [isLoading, setLoading] = useState(false);
  const [error, setError]       = useState<string | null>(null);

  // Stable fingerprint to detect meaningful changes (consultant list + date range)
  const fingerprint = input
    ? `${input.managerContext.userTier}|${input.consultants.length}|${input.dateRange?.startDate}|${input.dateRange?.endDate}`
    : null;

  const abortRef   = useRef<AbortController | null>(null);
  const timerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFpRef  = useRef<string | null>(null);

  const fetchBrief = useCallback(async (currentInput: GuidanceEngineInput, signal: AbortSignal) => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/guidance-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consultants:  currentInput.consultants,
          managerTier:  currentInput.managerContext.userTier,
          dateRange:    currentInput.dateRange,
        }),
        signal,
      });

      if (signal.aborted) return;

      if (!res.ok) {
        throw new Error(`Brief API returned ${res.status}`);
      }

      const data = (await res.json()) as GuidanceBriefResponse;
      if (!signal.aborted) setBrief(data);
    } catch (err) {
      if (signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Failed to load guidance brief';
      setError(msg);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!input || !fingerprint) return;
    // Skip if nothing meaningful changed
    if (fingerprint === lastFpRef.current) return;
    // Don't fire if consultants haven't loaded yet
    if (input.consultants.length === 0) return;

    // Clear any pending debounce / in-flight request
    if (timerRef.current) clearTimeout(timerRef.current);
    abortRef.current?.abort();

    timerRef.current = setTimeout(() => {
      lastFpRef.current = fingerprint;
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      fetchBrief(input, ctrl.signal);
    }, 600);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [fingerprint, input, fetchBrief]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const refresh = useCallback(() => {
    if (!input || input.consultants.length === 0) return;
    lastFpRef.current = null; // force re-fetch
    if (timerRef.current) clearTimeout(timerRef.current);
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    fetchBrief(input, ctrl.signal);
  }, [input, fetchBrief]);

  return { brief, isLoading, error, refresh };
}
