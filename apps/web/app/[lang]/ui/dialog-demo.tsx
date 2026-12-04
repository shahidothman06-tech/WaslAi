"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n/provider";

export function DialogDemo() {
  const { t } = useI18n();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">{t.ui.openDialog}</Button>
      </DialogTrigger>
      <DialogContent closeLabel={t.common.cancel}>
        <DialogTitle>{t.ui.dialogTitle}</DialogTitle>
        <DialogDescription>{t.ui.dialogBody}</DialogDescription>
        <div className="space-y-2">
          <Label htmlFor="dialog-agent-name">{t.ui.agentName}</Label>
          <Input id="dialog-agent-name" placeholder={t.ui.agentNamePlaceholder} />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">{t.common.cancel}</Button>
          </DialogClose>
          <Button>{t.common.continue}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
