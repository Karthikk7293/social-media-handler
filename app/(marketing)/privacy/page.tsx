import Link from "next/link";
import { ContactLink } from "@/components/marketing/legal/contact";
import { LegalDocument, type LegalSection } from "@/components/marketing/legal/legal-document";
import { publicPageMetadata } from "@/components/marketing/legal/page-metadata";
import { SITE_NAME, legalInfo } from "@/lib/site";

export const metadata = publicPageMetadata({
  title: "Privacy policy",
  description: `What ${SITE_NAME} collects, how it's used, who processes it, the YouTube API Services disclosure, and how to have your data deleted.`,
  path: "/privacy",
});

export default function PrivacyPage() {
  const info = legalInfo();
  const { operator } = info;

  const sections: LegalSection[] = [
    {
      id: "who",
      title: "Who we are",
      body: (
        <p>
          {SITE_NAME} is run by {operator}, who is responsible for your personal data under this policy. To reach us,{" "}
          <ContactLink info={info} />.
        </p>
      ),
    },
    {
      id: "collect",
      title: "What we collect",
      body: (
        <dl>
          <dt>Your sign-in details</dt>
          <dd>
            Your name and email address, which is also your username. When you sign in with Google, we receive your name, email
            address and profile picture from Google. When you sign up with an email address and a password, we never store the
            password itself, only a salted scrypt hash of it that can&apos;t be turned back into the password. We also keep which
            sign-in methods your account uses (Google, a password or both), when you confirmed your email address, and the dates
            you first and last signed in.
          </dd>

          <dt>Your profile</dt>
          <dd>
            Your date of birth, which we ask for to confirm you&apos;re 18 or older, and, only if you choose to give them, your
            country, your state or region, and what you do (for example creator, developer or marketing professional). You can
            change the optional details in Settings. If the date of birth you enter shows you&apos;re under 18, we don&apos;t store
            it.
          </dd>

          <dt>Account emails</dt>
          <dd>
            If you use a password, we email you a link to confirm your address, a link to reset your password when you ask for
            one, and a notice when your password changes. If someone tries to sign up with an address that already has an account,
            its owner gets a short note instead. Each link works once and expires (24 hours to confirm an address, 1 hour to reset a
            password), and we store only a hash of it. We don&apos;t send marketing email.
          </dd>

          <dt>Your workspace</dt>
          <dd>
            Everyone who signs in gets a private workspace. Your connected accounts, posts, analytics and inbox markers belong to
            it, and nobody else who signs in can see them. The app gives its admins no way to open your workspace either.
          </dd>

          <dt>Connected accounts</dt>
          <dd>
            For each Instagram, Facebook, YouTube or X account you connect: its profile details (name, handle, profile picture
            and the platform&apos;s ID for it), the permissions you granted, and the OAuth tokens the platform issues. Tokens are
            encrypted with AES-256-GCM before they&apos;re stored.
          </dd>

          <dt>Posts, media and schedules</dt>
          <dd>
            The posts you write, the images and videos you upload, the accounts and times you schedule them for, and the result
            of each publish.
          </dd>

          <dt>Analytics</dt>
          <dd>
            Figures fetched from the platforms, such as followers, views, reach, engagement and top posts, stored day by day for
            each connected account.
          </dd>

          <dt>Inbox</dt>
          <dd>
            Comments, messages and mentions are fetched from the platforms when you open the inbox, and aren&apos;t stored. We
            store only which items you&apos;ve read or replied to. Replies you write are sent to the platform.
          </dd>

          <dt>Payments</dt>
          <dd>
            If you subscribe to Pro, you pay in Razorpay Checkout. Razorpay collects the payment details you enter there, such as
            card, UPI or bank details and your phone number and email address, under its own privacy policy. Card numbers and
            bank details never reach the app. From Razorpay, the app stores only your subscription&apos;s Razorpay ID, its plan,
            its status and the date the current period ends, with your workspace.
          </dd>

          <dt>Security log</dt>
          <dd>
            A record of security events: signing up, confirming an email address, signing in and out, refused sign-ins, password
            resets and changes, linking Google to an account, connecting or disconnecting an account, publishing or deleting a
            post, and renaming or deleting a workspace. Each entry holds the time, the event and random ids for your user and
            workspace, never passwords, tokens, email addresses or post text. Entries are deleted automatically after 180 days.
          </dd>

          <dt>Sign-in protection</dt>
          <dd>
            To slow down password guessing and email abuse, we count recent attempts for each email address and IP address. The
            counters store a keyed hash, not the address itself, and are deleted automatically within a few hours.
          </dd>

          <dt>Cookies</dt>
          <dd>
            Only these two, both httpOnly: a signed session cookie that keeps you signed in (for up to 30 days, or until you
            sign out), and a short-lived cookie that protects the sign-in and account-connection steps and expires after 10
            minutes. There are no advertising or tracking cookies. Razorpay Checkout, which opens only when you pay, may set
            its own cookies, for example to prevent fraud, under Razorpay&apos;s privacy policy. After you sign up or ask for a
            reset link, your browser&apos;s session storage keeps the email address you typed so the &ldquo;check your email&rdquo;
            page can show it; it never leaves your browser and is gone when you close the tab.
          </dd>

          <dt>Request logs</dt>
          <dd>Our hosting provider keeps short-term request logs, which can include IP addresses, for security and troubleshooting.</dd>
        </dl>
      ),
    },
    {
      id: "use",
      title: "How we use it",
      body: (
        <>
          <p>Only to provide the features you use:</p>
          <ul>
            <li>to sign you in and keep your workspace private to you;</li>
            <li>to confirm you&apos;re 18 or older;</li>
            <li>to send the account emails described above: confirming your address, resetting your password and security notices;</li>
            <li>to publish what you write and schedule, to the accounts you choose;</li>
            <li>to show your analytics, reports and inbox, and to send the replies you write;</li>
            <li>to bill you for Pro, and to keep the records that tax and accounting law require; and</li>
            <li>to keep the service secure and prevent abuse.</li>
          </ul>
          <p>
            <strong>We don&apos;t sell your data, share it for advertising, or show ads.</strong>
          </p>
          <p>
            Where the GDPR applies, we rely on providing the service you asked for (our contract with you), our legitimate
            interest in keeping it secure, our legal obligations, such as keeping tax records, and your consent where we ask for
            it, such as when you connect an account.
          </p>
        </>
      ),
    },
    {
      id: "processors",
      title: "Service providers and platforms",
      body: (
        <>
          <p>We use these providers to run the service, and share data with them only for that:</p>
          <ul>
            <li>
              <strong>Vercel</strong>: hosting the app.
            </li>
            <li>
              <strong>MongoDB Atlas</strong>: the database (your user record and workspace, including its plan and subscription
              details, connected accounts and their encrypted tokens, posts, analytics, inbox read markers and the security log).
            </li>
            <li>
              <strong>Cloudinary</strong>: storing and processing the images and videos you upload.
            </li>
            <li>
              <strong>Upstash</strong>: triggering scheduled posts on time. It receives a post&apos;s ID and time, not its content.
            </li>
            <li>
              <strong>Resend</strong>: sending the account emails. It receives your email address and the email itself (for example
              the confirmation link).
            </li>
            <li>
              <strong>Have I Been Pwned</strong> (Pwned Passwords): when you choose a password, the first 5 characters of its SHA-1
              hash are sent to check that it hasn&apos;t appeared in a known data breach. Your password, the rest of its hash and
              your email address are never sent.
            </li>
            <li>
              <strong>Razorpay</strong>: processing payments for Pro. It receives the payment details you enter at checkout and
              handles them under <a href="https://razorpay.com/privacy/">its privacy policy</a>, and it sends the app your
              subscription&apos;s ID, plan, status and period end.
            </li>
          </ul>
          <p>
            The platforms you connect, <strong>Google and YouTube</strong>, <strong>Meta</strong> (Instagram and Facebook) and{" "}
            <strong>X</strong>, receive what you publish and the replies you send, and we receive data from their APIs. Their own
            privacy policies apply to what they do with it: <a href="https://policies.google.com/privacy">Google</a>,{" "}
            <a href="https://www.facebook.com/privacy/policy/">Meta</a> and <a href="https://x.com/privacy">X</a>.
          </p>
          <p>We may also disclose data when the law requires it.</p>
        </>
      ),
    },
    {
      id: "youtube",
      title: "YouTube API Services",
      body: (
        <>
          <p>
            {SITE_NAME} uses YouTube API Services. When you connect a YouTube channel, the app accesses your channel&apos;s
            profile details, channel and video statistics, the comments on your videos (so you can read and reply to them), and
            the ability to upload the videos you choose. This data is used only for those features, stored as described in this
            policy, and shared only with the providers listed above.
          </p>
          <ul>
            <li>
              By using the YouTube features, you agree to the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>.
            </li>
            <li>
              The <a href="https://policies.google.com/privacy">Google Privacy Policy</a> describes how Google handles your data.
            </li>
            <li>
              You can revoke the app&apos;s access to your Google account at any time on the{" "}
              <a href="https://security.google.com/settings/security/permissions">Google security settings page</a>. Disconnecting
              the channel in the app also deletes its tokens and stored analytics.
            </li>
          </ul>
          <p>The app stores the cookies described under &ldquo;What we collect&rdquo; on your device.</p>
        </>
      ),
    },
    {
      id: "google-limited-use",
      title: "Google user data and Limited Use",
      body: (
        <>
          <p>
            {SITE_NAME}&apos;s use and transfer to any other app of information received from Google APIs will adhere to the{" "}
            <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>,
            including the Limited Use requirements.
          </p>
          <p>
            In practice: Google user data is used only for sign-in and the YouTube features you use. It isn&apos;t transferred to
            others except as needed to provide those features, to comply with the law, or as part of a merger or acquisition. It
            isn&apos;t used for advertising, and people don&apos;t read it unless you agree, it&apos;s needed for security, or the law
            requires it.
          </p>
        </>
      ),
    },
    {
      id: "retention",
      title: "Retention and deletion",
      body: (
        <>
          <ul>
            <li>
              <strong>Your account and workspace</strong>: until you delete them. Settings → &ldquo;Delete my account and
              data&rdquo; in the app deletes your account and everything in your workspace at once.
            </li>
            <li>
              <strong>Your profile</strong> (name, email address, password hash, date of birth, country, region and what you do):
              until you delete your account. Changing your password replaces the old hash.
            </li>
            <li>
              <strong>Email links</strong>: until they&apos;re used or expire (24 hours to confirm, 1 hour to reset), and deleted with
              your account.
            </li>
            <li>
              <strong>Connected accounts</strong> (profile details and tokens): until you disconnect the account or delete your
              account. Its stored analytics are deleted at the same time.
            </li>
            <li>
              <strong>Posts and schedules</strong>: until you delete them or your account.
            </li>
            <li>
              <strong>Uploaded media</strong>: kept in our media storage until you delete your account, or we delete it at your
              request.
            </li>
            <li>
              <strong>Inbox read markers</strong>: until you delete your account.
            </li>
            <li>
              <strong>Subscription details</strong> (Razorpay ID, plan, status and period end): until you delete your account.
            </li>
            <li>
              <strong>Billing records</strong>: records of payments and invoices that tax and accounting law require are kept for
              as long as that law requires, even after you delete your account. Razorpay keeps its own records of each payment
              under its policy and the law.
            </li>
            <li>
              <strong>Security log</strong>: 180 days, then deleted automatically. Entries hold ids only, which no longer lead to
              you once your account is deleted.
            </li>
          </ul>
          <p>
            Copies in backups may remain for a limited time until those backups expire.{" "}
            <Link href="/data-deletion">Data deletion</Link> explains how to delete your data yourself or ask us to.
          </p>
        </>
      ),
    },
    {
      id: "security",
      title: "Security",
      body: (
        <>
          <p>
            Each person&apos;s data is kept in their own workspace, and every request is checked against the signed-in person
            before any data is read or changed. Platform tokens are encrypted with AES-256-GCM before they&apos;re stored. You
            sign in with Google or with your email address and a password. Passwords are stored only as salted scrypt hashes,
            repeated attempts are slowed down, and sign-in, sign-up and password-reset answers never reveal whether an email
            address has an account. Changing or resetting your password signs out every other device. Session cookies are
            signed and httpOnly, and you can sign out of every device at once in Settings. The app is served over HTTPS with
            strict security headers, including a Content Security Policy and a ban on being framed by other sites.
          </p>
          <p>
            No system is perfectly secure; if a breach affects your data, we&apos;ll tell you as the law requires.
          </p>
        </>
      ),
    },
    {
      id: "rights",
      title: "Your rights",
      body: (
        <>
          <p>
            You can delete your account and all your data yourself, at any time, under Settings in the app. You can also ask us
            for access to your personal data, and to correct or delete it. You can withdraw a consent you gave at any time, for
            example by disconnecting an account.
          </p>
          <p>Depending on where you live, the law may give you more rights:</p>
          <ul>
            <li>
              In India, under the Digital Personal Data Protection Act, 2023: to get information about your data and how it&apos;s
              processed, to have it corrected, completed, updated or erased, to have grievances addressed, and to nominate someone
              to exercise your rights.
            </li>
            <li>
              In the EU and UK, under the GDPR: access, rectification, erasure, restriction, data portability and objection, and
              the right to complain to your local data protection authority.
            </li>
          </ul>
          <p>
            To use any of these rights, <ContactLink info={info} />. We&apos;ll reply within 30 days, or sooner where the law
            requires.
          </p>
        </>
      ),
    },
    {
      id: "children",
      title: "Children",
      body: (
        <p>
          The service isn&apos;t meant for anyone under 18, and we don&apos;t knowingly collect their data. Everyone gives a date of
          birth when they sign up. If it shows they&apos;re under 18, we don&apos;t store it, we delete the new account (or sign them
          out if it already holds data), and we explain why. If you think a child has given us personal data, contact us and
          we&apos;ll delete it.
        </p>
      ),
    },
    {
      id: "transfers",
      title: "International transfers",
      body: (
        <p>
          Our providers may store and process data outside your country, for example in the United States. Where the law
          requires it, these transfers rely on appropriate safeguards, such as the providers&apos; standard contractual clauses.
        </p>
      ),
    },
    {
      id: "changes",
      title: "Changes to this policy",
      body: (
        <p>
          We&apos;ll update this policy when what we collect or how we use it changes. We&apos;ll change the effective date at the
          top, and for important changes we&apos;ll tell you in the app or by email before they take effect.
        </p>
      ),
    },
    {
      id: "contact",
      title: "Contact",
      body: (
        <p>
          For questions about this policy, requests about your data, or a grievance, <ContactLink info={info} />. {operator} is
          responsible for the data described here.
        </p>
      ),
    },
  ];

  return (
    <LegalDocument
      title="Privacy policy"
      path="/privacy"
      intro={
        <p>
          What {SITE_NAME} collects, why, who processes it, and how to have it deleted. In short: we collect what&apos;s needed to
          run the features you use, your workspace is private to you, we encrypt your platform tokens, you can delete
          everything yourself, and we never sell your data or use it for advertising.
        </p>
      }
      sections={sections}
    />
  );
}
