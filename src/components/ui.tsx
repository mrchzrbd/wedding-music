"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./Icon";
import { useStore } from "@/lib/store";
import { TONE_BG, type Person } from "@/lib/model";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ------------------------------------------------------------------ */
/*  Layering helpers                                                   */
/* ------------------------------------------------------------------ */
function Portal({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.body), []);
  return el ? createPortal(children, el) : null;
}

let locks = 0;
function useLockScroll(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    if (locks++ === 0) {
      root.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
    }
    return () => {
      if (--locks === 0) {
        root.style.overflow = "";
        document.body.style.overflow = "";
      }
    };
  }, [on]);
}

/**
 * Keeps --vvh (visible height), --vvt (top offset) and --kb (keyboard height) on <html>,
 * so sheets and dialogs sit above the iPhone keyboard instead of behind it.
 */
export function useViewportVars() {
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement.style;
    const set = () => {
      const h = vv ? vv.height : window.innerHeight;
      const top = vv ? vv.offsetTop : 0;
      root.setProperty("--vvh", `${h}px`);
      root.setProperty("--vvt", `${top}px`);
      root.setProperty("--kb", `${Math.max(0, window.innerHeight - h - top)}px`);
    };
    set();
    vv?.addEventListener("resize", set);
    vv?.addEventListener("scroll", set);
    window.addEventListener("resize", set);
    return () => {
      vv?.removeEventListener("resize", set);
      vv?.removeEventListener("scroll", set);
      window.removeEventListener("resize", set);
    };
  }, []);
}

function useEscape(on: boolean, fn: () => void) {
  useEffect(() => {
    if (!on) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && fn();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [on, fn]);
}

/** Keeps a closing element mounted long enough to play its exit. */
function usePresence(open: boolean, ms = 220) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
    } else if (mounted) {
      setClosing(true);
      const t = setTimeout(() => {
        setMounted(false);
        setClosing(false);
      }, ms);
      return () => clearTimeout(t);
    }
  }, [open, mounted, ms]);
  return { mounted, closing };
}

function useFocusTrap(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !ref.current) return;
    const prev = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const focusables = () =>
      [...node.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(
        (el) => el.offsetParent !== null,
      );
    (focusables()[0] ?? node).focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const f = focusables();
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
        e.preventDefault();
        f[0].focus();
      }
    };
    node.addEventListener("keydown", onKey);
    return () => {
      node.removeEventListener("keydown", onKey);
      prev?.focus?.({ preventScroll: true });
    };
  }, [open]);
  return ref;
}

export function useMediaQuery(q: string) {
  const [m, setM] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    setM(mq.matches);
    const h = () => setM(mq.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, [q]);
  return m;
}

/* ------------------------------------------------------------------ */
/*  Sheet: bottom sheet on phones, side drawer on larger screens       */
/* ------------------------------------------------------------------ */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const { mounted, closing } = usePresence(open, 260);
  const desktop = useMediaQuery("(min-width: 768px)");
  const trap = useFocusTrap(open);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  useLockScroll(open);
  useEscape(open, onClose);
  if (!mounted) return null;

  const panelStyle: CSSProperties = desktop
    ? { animation: closing ? "drawer-in 240ms var(--ease-in-out) reverse both" : "drawer-in 320ms var(--ease-out) both" }
    : {
        bottom: "var(--kb, 0px)",
        maxHeight: "calc(var(--vvh, 100dvh) - 24px)",
        transform: drag ? `translateY(${drag}px)` : undefined,
        animation: closing ? "sheet-up 240ms var(--ease-in-out) reverse both" : "sheet-up 340ms var(--ease-out) both",
      };

  return (
    <Portal>
      <div className="fixed inset-0 z-50" role="presentation">
        <div
          className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]"
          style={{ animation: closing ? "fade 200ms reverse both" : "fade 200ms both" }}
          onClick={onClose}
        />
        <div
          ref={trap}
          role="dialog"
          aria-modal="true"
          aria-label={typeof title === "string" ? title : undefined}
          tabIndex={-1}
          style={panelStyle}
          className={cx(
            "absolute flex flex-col bg-ivory shadow-[var(--shadow-3)] outline-none",
            desktop
              ? cx("inset-y-2 right-2 rounded-[var(--radius-xl)]", wide ? "w-[min(720px,calc(100vw-16px))]" : "w-[min(480px,calc(100vw-16px))]")
              : "inset-x-0 rounded-t-[var(--radius-xl)]",
          )}
        >
          {!desktop && (
            <div
              className="flex cursor-grab justify-center pt-2.5 pb-1 touch-none"
              onPointerDown={(e) => {
                start.current = e.clientY;
                (e.target as HTMLElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => start.current != null && setDrag(Math.max(0, e.clientY - start.current))}
              onPointerUp={() => {
                if (drag > 110) onClose();
                setDrag(0);
                start.current = null;
              }}
            >
              <span className="h-1.5 w-10 rounded-full bg-ink/15" />
            </div>
          )}
          <header className="flex items-start gap-3 px-5 pt-3 pb-3 md:px-6 md:pt-5">
            <div className="min-w-0 flex-1">
              <h2 className="display text-[22px] leading-tight">{title}</h2>
              {subtitle && <p className="mt-1 text-[15px] text-ink-3">{subtitle}</p>}
            </div>
            <button className="icon-btn -mr-2 -mt-1" onClick={onClose} aria-label="Close">
              <Icon name="close" />
            </button>
          </header>
          <div className={cx("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 md:px-6", footer ? "pb-5" : "pb-[calc(20px+env(safe-area-inset-bottom))]")}>{children}</div>
          {footer && <footer className="border-t border-line px-5 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:px-6 md:pb-3">{footer}</footer>}
        </div>
      </div>
    </Portal>
  );
}

