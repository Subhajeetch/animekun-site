import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

const ANIMATION_DURATION_MS = 220;

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "button:not([disabled])",
  "iframe",
  "object",
  "embed",
  "[contenteditable]",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

interface DialogContextValue {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  titleId: string;
  descriptionId: string;
}

const DialogContext = createContext<DialogContextValue | null>(null);

function useDialogContext() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error("<Dialog> context not found. Wrap your component in <Dialog>.");
  return ctx;
}

interface DialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  defaultOpen?: boolean;
  children: ReactNode;
}

function Dialog({
  open: controlledOpen,
  onOpenChange,
  defaultOpen = false,
  children,
}: DialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const titleId = useId();
  const descriptionId = useId();

  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? (controlledOpen ?? false) : uncontrolledOpen;

  const handleOpenChange = useCallback(
    (value: boolean) => {
      if (!isControlled) setUncontrolledOpen(value);
      onOpenChange?.(value);
    },
    [isControlled, onOpenChange]
  );

  return (
    <DialogContext.Provider
      value={{ open, onOpenChange: handleOpenChange, titleId, descriptionId }}
    >
      {children}
    </DialogContext.Provider>
  );
}

interface DialogTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean;
  children: ReactNode;
}

function DialogTrigger({ children, asChild = false, onClick, ...rest }: DialogTriggerProps) {
  const { onOpenChange } = useDialogContext();

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      onClick?.(e);
      onOpenChange(true);
    },
    [onOpenChange, onClick]
  );

  if (asChild) {
    if (!React.isValidElement(children)) {
      throw new Error("<DialogTrigger asChild> requires a single React element child.");
    }
    const child = children as React.ReactElement<HTMLAttributes<HTMLElement>>;
    return React.cloneElement(child, {
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        child.props.onClick?.(e);
        onOpenChange(true);
      },
    });
  }

  return (
    <button type="button" aria-haspopup="dialog" {...rest} onClick={handleClick}>
      {children}
    </button>
  );
}

interface DialogCloseProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean;
  children?: ReactNode;
}

function DialogClose({ children, asChild = false, onClick, ...rest }: DialogCloseProps) {
  const { onOpenChange } = useDialogContext();

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      onClick?.(e);
      onOpenChange(false);
    },
    [onOpenChange, onClick]
  );

  if (asChild) {
    if (!React.isValidElement(children)) {
      throw new Error("<DialogClose asChild> requires a single React element child.");
    }
    const child = children as React.ReactElement<HTMLAttributes<HTMLElement>>;
    return React.cloneElement(child, {
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        child.props.onClick?.(e);
        onOpenChange(false);
      },
    });
  }

  return (
    <button
      type="button"
      aria-label="Close dialog"
      {...rest}
      onClick={handleClick}
    >
      {children}
    </button>
  );
}

interface DialogContentProps extends HTMLAttributes<HTMLDivElement> {
  onInteractOutside?: (e: MouseEvent) => void;
  onEscapeKeyDown?: (e: KeyboardEvent) => void;
  children: ReactNode;
}

function DialogContent({
  children,
  className = "",
  style,
  onInteractOutside,
  onEscapeKeyDown,
  ...rest
}: DialogContentProps) {
  const { open, onOpenChange, titleId, descriptionId } = useDialogContext();
  const [rendered, setRendered] = useState(open);

  useEffect(() => {
    if (open) {
      setRendered(true);
      return;
    }
    const t = window.setTimeout(() => setRendered(false), ANIMATION_DURATION_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;

    document.body.style.overflow = "hidden";
    document.body.style.paddingRight = "0px";

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, [open]);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open || !panelRef.current) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    panelRef.current.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onEscapeKeyDown?.(e);
        if (!e.defaultPrevented) {
          onOpenChange(false);
        }
        return;
      }

      if (e.key !== "Tab") return;

      const focusables = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []
      ).filter((el) => !el.closest("[aria-hidden='true']"));

      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }

      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement;

      if (e.shiftKey) {
        if (active === first || active === panelRef.current) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      previousFocusRef.current?.focus();
    };
  }, [open, onOpenChange, onEscapeKeyDown]);

  const handleOverlayClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return;
      const nativeEvent = e.nativeEvent;
      onInteractOutside?.(nativeEvent);
      if (!nativeEvent.defaultPrevented) onOpenChange(false);
    },
    [onInteractOutside, onOpenChange]
  );

  if (!rendered) return null;

  const dataState = open ? "open" : "closed";

  return createPortal(
    <>
      <style>{`
        @keyframes __dlg-overlay-in {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes __dlg-overlay-out {
          from { opacity: 1; }
          to   { opacity: 0; }
        }
        @keyframes __dlg-panel-in {
          from { opacity: 0; transform: scale(0.94) translateY(-6px); }
          to   { opacity: 1; transform: scale(1)    translateY(0);    }
        }
        @keyframes __dlg-panel-out {
          from { opacity: 1; transform: scale(1)    translateY(0);    }
          to   { opacity: 0; transform: scale(0.94) translateY(-6px); }
        }
      `}</style>

      <div
        role="presentation"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 50,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          aria-hidden="true"
          data-state={dataState}
          onClick={handleOverlayClick}
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "rgba(0, 0, 0, 0.72)",
            backdropFilter: "blur(6px)",
            WebkitBackdropFilter: "blur(6px)",
            animation: `${open ? "__dlg-overlay-in" : "__dlg-overlay-out"} ${ANIMATION_DURATION_MS}ms ease both`,
          }}
        />

        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          data-state={dataState}
          tabIndex={-1}
          className={className}
          style={{
            position: "relative",
            outline: "none",
            animation: `${open ? "__dlg-panel-in" : "__dlg-panel-out"} ${ANIMATION_DURATION_MS}ms cubic-bezier(0.16, 1, 0.3, 1) both`,
            ...style,
          }}
          {...rest}
        >
          {children}
        </div>
      </div>
    </>,
    document.body
  );
}

function DialogTitle({
  children,
  className = "",
  ...rest
}: HTMLAttributes<HTMLHeadingElement>) {
  const { titleId } = useDialogContext();
  return (
    <h2 id={titleId} className={className} {...rest}>
      {children}
    </h2>
  );
}

function DialogDescription({
  children,
  className = "",
  ...rest
}: HTMLAttributes<HTMLParagraphElement>) {
  const { descriptionId } = useDialogContext();
  return (
    <p id={descriptionId} className={className} {...rest}>
      {children}
    </p>
  );
}

function DialogHeader({ children, className = "", ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex flex-col space-y-1.5 text-center sm:text-left ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

function DialogFooter({ children, className = "", ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2 ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
};
