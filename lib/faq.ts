/**
 * FAQ content. Pure data: /faq shows every group (and emits FAQPage JSON-LD),
 * the landing page shows HOME_FAQ.
 *
 * Answers state only what the app really does. Keep them plain text: they
 * also go into the structured data.
 */
import {
  PAYMENT_METHODS,
  RAZORPAY_REFUND_DAYS,
  REFUND_REQUEST_DAYS,
  proPriceSentence,
} from "./billing-policy.ts";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password-policy.ts";
import { PLANS } from "./pricing.ts";

export interface FaqItem {
  q: string;
  a: string;
  /** An optional "read more" link shown under the answer on /faq (not in the structured data). */
  more?: { href: string; label: string };
}

export interface FaqGroup {
  id: string;
  title: string;
  items: FaqItem[];
}

const BASICS: FaqItem[] = [
  {
    q: "Which social networks does it work with?",
    a: "Instagram (professional accounts), Facebook Pages, YouTube and X. You can connect several accounts on each, for example two Instagram accounts and every Facebook Page you manage.",
  },
  {
    q: "Does it cost anything to run?",
    a: "Signing up and the Free plan cost nothing, with no card needed. Pro is a paid plan, billed in rupees through Razorpay. The code is also open source, and your own copy runs on the free plans of Vercel, MongoDB Atlas, Cloudinary and Upstash; only X charges for its API, about a cent per post, because X has no free tier.",
    more: { href: "/pricing", label: "See pricing" },
  },
  {
    q: "Do I need Meta's app review to use Instagram and Facebook?",
    a: "Not for your own accounts in your own copy: whoever runs the app can connect the accounts they own and manage in Meta's development mode with standard access. Other people's Instagram and Facebook accounts can only be connected once Meta has reviewed the app, so until then those sections show them sample data marked Demo.",
  },
  {
    q: "Can it publish at an exact time?",
    a: "Yes. With Upstash QStash set up, scheduled posts go out within about a minute of the time you pick. Without it, they go out with the once-a-day job.",
  },
  {
    q: "Can I try it without signing up?",
    a: "Yes. Try the demo opens an interactive walkthrough with sample data from a demo shop: drag posts around the content calendar, publish one post to several accounts, watch a message arrive in the inbox and read the analytics. Nothing is saved or posted.",
    more: { href: "/demo", label: "Try the demo" },
  },
  {
    q: "What do I see before I connect anything?",
    a: "After you sign up, every screen works straight away. A platform you haven't connected yet shows sample data from a demo shop, marked Demo. Nothing is posted until you connect an account.",
  },
];

const ACCOUNTS: FaqItem[] = [
  {
    q: "Which Instagram accounts can I connect?",
    a: "Instagram professional accounts, either business or creator, through Instagram Login. Personal accounts can't be connected.",
  },
  {
    q: "How do Facebook Pages connect?",
    a: "Through Facebook Login for Business. Every Page you grant access to becomes its own account, so you can manage several Pages side by side.",
  },
  {
    q: "How do YouTube and X connect?",
    a: "A YouTube channel connects through Google sign-in, and an X account through X's own sign-in. Each one becomes its own account in the app.",
  },
  {
    q: "Can I connect more than one account per platform?",
    a: "Yes. Connect as many as you manage, for example two Instagram accounts, a couple of YouTube channels and every Facebook Page you run. Analytics can show them together or filtered to one account.",
  },
  {
    q: "What happens when I disconnect an account?",
    a: "Its tokens and stored analytics are deleted. Posts that were already published stay on the platform, and you can connect the account again at any time.",
  },
];

const PUBLISHING: FaqItem[] = [
  {
    q: "What can I post to Instagram?",
    a: "Photo and video posts, carousels of up to 10 items, Reels (3 seconds to 15 minutes) and Stories (a photo, or a video of 3 to 60 seconds). A post with a single video goes out as a Reel. Meta lets only business accounts publish Stories through its API.",
  },
  {
    q: "Can I post Instagram Stories?",
    a: "Yes, from business accounts. Meta only allows Stories to be published through its API for business accounts, so creator accounts can't post Stories from here.",
  },
  {
    q: "What can I post to a Facebook Page?",
    a: "Text, photo, multi-photo and video posts, and Stories. A Facebook Story can be a photo, or a video of 3 to 60 seconds.",
  },
  {
    q: "Can I upload YouTube Shorts?",
    a: "Yes. You can upload regular videos and Shorts. A Short is a vertical or square video of up to 3 minutes.",
  },
  {
    q: "Why are my YouTube uploads private?",
    a: "YouTube keeps videos uploaded through an API project private until that project passes YouTube's API audit. Until the Google Cloud project behind the app has passed it, uploads stay private.",
  },
  {
    q: "Do Stories have a caption?",
    a: "No. Stories carry no caption, so the text you write is used for the other formats only.",
  },
  {
    q: "What files can I upload?",
    a: "Images in JPG, PNG or WebP up to 10 MB each, and videos in MP4 or MOV up to 100 MB each, with up to 10 items per post. Instagram needs JPEG, so other images are converted for it automatically.",
  },
  {
    q: "Can I write different text for each platform?",
    a: "Yes. Write the post once, then tailor the text for each platform and preview it before you publish or schedule it.",
  },
  {
    q: "What if a post fails on one account?",
    a: "The other accounts still publish. The post shows which account failed, and you can retry that account without posting to the others again.",
  },
  {
    q: "When does the daily job run?",
    a: "At 02:30 UTC. Without Upstash QStash, that's when scheduled posts that are due get published. With QStash, they go out within about a minute of their time instead.",
  },
];

