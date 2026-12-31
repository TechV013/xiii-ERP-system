"use client";

import { Input } from "./input";
import { ScanBarcode } from "lucide-react";

export function Search({ placeholder = "Search...", onSearch }: { placeholder?: string; onSearch: (value: string) => void }) {
  return (
    <div className="relative">
      <ScanBarcode
        aria-hidden="true"
        className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gold-deep"
        strokeWidth={1.7}
      />
      <Input
        placeholder={placeholder}
        onChange={(e) => onSearch(e.target.value)}
        className="pl-10"
        aria-label="Global search"
      />
    </div>
  );
}