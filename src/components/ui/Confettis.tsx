"use client";

import { useEffect, useRef } from "react";

/**
 * Une explosion de confettis (23/12/2026), dessinée sur un canevas plein écran : aucun paquet en plus, aucun clic
 * intercepté, retirée seule au bout de 4 s. Rien ne s'affiche si l'appareil demande moins d'animations.
 */
const COULEURS = ["#3b82f6", "#f43f5e", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899"];
const DUREE = 4000;

export default function Confettis({ delai = 0 }: { delai?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const toile = ref.current, ctx = toile?.getContext("2d");
    if (!toile || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const L = window.innerWidth, H = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    toile.width = L * dpr; toile.height = H * dpr; ctx.scale(dpr, dpr);
    // Deux gerbes, à gauche et à droite du portrait en tête, qui se croisent au-dessus de lui.
    const parGerbe = L < 640 ? 70 : 110, force = Math.min(H, 900) / 900;
    const morceaux = [0, 1].flatMap((cote) => Array.from({ length: parGerbe }, () => {
      const angle = -Math.PI / 2 + (cote ? -1 : 1) * (Math.random() * 1.1 - 0.15), v = (480 + Math.random() * 720) * force;
      return {
        x: L / 2 + (cote ? 1 : -1) * Math.min(L * 0.3, 260), y: H * 0.5, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
        l: 6 + Math.random() * 6, h: 4 + Math.random() * 8, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 14,
        c: COULEURS[Math.floor(Math.random() * COULEURS.length)], rond: Math.random() < 0.25,
      };
    }));
    let image = 0, debut = 0, avant = 0;
    const dessiner = (t: number) => {
      if (!debut) { debut = t; avant = t; }
      const age = t - debut, dt = Math.min((t - avant) / 1000, 0.04); avant = t;
      ctx.clearRect(0, 0, L, H);
      if (age > DUREE) return;
      ctx.globalAlpha = Math.min(1, (DUREE - age) / 900);
      for (const m of morceaux) {
        m.vx *= 1 - 1.5 * dt; m.vy = m.vy * (1 - 1.5 * dt) + 900 * dt;
        m.x += m.vx * dt; m.y += m.vy * dt; m.rot += m.vr * dt;
        ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.rot); ctx.scale(1, Math.cos(m.rot * 1.7)); ctx.fillStyle = m.c;
        if (m.rond) { ctx.beginPath(); ctx.arc(0, 0, m.l / 2, 0, 6.29); ctx.fill(); } else ctx.fillRect(-m.l / 2, -m.h / 2, m.l, m.h);
        ctx.restore();
      }
      image = requestAnimationFrame(dessiner);
    };
    const depart = setTimeout(() => { image = requestAnimationFrame(dessiner); }, delai);
    return () => { clearTimeout(depart); cancelAnimationFrame(image); };
  }, [delai]);

  return <canvas ref={ref} aria-hidden data-confettis className="pointer-events-none fixed inset-0 z-[60] h-full w-full" />;
}
