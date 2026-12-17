import { Link } from 'react-router-dom';
import LegalLayout from '../components/LegalLayout';

const Section = LegalLayout.Section;

const EFFECTIVE = '27 October 2026';

export default function TermsAndConditions() {
  return (
    <LegalLayout title="Terms of Service" updated={EFFECTIVE} effective={EFFECTIVE}>
      <p>
        These Terms of Service (the &quot;Terms&quot;) govern access to and use of the Resourceful Learning website,
        learning platform, applications, games, artificial-intelligence tools, worksheets, videos, lessons,
        assessments and related services (together, the &quot;Service&quot;).
      </p>
      <p>
        In these Terms, &quot;Resourceful Learning&quot;, &quot;RL&quot;, &quot;we&quot;, &quot;us&quot; and &quot;our&quot; mean the operator of the
        Resourceful Learning Service. &quot;You&quot; means the person who visits, registers for, purchases or uses the
        Service. If an account is created for a child, &quot;you&quot; also includes the parent or legal guardian responsible
        for that account.
      </p>
      <p>
        Please read these Terms carefully. By creating an account, purchasing a subscription, selecting an acceptance
        box or using the Service, you confirm that you have read and agree to these Terms and our{' '}
        <Link to="/privacy" className="text-primary hover:underline">Privacy Policy</Link>. If you do not agree, you
        must not use the Service.
      </p>
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-slate-700">
        <strong>Important:</strong> Resourceful Learning supports education but does not replace a school, qualified
        teacher, professional tutor, examination board or specialist educational, medical or safeguarding advice.
        Results are not guaranteed.
      </p>

      <Section title="1. About the Service">
        <p>Resourceful Learning provides online educational support for children and learners. Features may include:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>curriculum-related lessons, explanations and revision materials;</li>
          <li>worksheets, quizzes, assessments and progress activities;</li>
          <li>educational games and interactive tools;</li>
          <li>an AI-supported tutor or automated learning assistant;</li>
          <li>video content and links to content hosted by third parties;</li>
          <li>parent or guardian dashboards and child profiles; and</li>
          <li>other learning resources introduced from time to time.</li>
        </ul>
        <p>
          Some features may be labelled beta, trial or experimental. They may be changed, restricted or withdrawn
          while they are being tested.
        </p>
        <p>
          We may add, remove, improve or change features where reasonably necessary to develop the Service, protect
          users, comply with the law or address technical and commercial requirements. We will provide reasonable
          notice if a change materially reduces a paid Service during an active subscription, unless urgent legal,
          security or safety reasons prevent this.
        </p>
      </Section>

      <Section title="2. Eligibility, Children and Parental Responsibility">
        <p>
          The person purchasing a subscription or opening the main account must be at least 18 years old and legally
          capable of entering into a contract.
        </p>
        <p>A child may use the Service only:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>with the knowledge and permission of their parent or legal guardian;</li>
          <li>through a child profile connected to an authorised adult account, where applicable; or</li>
          <li>under the supervision and authority of a school or other authorised education provider.</li>
        </ul>
        <p>The parent, guardian or authorised education provider is responsible for:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>deciding whether the Service and its content are suitable for the child;</li>
          <li>supervising the child&apos;s use of the Service where appropriate;</li>
          <li>providing accurate age and profile information;</li>
          <li>ensuring that the child follows these Terms; and</li>
          <li>contacting us if there is a safeguarding, privacy or account concern.</li>
        </ul>
        <p>
          Children must not submit unnecessary personal information, contact details, photographs, school details or
          other sensitive information through AI tools, free-text boxes or communication features.
        </p>
      </Section>

      <Section title="3. Accounts and Registration">
        <p>You must provide information that is accurate, complete and current. You must update it if it changes.</p>
        <p>
          You are responsible for keeping usernames, passwords and access links confidential. You must not sell,
          transfer or share an account outside the people included in your subscription. You are responsible for
          activity carried out through your account unless it resulted from a security failure caused by us.
        </p>
        <p>
          Please contact us promptly if you believe that an account has been accessed without permission. We may
          require reasonable information to verify the identity and authority of anyone requesting access to, or
          changes to, an account.
        </p>
        <p>
          We may suspend access while investigating suspected misuse, fraud, a security incident or a safeguarding
          concern.
        </p>
      </Section>

      <Section title="4. Subscription Plans and Permitted Users">
        <p>
          The plans, prices, billing periods and number of permitted child profiles will be shown at the time of
          purchase. RL may offer monthly, quarterly, annual, family, school, promotional or trial plans.
        </p>
        <p>
          A family plan may be used only by the purchasing adult and the number of children stated on the relevant
          plan. Unless the checkout page says otherwise, each child profile is for one child and cannot be shared
          between learners.
        </p>
        <p>
          School or organisation accounts may be subject to a separate written quotation, order form or agreement. If
          there is a conflict, the signed school or organisation agreement will take priority over these Terms only
          in relation to that conflict.
        </p>
        <p>
          Access is personal, limited, revocable, non-exclusive and non-transferable. Purchasing a subscription does
          not transfer ownership of any content or software.
        </p>
        <p><strong>What the subscription fee covers</strong></p>
        <p>
          Subscription fees are charged for access to the digital tools, interactive functionality and Skill Quest
          programming features provided through the Service. RL does not charge users separately for the educational
          resources made available on the platform. Those resources are provided as complimentary supporting materials
          alongside the paid tools and features.
        </p>
        <p>
          The subscription fee is therefore payment for access to the platform&apos;s tools and Skill Quest functionality,
          and not for the purchase or ownership of worksheets, videos, linked third-party materials or other
          educational resources. Complimentary resources may be added, replaced, updated or removed from time to time
          and do not have a separate cash value. Unless RL expressly allows downloading or printing, access to those
          resources remains subject to these Terms and lasts only while the relevant account has permission to use the
          Service.
        </p>
      </Section>

      <Section title="5. Prices, Payment and Automatic Renewal">
        <p>
          Prices, taxes, billing frequency and any introductory or promotional terms will be displayed before
          purchase. You authorise us, or our payment provider, to charge the selected payment method for the amount
          shown.
        </p>
        <p>
          All prices shown for a subscription relate to the digital tools, interactive services and Skill Quest
          programming features included in the selected plan. Educational resources displayed or linked within the
          Service are provided without a separate charge.
        </p>
        <p>
          Where a subscription is described as automatically renewing, it will renew for the same billing period until
          cancelled. The renewal price will be the price notified to you for that renewal. If we increase the
          recurring price, we will give reasonable advance notice and explain how to cancel.
        </p>
        <p>
          You must cancel before the next renewal date to avoid the next charge. Cancellation stops future renewal but
          normally does not end access before the close of the period already paid for.
        </p>
        <p>
          If payment is declined, reversed or overdue, we may retry the payment and may restrict or suspend access
          until payment is received. You remain responsible for valid charges already incurred.
        </p>
        <p>
          Purchases made through Apple, Google or another third-party store may also be governed by that store&apos;s
          billing and cancellation terms. Refund requests for those purchases may need to be made directly to the
          store.
        </p>
      </Section>

      <Section title="6. Trials, Promotions and Launch Offers">
        <p>
          Trials, discounts, launch prices and promotional offers may have separate eligibility rules, dates and
          limitations. Unless stated otherwise:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>an offer cannot be exchanged for cash or combined with another offer;</li>
          <li>it is limited to one per household or customer;</li>
          <li>it may be withdrawn before acceptance; and</li>
          <li>a discounted subscription may renew at the price disclosed when the offer is accepted.</li>
        </ul>
        <p>
          If we state that an existing customer may retain a particular joining price, that commitment applies only
          while the relevant subscription remains active and in good standing, unless the offer states different
          conditions.
        </p>
      </Section>

      <Section title="7. Cancellation and Refunds">
        <p>
          You may cancel an automatically renewing subscription through the account area or by contacting us. Unless
          applicable law, the checkout information or a specific written guarantee says otherwise, cancellation takes
          effect at the end of the current paid billing period and payments already made are not refundable merely
          because the Service was not used.
        </p>
        <p>
          Nothing in these Terms removes a consumer&apos;s statutory rights. If UK consumer law gives you a right to
          cancel a digital-service contract within 14 days, that right will apply. If you ask for immediate access
          during the cancellation period, you expressly request early performance. Where permitted by law, any refund
          may be reduced to reflect the Service supplied before cancellation, and the cancellation right may be lost
          once digital content has been fully supplied after your express consent and acknowledgement.
        </p>
        <p>
          If the Service is permanently discontinued during a prepaid period, we will provide an appropriate remedy,
          which may include continued access for a notice period, an alternative service or a proportionate refund for
          the unused period.
        </p>
      </Section>

      <Section title="8. Educational Content and No Guarantee of Results">
        <p>
          We aim to provide useful, age-appropriate and accurate educational resources, but education content may
          contain mistakes, become outdated or differ from a learner&apos;s school curriculum, teacher&apos;s method or
          examination-board requirements.
        </p>
        <p>The Service is a supplementary learning resource. We do not guarantee:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>any particular grade, test result, learning outcome or school placement;</li>
          <li>that every topic or curriculum requirement will be covered;</li>
          <li>that the Service will identify every learning need or error; or</li>
          <li>that automated marking, progress information or recommendations will always be accurate.</li>
        </ul>
        <p>
          Parents, guardians, learners and educators should check important answers and requirements against current
          school or examination-board guidance.
        </p>
      </Section>

      <Section title="9. AI Tutor and Automated Features">
        <p>
          The Service may use artificial intelligence and automated systems to generate explanations, questions,
          feedback, recommendations or other content. AI-generated responses can be incomplete, inaccurate, unsuitable
          or misleading and may not reflect the learner&apos;s precise curriculum or needs.
        </p>
        <p>You agree that:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>AI output must be treated as learning support, not verified fact or professional advice;</li>
          <li>important information should be checked with a parent, teacher or reliable source;</li>
          <li>
            AI tools must not be used in place of emergency, medical, mental-health, safeguarding or legal support;
          </li>
          <li>
            users must not enter sensitive personal information or confidential school information into an AI
            feature; and
          </li>
          <li>
            learners must follow their school&apos;s rules on homework, coursework, examinations, plagiarism and the use
            of AI.
          </li>
        </ul>
        <p>
          We may review, filter, block or retain interactions where reasonably necessary for safety, moderation,
          service improvement, legal compliance and the prevention of misuse, as explained in our{' '}
          <Link to="/privacy" className="text-primary hover:underline">Privacy Policy</Link>.
        </p>
      </Section>

      <Section title="10. Acceptable Use">
        <p>You must use the Service lawfully, safely and for personal or authorised educational purposes. You must not:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            copy, record, download, distribute, publish, sell, license or commercially exploit content except where a
            feature expressly permits it;
          </li>
          <li>share login details or allow more users than the selected plan permits;</li>
          <li>scrape, harvest, index or extract content or data by automated means;</li>
          <li>use bots, agents or automated systems to access the Service without our written permission;</li>
          <li>reverse engineer, decompile, bypass, interfere with or test the security of the Service;</li>
          <li>upload malware or attempt to gain unauthorised access to an account, system or network;</li>
          <li>use the Service to bully, threaten, harass, impersonate or exploit another person;</li>
          <li>
            submit content that is unlawful, obscene, hateful, defamatory, discriminatory or sexually exploitative;
          </li>
          <li>use the Service in a way that creates a safeguarding risk;</li>
          <li>infringe copyright, trade marks, privacy or any other person&apos;s rights;</li>
          <li>misrepresent automated work as wholly original where disclosure is required; or</li>
          <li>
            use RL content, data or outputs to train or develop a competing model, dataset, product or service
            without written permission.
          </li>
        </ul>
        <p>We may remove content and restrict or terminate access where we reasonably believe these rules have been breached.</p>
      </Section>

      <Section title="11. User Content">
        <p>
          &quot;User Content&quot; means text, answers, files, images, feedback or other material submitted through the
          Service.
        </p>
        <p>
          You retain ownership of your User Content. You grant RL a limited, worldwide, non-exclusive licence to host,
          store, reproduce, process, adapt and display it only as reasonably necessary to operate, secure, support and
          improve the Service, comply with the law and enforce these Terms. This licence ends when the content is
          deleted, except for secure backups, legal retention requirements and material that has been irreversibly
          anonymised.
        </p>
        <p>
          You confirm that you have the right to submit User Content and that it does not infringe anyone else&apos;s
          rights. Do not upload content that is confidential, unlawful or unnecessary for learning.
        </p>
      </Section>

      <Section title="12. Resourceful Learning Content and Intellectual Property">
        <p>
          The Service, including its software, design, branding, text, graphics, games, questions, worksheets, videos,
          databases and original learning materials, is owned by or licensed to RL and is protected by intellectual-property
          laws.
        </p>
        <p>
          During an active subscription, you may view and use the content for your own or your child&apos;s personal,
          non-commercial education. Where a resource is expressly made printable, you may print a reasonable number of
          copies for the subscribed learner or authorised class. You may not remove ownership notices or make resources
          publicly available.
        </p>
        <p>
          &quot;Resourceful Learning&quot;, its logos and associated branding may not be used without prior written
          permission.
        </p>
      </Section>

      <Section title="13. Third-Party Content, Videos and Links">
        <p>
          The Service may embed or link to videos, websites, applications or resources provided by third parties,
          including publicly available educational videos. Unless expressly stated, third-party content is not owned by
          RL and remains subject to the third party&apos;s terms, privacy policy and intellectual-property rights.
        </p>
        <p>
          Links are supplied for convenience and educational support. We do not control third-party services and cannot
          guarantee their continued availability, accuracy, safety, advertisements or suitability. A link does not
          necessarily mean that RL endorses the third party.
        </p>
        <p>
          Third-party videos and other linked educational resources are made available without a separate content charge.
          We are simply sending traffic to their content. The subscription charge relates to RL&apos;s tools, interactive
          services and Skill Quest programming features. This does not prevent RL from later adding original content,
          changing the tools included in a plan or changing future subscription prices after giving any notice required
          by law and these Terms.
        </p>
      </Section>

      <Section title="14. Privacy and Learner Data">
        <p>
          Our <Link to="/privacy" className="text-primary hover:underline">Privacy Policy</Link> explains what personal
          information we collect, why we use it, how long we retain it, who we share it with and the rights available to
          users.
        </p>
        <p>
          Where UK data-protection law applies, RL will handle personal data in accordance with the UK GDPR, the Data
          Protection Act 2018 and other applicable law. We will use children&apos;s information only where there is an
          appropriate lawful basis and with particular regard to the best interests of the child.
        </p>
        <p>
          Where a school provides access, the school may be the controller of learner information and RL may act as its
          processor. The school is responsible for having an appropriate lawful basis, providing required notices and
          obtaining any necessary permissions. Additional data-processing terms may apply.
        </p>
        <p>
          We do not claim ownership of learner records. We do not sell children&apos;s personal information. We do not use
          children&apos;s personal information for targeted advertising.
        </p>
      </Section>

      <Section title="15. Safety and Safeguarding">
        <p>
          RL is not an emergency or crisis-reporting service. If a child is in immediate danger, contact the appropriate
          emergency service. Concerns about a child&apos;s welfare should be reported to the relevant parent, guardian,
          school safeguarding lead or statutory authority.
        </p>
        <p>
          We may restrict an account, preserve relevant information and make a report to an appropriate authority where
          we reasonably believe this is necessary to protect a child, prevent serious harm or comply with the law.
        </p>
        <p>
          Automated moderation cannot identify every risk. Parents and guardians remain responsible for appropriate
          supervision and for discussing safe online behaviour with children.
        </p>
      </Section>

      <Section title="16. Availability, Maintenance and Technical Requirements">
        <p>
          You are responsible for suitable internet access, devices, browsers, software and any related charges. We do
          not guarantee that every feature will work on every device or with accessibility tools that we have not stated
          are supported.
        </p>
        <p>
          We aim to keep the Service available but do not promise uninterrupted or error-free access. Maintenance,
          updates, internet failures, cyber incidents and events outside our reasonable control may affect availability.
          We will take reasonable steps to restore the Service.
        </p>
      </Section>

      <Section title="17. Suspension and Termination">
        <p>We may suspend or terminate an account if:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>payment is overdue or reversed;</li>
          <li>these Terms are materially or repeatedly breached;</li>
          <li>use creates a security, legal, safeguarding or reputational risk;</li>
          <li>information supplied is materially false or misleading; or</li>
          <li>we are required to do so by law or a competent authority.</li>
        </ul>
        <p>
          Where appropriate, we will explain the reason and allow a reasonable opportunity to resolve the issue. We may
          act immediately where necessary to protect a child, other users, the Service or the public.
        </p>
        <p>
          On termination, the right to use the Service ends. Provisions intended to continue—such as intellectual-property,
          payment, liability and dispute terms—will remain effective.
        </p>
      </Section>

      <Section title="18. Disclaimers">
        <p>
          The Service is provided with reasonable care and skill. Except for rights and warranties that cannot lawfully be
          excluded, the Service is provided on an &quot;as available&quot; basis. We do not promise that all content will be
          complete, current or free from errors, or that the Service will meet every individual requirement.
        </p>
        <p>Nothing in these Terms excludes any guarantee or remedy that must apply under consumer law.</p>
      </Section>

      <Section title="19. Limitation of Liability">
        <p>
          Nothing in these Terms excludes or limits liability where it would be unlawful to do so, including liability for
          death or personal injury caused by negligence, fraud or fraudulent misrepresentation, or breach of statutory
          consumer rights.
        </p>
        <p>
          If you are a consumer, RL is responsible for loss or damage that is a foreseeable result of our breach of these
          Terms or failure to use reasonable care and skill. We are not responsible for loss that was not foreseeable, for
          business loss arising from consumer use, or for loss caused by information or instructions supplied by you,
          third-party services, incompatible equipment or events outside our reasonable control.
        </p>
        <p>
          If you use the Service for business, school or organisational purposes, and unless a separate signed agreement
          states otherwise, RL&apos;s total liability arising from the Service in any 12-month period will not exceed the fees
          paid for the affected Service during that period, to the maximum extent permitted by law. RL will not be liable
          for indirect or consequential loss, loss of profit, revenue, anticipated savings, goodwill, opportunity or data.
        </p>
      </Section>

      <Section title="20. Indemnity for Business and Organisational Users">
        <p>
          If you use the Service for business, school or organisational purposes, you will be responsible for reasonable
          losses, costs and claims suffered by RL because of your unlawful User Content, your infringement of a third
          party&apos;s rights or your material breach of these Terms. This section does not apply to consumers acting wholly
          outside a trade, business or profession.
        </p>
      </Section>

      <Section title="21. Copyright Concerns">
        <p>If you believe that material on the Service infringes your copyright, contact us with:</p>
        <ol className="list-decimal pl-5 space-y-1">
          <li>your name and contact details;</li>
          <li>identification of the protected work;</li>
          <li>the location of the material on the Service;</li>
          <li>an explanation of the alleged infringement;</li>
          <li>a statement confirming your good-faith belief that the use is unauthorised; and</li>
          <li>
            confirmation that the information supplied is accurate and that you are the rights owner or authorised to act
            for them.
          </li>
        </ol>
        <p>We may remove or restrict access to material while a concern is investigated.</p>
      </Section>

      <Section title="22. Changes to These Terms">
        <p>
          We may update these Terms to reflect changes to the Service, law, security requirements or our business. The
          latest version and effective date will be posted on the Service.
        </p>
        <p>
          If a change materially affects an active paid subscription, we will provide reasonable advance notice where
          practicable. Continued use after the effective date means that the updated Terms apply. If you do not accept a
          material change, you may stop using the Service and cancel future renewal. Your statutory rights remain
          unaffected.
        </p>
      </Section>

      <Section title="23. Notices and Contact">
        <p>
          We may send account notices by email, through the Service or by another contact method you have provided. You are
          responsible for keeping your contact information current.
        </p>
        <p>Questions, complaints, cancellation requests and copyright concerns may be sent to:</p>
        <p>
          Resourceful Learning<br />
          Website:{' '}
          <a
            href="https://resourcefullearning.co.uk"
            className="text-primary hover:underline"
            rel="noopener noreferrer"
            target="_blank"
          >
            https://resourcefullearning.co.uk
          </a>
          <br />
          Email:{' '}
          <a href="mailto:info@resourcefullearning.co.uk" className="text-primary hover:underline">
            info@resourcefullearning.co.uk
          </a>
        </p>
      </Section>

      <Section title="24. Complaints and Disputes">
        <p>
          Please contact us first so that we can try to resolve a complaint promptly. These Terms are governed by the law of
          England and Wales, except that a consumer who lives elsewhere in the United Kingdom retains any mandatory
          protections available under the law of their home nation.
        </p>
        <p>
          The courts of England and Wales will have jurisdiction. A consumer living in Scotland or Northern Ireland may
          also bring proceedings in the courts of the part of the United Kingdom in which they live, where applicable.
        </p>
      </Section>

      <Section title="25. General Terms">
        <p>
          These Terms, the Privacy Policy, the subscription information shown at purchase and any separate signed agreement
          form the agreement between you and RL regarding the Service.
        </p>
        <p>
          If any provision is found unlawful or unenforceable, the remaining provisions will continue in effect. A delay in
          enforcing a right is not a waiver of that right. You may not transfer your rights under these Terms without our
          written permission. We may transfer our rights and obligations where this does not reduce your legal protections.
        </p>
        <p>
          No person other than you and RL has a right to enforce these Terms, except where the Terms expressly state
          otherwise.
        </p>
      </Section>
    </LegalLayout>
  );
}
