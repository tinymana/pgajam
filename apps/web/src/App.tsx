import { CORPORA, ENGINE_VERSION } from "@pgajam/engine";
import golden from "@pgajam/engine/golden/hashes.json";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { startRendererSpike, type SpikeStatus } from "./spike/rendererSpike";

const goldenHashes: Record<string, string> = golden;

/**
 * Engine workbench. Two jobs for now:
 *  1. Run every engine determinism corpus in this browser and show the hashes.
 *  2. Run the renderer spike and report which graphics backend is in use.
 * Add ?forceWebGL=1 to the URL to exercise the WebGL 2 fallback path.
 */
export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [spike, setSpike] = useState<SpikeStatus>({ state: "starting" });
  const results = useMemo(() => CORPORA.map((corpus) => ({ ...corpus, hash: corpus.run() })), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const forceWebGL = new URLSearchParams(window.location.search).has("forceWebGL");
    return startRendererSpike(canvas, { forceWebGL }, setSpike);
  }, []);

  const backend =
    spike.state === "running" ? spike.backend : spike.state === "error" ? `error: ${spike.message}` : "starting";

  return (
    <div style={{ position: "relative", height: "100%" }}>
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
      <dl style={panel}>
        <dt>engine</dt>
        <dd data-testid="engine-version">{ENGINE_VERSION}</dd>
        {results.map(({ id, title, hash }) => {
          const matches = hash === goldenHashes[id];
          return (
            <Fragment key={id}>
              <dt>determinism · {title}</dt>
              <dd>
                <span data-testid={`corpus-hash-${id}`}>{hash}</span>{" "}
                <span data-testid={`corpus-match-${id}`} style={{ color: matches ? "#7CFC8A" : "#FF6B6B" }}>
                  {matches ? "matches golden" : `MISMATCH (golden ${goldenHashes[id] ?? "missing"})`}
                </span>
              </dd>
            </Fragment>
          );
        })}
        <dt>graphics backend</dt>
        <dd data-testid="backend">{backend}</dd>
        {spike.state === "running" && (
          <>
            <dt>frame time</dt>
            <dd data-testid="frame-ms">{spike.frameMs.toFixed(1)} ms</dd>
          </>
        )}
      </dl>
    </div>
  );
}

const panel: React.CSSProperties = {
  position: "absolute",
  top: 12,
  left: 12,
  margin: 0,
  padding: "10px 14px",
  display: "grid",
  gridTemplateColumns: "auto auto",
  gap: "4px 14px",
  font: "13px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace",
  color: "#e8ecff",
  background: "rgba(11,16,32,0.78)",
  borderRadius: 8,
};
