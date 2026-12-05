import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";

export default function SignUpPage() {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)
    return (
      <main>
        <h1>Sign-up setup needed</h1>
        <p>Configure Clerk development keys and restart the app.</p>
      </main>
    );
  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Suspense>
        <SignUp />
      </Suspense>
    </div>
  );
}
