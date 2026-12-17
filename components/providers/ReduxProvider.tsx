"use client";

import { useState, type ReactNode } from "react";
import { Provider } from "react-redux";

import { makeStore, type AppStore } from "@/lib/redux/store";

export function ReduxProvider({ children }: { children: ReactNode }) {
  // One store per browser session, created lazily on the client.
  const [store] = useState<AppStore>(() => makeStore());

  return <Provider store={store}>{children}</Provider>;
}
