import { CORPORA } from "@pgajam/engine";
import golden from "@pgajam/engine/golden/hashes.json";
import { Fragment, useEffect, useState } from "react";
import type { Game } from "../game/Game";
import { useStore } from "../game/store";

const goldenHashes: Record<string, string> = golden;

/** Shown with ?debug: engine version, graphics backend and the determinism hashes for this browser. */
export function DebugPanel({ game }: { game: Game }) {
  const hud = useStore(game.store);
  const [hashes, setHashes] = useState<Record<string, string>>({});

  useEffect(() => {
    // Run after first paint so the page appears before the corpora (about a second of work) run.
    const timer = window.setTimeout(() => {
      const result: Record<string, string> = {};
      for (const corpus of CORPORA) result[corpus.id] = corpus.run();
      setHashes(result);
    }, 50);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <dl className="debug">
      <dt>engine</dt>
      <dd data-testid="engine-version">{hud.engineVersion}</dd>
      <dt>graphics backend</dt>
      <dd data-testid="backend">{hud.phase === "error" ? `error: ${hud.error}` : hud.backend || "starting"}</dd>
      <dt>phase</dt>
      <dd data-testid="phase">{hud.phase}</dd>
      {CORPORA.map(({ id, title }) => {
        const hash = hashes[id];
        const matches = hash === goldenHashes[id];
        return (
          <Fragment key={id}>
            <dt>determinism · {title}</dt>
            <dd>
              <span data-testid={`corpus-hash-${id}`}>{hash ?? "running"}</span>{" "}
              {hash && (
                <span data-testid={`corpus-match-${id}`} style={{ color: matches ? "#7CFC8A" : "#FF6B6B" }}>
                  {matches ? "matches golden" : `MISMATCH (golden ${goldenHashes[id] ?? "missing"})`}
                </span>
              )}
            </dd>
          </Fragment>
        );
      })}
    </dl>
  );
}
