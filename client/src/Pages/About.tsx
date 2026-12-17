import React from 'react';
import { Link } from 'react-router-dom';
import {
  IoSparkles,
  IoSchool,
  IoRocket,
  IoCheckmarkCircle,
  IoPeople,
  IoBook,
  IoTrophy,
  IoGlobe,
  IoArrowForward,
  IoStar,
  IoShieldCheckmark,
  IoHappy,
  IoFlash,
  IoCompass,
  IoGameController,
  IoLibrary,
  IoBulb,
  IoPerson,
} from 'react-icons/io5';
import styles from './marketing.module.css';

const values = [
  { icon: IoCompass, title: 'Clear learning paths', desc: 'Every topic broken into simple steps so nothing feels overwhelming.', color: 'from-blue-500 to-indigo-500', bg: 'from-blue-50 to-indigo-50' },
  { icon: IoGameController, title: 'Fun & motivating', desc: 'Points, trophies and streaks keep students excited to come back.', color: 'from-purple-500 to-fuchsia-500', bg: 'from-purple-50 to-fuchsia-50' },
  { icon: IoLibrary, title: 'Curriculum aligned', desc: 'Built around the UK curriculum from Early Years through to A Level.', color: 'from-emerald-500 to-teal-500', bg: 'from-emerald-50 to-teal-50' },
  { icon: IoBulb, title: 'Smart resources', desc: 'Videos, worksheets, quizzes and SkillQuest — all in one place.', color: 'from-amber-500 to-orange-500', bg: 'from-amber-50 to-orange-50' },
];

const audiences = [
  {
    icon: IoPerson,
    title: 'Students',
    desc: 'Learn at your own pace, track progress and unlock trophies as you go.',
    link: '/skill-quest',
    linkLabel: 'Start SkillQuest',
    color: 'from-blue-500 to-indigo-600',
  },
  {
    icon: IoPeople,
    title: 'Parents',
    desc: 'Support your child with trusted, curriculum-aligned resources at home.',
    link: '/for-parents',
    linkLabel: 'Learn more',
    color: 'from-rose-500 to-pink-600',
  },
  {
    icon: IoSchool,
    title: 'Schools & Tutors',
    desc: 'Give classes structured learning paths, dashboards and progress tracking.',
    link: '/for-schools',
    linkLabel: 'Learn more',
    color: 'from-orange-500 to-amber-600',
  },
];

