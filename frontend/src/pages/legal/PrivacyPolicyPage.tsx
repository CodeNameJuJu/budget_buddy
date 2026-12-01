import LegalPage, { legalContactEmail, type LegalSection } from "./LegalPage"

// Written from what the app actually does. Update it in the same change as
// anything that alters what is collected, who it is shared with or how long it
// is kept.
const sections: LegalSection[] = [
  {
    heading: "Who we are",
    paragraphs: [
      `Bêre Bietjie is a free personal budgeting app run by Julian Stone, who is the responsible party for your personal information under the Protection of Personal Information Act (POPIA). You can contact us at ${legalContactEmail}.`,
    ],
  },
  {
    heading: "What we collect",
    points: [
      "Account details: your email address, first and last name, password (stored only as a secure hash, never in readable form) and timezone.",
      "A profile picture, if you upload one.",
      "What you enter to budget: categories and the rules that file transactions into them, budgets, bills, regular income, transactions, savings pots and your savings balance, credits and loans, and your payday. On a shared account we also record who added each transaction.",
      "Login details: for each device you sign in on, we record the date, your IP address and your browser and device type, so you can see and sign out your devices and so we can protect your account.",
      "People you invite: the email address of a partner you invite to share your account.",
      "Notifications: if you turn on notifications on a device, the address your browser gives us for sending them to that device.",
    ],
    paragraphs: [
      "We do not connect to your bank, and we only see the financial information you type in yourself.",
    ],
  },
  {
    heading: "Why we use it",
    points: [
      "To run the app for you: working out budgets, Safe to spend and forecasts, recording your regular income on payday and showing alerts.",
      "To send you account emails, such as verifying your email address.",
      "To keep your account secure, for example by limiting repeated login attempts.",
    ],
    paragraphs: [
      "We do not sell your information, show you advertising, or use tracking or analytics tools.",
    ],
  },
  {
    heading: "Who we share it with",
    paragraphs: [
      "We only share your information with the service providers that run the app, and only so that they can do so:",
    ],
    points: [
      "Railway, which hosts the app and its database.",
      "Cloudinary, which stores profile pictures.",
      "Resend, which sends our emails.",
      "The push service of your browser or phone (for example Apple, Google or Mozilla), which delivers notifications to devices where you turned them on. It receives the alert's title and message.",
      "Partners you choose to share with: everyone on a shared account can see and change all of its information.",
    ],
  },
  {
    heading: "Where it is stored",
    paragraphs: [
      "Our service providers may store and process your information on servers outside South Africa. We only use providers that protect personal information to a standard comparable to POPIA.",
    ],
  },
  {
    heading: "What is stored in your browser",
    paragraphs: [
      "To keep you signed in, the app stores login tokens in your browser's local or session storage. It also installs a small background script (a service worker) so it can be added to your home screen and show notifications. We do not use cookies for tracking.",
    ],
  },
  {
    heading: "How long we keep it",
    paragraphs: [
      "We keep your information for as long as you have an account. When you delete an item in the app, it is hidden but may be kept in our database until your account is deleted.",
      "You can delete your account at any time under Profile, Delete my account. This deletes your login, your profile picture and, unless you share your budget with a partner, everything in your account straight away. On a shared account your partner keeps the shared budget, including what you added to it. Copies in our hosting provider's backups are removed as those backups expire.",
    ],
  },
  {
    heading: "How we protect it",
    paragraphs: [
      "Information is sent between your device and the app over encrypted connections, passwords are stored as secure hashes, and each account can only see its own information. No system is completely secure, so please use a strong password that you don't use anywhere else.",
    ],
  },
  {
    heading: "Your rights",
    paragraphs: [
      `You can see and correct most of your information in the app, download a copy of all of it under Profile, Download my data, and delete your account yourself from your profile. You can also ask us for a copy of your information, ask us to correct or delete it, or object to how we use it, by emailing ${legalContactEmail}. If you are unhappy with how we have handled your information, you can complain to the Information Regulator of South Africa (inforegulator.org.za).`,
    ],
  },
  {
    heading: "Children",
    paragraphs: ["Bêre Bietjie is meant for people aged 18 or older. We do not knowingly collect information about children."],
  },
  {
    heading: "Changes to this policy",
    paragraphs: ["If we change this policy, we will update the date at the top and, for significant changes, let you know in the app or by email."],
  },
]

export default function PrivacyPolicyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      effectiveDate="1 December 2026"
      intro="This policy explains what personal information Bêre Bietjie collects, why, who it is shared with and the choices you have."
      sections={sections}
    />
  )
}
