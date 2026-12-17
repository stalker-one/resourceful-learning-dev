import { Link } from 'react-router-dom';
import LegalLayout from '../components/LegalLayout';

const Section = LegalLayout.Section;

const UPDATED = '28 October 2026';

/** The table of what we set, so the cookie section says the truth rather than "and similar technologies". */
const COOKIES: { name: string; purpose: string; life: string; kind: 'Essential' | 'Analytics' }[] = [
  { name: 'rl_access', purpose: 'Keeps you signed in between page loads.', life: '15 minutes', kind: 'Essential' },
  { name: 'rl_refresh', purpose: 'Gets a new sign-in without asking for your password again.', life: '3 days of inactivity, 90 days maximum', kind: 'Essential' },
  { name: 'student_token', purpose: 'The learner sign-in used by the older parts of the platform.', life: '7 days', kind: 'Essential' },
  { name: 'admin_token', purpose: 'Staff sign-in for the admin console.', life: '7 days', kind: 'Essential' },
  { name: '_ga, _ga_*', purpose: 'Google Analytics: counts visits and shows which pages are used.', life: 'Up to 2 years', kind: 'Analytics' },
];

export default function PrivacyPolicy() {
  return (
    <LegalLayout title="Privacy Policy" updated={UPDATED} effective={UPDATED}>
      <p>
        Resourceful Learning (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;) is a learning platform used by children,
        parents, teachers and schools. This Privacy Policy explains what personal information we collect, why we use
        it, who we share it with, how long we keep it and what rights you have.
      </p>
      <p>
        We process personal data in accordance with the UK General Data Protection Regulation (UK GDPR) and the Data
        Protection Act 2018. Because much of our audience is under 18, we also work to the Information
        Commissioner&apos;s{' '}
        <a
          href="https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/"
          className="text-primary hover:underline"
          rel="noopener noreferrer"
          target="_blank"
        >
          Age Appropriate Design Code
        </a>{' '}
        (the Children&apos;s Code), which asks us to put the best interests of the child first.
      </p>
      <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-slate-700">
        <strong>In short:</strong> we collect what we need to run lessons, tools and subscriptions. We do not sell
        personal data, we do not use children&apos;s data for advertising, and we do not use learner work to train
        anyone&apos;s AI models.
      </p>

      <Section title="1. Who we are">
        <p>
          <strong>Data controller:</strong> Resourceful Learning<br />
          <strong>Country:</strong> United Kingdom<br />
          <strong>Privacy enquiries:</strong>{' '}
          <a href="mailto:privacy@resourcefullearning.co.uk" className="text-primary hover:underline">
            privacy@resourcefullearning.co.uk
          </a>
          <br />
          <strong>Support:</strong>{' '}
          <a href="mailto:support@resourcefullearning.co.uk" className="text-primary hover:underline">
            support@resourcefullearning.co.uk
          </a>
        </p>
        <p>
          Where a school provides access to its pupils, the school is normally the data controller for that
          learner&apos;s information and we act as its processor. In that case the school&apos;s own privacy notice
          applies alongside this one.
        </p>
      </Section>

      <Section title="2. Who this policy applies to">
        <p>Our Service is used by students, parents, teachers, tutors and schools. This policy applies to all of them.</p>
        <p>
          A child may use the Service with the permission of a parent or legal guardian, or through a school. An adult
          opens and is responsible for the account; where a child is under 13, a parent or guardian must create or
          approve the account and provides any consent needed on the child&apos;s behalf. Whatever the age, we apply
          the same care to a child&apos;s information.
        </p>
      </Section>

      <Section title="3. Personal data we collect">
        <ul className="list-disc pl-5 space-y-1">
          <li><strong>Account data:</strong> name, email address, password (stored only as a salted hash), role (student, parent, teacher, school staff) and, for a family, the link between a parent and a child profile.</li>
          <li><strong>Profile and learning data:</strong> key stage and year group, chosen subjects, avatar, lesson and topic progress, quiz answers and scores, points, streaks and trophies.</li>
          <li><strong>Work you create:</strong> the worksheets, tests, revision wheels and plans you generate, including the topic and options you chose and the material produced for you.</li>
          <li><strong>Things you type into AI tools:</strong> the prompts, notes or questions a learner enters. See section 6.</li>
          <li><strong>Subscription data:</strong> your plan, its status and renewal date, and the identifiers our payment provider gives us. We never see or store full card numbers.</li>
          <li><strong>Usage and device data:</strong> pages visited, features used, browser and device type, IP address and the approximate region derived from it.</li>
          <li><strong>Communications:</strong> support messages, mistake reports and anything else you send us.</li>
        </ul>
      </Section>

      <Section title="4. Why we use it, and our lawful basis">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-700">
                <th className="py-2 pr-4 font-semibold">What we do</th>
                <th className="py-2 font-semibold">Lawful basis</th>
              </tr>
            </thead>
            <tbody className="align-top">
              <tr className="border-b border-slate-100">
                <td className="py-2 pr-4">Run accounts, lessons, tools and subscriptions; provide support</td>
                <td className="py-2">Performance of a contract</td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2 pr-4">Keep the platform secure, prevent misuse and investigate abuse</td>
                <td className="py-2">Legitimate interests</td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2 pr-4">Understand which pages and tools are used, and improve them</td>
                <td className="py-2">Consent (analytics cookies), otherwise legitimate interests</td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2 pr-4">Send marketing emails</td>
                <td className="py-2">Consent — you may withdraw it at any time</td>
              </tr>
              <tr>
                <td className="py-2 pr-4">Keep billing and tax records, and answer regulators</td>
                <td className="py-2">Legal obligation</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Service emails — verifying an address, resetting a password, confirming a payment — are part of running the
          account and are not marketing.
        </p>
      </Section>

      <Section title="5. Children's privacy">
        <ul className="list-disc pl-5 space-y-1">
          <li>We collect only what the learning experience needs, and child profiles are not public.</li>
          <li>We do not sell children&apos;s personal data, and we do not use it for targeted advertising or profiling for marketing.</li>
          <li>Leaderboards and friend features show a display name and friend code, never an email address.</li>
          <li>Children are asked not to type personal details, contact information or photographs into AI tools and free-text boxes.</li>
          <li>A parent, guardian or school can ask us to review, correct or delete a child&apos;s account at any time.</li>
          <li>Where a school provides access, the school is responsible for the lawful basis and any notices or permissions its pupils need.</li>
        </ul>
      </Section>

      <Section title="6. Artificial intelligence">
        <p>
          Some tools — the worksheet builder, the quick tests, the revision wheel and the AI tutor — generate material
          using a large language model. To do that we send the AI provider the curriculum selections (key stage, year,
          subject, topic), the options you chose and anything you typed into the tool. We do not send names, email
          addresses or account identifiers with it.
        </p>
        <p>
          We currently use <strong>Google (Gemini)</strong> as our AI provider, under business terms that allow the
          content to be used only to return a result to us. Learner work is not used to train the provider&apos;s
          models, and we do not use it to train models of our own.
        </p>
        <p>
          AI output can be wrong. It is checked automatically for shape and suitability, but it is generated material,
          not a teacher&apos;s work, and a parent or teacher should review it. Nothing the AI produces makes a decision
          about a learner that has a legal or similarly significant effect — see section 12.
        </p>
      </Section>

      <Section title="7. Cookies and similar technologies">
        <p>
          Essential cookies keep you signed in and keep the platform secure; the Service cannot work without them.
          Analytics cookies are not essential, and you can block or delete them in your browser at any time.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-700">
                <th className="py-2 pr-4 font-semibold">Cookie</th>
                <th className="py-2 pr-4 font-semibold">Purpose</th>
                <th className="py-2 pr-4 font-semibold">Lifetime</th>
                <th className="py-2 font-semibold">Type</th>
              </tr>
            </thead>
            <tbody className="align-top">
              {COOKIES.map((cookie) => (
                <tr key={cookie.name} className="border-b border-slate-100 last:border-0">
                  <td className="py-2 pr-4 font-mono text-xs">{cookie.name}</td>
                  <td className="py-2 pr-4">{cookie.purpose}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">{cookie.life}</td>
                  <td className="py-2">{cookie.kind}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          We also keep small amounts of information in your browser&apos;s local storage — a learner&apos;s chosen year
          group, for example — so the platform remembers your place. It stays on your device.
        </p>
      </Section>

      <Section title="8. Who we share it with">
        <p>We do not sell personal data. We share it with the providers who help us run the Service:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong>Stripe</strong> — takes payments and manages subscriptions. Card details go to Stripe directly and never reach our servers.</li>
          <li><strong>Google (Gemini)</strong> — generates worksheets, questions and tutor answers, as described in section 6.</li>
          <li><strong>Google Analytics</strong> — measures how the website is used.</li>
          <li><strong>Hosting and database providers</strong> — run the servers and store the platform&apos;s data.</li>
          <li><strong>Email delivery</strong> — sends account emails such as verification and password resets.</li>
          <li><strong>Professional advisers, law enforcement or regulators</strong> — only where the law requires it, or to protect someone&apos;s safety.</li>
        </ul>
        <p>
          Each provider is bound by a written contract that allows them to use the data only on our instructions and to
          keep it secure. If the business is ever sold or reorganised, personal data may transfer with it, and this
          policy would continue to apply until you are told otherwise.
        </p>
      </Section>

      <Section title="9. Where your data goes">
        <p>
          The platform is hosted in the United Kingdom. Some of the providers above — payments, AI generation and
          analytics — process data outside the UK, including in the United States. Where that happens we rely on UK
          adequacy regulations or on the UK International Data Transfer Agreement (or the EU standard contractual
          clauses with the UK Addendum), together with the provider&apos;s own security commitments.
        </p>
      </Section>

      <Section title="10. How long we keep it">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-700">
                <th className="py-2 pr-4 font-semibold">What</th>
                <th className="py-2 font-semibold">How long</th>
              </tr>
            </thead>
            <tbody className="align-top">
              <tr className="border-b border-slate-100">
                <td className="py-2 pr-4">Account, profile and learning progress</td>
                <td className="py-2">While the account is open, then up to 12 months after it is closed</td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2 pr-4">Worksheets, tests and other work you generate</td>
                <td className="py-2">Until you delete it, or with the account</td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2 pr-4">Sign-in sessions</td>
                <td className="py-2">3 days of inactivity, and at most 90 days</td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2 pr-4">Billing and tax records</td>
                <td className="py-2">7 years, as UK tax law requires</td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2 pr-4">Support messages</td>
                <td className="py-2">Up to 2 years after the matter is closed</td>
              </tr>
              <tr>
                <td className="py-2 pr-4">Security and access logs</td>
                <td className="py-2">Up to 12 months</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          We delete sooner where you ask and we have no legal reason to keep it, and we may keep something longer if
          it is needed for a safeguarding concern, a legal claim or a regulator&apos;s request.
        </p>
      </Section>

      <Section title="11. Your rights">
        <p>Under UK data protection law you have the right to:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>access the personal data we hold about you;</li>
          <li>have inaccurate data corrected;</li>
          <li>have data erased in certain circumstances;</li>
          <li>restrict or object to processing in certain circumstances;</li>
          <li>receive your data in a portable form where that applies;</li>
          <li>withdraw consent at any time where we rely on it; and</li>
          <li>complain to the Information Commissioner&apos;s Office at{' '}
            <a href="https://ico.org.uk" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
              ico.org.uk
            </a>.
          </li>
        </ul>
        <p>
          A parent, guardian or school can exercise these rights for a child, and a child can exercise them
          themselves. Email{' '}
          <a href="mailto:privacy@resourcefullearning.co.uk" className="text-primary hover:underline">
            privacy@resourcefullearning.co.uk
          </a>{' '}
          and we will answer within one month. There is no charge. We may ask for enough information to be sure who
          you are before we act.
        </p>
      </Section>

      <Section title="12. Automated decisions and profiling">
        <p>
          We use your progress to suggest what to revise next and to set the difficulty of generated questions. That
          is personalisation of learning, not a decision with a legal or similarly significant effect, so the Article
          22 right not to be subject to automated decision-making does not arise. You can always choose a different
          topic or difficulty yourself, and nothing on the platform decides a grade, a place or an entitlement.
        </p>
      </Section>

      <Section title="13. Security">
        <p>
          Passwords are stored only as salted hashes and never in a readable form. Traffic is encrypted in transit.
          Sign-in sessions are short-lived and rotate; if a session token is ever replayed, the whole family of
          sessions is revoked. Access to production data is limited to the people who need it.
        </p>
        <p>
          No service can promise perfect security. If a breach is likely to put anyone at risk, we will tell the
          Information Commissioner&apos;s Office within 72 hours and, where the law requires it, the people affected.
        </p>
      </Section>

      <Section title="14. Changes to this policy">
        <p>
          We may update this policy. The revised version is posted here with a new effective date, and we will tell
          you by email or in the Service if a change materially affects how we use personal data.
        </p>
      </Section>

      <Section title="15. Contact us">
        <p>
          Resourceful Learning<br />
          United Kingdom<br />
          Privacy:{' '}
          <a href="mailto:privacy@resourcefullearning.co.uk" className="text-primary hover:underline">
            privacy@resourcefullearning.co.uk
          </a>
          <br />
          Support:{' '}
          <a href="mailto:support@resourcefullearning.co.uk" className="text-primary hover:underline">
            support@resourcefullearning.co.uk
          </a>
        </p>
        <p>
          See also our{' '}
          <Link to="/terms" className="text-primary hover:underline">Terms of Service</Link>.
        </p>
      </Section>
    </LegalLayout>
  );
}
