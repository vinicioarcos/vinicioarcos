"use client";
import { Dialog as D, DropdownMenu as M } from "radix-ui";
import { X } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Button({ variant = "ghost", className = "", ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "outline" | "danger" }) {
  return <button type="button" className={`btn btn-${variant} ${className}`} {...props} />;
}

export function IconButton({ label, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" className="icon-btn" aria-label={label} title={label} {...props} />;
}

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`field ${wide ? "col-span-full" : ""}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Dialog({ open, onClose, title, children }:
  { open: boolean; onClose(): void; title: string; children: ReactNode }) {
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="overlay" />
        <D.Content className="dialog" aria-describedby={undefined}>
          <header className="flex items-center justify-between gap-4 mb-4">
            <D.Title className="text-lg font-semibold">{title}</D.Title>
            <D.Close className="icon-btn" aria-label="Cerrar"><X size={16} /></D.Close>
          </header>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export type MenuItem = { label: string; run(): void; danger?: boolean } | "separator";

export function Menu({ trigger, items }: { trigger: ReactNode; items: MenuItem[] }) {
  return (
    <M.Root>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content className="menu" sideOffset={4} align="start">
          {items.map((item, i) =>
            item === "separator" ? <M.Separator key={i} className="menu-sep" /> : (
              <M.Item key={item.label} className={`menu-item ${item.danger ? "text-danger" : ""}`} onSelect={item.run}>
                {item.label}
              </M.Item>
            ),
          )}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}
