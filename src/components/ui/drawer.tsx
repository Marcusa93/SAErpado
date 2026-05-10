import type { ComponentProps } from "react";

import { Dialog, DialogContent, DialogTrigger } from "./dialog";

interface DrawerContentProps extends ComponentProps<typeof DialogContent> {
  side?: "left" | "right" | "center";
}

export const Drawer = Dialog;
export const DrawerTrigger = DialogTrigger;

export function DrawerContent({
  side = "right",
  className,
  ...props
}: DrawerContentProps) {
  const placementClassName =
    side === "center"
      ? "left-1/2 top-1/2 h-[min(94vh,64rem)] w-[min(96vw,112rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl"
      : side === "right"
        ? "left-auto right-0 top-0 h-screen w-[min(92vw,34rem)] translate-x-0 translate-y-0 rounded-none rounded-l-[28px]"
        : "left-0 top-0 h-screen w-[min(92vw,34rem)] translate-x-0 translate-y-0 rounded-none rounded-r-[28px]";

  return (
    <DialogContent
      className={[
        placementClassName,
        className
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
