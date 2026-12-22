"use client";

import { SessionProvider } from "next-auth/react";
import { TemaProvider } from "@/lib/tema/TemaProvider";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <TemaProvider>{children}</TemaProvider>
    </SessionProvider>
  );
}
