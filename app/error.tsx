"use client";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="auth">
      <h1>Something went wrong</h1>
      <p className="mut">MenuLoop could not load this page.</p>
      <button className="btn" type="button" onClick={reset}>Try again</button>
    </div>
  );
}
