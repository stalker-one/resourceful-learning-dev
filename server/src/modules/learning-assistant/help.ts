/**
 * Get Help (#1254): the site's own pages that answer "how do I…?". Every path here is a real
 * route in `client/src/App.tsx` or a registered feature; nothing is described that the site does
 * not do.
 */

import type { Entry } from './search.js';

function page(key: string, title: string, subtitle: string, href: string, keywords: string): Entry {
  return {
    id: `help:${key}`,
    kind: 'help',
    title,
    subtitle,
    subject: '',
    yearGroup: '',
    keyStage: '',
    href,
    imageUrl: '',
    links: [],
    keywords,
  };
}

export const HELP_PAGES: Entry[] = [
  page('how-it-works', 'How Resourceful Learning works', 'Learn, practise and level up, step by step', '/how-it-works', 'help start guide getting started how use website new beginner'),
  page('skill-quest', 'Skill Quest', 'Every subject and year, topic by topic', '/skill-quest', 'lessons subjects topics videos slides learn start'),
  page('year-group', 'Change your year group', 'Account settings: edit your profile and year group', '/settings/account', 'change year group grade class profile name edit account settings'),
  page('preferences', 'Preferences', 'Settings you can change', '/settings/preferences', 'settings preferences options sound theme'),
  page('notifications', 'Notifications', 'Choose what you hear about', '/settings/notifications', 'notifications emails alerts reminders'),
  page('password', 'Reset your password', 'Get a link to choose a new password', '/forgot-password', 'forgot password reset login sign in cant log locked'),
  page('signup', 'Create an account', 'Sign up to save your progress', '/signup', 'sign up register join create account new'),
  page('pricing', 'Plans and prices', 'What each plan includes', '/pricing', 'price pricing cost plans subscription premium upgrade pay free trial'),
  page('billing', 'Subscription and billing', 'Your plan, renewals and receipts', '/billing', 'billing subscription cancel renew receipt invoice payment plan'),
  page('profile', 'My profile and progress', 'Your XP, badges and what you have done', '/profile', 'profile progress xp badges stats points'),
  page('leaderboard', 'Leaderboard', 'See how you rank', '/leaderboard', 'leaderboard rank ranking top scores friends'),
  page('rewards', 'Rewards Centre', 'Spend and track your rewards', '/rewards', 'rewards prizes points coins trophies'),
  page('tools', 'Tools & Games', 'Every tool and game in one place', '/tools', 'tools games all apps'),
  page('past-papers', 'Past papers', 'Exam papers with mark schemes', '/past-papers', 'past papers exam mark scheme gcse a level'),
  page('packs', 'Study packs', 'Topic packs to revise with', '/packs', 'packs study pack revision bundle'),
  page('parents', 'For parents', 'How RL helps your child', '/for-parents', 'parent parents child mum dad family'),
  page('schools', 'For schools and teachers', 'Using RL with a class', '/for-schools', 'school teacher teachers class classroom'),
  page('privacy', 'Privacy policy', 'How we look after your data', '/privacy', 'privacy data personal information gdpr cookies'),
  page('terms', 'Terms and conditions', 'The rules for using RL', '/terms', 'terms conditions rules'),
];
