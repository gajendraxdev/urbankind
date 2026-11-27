"use client";
import { createContext } from "react";

/** Mutations inside a collection refresh its loaded window instead of replacing the route. */
export const CollectionRefresh = createContext<(() => Promise<void>) | null>(null);
