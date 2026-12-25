import Link from "next/link";
import { ContactLink } from "@/components/marketing/legal/contact";
import { LegalDocument, type LegalSection } from "@/components/marketing/legal/legal-document";
import { publicPageMetadata } from "@/components/marketing/legal/page-metadata";
import { SITE_NAME, legalInfo } from "@/lib/site";

export const metadata = publicPageMetadata({
  title: "Data deletion",
  description: `How to disconnect your Instagram, Facebook, YouTube and X accounts from ${SITE_NAME}, revoke its access, and have your data deleted.`,
  path: "/data-deletion",
});

export default function DataDeletionPage() {
  const info = legalInfo();

  const sections: LegalSection[] = [
    {
      id: "delete-account",
      title: "Delete your account and everything in it",
      body: (
        <>
          <ol className="legal-note">
            <li>Sign in and open Settings (Workspace &amp; privacy).</li>
            <li>Choose &ldquo;Delete my account and data&rdquo;.</li>
            <li>Type your email address to confirm, then choose Delete everything.</li>
          </ol>
          <p>
            Your account and your whole workspace are deleted straight away, and you&apos;re signed out on every device. You
            can sign up again later and start with an empty workspace.
          </p>
          <p>
            If you pay for Pro, deleting your account also cancels the subscription straight away, so nothing more is charged.
            The rest of the current period isn&apos;t refunded. To stop paying but keep Pro until the period ends, cancel on the
            Billing page first, and delete your account after that. The{" "}
            <Link href="/refunds">Cancellation &amp; refund policy</Link> has the details.
          </p>
        </>
      ),
    },
    {
      id: "in-app",
      title: "Disconnect an account in the app",
      body: (
        <>
          <ol className="legal-note">
            <li>Sign in and open Accounts.</li>
            <li>Find the account and choose Disconnect, then confirm.</li>
            <li>Repeat for each account you want to remove.</li>
          </ol>
          <p>The account&apos;s tokens and its stored analytics are deleted straight away. You can connect it again later.</p>
        </>
      ),
    },
    {
      id: "revoke",
      title: "Revoke access on each platform",
      body: (
        <>
          <p>
            Disconnecting deletes what we hold. To also withdraw the permission you gave on the platform&apos;s side, remove{" "}
            {SITE_NAME} here:
          </p>
          <ul>
            <li>
              <strong>Instagram:</strong> in the Instagram app, go to Settings → Apps and websites.
            </li>
            <li>
              <strong>Facebook:</strong> go to Settings → Business integrations.
            </li>
            <li>
              <strong>Google and YouTube:</strong> open{" "}
              <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.
            </li>
            <li>
              <strong>X:</strong> go to Settings → Security and account access → Apps and sessions.
            </li>
          </ul>
          <p>
            Once access is revoked, the app can&apos;t read from or post to that account. Connecting it again asks for permission
            again.
          </p>
        </>
      ),
    },
    {
      id: "request",
      title: "Ask us to delete your data",
      body: (
        <>
          <p>
            If you can&apos;t sign in any more, or want only part of your data deleted, <ContactLink info={info} />. Tell us which
            accounts or data to delete, or ask us to delete everything. Write from the email address you sign in with, so we can
            find your account.
          </p>
          {info.contactEmail ? null : (
            <p>
              Please don&apos;t post personal details in a public issue. Ask for a private way to reach us, and we&apos;ll reply
              there.
            </p>
          )}
          <p>
            We&apos;ll check that the request comes from you, delete the data <strong>within 30 days</strong>, and confirm when
            it&apos;s done.
          </p>
        </>
      ),
    },
    {
      id: "what",
      title: "What gets deleted",
      body: (
        <>
          <p>When you disconnect an account:</p>
          <ul>
            <li>its profile details and its encrypted OAuth tokens; and</li>
            <li>its stored analytics.</li>
          </ul>
          <p>When you delete your account, or ask us to delete everything, also:</p>
          <ul>
            <li>every connected account, its tokens and its analytics;</li>
            <li>the posts, drafts and schedules you created, and the media you uploaded;</li>
            <li>your inbox read and replied markers;</li>
            <li>your plan and subscription details (the subscription is cancelled first, so nothing more is charged);</li>
            <li>
              your workspace and your user record: name, email address, profile picture, password hash, date of birth, country,
              state or region, what you do, and which sign-in methods you use; and
            </li>
            <li>any confirmation or password-reset links we emailed you that haven&apos;t been used yet (they stop working).</li>
          </ul>
          <p>
            Posts already published to Instagram, Facebook, YouTube or X stay on those platforms. Delete them there if you want
            them gone.
          </p>
        </>
      ),
    },
    {
      id: "remain",
      title: "What may remain",
      body: (
        <>
          <ul>
            <li>
              Copies in database backups, if there are any, remain for a limited time until those backups expire. We don&apos;t
              restore deleted data from them except to recover from an incident.
            </li>
            <li>
              Security log entries (the time, the event and random ids, never your email or content), including one recording
              the deletion, are deleted automatically after 180 days.
            </li>
            <li>Our hosting provider&apos;s short-term request logs expire on their own.</li>
            <li>
              Sign-in attempt counters (keyed hashes, never your email or IP address) are deleted automatically within a few
              hours. Emails already delivered stay in your inbox, and Resend, which sends them, keeps its own short-term delivery
              logs.
            </li>
            <li>
              Billing records that Razorpay or tax and accounting law require, such as records of payments and invoices, are kept
              for as long as required. Razorpay keeps its own records of each payment.
            </li>
            <li>We may keep a record that we handled your request, and anything the law requires us to keep.</li>
          </ul>
          <p>
            The <Link href="/privacy">Privacy policy</Link> has the full details of what we collect and how long we keep it.
          </p>
        </>
      ),
    },
  ];

  return (
    <LegalDocument
      title="Data deletion"
      path="/data-deletion"
      intro={
        <p>
          How to remove {SITE_NAME}&apos;s access to your accounts and have your data deleted. You can delete everything yourself
          in Settings in a minute, or ask us to do it for you.
        </p>
      }
      sections={sections}
    />
  );
}
