import LegalPage, { legalContactEmail, type LegalSection } from "./LegalPage"

const sections: LegalSection[] = [
  {
    heading: "About Bêre Bietjie",
    paragraphs: [
      "Bêre Bietjie is a free personal budgeting app run by Julian Stone. By creating an account you agree to these terms. If you don't agree, please don't use the app.",
    ],
  },
  {
    heading: "Your account",
    points: [
      "You must be 18 or older to create an account.",
      "Give accurate details and keep your password private. You are responsible for what happens on your account.",
      "Let us know straight away if you think someone else has accessed your account.",
    ],
  },
  {
    heading: "Sharing with a partner",
    paragraphs: [
      "You can invite a partner to share your account. Everyone on a shared account can see and change all of its information. When someone accepts an invite, their budgets, bills and transactions are combined with the shared account, and this cannot be undone.",
    ],
  },
  {
    heading: "Not financial advice",
    paragraphs: [
      "Bêre Bietjie helps you organise your own money. Figures such as Safe to spend, budget totals and forecasts are estimates based only on what you enter, and may be wrong if that information is incomplete or out of date. They are not financial advice, and you remain responsible for your financial decisions. The app does not connect to your bank or move any money.",
    ],
  },
  {
    heading: "Using the app fairly",
    points: [
      "Only use the app for your own personal budgeting, or with partners you have invited.",
      "Don't try to access other people's information, disrupt the app, or get around its security or limits.",
      "Don't upload anything unlawful or offensive, for example as a profile picture.",
    ],
  },
  {
    heading: "Your information",
    paragraphs: [
      "Your information stays yours. We only use it to run the app for you, as described in our privacy policy.",
    ],
  },
  {
    heading: "A free service",
    paragraphs: [
      "The app is free to use. We may add, change or remove features, or stop the service, and will give reasonable notice before stopping it so that you can ask for a copy of your information.",
    ],
  },
  {
    heading: "Availability and liability",
    paragraphs: [
      "We work to keep the app available and accurate, but it is provided as it is, without guarantees that it will always be available or free of errors. As far as the law allows, we are not liable for losses that come from using the app or relying on its figures. Nothing in these terms limits rights you have under South African law, including the Consumer Protection Act where it applies.",
    ],
  },
  {
    heading: "Closing your account",
    paragraphs: [
      `You can stop using the app at any time and delete your account yourself under Profile, Delete my account, or ask us to by emailing ${legalContactEmail}. If you share your budget with a partner, they keep it when you leave. We may suspend or close accounts that break these terms.`,
    ],
  },
  {
    heading: "Governing law",
    paragraphs: ["These terms are governed by the laws of the Republic of South Africa."],
  },
  {
    heading: "Changes to these terms",
    paragraphs: ["If we change these terms, we will update the date at the top and, for significant changes, let you know in the app or by email. Continuing to use the app after a change means you accept the updated terms."],
  },
]

export default function TermsOfServicePage() {
  return (
    <LegalPage
      title="Terms of service"
      effectiveDate="1 December 2026"
      intro="These terms explain the rules for using Bêre Bietjie."
      sections={sections}
    />
  )
}
