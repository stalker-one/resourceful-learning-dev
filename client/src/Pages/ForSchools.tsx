import React from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  IoArrowForward,
  IoBarChartOutline,
  IoBookOutline,
  IoBulbOutline,
  IoBusinessOutline,
  IoCheckmarkCircle,
  IoExtensionPuzzleOutline,
  IoGlobeOutline,
  IoHomeOutline,
  IoLayersOutline,
  IoPeopleOutline,
  IoPersonOutline,
  IoReaderOutline,
  IoRocketOutline,
  IoSchoolOutline,
  IoSparklesOutline,
  IoStar,
  IoStatsChartOutline,
  IoTrophyOutline,
  IoVideocamOutline,
} from 'react-icons/io5';
import { MARKETING_IMAGES } from '../utils/marketingImages.js';
import styles from './marketing.module.css';

const HERO_BULLETS = [
  { icon: IoReaderOutline, text: 'Save teacher time with ready-made resources' },
  { icon: IoSparklesOutline, text: 'Engage more students with interactive learning' },
  { icon: IoStatsChartOutline, text: 'Track progress with ease' },
  { icon: IoHomeOutline, text: 'Support learning in and out of class' },
];

const FEATURE_PILLS = [
  { icon: IoPeopleOutline, title: 'Year 1 → GCSE+', desc: 'All key stages covered' },
  { icon: IoBookOutline, title: 'Maths & Science', desc: 'Core subjects aligned' },
  { icon: IoSchoolOutline, title: 'Classroom & Home', desc: 'Flexible delivery' },
  { icon: IoBarChartOutline, title: 'Progress Tracking', desc: 'Visible milestones' },
];

const HOW_STEPS = [
  {
    num: '01',
    title: 'Teach',
    desc: 'Use structured units, videos and slides in class — aligned to the UK curriculum.',
    icon: IoSchoolOutline,
    accent: 'bg-gradient-to-br from-sky-400 to-blue-600',
    cardTint: 'from-sky-50/80 to-white',
    bullets: ['Curriculum-aligned units', 'Videos, slides & worksheets', 'No extra prep needed'],
  },
  {
    num: '02',
    title: 'Assign',
    desc: 'Set topics and Skill Quest paths for students to work through at school or at home.',
    icon: IoExtensionPuzzleOutline,
    accent: 'bg-gradient-to-br from-violet-400 to-indigo-600',
    cardTint: 'from-violet-50/80 to-white',
    bullets: ['Clear topic paths', 'Self-paced learning', 'Works on any device'],
  },
  {
    num: '03',
    title: 'Track',
    desc: 'See class and individual progress — topics completed, quiz results and mastery.',
    icon: IoStatsChartOutline,
    accent: 'bg-gradient-to-br from-emerald-400 to-teal-600',
    cardTint: 'from-emerald-50/80 to-white',
    bullets: ['Class overview dashboards', 'Individual student progress', 'Share with parents'],
    showProgress: true,
  },
];

const USE_CASES = [
  { icon: IoSchoolOutline, label: 'Whole-class teaching', color: 'bg-sky-100 text-sky-600' },
  { icon: IoHomeOutline, label: 'Homework & home learning', color: 'bg-violet-100 text-violet-600' },
  { icon: IoPersonOutline, label: 'Independent learners', color: 'bg-emerald-100 text-emerald-600' },
  { icon: IoBusinessOutline, label: 'Tuition centres', color: 'bg-amber-100 text-amber-600' },
];

const SMART_NETWORK = [
  { name: 'Resourceful Learning', desc: 'Structured curriculum & Skill Quest', href: '/' },
  { name: 'Smart Tuition Online', desc: 'Flexible tuition & homeschooling', href: 'https://smarttuition.online/' },
  { name: 'AI Tutor 4 Schools', desc: 'AI-powered support for learners', href: '/coming-soon' },
];

const BENEFITS = [
  {
    title: 'For Teachers',
    icon: IoReaderOutline,
    color: 'bg-emerald-500',
    items: ['Ready-made lesson resources', 'Less planning time', 'Clear unit structure'],
  },
  {
    title: 'For Students',
    icon: IoRocketOutline,
    color: 'bg-sky-500',
    items: ['Engaging videos & quizzes', 'Points & trophies', 'Learn at their own pace'],
  },
  {
    title: 'For School Leaders',
    icon: IoStatsChartOutline,
    color: 'bg-violet-500',
    items: ['Visibility across classes', 'Curriculum coverage', 'Scalable platform'],
  },
  {
    title: 'For Parents',
    icon: IoPeopleOutline,
    color: 'bg-amber-500',
    items: ['See real progress', 'Support at home', 'Confidence in learning'],
  },
];

