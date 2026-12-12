'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/**
 * Ventana para confirmar una acción delicada: icono, título y explicación arriba, el detalle
 * (`children`) en medio y los botones abajo, separados. Cancelar es lo que tiene el foco al abrirse.
 * Con `asForm` es un formulario: el foco es para el campo y Enter confirma. Ver MODALES.md.
 */
export function ConfirmDialog({
  open,
  icon,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  destructive = false,
  confirmDisabled = false,
  asForm = false,
  closeOnBack = true,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  icon?: React.ReactNode;
  title: string;
  description?: string;
  children?: React.ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  confirmDisabled?: boolean;
  /** `children` lleva campos que rellenar (el primero, con `autoFocus`). */
  asForm?: boolean;
  /** «Atrás» la cierra (false si quien la abre gestiona el historial). */
  closeOnBack?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const Body = asForm ? 'form' : 'div';
  return (
    <Dialog open={open} closeOnBack={closeOnBack} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent className="max-w-md gap-0 overflow-hidden p-0">
        <Body
          className="contents"
          onSubmit={
            asForm
              ? (e: React.FormEvent) => {
                  e.preventDefault();
                  if (!confirmDisabled) onConfirm();
                }
              : undefined
          }
        >
        <DialogHeader className="flex-row items-start gap-4 p-6 pb-4 pr-12 text-left space-y-0">
          {icon && (
            <span
              aria-hidden
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                destructive ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'
              }`}
            >
              {icon}
            </span>
          )}
          <div className="min-w-0 space-y-1.5">
            <DialogTitle className="text-lg leading-snug">{title}</DialogTitle>
            {description && <DialogDescription className="leading-relaxed">{description}</DialogDescription>}
          </div>
        </DialogHeader>
        {children && <div className="px-6 pb-6 space-y-4">{children}</div>}
        <DialogFooter className="flex-col-reverse gap-2 border-t border-border bg-muted/30 px-6 py-4 sm:flex-row sm:justify-end sm:space-x-0">
          <Button type="button" variant="outline" autoFocus={!asForm} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            type={asForm ? 'submit' : 'button'}
            variant={destructive ? 'destructive' : 'default'}
            disabled={confirmDisabled}
            onClick={asForm ? undefined : onConfirm}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
        </Body>
      </DialogContent>
    </Dialog>
  );
}
