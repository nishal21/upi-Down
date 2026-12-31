"use client";

import { useEffect, useRef } from "react";

export default function CopyrightYear({ initialYear }: { initialYear: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  // Update the DOM directly because hydration can retain the text from an older build.
  useEffect(() => {
    const update = () => {
      if (ref.current) {
        ref.current.textContent = new Intl.DateTimeFormat("en-US", {
          timeZone: "Asia/Kolkata",
          year: "numeric",
        }).format(new Date());
      }
    };
    update();
    window.addEventListener("pageshow", update);
    return () => window.removeEventListener("pageshow", update);
  }, []);

  return (
    <span ref={ref} suppressHydrationWarning>
      {initialYear}
    </span>
  );
}