const AVAILABLE_NOW = [
  { icon: IoExtensionPuzzleOutline, label: 'Skill Quest structured curriculum', color: 'text-violet-600 bg-violet-100' },
  { icon: IoBookOutline, label: 'Maths, Biology, Chemistry & Physics', color: 'text-sky-600 bg-sky-100' },
  { icon: IoVideocamOutline, label: 'Videos, slides & worksheets', color: 'text-rose-600 bg-rose-100' },
  { icon: IoTrophyOutline, label: 'Quizzes, trophies & leaderboards', color: 'text-amber-600 bg-amber-100' },
  { icon: IoStatsChartOutline, label: 'Progress tracking & reporting', color: 'text-emerald-600 bg-emerald-100' },
];

const COMING_NEXT = [
  'Revision notes & flashcards',
  'AI quiz generator',
  'Class management tools',
  'School-wide analytics',
  'More subjects & key stages',
];

const TESTIMONIALS = [
  {
    org: 'Westfield High School',
    quote: 'Resourceful Learning has transformed how our maths department delivers content. Students are more engaged and we can see progress clearly.',
    name: 'Sarah Mitchell',
    role: 'Head of Maths',
    stars: 5,
  },
  {
    org: 'Bright Minds Tuition',
    quote: 'Our tutors love the structured paths — learners always know what to do next, and parents appreciate the visible progress.',
    name: 'James Okonkwo',
    role: 'Centre Director',
    stars: 5,
  },
  {
    org: 'Riverside Academy',
    quote: 'From classroom to homework, one platform covers everything. It saves our teachers hours every week.',
    name: 'Emma Richardson',
    role: 'Deputy Head',
    stars: 5,
  },
];

function SectionTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block px-3 py-1 rounded-full bg-sky-100 text-sky-700 text-[11px] font-bold uppercase tracking-wider">
      {children}
    </span>
  );
}

function NetworkCard({ name, desc }: { name: string; desc: string }) {
  return (
    <>
      <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center mx-auto group-hover:scale-105 transition-transform">
        <IoLayersOutline className="text-2xl" aria-hidden />
      </div>
      <h3 className="mt-4 font-black text-slate-900">{name}</h3>
      <p className="mt-1 text-sm text-slate-500">{desc}</p>
    </>
  );
}

function NetworkCardLink({ href, name, desc }: { href: string; name: string; desc: string }) {
  const className = 'flex-1 max-w-sm mx-auto lg:mx-0 rounded-2xl bg-white border-2 border-slate-200 shadow-md p-6 hover:border-sky-300 hover:shadow-lg transition-all text-center group block';
  if (href.startsWith('http')) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
        <NetworkCard name={name} desc={desc} />
      </a>
    );
  }
  return (
    <Link to={href} className={className}>
      <NetworkCard name={name} desc={desc} />
    </Link>
  );
}

