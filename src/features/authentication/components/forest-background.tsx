"use client";

import { Pause, Play } from "lucide-react";
import { ForestAnimationScene } from "@/features/website/components/forest-animation-scene";
import { useForestAnimation } from "@/features/website/hooks/use-forest-animation";

export function ForestBackground() {
  const animation = useForestAnimation({ repeat: true });
  return <section className="login-forest-hero" aria-label="큰숲 애니메이션">
    <ForestAnimationScene sceneRef={animation.scene} playback={animation.playback} denseNightSky balloonTooltip />
    {animation.playback !== "static" && <button type="button" className="login-forest-control" onClick={animation.togglePlayback} aria-label={animation.playback === "playing" ? "애니메이션 멈추기" : "애니메이션 재생"}>
      {animation.playback === "playing" ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
    </button>}
  </section>;
}
