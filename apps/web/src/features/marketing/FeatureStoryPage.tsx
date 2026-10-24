import Link from "next/link";
import {
  ArrowRight,
  Check,
  CircleHelp,
  Lightbulb,
  CheckCircle2,
} from "lucide-react";
import { PublicLayout } from "../../ui/PublicLayout";
import { StructuredData } from "../../ui/StructuredData";
import { featureStory } from "./feature-stories";
import { FeatureIcon } from "./FeatureIcon";
import type { MarketingPage } from "./content";
import "../../styles/feature-experience.css";

export function FeatureStoryPage({
  page,
  structuredData,
}: {
  page: MarketingPage;
  structuredData: object[];
}) {
  const story = featureStory(page.slug);
  if (!story) return null;
  return (
    <PublicLayout
      contentLanguage="en"
      eyebrow={story.category}
      title={story.heading}
      intro={story.solution}
    >
      <StructuredData data={structuredData} />
      <article className="feature-story-page">
        <nav className="seo-breadcrumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href="/features">Features</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{story.label}</span>
        </nav>
        <div className="feature-story-intro" data-reveal>
          <span className="feature-icon">
            <FeatureIcon slug={story.slug} />
          </span>
          <p>{page.audience}</p>
          <Link className="ops-button" href="/auth/register">
            Start your free month <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="feature-story-pair" data-reveal-stagger>
          <section className="feature-story-chapter" data-reveal-item>
            <span className="feature-chapter-number">
              <CircleHelp size={18} aria-hidden="true" />
              01 / THE EVERYDAY PROBLEM
            </span>
            <h2>When the details live in different places.</h2>
            <p>{story.problem}</p>
          </section>
          <section
            className="feature-story-chapter feature-story-solution"
            data-reveal-item
          >
            <span className="feature-chapter-number">
              <Lightbulb size={18} aria-hidden="true" />
              02 / THE TRAVELOS WAY
            </span>
            <h2>Give the team one connected workflow.</h2>
            <p>{story.solution}</p>
          </section>
        </div>
        <section className="feature-story-example" data-reveal>
          <span className="feature-chapter-number">
            03 / AN EXAMPLE IN PRACTICE
          </span>
          <h2>{story.example.title}</h2>
          <p className="feature-example-note">
            An illustrative workflow using the tools in TravelOS.
          </p>
          <ol>
            {story.example.steps.map((step, index) => (
              <li key={step}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <p>{step}</p>
              </li>
            ))}
          </ol>
          <div className="feature-example-result">
            <CheckCircle2 size={21} aria-hidden="true" />
            <p>{story.example.result}</p>
          </div>
        </section>
        <section className="feature-capabilities" data-reveal>
          <div className="feature-section-heading">
            <span className="ops-eyebrow">THE TOOLS BEHIND THE WORKFLOW</span>
            <h2>What your team can do.</h2>
          </div>
          <ul>
            {story.capabilities.map((capability) => (
              <li key={capability}>
                <Check size={17} aria-hidden="true" />
                {capability}
              </li>
            ))}
          </ul>
        </section>
        <section className="feature-practical" data-reveal>
          <h2>A practical detail before you begin.</h2>
          <p>{story.limits}</p>
        </section>
        <section className="feature-questions" data-reveal>
          <h2>A few useful answers.</h2>
          {page.faqs.map((faq) => (
            <details key={faq.question}>
              <summary>
                {faq.question}
                <span aria-hidden="true">+</span>
              </summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </section>
        <section className="feature-related" data-reveal>
          <h2>See how the next piece fits.</h2>
          <div>
            {page.related.map((link) => (
              <Link key={link.href} href={link.href}>
                <span>{link.label}</span>
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
        <section className="feature-story-cta" data-reveal>
          <div>
            <span className="ops-eyebrow">
              YOUR WORKSPACE, YOUR NEXT CHAPTER
            </span>
            <h2>Put this workflow to work.</h2>
            <p>
              Choose a plan, set up your agency and start with one month free.
            </p>
          </div>
          <Link className="ops-button" href="/auth/register">
            Create your workspace <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </section>
      </article>
    </PublicLayout>
  );
}
