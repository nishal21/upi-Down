"use client";

import { useEffect, useState } from "react";

export default function CopyrightYear({ initialYear }: { initialYear: string }) {
  const [year, setYear] = useState(initialYear);

  useEffect(() => {
    setYear(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", year: "numeric" }).format(new Date()));
  }, []);

  return <span suppressHydrationWarning>{year}</span>;
}
