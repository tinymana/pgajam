import { ENGINE_VERSION, m0CorpusHash } from "@pgajam/engine";
import golden from "@pgajam/engine/golden/m0.json";
import { useEffect, useMemo, useRef, useState } from "react";
import { startRendererSpike, type SpikeStatus } from "./spike/rendererSpike";

/**
 * Milestone 0 workbench. Two jobs:
 *  1. Run the engine's determinism corpus in this browser and show the hash.
 *  2. Run the renderer spike and report which graphics backend is in use.
 * Add ?forceWebGL=1 to the URL to exercise the WebGL 2 fallback path.
 */
export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [spike, setSpike] = useState<SpikeStatus>({ state: "starting" });
  const hash = useMemo(() => m0CorpusHash(), []);
  const matches = hash === golden.m0CorpusHash;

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
        <dt>determinism hash</dt>
        <dd>
          <span data-testid="corpus-hash">{hash}</span>{" "}
          <span data-testid="corpus-match" style={{ color: matches ? "#7CFC8A" : "#FF6B6B" }}>
            {matches ? "matches golden" : `MISMATCH (golden ${golden.m0CorpusHash})`}
          </span>
        </dd>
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
