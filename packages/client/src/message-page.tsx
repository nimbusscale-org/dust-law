import type { ReactNode } from "react";
import "./game-page.css";

export function MessagePage({
  message,
}: {
  readonly message: string;
}): ReactNode {
  return (
    <main className="text-page">
      <p>{message}</p>
    </main>
  );
}