const INBOX_AND_ANALYTICS: FaqItem[] = [
  {
    q: "What shows up in the inbox?",
    a: "Instagram comments and DMs, Facebook comments and Messenger messages, YouTube comments and X mentions, in one list. Reading X mentions costs money, so it's off unless you turn it on.",
  },
  {
    q: "Why can't I reply to an older message?",
    a: "Meta only allows replies to Instagram and Messenger messages within 24 hours of the person's last message. After that, reply from the Instagram or Facebook app.",
  },
  {
    q: "What do the analytics show?",
    a: "Followers, views, reach and engagement for each account, plus your top posts. Pick 7, 30 or 90 days, and each number is compared with the period before. You can look at every account together or filter to one.",
  },
  {
    q: "How far back does the data go?",
    a: "The first sync pulls the last 90 days. After that, new data is synced every day.",
  },
  {
    q: "Can I export reports?",
    a: "Yes. Download the numbers as a CSV file, or print the report to PDF from your browser.",
  },
];

const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five"];

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** "A; B; and C". */
function joinWithAnd(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join("; ")}; and ${parts[parts.length - 1]}`;
}

/** Built from lib/pricing.ts, so it always names the plans the pricing page shows. */
const plansAnswer = `There are ${NUMBER_WORDS[PLANS.length] ?? PLANS.length}: ${joinWithAnd(
  PLANS.map((p) => `${p.name}, ${lowerFirst(p.tagline.replace(/\.$/, ""))}`),
)}. The pricing page compares them feature by feature.`;

/**
 * Paying for Pro: shown in the Pricing & billing group here and on /pricing.
 * Every figure comes from lib/billing-policy.ts or lib/pricing.ts.
 */
export const BILLING_FAQ: FaqItem[] = [
  {
    q: "Is there a charge to sign up?",
    a: "No. Signing up is free, every workspace starts on the Free plan, and Free needs no card. You're only charged if you upgrade to Pro on the Billing page and confirm the payment in Razorpay Checkout.",
  },
  {
    q: "How is Pro billed?",
    a: `In Indian rupees, through Razorpay: ${proPriceSentence()}, paid in advance. It renews automatically at the end of each period until you cancel. Dollar prices on the pricing page are for reference only.`,
    more: { href: "/pricing", label: "See pricing" },
  },
  {
    q: "How can I pay?",
    a: `With ${PAYMENT_METHODS}, in Razorpay Checkout. These are the methods Razorpay supports for payments that renew automatically.`,
  },
  {
    q: "Do you store my card details?",
    a: "No. Card, UPI and bank details are entered in Razorpay Checkout and go to Razorpay, never to this app. The app keeps only your subscription's Razorpay ID, its plan, its status and the date the current period ends.",
    more: { href: "/privacy", label: "Read the privacy policy" },
  },
  {
    q: "How do I cancel Pro?",
    a: "Open Billing in the app and cancel the subscription, at any time. Pro stays on until the end of the period you've paid for, then your workspace moves to Free. Nothing more is charged, and nothing in your workspace is deleted.",
    more: { href: "/refunds", label: "Cancellation & refund policy" },
  },
  {
    q: "Can I get a refund?",
    a: `Duplicate or mistaken charges, a charge after your cancellation went through, and a renewal shown as failed that still took money are refunded in full. Unused time after cancelling isn't refunded, because Pro stays on until the period ends. Ask within ${REFUND_REQUEST_DAYS} days of the charge. Refunds go back to the original payment method, and Razorpay says they usually arrive within ${RAZORPAY_REFUND_DAYS}.`,
    more: { href: "/refunds", label: "Cancellation & refund policy" },
  },
  {
    q: "What happens if a renewal payment fails?",
    a: "Razorpay retries the payment automatically and may ask you to update your payment method. Pro stays on while it retries. If every retry fails, Pro ends and your workspace moves to Free, with nothing deleted, until a payment succeeds or you subscribe again.",
  },
  {
    q: "Do I get an invoice, and is GST included?",
    a: "Razorpay creates an invoice for every billing period of Pro. Whether a price includes tax such as GST, and how much, is shown at checkout before you pay. For a copy of an invoice, or one with your business's details, contact support from your workspace's email address.",
    more: { href: "/contact", label: "Contact support" },
  },
];

