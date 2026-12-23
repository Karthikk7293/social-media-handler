/**
 * FAQ content. Pure data: /faq shows every group (and emits FAQPage JSON-LD),
 * the landing page shows HOME_FAQ.
 */

export interface FaqItem {
  q: string;
  a: string;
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
    a: "The app is free and open source, and it runs on the free plans of Vercel, MongoDB Atlas, Cloudinary and Upstash. Only X charges for its API, about a cent per post, because X has no free tier.",
  },
  {
    q: "Do I need Meta's app review to use Instagram and Facebook?",
    a: "No. For accounts you own and manage, Meta's development mode with standard access is enough, so you can connect them without going through app review.",
  },
  {
    q: "Can it publish at an exact time?",
    a: "Yes. With Upstash QStash set up, scheduled posts go out within about a minute of the time you pick. Without it, they go out with the once-a-day job.",
  },
  {
    q: "What do I see before I connect anything?",
    a: "Every screen works straight away with sample data from a demo shop, and each section is marked Demo. Nothing is saved or posted until you add your keys and connect an account.",
  },
];

export const FAQ_GROUPS: FaqGroup[] = [{ id: "basics", title: "The basics", items: BASICS }];

/** The questions shown on the landing page. */
export const HOME_FAQ: FaqItem[] = BASICS;