export default function About() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 via-white to-purple-50/40 overflow-x-hidden">
      {/* Hero — full-bleed about-us-banner; no floating icons (#467). */}
      <section className="relative pt-28 pb-20 overflow-hidden">
        <div
          className="absolute inset-0 bg-[url('/about-us-banner.png')] bg-cover bg-center bg-no-repeat"
          aria-hidden="true"
        />
        {/* Soft centre wash so headline stays readable over the banner glow. */}
        <div
          className="absolute inset-0 pointer-events-none bg-gradient-to-b from-white/55 via-white/35 to-indigo-50/70"
          aria-hidden="true"
        />

        <div className="relative max-w-5xl mx-auto px-4 text-center">
          <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/95 shadow-lg shadow-indigo-200/50 text-indigo-600 text-sm uppercase tracking-wider mb-6 border-2 border-indigo-100">
            <IoSparkles className="text-amber-400 animate-pulse" /> About Us
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl text-slate-900 leading-[1.05] mb-6">
            Learning that feels{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500">
              fun, clear & rewarding
            </span>
          </h1>

          <p className="text-lg sm:text-xl text-slate-600 max-w-2xl mx-auto mb-8">
            Resourceful Learning helps students from Early Years to A Level learn smarter — with resources, SkillQuest journeys and rewards that keep them going.
          </p>

          <div className="flex flex-wrap justify-center gap-3">
            {[
              { label: 'UK Curriculum', color: 'bg-blue-100 text-blue-700' },
              { label: 'All year groups', color: 'bg-purple-100 text-purple-700' },
              { label: 'Built for kids', color: 'bg-amber-100 text-amber-700' },
              { label: 'Trusted by teachers', color: 'bg-emerald-100 text-emerald-700' },
            ].map((b) => (
              <div key={b.label} className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm ${b.color}`}>
                <IoCheckmarkCircle />
                {b.label}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Mission */}
      <section className="py-16">
        <div className="max-w-6xl mx-auto px-4">
          <div className="grid lg:grid-cols-2 gap-8 items-center">
            <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-blue-500 to-indigo-600 p-8 sm:p-10 text-white shadow-xl shadow-blue-200">
              <div className="absolute -top-10 -right-10 w-32 h-32 bg-white/10 rounded-full blur-2xl" />
              <div className="relative">
                <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center mb-4">
                  <IoRocket className="text-3xl" />
                </div>
                <h2 className="text-3xl mb-4">Our mission</h2>
                <p className="text-white/90 text-base sm:text-lg leading-relaxed">
                  We believe every learner deserves a clear path, exciting resources and the confidence to keep improving. Resourceful Learning brings worksheets, quizzes, videos and SkillQuest together — so students always know what to do next.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {[
                { icon: IoBook, title: 'Rich resources', desc: 'Worksheets, slides, quizzes and more for every key stage.', color: 'text-blue-500', bg: 'bg-blue-50' },
                { icon: IoTrophy, title: 'SkillQuest journeys', desc: 'Step-by-step units with trophies, points and progress tracking.', color: 'text-amber-500', bg: 'bg-amber-50' },
                { icon: IoGlobe, title: 'One learning hub', desc: 'Everything from Early Years to A Level in a single friendly platform.', color: 'text-emerald-500', bg: 'bg-emerald-50' },
              ].map((item) => (
                <div key={item.title} className="flex items-start gap-4 p-5 bg-white rounded-3xl border-2 border-white shadow-lg">
                  <div className={`w-14 h-14 rounded-2xl ${item.bg} flex items-center justify-center shrink-0`}>
                    <item.icon className={`text-2xl ${item.color}`} />
                  </div>
                  <div>
                    <h3 className="font-black text-slate-800 text-lg">{item.title}</h3>
                    <p className="text-slate-600 mt-1">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="py-16 bg-white/60">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl text-slate-900">
              What makes us <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-500 to-pink-500">different?</span>
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {values.map((v) => (
              <div key={v.title} className={`p-6 rounded-3xl bg-gradient-to-br ${v.bg} border-2 border-white shadow-lg hover:-translate-y-2 transition-all text-center`}>
                <div className={`w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br ${v.color} flex items-center justify-center mb-3 shadow-lg`}>
                  <v.icon className="text-white text-3xl" />
                </div>
                <h3 className="font-black text-slate-800 mb-2">{v.title}</h3>
                <p className="text-sm text-slate-600">{v.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Who it's for */}
      <section className="py-16 scroll-mt-28" id="parents">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl text-slate-900 mb-3">
              Built for everyone in the learning journey
            </h2>
            <p className="text-slate-600">Students, parents, schools and tutors — we&apos;ve got you covered.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {audiences.map((a) => (
              <div key={a.title} className={`relative overflow-hidden rounded-[2rem] bg-gradient-to-br ${a.color} p-6 text-white shadow-xl`}>
                <div className="absolute -bottom-8 -right-8 w-28 h-28 bg-white/10 rounded-full blur-2xl" />
                <div className="relative">
                  <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center mb-4">
                    <a.icon className="text-3xl" />
                  </div>
                  <h3 className="text-2xl mb-2">{a.title}</h3>
                  <p className="text-white/85 mb-6">{a.desc}</p>
                  <Link
                    to={a.link}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-slate-800 text-sm hover:shadow-lg transition-all"
                  >
                    {a.linkLabel} <IoArrowForward />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stats / trust */}
      <section className="py-16">
        <div className="max-w-5xl mx-auto px-4">
          <div className="rounded-[2.5rem] bg-white border-2 border-indigo-100 shadow-xl p-8 sm:p-10">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 text-center">
              {[
                { icon: IoSchool, value: 'EYFS → A Level', label: 'Full coverage' },
                { icon: IoHappy, value: 'Fun first', label: 'Kid-friendly design' },
                { icon: IoShieldCheckmark, value: 'Safe & trusted', label: 'Secure learning' },
                { icon: IoStar, value: 'Rewards', label: 'Points & trophies' },
              ].map((s) => (
                <div key={s.label}>
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-indigo-100 to-purple-100 flex items-center justify-center mb-3">
                    <s.icon className="text-2xl text-indigo-600" />
                  </div>
                  <div className="font-black text-slate-800">{s.value}</div>
                  <div className="text-sm text-slate-500">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 pb-24">
        <div className="max-w-6xl mx-auto px-4">
          <div className="relative rounded-[2.5rem] bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 p-8 sm:p-12 overflow-hidden shadow-2xl shadow-purple-300">
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute top-8 right-12 w-14 h-14 rounded-xl bg-white/15 flex items-center justify-center animate-bounce">
                <IoSparkles className="text-white/60 text-3xl" />
              </div>
              <div className={`absolute bottom-8 left-12 w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center animate-bounce ${styles.delayBounce06}`}>
                <IoStar className="text-white/60 text-2xl" />
              </div>
            </div>
            <div className="relative text-center">
              <h2 className="text-3xl sm:text-4xl text-white mb-3">
                Ready to explore Resourceful Learning?
              </h2>
              <p className="text-white/80 text-lg mb-8 max-w-2xl mx-auto">
                Jump into SkillQuest, browse resources or see exactly how the platform works.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link
                  to="/how-it-works"
                  className="px-8 py-4 rounded-full bg-white text-purple-600 shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all inline-flex items-center gap-2"
                >
                  How it Works <IoFlash />
                </Link>
                <Link
                  to="/skill-quest"
                  className="px-8 py-4 rounded-full bg-white/15 text-white border-2 border-white/30 hover:bg-white/25 transition-all backdrop-blur-sm inline-flex items-center gap-2"
                >
                  Start SkillQuest <IoRocket />
                </Link>
                <Link
                  to="/packs"
                  className="px-8 py-4 rounded-full bg-white/15 text-white border-2 border-white/30 hover:bg-white/25 transition-all backdrop-blur-sm inline-flex items-center gap-2"
                >
                  Explore Resources <IoPeople />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
