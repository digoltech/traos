import { ContactInquiry } from "../../src/features/marketing/ContactInquiry";
import { faqs } from "../../src/features/marketing/faqs";
import { PublicLayout } from "../../src/ui/PublicLayout";
import { StructuredData } from "../../src/ui/StructuredData";

const faqStructuredData = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map(({ question, answer }) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: {
      "@type": "Answer",
      text: answer,
    },
  })),
};

export default function FaqPage() {
  return (
    <>
      <StructuredData data={faqStructuredData} />
      <PublicLayout
        eyebrow="HELP & ANSWERS"
        title="Frequently asked questions"
        intro="Clear answers about plans, bookings, branch teams and getting started with Traos."
      >
        <section
          className="ops-faq faq-full-section"
          aria-label="All questions and answers"
        >
          <div className="faq-full-heading">
            <h2>Answers for your travel operation</h2>
          </div>
          <div className="ops-faq-list" data-reveal-stagger>
            {faqs.map(({ question, answer }) => (
              <details key={question} data-reveal-item>
                <summary>
                  {question}
                  <span aria-hidden="true">+</span>
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className="faq-contact-section"
          aria-labelledby="faq-contact-title"
        >
          <div className="faq-contact-heading">
            <span>NEED A HAND?</span>
            <h2 id="faq-contact-title">Still have a question?</h2>
            <p>
              Tell us what you need help with and the Traos team will get back
              to you.
            </p>
          </div>
          <ContactInquiry />
        </section>
      </PublicLayout>
    </>
  );
}
