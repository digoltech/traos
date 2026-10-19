"use client";

import { useEffect, useState } from "react";

export function useTablePageSize(fallback = 20) {
  const [pageSize, setPageSize] = useState(fallback);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = Number(localStorage.getItem("digol-table-size"));
        if ([10, 20, 50].includes(saved)) setPageSize(saved);
      } catch {
        /* Keep the page default. */
      }
    }, 0);
    const onChange = (event: Event) =>
      setPageSize((event as CustomEvent<number>).detail);
    window.addEventListener("digol-table-size", onChange);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("digol-table-size", onChange);
    };
  }, []);
  return pageSize;
}
