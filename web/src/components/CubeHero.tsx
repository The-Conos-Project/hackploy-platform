import { useEffect, useRef, useState } from "react";
import type { LogoSceneVariant } from "@/lib/logoScene";

/**
 * 3D cube scene (see lib/logoScene.ts), loaded on demand. Falls back to the
 * flat logo when WebGL is unavailable. Same component as @conos/ui Logo3D.
 */
export function Logo3D({ variant = "hackploy", className = "" }: { variant?: LogoSceneVariant; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    import("@/lib/logoScene")
      .then(({ mountLogoScene }) => mountLogoScene(el, { variant, reducedMotion }))
      .then((dispose) => {
        if (cancelled) dispose();
        else cleanup = dispose;
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [variant]);

  return (
    <div aria-hidden className={`logo3d ${className}`}>
      {failed ? (
        <img src="/logos/logo-transparent-dark.png" alt="" className="logo3d-fallback" />
      ) : (
        <div ref={ref} className="logo3d-canvas" />
      )}
    </div>
  );
}

/** Centred hero stage: a huge outlined word (the page's h1) behind the cubes. */
export function CubeHeroStage({ word, variant = "hackploy" }: { word: string; variant?: LogoSceneVariant }) {
  return (
    <div className="cube-stage">
      <h1 className="cube-stage-word">{word}</h1>
      <Logo3D variant={variant} className="cube-stage-scene" />
    </div>
  );
}
