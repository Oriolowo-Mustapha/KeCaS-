"use client";

import { useEffect, useRef, useState } from "react";

export interface TransitStreamEvent {
  topic: string;
  eventType: string;
  entityId: string;
  occurredAtUtc: string;
}

export function useTransitStream(
  topics: readonly string[],
  onEvent: (event: TransitStreamEvent) => void,
  enabled = true,
): { connected: boolean } {
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const topicKey = topics.join(",");

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") {
      return;
    }

    const url = topicKey
      ? `/api/v1/events/stream?topics=${encodeURIComponent(topicKey)}`
      : "/api/v1/events/stream";

    const es = new EventSource(url, { withCredentials: true });
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    es.onopen = () => {
      setConnected(true);
    };

    es.onerror = () => {
      setConnected(false);
    };

    const handler = (raw: MessageEvent) => {
      try {
        const parsed = JSON.parse(raw.data) as TransitStreamEvent;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          onEventRef.current(parsed);
        }, 250);
      } catch {
        // Ignore malformed event payloads.
      }
    };

    es.addEventListener("transit", handler);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      es.removeEventListener("transit", handler);
      es.close();
      setConnected(false);
    };
  }, [enabled, topicKey]);

  return { connected };
}