/* ------------------------------------------------------------------ */
/*  Modal                                                              */
/* ------------------------------------------------------------------ */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
  bare,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  bare?: boolean;
}) {
  const { mounted, closing } = usePresence(open, 200);
  const trap = useFocusTrap(open);
  useLockScroll(open);
  useEscape(open, onClose);
  if (!mounted) return null;
  const w = size === "sm" ? "max-w-[420px]" : size === "lg" ? "max-w-[760px]" : "max-w-[560px]";
  return (
    <Portal>
      <div className="fixed inset-x-0 top-[var(--vvt,0px)] z-50 grid h-[var(--vvh,100dvh)] place-items-center overscroll-contain p-3 md:p-6">
        <div className="absolute inset-0 bg-ink/40 backdrop-blur-[3px]" style={{ animation: closing ? "fade 180ms reverse both" : "fade 200ms both" }} onClick={onClose} />
        <div
          ref={trap}
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          className={cx("relative max-h-full w-full overflow-y-auto overscroll-contain rounded-[var(--radius-xl)] bg-ivory shadow-[var(--shadow-3)] outline-none", w)}
          style={{ animation: closing ? "modal-in 160ms var(--ease-in-out) reverse both" : "modal-in 260ms var(--ease-out) both" }}
        >
          {bare ? (
            children
          ) : (
            <>
              <header className="flex items-start gap-3 px-6 pt-5">
                <h2 className="display min-w-0 flex-1 text-[22px] leading-tight">{title}</h2>
                <button className="icon-btn -mr-2 -mt-1" onClick={onClose} aria-label="Close">
                  <Icon name="close" />
                </button>
              </header>
              <div className="px-6 pt-3 pb-6">{children}</div>
              {footer && <footer className="flex justify-end gap-2 border-t border-line px-6 py-3">{footer}</footer>}
            </>
          )}
        </div>
      </div>
    </Portal>
  );
}


/* ------------------------------------------------------------------ */
/*  Music-app extras                                                   */
/* ------------------------------------------------------------------ */

