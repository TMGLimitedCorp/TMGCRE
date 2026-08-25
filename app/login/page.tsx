const ERROR_MESSAGES: Record<string, string> = {
  no_account: "No Deal Tracker account exists for that Google account. Ask an admin to add you under Users.",
  email_not_verified: "That Google account's email isn't verified.",
  state_mismatch: "Sign-in expired or was tampered with — try again.",
  google_error: "Google sign-in failed — try again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = params?.next ?? "/";
  const errorMessage = params?.error ? ERROR_MESSAGES[params.error] ?? "Sign-in failed — try again." : null;

  return (
    <main className="page page-narrow" style={{ paddingTop: 96 }}>
      <h1 style={{ marginBottom: 24, textAlign: "center" }}>Deal Tracker</h1>
      <div className="card" style={{ display: "grid", gap: 16, textAlign: "center" }}>
        {errorMessage && (
          <p className="text-danger" style={{ margin: 0, fontSize: 14 }}>
            {errorMessage}
          </p>
        )}
        <a href={`/api/auth/google?next=${encodeURIComponent(next)}`} className="btn btn-primary">
          Sign in with Google
        </a>
      </div>
    </main>
  );
}
