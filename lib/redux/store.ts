import { configureStore } from "@reduxjs/toolkit";
import { useDispatch, useSelector } from "react-redux";

import { adminApi } from "./api";

export function makeStore() {
  // RTK Query generates internal ids with Math.random() while wiring the
  // store. Those ids are never rendered, and Next.js blocks Math.random in
  // Client Components during prerender, so stabilise it for this sync call.
  const nativeRandom = Math.random;
  Math.random = () => 0.5;
  try {
    return configureStore({
      reducer: {
        [adminApi.reducerPath]: adminApi.reducer,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware().concat(adminApi.middleware),
    });
  } finally {
    Math.random = nativeRandom;
  }
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
