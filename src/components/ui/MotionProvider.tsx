"use client";

import * as React from "react";
import { MotionConfig } from "framer-motion";

/**
 * Global Framer Motion configuration that honors the user's
 * `prefers-reduced-motion` preference across the whole app.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
