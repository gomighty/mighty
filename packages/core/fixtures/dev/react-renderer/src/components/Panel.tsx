import type { ReactNode } from "react";

export function Panel({ children, title }: { children: ReactNode; title: string }) {
  return <figure title={title}>{children}</figure>;
}
