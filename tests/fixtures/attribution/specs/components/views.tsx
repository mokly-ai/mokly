import type { ReactNode } from "react";

import { MockLink } from "@mokly/mokly";

import "../../styles/imported-by-js.css";

export function Chip({
  label,
  destination,
}: {
  label: string;
  destination?: string;
}) {
  const title = label;
  return destination === undefined ? (
    <span className="fixture-chip">{title}</span>
  ) : (
    <MockLink className="fixture-chip" to={destination}>
      {title}
    </MockLink>
  );
}

export function SearchBar({
  children,
  query,
}: {
  children: ReactNode;
  query?: string | undefined;
}) {
  return (
    <header className="fixture-search-bar">
      <input type="search" aria-label="Search" defaultValue={query ?? ""} />
      {children}
    </header>
  );
}
