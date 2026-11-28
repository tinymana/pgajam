import { useEffect, useRef, useState } from "react";
import { Game } from "./game/Game";
import { DebugPanel } from "./ui/DebugPanel";
import { Overlay } from "./ui/Overlay";
import "./ui/arcade.css";

declare global {
  interface Window {
    __arcadeGolf?: Game["debug"];
  }
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const params = new URLSearchParams(window.location.search);
  const debug = params.has("debug");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const instance = new Game(canvas, new URLSearchParams(window.location.search).has("forceWebGL"));
    setGame(instance);
    window.__arcadeGolf = instance.debug;
    void instance.init();
    return () => {
      instance.dispose();
      delete window.__arcadeGolf;
    };
  }, []);

  return (
    <div className="stage">
      <canvas ref={canvasRef} className="stage__canvas" />
      {game && <Overlay game={game} />}
      {debug && game && <DebugPanel game={game} />}
    </div>
  );
}
