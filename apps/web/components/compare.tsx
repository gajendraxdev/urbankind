"use client";

import { useEffect, useRef, useState } from "react";

export function Compare({
  before,
  after,
  label,
}: {
  before: string;
  after: string;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const [split, setSplit] = useState(58);

  useEffect(() => {
    const frame = box.current;
    const image = photo.current;
    if (!frame || !image) return;
    const fit = () => {
      image.style.width = `${frame.clientWidth}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="cmp" ref={box}>
      <img src={after} alt={`After: ${label}`} />
      <div className="cmp-before" style={{ width: `${split}%` }}>
        <img ref={photo} src={before} alt="" />
      </div>
      <span className="cmp-tag cmp-tag-a">Before</span>
      <span className="cmp-tag cmp-tag-b">After</span>
      <input
        type="range"
        min={0}
        max={100}
        value={split}
        aria-label={`Drag to compare before and after for ${label}`}
        onChange={(event) => setSplit(Number(event.target.value))}
      />
    </div>
  );
}
