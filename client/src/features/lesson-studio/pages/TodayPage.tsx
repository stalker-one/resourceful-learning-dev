import { useEffect, useState } from 'react';
import {
  IoCalendarOutline,
  IoCheckmarkCircleOutline,
  IoChevronForward,
  IoLayersOutline,
  IoPeopleOutline,
  IoPersonCircleOutline,
  IoStatsChartOutline,
  IoTimeOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { getToday } from '../api';
import { HeroArt } from '../components/HeroArt';
import { Card, Empty, LinkButton, Loading, Notice, StatusChip } from '../kit';
import { errorText, greetingFor, percent } from '../lib';
import s from '../styles/studio.module.css';
import { ROOT, studioPath } from '../shell/nav';
import { SubjectTile } from '../subjects';
import { KIND_LABELS, planPathOf } from '../timetableGrid';
import type { TodaySummary } from '../types';
import t from './Today.module.css';

export function TodayPage() {
  const [summary, setSummary] = useState<TodaySummary | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    getToday()
      .then((value) => {
        if (live) setSummary(value);
      })
      .catch((err: unknown) => {
        if (live) setError(errorText(err, 'We could not load your day. Please refresh the page.'));
      });
    return () => {
      live = false;
    };
  }, []);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!summary) return <Loading label="Loading your day" lines={6} />;

  const name = summary.teacher.firstName;
  const { stats, week } = summary;
  const share = percent(week.ready, week.total);

  return (
    <>
      <section className={t.hero} aria-labelledby="today-greeting">
        <div>
          <h1 className={t.greeting} id="today-greeting">
            {greetingFor(new Date().getHours())}
            {name ? `, ${name}` : ''}
          </h1>
          <p className={t.lead}>Plan, prepare and deliver impactful lessons.</p>
          <div className={t.heroActions}>
            <LinkButton to={studioPath('profile')} variant="secondary" icon={<IoPersonCircleOutline aria-hidden="true" />}>
              My Teaching Profile
            </LinkButton>
          </div>
        </div>
        <HeroArt className={t.heroArt} />
      </section>

      {!summary.profile.saved ? (
        <div className={t.setup}>
          <Notice>
            <div className={t.setupRow}>
              <span>
                <strong>Set up your teaching profile once.</strong> Your curriculum, lesson length and paper size then fill in
                every lesson for you.
              </span>
              <LinkButton to={studioPath('profile')} small>Set up profile</LinkButton>
            </div>
          </Notice>
        </div>
      ) : null}

      <ul className={t.stats} aria-label="Your day in numbers">
        <li className={`${t.stat} ${t.statViolet}`}>
          <span className={t.statIcon} aria-hidden="true"><IoCalendarOutline /></span>
          <span><span className={t.statValue}>{stats.lessonsToday}</span><span className={t.statLabel}>Lessons today</span></span>
        </li>
        <li className={`${t.stat} ${t.statGreen}`}>
          <span className={t.statIcon} aria-hidden="true"><IoCheckmarkCircleOutline /></span>
          <span>
            <span className={t.statValue}>{stats.readyToday} of {stats.lessonsToday}</span>
            <span className={t.statLabel}>Ready to teach</span>
          </span>
        </li>
        <li className={`${t.stat} ${t.statAmber}`}>
          <span className={t.statIcon} aria-hidden="true"><IoTimeOutline /></span>
          <span><span className={t.statValue}>{stats.needsPlanning}</span><span className={t.statLabel}>Needs planning</span></span>
        </li>
        <li className={`${t.stat} ${t.statBlue}`}>
          <span className={t.statIcon} aria-hidden="true"><IoLayersOutline /></span>
          <span><span className={t.statValue}>{stats.lessonsThisWeek}</span><span className={t.statLabel}>Lessons this week</span></span>
        </li>
      </ul>

      <div className={t.grid}>
        <div className={t.column}>
          <Card
            title="My Timetable"
            icon={<IoCalendarOutline aria-hidden="true" />}
            action={<Link className={t.cardLink} to={studioPath('timetable')}>Open timetable</Link>}
          >
            {summary.timetable.length ? (
              <ol className={t.day} aria-label="Today's timetable">
                {summary.timetable.map((item) => {
                  const plan = planPathOf(item, ROOT);
                  const body = (
                    <>
                      <span className={t.dayTime}>
                        <strong>{item.start}</strong>
                        <span>{item.end}</span>
                      </span>
                      {item.kind === 'lesson' ? (
                        <SubjectTile subject={item.subject} />
                      ) : (
                        <span className={`${s.subjectTile} ${s.toneSlate}`} aria-hidden="true"><IoTimeOutline /></span>
                      )}
                      <span className={t.dayText}>
                        <strong>{item.title}</strong>
                        <span>{[item.className, item.subject, item.room].filter(Boolean).join(' · ') || KIND_LABELS[item.kind]}</span>
                      </span>
                      {item.status ? <StatusChip status={item.status} short /> : null}
                    </>
                  );
                  return (
                    <li key={item.key}>
                      {plan ? (
                        <Link
                          to={plan}
                          className={`${t.dayRow} ${t.dayLink}`}
                          aria-label={`${item.lessonId ? 'Open' : 'Plan'} ${item.title}, ${item.start} to ${item.end}`}
                        >
                          {body}
                        </Link>
                      ) : (
                        <div className={t.dayRow}>{body}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <Empty
                icon={<IoCalendarOutline aria-hidden="true" />}
                title={stats.lessonsThisWeek ? 'Nothing on your timetable today' : 'No lessons on your timetable yet'}
                action={stats.lessonsThisWeek ? undefined : <LinkButton to={studioPath('timetable')} small>Set up my timetable</LinkButton>}
              >
                {stats.lessonsThisWeek
                  ? 'Enjoy the space. Your next lessons are on the timetable.'
                  : 'Add the lessons you teach each week and they appear here every day.'}
              </Empty>
            )}
          </Card>
        </div>

        <div className={t.column}>
          <Card title="This week's progress" icon={<IoStatsChartOutline aria-hidden="true" />}>
            <div className={t.progressText}>
              <span>
                <strong>{week.ready} of {week.total}</strong> lessons ready to teach
              </span>
              <strong>{share}%</strong>
            </div>
            <progress className={t.progress} value={share} max={100} aria-label="Lessons ready this week">
              {share}%
            </progress>
          </Card>

          <Card title="Quick actions">
            <ul className={t.quick}>
              <li>
                <Link className={t.quickLink} to={studioPath('timetable')}>
                  <IoCalendarOutline aria-hidden="true" />
                  Open my timetable
                  <IoChevronForward aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link className={t.quickLink} to={studioPath('classes/new')}>
                  <IoPeopleOutline aria-hidden="true" />
                  Add a class
                  <IoChevronForward aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link className={t.quickLink} to={studioPath('profile')}>
                  <IoPersonCircleOutline aria-hidden="true" />
                  Update my teaching profile
                  <IoChevronForward aria-hidden="true" />
                </Link>
              </li>
            </ul>
          </Card>
        </div>
      </div>
      <span className={s.srOnly} aria-live="polite">{`Today is ${summary.date}`}</span>
    </>
  );
}

export default TodayPage;