export function Toasts() {
  const { toasts, dismissToast } = useStore();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--chrome-b,72px)+12px)] z-[60] flex flex-col items-center gap-2 px-3 md:bottom-28">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex min-h-11 max-w-[min(460px,100%)] items-center gap-3 rounded-full bg-ink py-1.5 pr-1.5 pl-4 text-[15px] text-ivory shadow-[var(--shadow-3)]"
          style={{ animation: "toast-in 320ms var(--ease-spring) both" }}
        >
          {t.tone === "success" && <Icon name="check" className="text-sage-300" />}
          {t.tone === "error" && <Icon name="alert" className="text-clay-300" />}
          <span className="flex-1 py-1">{t.text}</span>
          {t.action && (
            <button
              className="btn btn-sm bg-white/12 text-ivory hover:bg-white/20"
              onClick={() => {
                t.action!.run();
                dismissToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <button className="grid h-8 w-8 place-items-center rounded-full text-ivory/60 hover:text-ivory" onClick={() => dismissToast(t.id)} aria-label="Dismiss">
            <Icon name="close" size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function Face({ p, size = 30, ring }: { p?: Pick<Person, "name" | "tone"> | null; size?: number; ring?: boolean }) {
  const name = p?.name ?? "?";
  return (
    <span
      title={name}
      className={cx("inline-grid shrink-0 place-items-center rounded-full font-semibold text-white select-none", ring && "ring-2 ring-ivory")}
      style={{ width: size, height: size, fontSize: size * 0.42, background: p ? TONE_BG[p.tone] : "#7a7f70" }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Empty({ icon = "music", title, body, action }: { icon?: IconName; title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-lg)] bg-white/60 px-6 py-10 text-center hairline">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-sage-100 text-sage-700">
        <Icon name={icon} size={22} />
      </span>
      <h3 className="display mt-3 text-[20px]">{title}</h3>
      {body && <p className="mt-1 max-w-sm text-[15px] text-ink-3">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** A small anchored menu. On phones it opens as a bottom action sheet so it is never cut off. */
export function Menu({ trigger, children, align = "right" }: { trigger: (open: () => void, isOpen: boolean) => ReactNode; children: (close: () => void) => ReactNode; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const phone = useMediaQuery("(max-width: 767px)");
  const [pos, setPos] = useState<CSSProperties>({ visibility: "hidden" });
  useLockScroll(open && phone);
  useEffect(() => {
    if (!open) return;
    const h = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
    };
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", h);
    document.addEventListener("keydown", k);
    return () => {
      document.removeEventListener("pointerdown", h);
      document.removeEventListener("keydown", k);
    };
  }, [open]);
  // desktop: float next to the trigger, flipped/clamped to stay on screen
  useLayoutEffect(() => {
    if (!open || phone) return;
    const place = () => {
      const r = box.current?.getBoundingClientRect();
      const p = panel.current;
      if (!r || !p) return;
      const vw = window.innerWidth, vh = window.innerHeight, w = p.offsetWidth, h = p.scrollHeight;
      const below = vh - r.bottom - 12, above = r.top - 12;
      const up = h > below && above > below;
      let left = align === "right" ? r.right - w : r.left;
      left = Math.max(8, Math.min(left, vw - w - 8));
      setPos(up
        ? { left, bottom: vh - r.top + 4, maxHeight: above }
        : { left, top: r.bottom + 4, maxHeight: below });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, phone, align]);
  useEffect(() => { if (!open) setPos({ visibility: "hidden" }); }, [open]);
  const close = () => setOpen(false);
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <div ref={box} className="relative">
      {trigger(() => setOpen((o) => !o), open)}
      {open && createPortal(
        <>
          {phone ? (
            <div className="fixed inset-0 z-[70]" onPointerDown={stop} onClick={stop} onKeyDown={stop}>
              <div className="absolute inset-0 bg-ink/35" style={{ animation: "fade 160ms both" }} onClick={close} />
              <div
                ref={panel}
                className="absolute inset-x-2 bottom-[calc(8px+env(safe-area-inset-bottom))] flex max-h-[min(80dvh,calc(var(--vvh,100dvh)-64px))] flex-col overflow-hidden rounded-[var(--radius-lg)] bg-white shadow-[var(--shadow-3)]"
                style={{ animation: "sheet-up 260ms var(--ease-out) both" }}
              >
                <div role="menu" className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2 [&_[role=menuitem]]:min-h-12 [&_[role=menuitem]]:text-[16px]">{children(close)}</div>
                <button onClick={close} className="m-2 mt-1 flex h-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-linen text-[16px] font-semibold">Cancel</button>
              </div>
            </div>
          ) : (
            <div
              ref={panel}
              role="menu"
              onPointerDown={stop}
              onClick={stop}
              onKeyDown={stop}
              className="fixed z-[70] min-w-[220px] max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain rounded-[var(--radius-md)] bg-white py-1.5 shadow-[var(--shadow-3)]"
              style={{ ...pos, animation: "modal-in 160ms var(--ease-out) both" }}
            >
              {children(close)}
            </div>
          )}
        </>,
        document.body,
      )}
    </div>
  );
}

export function MenuItem({ icon, children, onClick, danger, on }: { icon?: IconName; children: ReactNode; onClick: () => void; danger?: boolean; on?: boolean }) {
  return (
    <button role="menuitem" onClick={onClick} className={cx("flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[14.5px] hover:bg-linen", danger ? "text-brick" : "text-ink")}>
      {icon && <Icon name={icon} size={16} className={danger ? "" : "text-ink-3"} />}
      <span className="flex-1">{children}</span>
      {on && <Icon name="check" size={16} className="text-sage-600" />}
    </button>
  );
}

export function Bar({ value, tone = "sage", className }: { value: number; tone?: "sage" | "clay"; className?: string }) {
  return (
    <span className={cx("block h-1.5 overflow-hidden rounded-full bg-ink/8", className)}>
      <span className={cx("block h-full rounded-full transition-[width] duration-500 ease-[var(--ease-out)]", tone === "sage" ? "bg-sage-500" : "bg-clay-500")} style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }} />
    </span>
  );
}
