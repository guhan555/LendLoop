"use client";
import { ClerkProvider, useAuth } from "@clerk/nextjs";
import { ConvexProviderWithAuth, ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { useState, type ReactNode } from "react";
export const clerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
);
const anonymousAuth = {
  isLoading: false,
  isAuthenticated: false,
  fetchAccessToken: async () => null,
};
function useAnonymousAuth() {
  return anonymousAuth;
}
export default function AppProviders({ children }: { children: ReactNode }) {
  const [client] = useState(() =>
    process.env.NEXT_PUBLIC_CONVEX_URL
      ? new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL)
      : null,
  );
  if (!client)
    return (
      <main>
        <h1>Welcome to LendLoop</h1>
        <p>
          Run npm run setup and npm run dev:convex, then restart the app. See
          README.md for setup.
        </p>
      </main>
    );
  return clerkConfigured ? (
    <ClerkProvider>
      <ConvexProviderWithClerk client={client} useAuth={useAuth}>
        {children}
      </ConvexProviderWithClerk>
    </ClerkProvider>
  ) : (
    <ConvexProviderWithAuth client={client} useAuth={useAnonymousAuth}>
      {children}
    </ConvexProviderWithAuth>
  );
}
