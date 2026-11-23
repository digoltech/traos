import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { featurePages } from "../src/features/marketing/content";
import {
  featureStories,
  featureStory,
} from "../src/features/marketing/feature-stories";
import { FeatureStoryPage } from "../src/features/marketing/FeatureStoryPage";
import { WhyTraos } from "../src/features/marketing/WhyTraos";
import { PlanCards } from "../src/features/billing/PlanCards";
import { RegistrationFlow } from "../src/features/auth/components/RegistrationFlow";
import type { Catalog } from "../src/features/billing/api";

describe("public feature coverage and signup selection", () => {
  test("every advertised feature has a unique route, story and working related feature references", () => {
    const slugs = new Set(featurePages.map((page) => page.slug));
    expect(slugs.size).toBe(featurePages.length);
    expect(featurePages.length).toBe(featureStories.length);
    for (const page of featurePages) {
      const story = featureStory(page.slug);
      expect(story).toBeDefined();
      expect(story!.example.steps.length).toBeGreaterThanOrEqual(3);
      for (const link of page.related)
        if (link.href.startsWith("/features/"))
          expect(slugs.has(link.href.slice("/features/".length))).toBe(true);
    }
  });

  test("every feature detail renders its own problem, solution and concrete example", () => {
    for (const page of featurePages) {
      const story = featureStory(page.slug)!;
      const html = renderToStaticMarkup(
        <FeatureStoryPage page={page} structuredData={[]} />,
      );
      expect(html).toContain(renderToStaticMarkup(<p>{story.problem}</p>));
      expect(html).toContain(renderToStaticMarkup(<p>{story.solution}</p>));
      expect(html).toContain(story.example.title);
      expect(html).toContain('href="/auth/register"');
    }
  });

  test("the Why Traos section uses its new anchor and links to implemented workflows", () => {
    const html = renderToStaticMarkup(<WhyTraos />);
    expect(html).toContain('id="why-traos"');
    expect(html).not.toContain('id="problem"');
    expect(html).toContain("Why Traos by DigolTech");
    expect(html).toContain('href="/features/travel-finance-software"');
    expect(html).toContain('href="/features/travel-team-access-software"');
  });

  test("registration without a plan renders an in-page picker rather than a pricing-page link", () => {
    const html = renderToStaticMarkup(<RegistrationFlow />);
    expect(html).toContain("<dialog");
    expect(html).toContain('aria-labelledby="plan-dialog-title"');
    expect(html).toContain("Choose your plan");
    expect(html).not.toContain('href="/pricing"');
  });

  test("shared pricing cards preserve provider prices and yearly selection", () => {
    const catalog: Catalog = {
      configured: true,
      plans: [
        {
          id: "plus",
          slug: "plus",
          name: "Plus",
          description: "",
          sortOrder: 0,
          enabled: true,
          prices: [{ id: "price", interval: "yearly", amountPaise: 1234500 }],
        },
      ],
    };
    const html = renderToStaticMarkup(
      <PlanCards catalog={catalog} interval="yearly" />,
    );
    expect(html).toContain("₹12,345");
    expect(html).toContain("/auth/register?plan=plus&amp;interval=yearly");
    expect(html).toContain("1 month free. Cancel anytime.");
    const picker = renderToStaticMarkup(
      <PlanCards catalog={catalog} interval="yearly" onSelect={() => {}} />,
    );
    expect(picker).toContain('aria-label="Choose Plus yearly plan"');
    expect(picker).not.toContain('disabled=""');
    expect(picker).not.toContain('href="/auth/register');
    const unavailable = renderToStaticMarkup(
      <PlanCards catalog={null} interval="yearly" />,
    );
    expect(unavailable).toContain("Plans are being prepared");
    expect(unavailable).not.toContain("₹");
  });
});
