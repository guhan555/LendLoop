"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main>
      <h1>We couldn’t load the board.</h1>
      <p>
        Check that Convex is running and your authentication is configured, then
        try again.
      </p>
      <button onClick={reset}>Try again</button>
    </main>
  );
}