const PRICING: FaqItem[] = [
  {
    q: "What plans are there?",
    a: plansAnswer,
    more: { href: "/pricing", label: "Compare the plans" },
  },
  {
    q: "How do I sign up?",
    a: "Sign up with your Google account, or with your name, email address, a password and your date of birth. With an email address, you confirm it through the link we send first. Your first sign-in creates your own private workspace, and you can start straight away.",
    more: { href: "/signup", label: "Sign up free" },
  },
  {
    q: "Can I sign up with email and password?",
    a: `Yes. Your email address is your username. We email you a link to confirm the address, and you can sign in once it's confirmed. Passwords are ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters, are checked against passwords exposed in known data breaches, and are stored only as a salted hash. Forgot your password? Use the link on the sign-in page and we'll email you a reset link. You can also add Google to the same account later by signing in with Google using the same address.`,
    more: { href: "/signup", label: "Sign up free" },
  },
  {
    q: "Why do you ask my date of birth?",
    a: "Social Media Handler is only for people who are 18 or older, so we ask for your date of birth to check that. It's kept with your account and isn't shown to anyone else or used for advertising. If it shows you're under 18, we don't store it. Your country, state or region and what you do are optional.",
    more: { href: "/privacy", label: "Read the privacy policy" },
  },
  ...BILLING_FAQ,
  {
    q: "Can I run it myself for free?",
    a: "Yes. The source code is on GitHub, and it runs on the free tiers of Vercel, MongoDB Atlas, Cloudinary and Upstash. The one running cost is X: posting there costs about a cent per post, paid to X.",
  },
];

const SECURITY: FaqItem[] = [
  {
    q: "How are my account tokens stored?",
    a: "Each platform's tokens are encrypted with AES-256-GCM before they're saved, and they're used only to talk to the platform they came from.",
  },
  {
    q: "Who can sign in?",
    a: "Anyone 18 or older, with a Google account or with an email address and password. Everyone who signs up gets their own private workspace.",
    more: { href: "/signup", label: "Sign up free" },
  },
  {
    q: "Can other people see my workspace?",
    a: "No. Everyone who signs in gets a private workspace, and your connected accounts, posts, analytics and inbox are only ever shown to you.",
  },
  {
    q: "Do you use tracking or advertising cookies?",
    a: "No. The only cookies are an httpOnly session cookie that keeps you signed in and a short-lived one used while you sign in. When you pay for Pro, Razorpay Checkout may set its own cookies, for example to prevent fraud.",
  },
  {
    q: "Do you sell my data or show ads?",
    a: "No. Your data is used only to provide the features you use: publishing, the inbox, analytics and reports.",
    more: { href: "/privacy", label: "Read the privacy policy" },
  },
  {
    q: "How do I delete my data?",
    a: "Open Settings in the app and choose Delete my account and data: your account and everything in your workspace are deleted straight away. To remove just one account, disconnect it on the Accounts page, which deletes its tokens and stored analytics. A security log with ids only, never content, is kept for 180 days.",
    more: { href: "/data-deletion", label: "Data deletion instructions" },
  },
];

export const FAQ_GROUPS: FaqGroup[] = [
  { id: "basics", title: "The basics", items: BASICS },
  { id: "accounts", title: "Accounts & platforms", items: ACCOUNTS },
  { id: "publishing", title: "Publishing", items: PUBLISHING },
  { id: "inbox-and-analytics", title: "Inbox & analytics", items: INBOX_AND_ANALYTICS },
  { id: "pricing", title: "Pricing & billing", items: PRICING },
  { id: "security", title: "Security & privacy", items: SECURITY },
];

/** The questions shown on the landing page. */
export const HOME_FAQ: FaqItem[] = BASICS;

/** A stable anchor for one question on /faq, e.g. "publishing-can-i-upload-youtube-shorts". */
export function faqItemId(groupId: string, question: string): string {
  const slug = question
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return `${groupId}-${slug}`;
}
