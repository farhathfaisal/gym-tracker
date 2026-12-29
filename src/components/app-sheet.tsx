"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

export function AppSheet({
  open,
  title,
  onClose,
  children,
  footer,
  closeLabel = "Done",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  closeLabel?: string;
}) {
  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      showSwipeHandle
      swipeDirection="down"
    >
      <DrawerContent className="mx-auto w-full max-w-[480px] rounded-t-3xl border-border/60 bg-card text-card-foreground">
        <DrawerHeader className="flex flex-row items-center justify-between gap-3 px-5 pt-2 pb-3 text-left">
          <DrawerTitle className="font-heading text-base font-semibold tracking-tight">
            {title}
          </DrawerTitle>
          <DrawerClose
            render={<Button variant="ghost" size="sm" className="h-9 px-3" />}
          >
            {closeLabel}
          </DrawerClose>
        </DrawerHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-6">
          {children}
        </div>
        {footer ? <DrawerFooter className="px-5 pb-6">{footer}</DrawerFooter> : null}
      </DrawerContent>
    </Drawer>
  );
}
