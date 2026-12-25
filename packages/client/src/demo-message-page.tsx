import type { ReactNode } from "react";
import "./demo-page.css";

export function DemoMessagePage({
  message,
}: {
  readonly message: string;
}): ReactNode {
  return (
    <main className="demo-text-page">
      <p>{message}</p>
    </main>
  );
}
