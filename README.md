# Social media analytics prototype

Next.js social media analytics dashboard prototype with platform summaries, metric cards, and charts.

## Project scope

The analytics dashboard is at `/dashboard`. Platform summaries and chart data are defined in the page; live social-provider integrations are not included.

## Run locally

Install Node.js and the package manager used below. Run each command block from the repository root; separate frontend/backend processes use separate terminals.

Root application:

```sh
npm install
npm run dev
```

Other package scripts: `npm run build`, `npm run lint`.

## Source guide

- [app/page.tsx](app/page.tsx)
- [components/some.tsx](components/some.tsx)
- [components/ui/card.tsx](components/ui/card.tsx)
- [components/ui/tabs.tsx](components/ui/tabs.tsx)
