"use client";

import { useState } from "react";

type ActionButtonProps = {
  className?: string;
  disabled?: boolean;
  label: string;
  pendingLabel: string;
  /** If set, first click arms the button; second click runs the action. */
  confirmLabel?: string;
  /**
   * Runs before pending UI starts. Return false to abort (e.g. cancelled prompt
   * or failed client validation) without showing a spinner.
   */
  prepare?: () => boolean | Promise<boolean>;
  onAction: () => void | Promise<void>;
};

/**
 * Keeps the control on screen and shows in-place progress while a mutation runs.
 * Optional confirmLabel covers delete/remove "click twice" flows without a parent arm flag.
 */
export function ActionButton({
  className = "btn",
  disabled = false,
  label,
  pendingLabel,
  confirmLabel,
  prepare,
  onAction,
}: ActionButtonProps) {
  const [isArmed, setIsArmed] = useState(false);
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    if (disabled || isPending) return;
    if (confirmLabel && !isArmed) {
      setIsArmed(true);
      return;
    }
    setIsArmed(false);
    if (prepare) {
      const ready = await prepare();
      if (!ready) return;
    }
    setIsPending(true);
    try {
      await onAction();
    } finally {
      setIsPending(false);
    }
  }

  const text = isPending
    ? pendingLabel
    : isArmed && confirmLabel
      ? confirmLabel
      : label;

  return (
    <button
      type="button"
      className={isPending ? `${className} busy` : className}
      disabled={disabled || isPending}
      aria-busy={isPending || undefined}
      onClick={() => {
        void handleClick();
      }}
    >
      {isPending ? <span className="btn-spinner" aria-hidden /> : null}
      {text}
    </button>
  );
}
