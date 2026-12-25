import { ReactNode } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as AlertPrimitive from '@radix-ui/react-alert-dialog';
import * as MenuPrimitive from '@radix-ui/react-dropdown-menu';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { buttonClass } from './button';

const overlay = 'fixed inset-0 z-40 bg-black/45 data-[state=open]:animate-fade-in print:hidden';

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/** PCでは中央のダイアログ、スマホでは下から出るシート */
export const Modal = ({ open, onOpenChange, title, description, children, footer, className }: ModalProps) => (
  <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={overlay} />
      <DialogPrimitive.Content
        {...(description ? {} : { 'aria-describedby': undefined })}
        // 「元に戻す」の通知を押しても閉じないようにする
        onInteractOutside={(e) => {
          if ((e.target as HTMLElement).closest('[data-sonner-toaster]')) e.preventDefault();
        }}
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-2xl bg-card shadow-xl outline-none data-[state=open]:animate-rise-in',
          'md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:max-h-[86dvh] md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl md:border md:data-[state=open]:animate-fade-in',
          className
        )}
      >
        <header className="flex items-start justify-between gap-4 border-b px-5 py-3.5">
          <div>
            <DialogPrimitive.Title className="text-base font-bold">{title}</DialogPrimitive.Title>
            {description && (
              <DialogPrimitive.Description className="mt-0.5 text-sm text-muted-foreground">
                {description}
              </DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close className={buttonClass('ghost', 'icon-sm', '-mr-2 -mt-1')} aria-label="閉じる">
            <X />
          </DialogPrimitive.Close>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </footer>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
);

interface ConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
}

export const Confirm = ({ open, onOpenChange, title, description, confirmLabel, cancelLabel = 'やめる', onConfirm }: ConfirmProps) => (
  <AlertPrimitive.Root open={open} onOpenChange={onOpenChange}>
    <AlertPrimitive.Portal>
      <AlertPrimitive.Overlay className={overlay} />
      <AlertPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-5 shadow-xl data-[state=open]:animate-fade-in">
        <AlertPrimitive.Title className="text-base font-bold">{title}</AlertPrimitive.Title>
        <AlertPrimitive.Description asChild>
          <div className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</div>
        </AlertPrimitive.Description>
        <div className="mt-5 flex justify-end gap-2">
          <AlertPrimitive.Cancel className={buttonClass('secondary')}>{cancelLabel}</AlertPrimitive.Cancel>
          <AlertPrimitive.Action className={buttonClass('danger')} onClick={onConfirm}>
            {confirmLabel}
          </AlertPrimitive.Action>
        </div>
      </AlertPrimitive.Content>
    </AlertPrimitive.Portal>
  </AlertPrimitive.Root>
);

interface MenuProps {
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
  side?: 'top' | 'bottom';
}

export const Menu = ({ trigger, children, align = 'end', side = 'bottom' }: MenuProps) => (
  <MenuPrimitive.Root>
    <MenuPrimitive.Trigger asChild>{trigger}</MenuPrimitive.Trigger>
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        align={align}
        side={side}
        sideOffset={6}
        collisionPadding={8}
        className="z-50 min-w-[13rem] rounded-xl border bg-card p-1 shadow-lg data-[state=open]:animate-fade-in"
      >
        {children}
      </MenuPrimitive.Content>
    </MenuPrimitive.Portal>
  </MenuPrimitive.Root>
);

interface MenuItemProps {
  icon?: ReactNode;
  children: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export const MenuItem = ({ icon, children, onSelect, danger, disabled }: MenuItemProps) => (
  <MenuPrimitive.Item
    disabled={disabled}
    onSelect={onSelect}
    className={cn(
      'flex min-h-11 cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 text-sm outline-none data-[disabled]:pointer-events-none data-[highlighted]:bg-muted data-[disabled]:opacity-50 md:min-h-9 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0',
      danger ? 'text-danger' : '[&_svg]:text-muted-foreground'
    )}
  >
    {icon}
    {children}
  </MenuPrimitive.Item>
);

export const MenuLabel = ({ children }: { children: ReactNode }) => (
  <MenuPrimitive.Label className="px-2.5 pb-1 pt-2 text-xs text-muted-foreground">{children}</MenuPrimitive.Label>
);

export const MenuSeparator = () => <MenuPrimitive.Separator className="-mx-1 my-1 h-px bg-border" />;

export const TooltipProvider = TooltipPrimitive.Provider;

export const Tooltip = ({ content, side = 'top', children }: { content: ReactNode; side?: 'top' | 'right' | 'bottom'; children: ReactNode }) => (
  <TooltipPrimitive.Root>
    <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        side={side}
        sideOffset={6}
        collisionPadding={8}
        className="z-50 max-w-xs rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-md"
      >
        {content}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  </TooltipPrimitive.Root>
);