function TimelineProgressPreview() {
  const rows = [
    { label: 'Ali R.', pct: 82, color: 'bg-emerald-400' },
    { label: 'Zara K.', pct: 64, color: 'bg-sky-400' },
    { label: 'Jack V.', pct: 91, color: 'bg-violet-400' },
  ];
  return (
    <div className="mt-5 rounded-xl bg-white/80 border border-slate-200/80 p-4">
      <p className="text-[10px] font-bold uppercase tracking-wider text-sky-600 mb-3">Live class snapshot</p>
      <ul className="space-y-2.5">
        {rows.map(({ label, pct, color }) => (
          <li key={label} className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-600 w-12 shrink-0">{label}</span>
            <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${color}`}
                initial={{ width: 0 }}
                whileInView={{ width: `${pct}%` }}
                viewport={{ once: true, amount: 0.8 }}
                transition={{ duration: 0.8, ease: 'easeOut', delay: 0.2 }}
              />
            </div>
            <span className="text-[10px] font-bold text-slate-500 w-8 text-right">{pct}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HowItWorksTimeline() {
  return (
    <ol className="relative max-w-2xl mx-auto">
      {HOW_STEPS.map((step, idx) => {
        const Icon = step.icon;
        const isLast = idx === HOW_STEPS.length - 1;
        return (
          <motion.li
            key={step.num}
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.55, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="flex gap-4 sm:gap-5"
          >
            <div className="flex flex-col items-center shrink-0 w-12 sm:w-14 pt-1">
              <motion.div
                initial={{ scale: 0.6, opacity: 0 }}
                whileInView={{ scale: 1, opacity: 1 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ duration: 0.4, delay: idx * 0.08 + 0.1, type: 'spring', stiffness: 260, damping: 18 }}
                className="relative z-10 h-12 w-12 sm:h-14 sm:w-14 shrink-0 rounded-full bg-white p-1 shadow-md ring-1 ring-slate-200/70"
              >
                <div className={`flex h-full w-full items-center justify-center rounded-full ${step.accent} text-white`}>
                  <Icon className="text-xl sm:text-2xl" aria-hidden />
                </div>
              </motion.div>
              {!isLast && (
                <div
                  aria-hidden
                  className="w-0.5 flex-1 min-h-[2rem] my-2 bg-gradient-to-b from-primary/70 to-emerald-300/80 rounded-full"
                />
              )}
            </div>

            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={{ duration: 0.5, delay: idx * 0.08 + 0.15 }}
              className={`flex-1 mb-8 sm:mb-10 rounded-2xl border border-slate-200/80 bg-gradient-to-br ${step.cardTint} shadow-md hover:shadow-lg transition-shadow p-5 sm:p-6`}
            >
                <span className="text-3xl sm:text-4xl font-black text-sky-100 leading-none select-none">{step.num}</span>
                <h3 className="mt-1 text-xl sm:text-2xl font-black text-[#1a2744]">{step.title}</h3>
                <p className="mt-2 text-slate-600 leading-relaxed text-sm sm:text-base">{step.desc}</p>
                <ul className="mt-4 space-y-2">
                  {step.bullets.map((b, bulletIdx) => (
                    <motion.li
                      key={b}
                      initial={{ opacity: 0, x: 12 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.35, delay: idx * 0.08 + 0.25 + bulletIdx * 0.06 }}
                      className="flex items-center gap-2 text-sm text-slate-700"
                    >
                      <IoCheckmarkCircle className="text-primary shrink-0 text-lg" aria-hidden />
                      {b}
                    </motion.li>
                  ))}
                </ul>
                {step.showProgress && <TimelineProgressPreview />}
            </motion.div>
          </motion.li>
        );
      })}
    </ol>
  );
}

export default function ForSchools() {
  return (
    <div className="min-h-screen bg-white">
      {/* Hero */}
      <section className="relative overflow-hidden pt-24 sm:pt-28 pb-14 lg:pb-20">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_#eef6ff_0%,_#ffffff_60%)]" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-10 lg:gap-14 items-center">
          <div>
            <SectionTag>For Schools & Tuition Centres</SectionTag>
            <h1 className="mt-4 text-3xl sm:text-4xl lg:text-[2.75rem] font-black text-[#1a2744] leading-[1.12]">
              Give every student a clearer path to progress.
            </h1>
            <ul className="mt-6 space-y-3">
              {HERO_BULLETS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-3 text-slate-700 font-medium text-sm sm:text-base">
                  <span className="w-9 h-9 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="text-lg" aria-hidden />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/coming-soon"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-primary hover:bg-[#3369b0] text-white font-bold shadow-lg shadow-blue-200/50 transition-all hover:-translate-y-0.5"
              >
                Book a Demo
                <IoArrowForward aria-hidden />
              </Link>
              <Link
                to="/skill-quest"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl border-2 border-primary text-primary font-bold hover:bg-sky-50 transition-colors"
              >
                Explore the Platform
              </Link>
            </div>
            <div className="mt-8 flex items-center gap-3">
              <div className="flex -space-x-2">
                {['bg-sky-400', 'bg-violet-400', 'bg-emerald-400', 'bg-amber-400'].map((bg) => (
                  <span key={bg} className={`w-8 h-8 rounded-full border-2 border-white ${bg}`} aria-hidden />
                ))}
              </div>
              <p className="text-xs sm:text-sm text-slate-500 font-medium">
                Trusted by schools, tutors and educators
              </p>
            </div>
          </div>

          <div className="relative rounded-3xl overflow-hidden shadow-2xl shadow-blue-200/30 border border-white ring-1 ring-slate-100">
            <img
              src={MARKETING_IMAGES.teacher}
              alt="Teacher presenting Resourceful Learning on a classroom screen"
              width={1200}
              height={800}
              className="w-full h-auto object-cover"
              loading="eager"
            />
          </div>
        </div>
      </section>

      {/* Feature pills */}
      <section className="py-10 border-y border-slate-100 bg-slate-50/50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          {FEATURE_PILLS.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 text-center hover:shadow-md transition-shadow">
              <span className="inline-flex w-12 h-12 rounded-2xl bg-sky-100 text-sky-600 items-center justify-center mx-auto">
                <Icon className="text-2xl" aria-hidden />
              </span>
              <h3 className="mt-3 font-black text-slate-900 text-sm sm:text-base">{title}</h3>
              <p className="mt-1 text-xs text-slate-500">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works — scroll timeline */}
      <section className="py-14 lg:py-20 bg-gradient-to-b from-white to-slate-50/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="text-center mb-12"
          >
            <h2 className="text-2xl sm:text-3xl font-black text-[#1a2744]">How it works</h2>
            <p className="mt-2 text-slate-600 max-w-2xl mx-auto">
              Teach, assign and track — a simple loop for schools and tuition centres.
            </p>
          </motion.div>
          <HowItWorksTimeline />
        </div>
      </section>

      {/* One platform */}
      <section className="py-14 bg-slate-50 border-y border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-black text-[#1a2744] text-center">
            One platform. Multiple ways to use it.
          </h2>
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {USE_CASES.map(({ icon: Icon, label, color }) => (
              <div key={label} className="rounded-2xl bg-white border border-slate-200 p-6 text-center shadow-sm hover:-translate-y-1 transition-transform">
                <span className={`inline-flex w-14 h-14 rounded-2xl items-center justify-center mx-auto ${color}`}>
                  <Icon className="text-2xl" aria-hidden />
                </span>
                <p className="mt-4 text-sm font-bold text-slate-800 leading-snug">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SMART Network */}
      <section className="py-14 lg:py-18 relative overflow-hidden">
        <div aria-hidden className={`pointer-events-none absolute top-8 right-[8%] ${styles.heroTagline} text-2xl text-sky-400/70 rotate-3 max-w-[200px] text-right hidden lg:block`}>
          Stronger together for greater opportunities! →
        </div>
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-black text-[#1a2744] text-center">SMART Network</h2>
          <p className="mt-2 text-slate-600 text-center max-w-xl mx-auto">
            Part of a connected ecosystem supporting learners, tutors and schools.
          </p>
          <div className="mt-10 flex flex-col lg:flex-row items-stretch justify-center gap-4 lg:gap-0">
            {SMART_NETWORK.map((item, idx) => (
              <React.Fragment key={item.name}>
                <NetworkCardLink href={item.href} name={item.name} desc={item.desc} />
                {idx < SMART_NETWORK.length - 1 && (
                  <div className="hidden lg:flex items-center justify-center w-12 shrink-0">
                    <span className="w-10 h-10 rounded-full bg-primary text-white flex items-center justify-center font-black text-lg shadow-md">+</span>
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="py-14 lg:py-18 bg-gradient-to-b from-white to-slate-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-black text-[#1a2744] text-center mb-10">Benefits for everyone</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {BENEFITS.map(({ title, icon: Icon, color, items }) => (
              <div key={title} className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 hover:shadow-md transition-shadow">
                <span className={`inline-flex w-11 h-11 rounded-xl ${color} text-white items-center justify-center`}>
                  <Icon className="text-xl" aria-hidden />
                </span>
                <h3 className="mt-4 font-black text-slate-900">{title}</h3>
                <ul className="mt-3 space-y-2">
                  {items.map((item) => (
                    <li key={item} className="text-xs text-slate-600 flex items-start gap-1.5">
                      <IoCheckmarkCircle className="text-emerald-500 shrink-0 mt-0.5 text-sm" aria-hidden />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Available / Coming */}
      <section className="py-14 lg:py-18 relative overflow-hidden border-t border-slate-100">
        <div
          aria-hidden
          className={`absolute inset-0 opacity-[0.03] ${styles.gridPattern}`}
        />
        <p className={`hidden lg:block absolute top-12 right-[10%] ${styles.heroTagline} text-2xl text-violet-500/60 rotate-6`}>
          Built for today. Growing for tomorrow. ↑
        </p>
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-8">
          <div className="rounded-3xl bg-white border border-slate-200 shadow-md p-6 sm:p-8">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Available now</p>
            <h3 className="mt-2 text-xl font-black text-slate-900">Everything you need</h3>
            <ul className="mt-6 space-y-4">
              {AVAILABLE_NOW.map(({ icon: Icon, label, color }) => (
                <li key={label} className="flex items-center gap-3">
                  <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
                    <Icon className="text-lg" aria-hidden />
                  </span>
                  <span className="text-sm font-semibold text-slate-700">{label}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl bg-gradient-to-br from-violet-50 to-indigo-50 border border-violet-100 p-6 sm:p-8">
            <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600">Coming next</p>
            <h3 className="mt-2 text-xl font-black text-slate-900">Even more for schools</h3>
            <ul className="mt-6 space-y-3">
              {COMING_NEXT.map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-sm text-slate-700">
                  <span className="w-5 h-5 rounded-full bg-violet-200 text-violet-700 flex items-center justify-center text-[10px] font-bold shrink-0">+</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="py-14 bg-slate-50 border-y border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-black text-[#1a2744] text-center mb-10">What educators say</h2>
          <div className="grid md:grid-cols-3 gap-5">
            {TESTIMONIALS.map(({ org, quote, name, role, stars }) => (
              <div key={org} className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6 flex flex-col">
                <p className="text-xs font-bold text-primary uppercase tracking-wide">{org}</p>
                <div className="flex gap-0.5 mt-3">
                  {Array.from({ length: stars }).map((_, i) => (
                    <IoStar key={i} className="text-amber-400 text-sm" aria-hidden />
                  ))}
                </div>
                <p className="mt-3 text-sm text-slate-600 leading-relaxed flex-1">&ldquo;{quote}&rdquo;</p>
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <p className="text-sm font-bold text-slate-800">{name}</p>
                  <p className="text-xs text-slate-500">{role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-14 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto rounded-[2rem] bg-gradient-to-br from-[#1a2744] via-[#243656] to-[#1e3a5f] p-8 sm:p-12 relative overflow-hidden shadow-2xl">
          <div aria-hidden className="absolute inset-0 opacity-15 pointer-events-none">
            <IoTrophyOutline className="absolute top-8 left-[12%] text-5xl text-sky-300 rotate-12" />
            <IoBulbOutline className="absolute bottom-12 left-[20%] text-4xl text-amber-300 -rotate-6" />
            <IoGlobeOutline className="absolute top-1/2 right-[15%] text-5xl text-emerald-300 rotate-6" />
            <IoSparklesOutline className="absolute top-10 right-[25%] text-3xl text-violet-300" />
          </div>

          <div className="relative grid lg:grid-cols-[1fr_auto_1fr] gap-6 items-center">
            <div className="hidden lg:block rounded-2xl overflow-hidden shadow-xl max-w-[160px] mx-auto lg:mx-0 lg:ml-auto border-2 border-white/20">
              <img src={MARKETING_IMAGES.parentStudent} alt="" width={640} height={256} className="w-full h-32 object-cover object-top" loading="lazy" />
            </div>

            <div className="text-center text-white px-2">
              <h2 className="text-2xl sm:text-3xl font-black">See Resourceful Learning in your school</h2>
              <p className="mt-3 text-white/75 text-sm max-w-md mx-auto">
                Book a demo or get in touch — we&apos;ll show you how it works for your setting.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  to="/coming-soon"
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-2xl bg-white text-[#1a2744] font-black hover:bg-slate-100 transition-colors"
                >
                  Book a Demo
                </Link>
                <Link
                  to="/coming-soon"
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-2xl border-2 border-white/40 text-white font-bold hover:bg-white/10 transition-colors"
                >
                  Contact Us
                </Link>
              </div>
            </div>

            <div className="hidden lg:flex flex-col items-center gap-3">
              <div className="rounded-2xl overflow-hidden shadow-xl max-w-[160px] border-2 border-white/20">
                <img src={MARKETING_IMAGES.campus} alt="" width={640} height={256} className="w-full h-32 object-cover" loading="lazy" />
              </div>
              <div className="text-center text-white/90 max-w-[140px]">
                <IoSchoolOutline className="text-4xl mx-auto text-white/80" aria-hidden />
                <p className={`mt-2 ${styles.heroTagline} text-lg leading-snug`}>Better learners, brighter futures</p>
              </div>
            </div>
          </div>

          <p className="relative mt-8 text-center">
            <Link to="/for-parents" className="text-sm text-white/60 hover:text-white underline underline-offset-2">
              Home learning for families? Visit For Parents & Students →
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
