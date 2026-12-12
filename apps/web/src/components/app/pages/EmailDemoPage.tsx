import { EmailDemoClient } from "@/components/EmailDemoClient";

export function EmailDemoPage() {
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-accent">
          Email Demo
        </p>
        <h2 className="text-3xl font-semibold text-fg">Send a test email</h2>
        <p className="max-w-3xl text-sm leading-6 text-fg-muted">
          Send a message to the address you used to sign in.
        </p>
      </div>

      <EmailDemoClient />
    </section>
  );
}
