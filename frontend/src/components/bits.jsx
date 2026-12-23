import React from "react";

/** Kilometre-stone marker used for charging stops. */
export function Stone({ n, size = 26 }) {
  return (
    <svg className="stone" width={size * 0.78} height={size} viewBox="0 0 22 28" aria-hidden="true" style={{ flex: "none" }}>
      <path d="M1 27V11a10 10 0 0 1 20 0v16z" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.4" />
      <path d="M1.7 11a9.3 9.3 0 0 1 18.6 0v1.5H1.7z" fill="var(--cap)" />
      <text x="11" y="23.5" textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="10.5" fontWeight="500" fill="var(--ink)">{n}</text>
    </svg>
  );
}

export function stoneHTML(n) {
  return `<svg width="22" height="28" viewBox="0 0 22 28" aria-hidden="true"><path d="M1 27V11a10 10 0 0 1 20 0v16z" fill="#F8FAF6" stroke="#16201B" stroke-width="1.4"/><path d="M1.7 11a9.3 9.3 0 0 1 18.6 0v1.5H1.7z" fill="#E7B00C"/><text x="11" y="23.5" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10.5" font-weight="500" fill="#16201B">${n}</text></svg>`;
}

export function ScoreChip({ score }) {
  return (
    <span className={`score ${score.band}`} title={`${score.bandName}, ${score.conf} confidence`}>
      <b>{score.score}</b>{score.bandName}
    </span>
  );
}

export function Arrow() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h10M8 3.5 12.5 8 8 12.5" stroke="currentColor" strokeWidth="2" fill="none" /></svg>
  );
}

export function Logo() {
  return (
    <svg width="30" height="38" viewBox="0 0 30 38" aria-hidden="true">
      <path d="M2 36V14a13 13 0 0 1 26 0v22z" fill="#fff" />
      <path d="M2 14a13 13 0 0 1 26 0v1H2z" fill="#E7B00C" />
      <path d="M16.5 17l-6 10h4.5l-1.5 7 6.5-10.5H15z" fill="#0D5A44" />
    </svg>
  );
}
