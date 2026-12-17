import { learnerYearLabel } from '../../utils/learnerCurriculum';

export type SettingsTone = 'violet' | 'blue' | 'green' | 'amber' | 'rose' | 'pink' | 'sky';

export type SettingsIcon =
  | 'person'
  | 'lock'
  | 'people'
  | 'trophy'
  | 'bell'
  | 'sliders'
  | 'children'
  | 'target'
  | 'shield'
  | 'card'
  | 'school'
  | 'share';

export type SettingsCard = {
  id: string;
  title: string;
  description: string;
  to: string;
  tone: SettingsTone;
  icon: SettingsIcon;
};

export type SettingsHubCopy = {
  subtitle: string;
  whoCaption: string;
  whoTo: string;
};

/** Hub cards for the signed-in Settings page (#576). */
export function settingsCardsFor(role?: string | null): SettingsCard[] {
  if (role === 'parent') {
    return [
      {
        id: 'account',
        title: 'My Account',
        description: 'Manage your name, email and password.',
        to: '/settings/account',
        tone: 'violet',
        icon: 'person',
      },
      {
        id: 'children',
        title: 'Child Accounts',
        description: "Manage your children's accounts, reset passwords and update year groups.",
        to: '/parent',
        tone: 'blue',
        icon: 'children',
      },
      {
        id: 'goals',
        title: 'Learning Goals',
        description: 'Set weekly learning targets for each child.',
        to: '/parent',
        tone: 'green',
        icon: 'target',
      },
      {
        id: 'privacy',
        title: 'Safety & Privacy',
        description: 'Control social features, approve friends and manage privacy settings.',
        to: '/parent',
        tone: 'amber',
        icon: 'shield',
      },
      {
        id: 'billing',
        title: 'Subscription & Billing',
        description: 'View your plan, manage payments and download invoices.',
        to: '/billing',
        tone: 'rose',
        icon: 'card',
      },
      {
        id: 'affiliates',
        title: 'Affiliate programme',
        description: 'Partner with us, share your link and see who joins through it.',
        to: '/affiliates',
        tone: 'sky',
        icon: 'share',
      },
      {
        id: 'notifications',
        title: 'Notifications',
        description: 'Receive weekly progress reports and learning alerts.',
        to: '/settings/notifications',
        tone: 'pink',
        icon: 'bell',
      },
    ];
  }

  if (role === 'teacher') {
    return [
      {
        id: 'account',
        title: 'My Account',
        description: 'Manage your name, email and password.',
        to: '/settings/account',
        tone: 'violet',
        icon: 'person',
      },
      {
        id: 'class',
        title: 'Class & students',
        description: 'Open your class list, codes and linked learners.',
        to: '/teacher',
        tone: 'blue',
        icon: 'school',
      },
      {
        id: 'leaderboards',
        title: 'Leaderboards',
        description: 'See how your classes rank and choose what to share.',
        to: '/leaderboard',
        tone: 'amber',
        icon: 'trophy',
      },
      {
        id: 'billing',
        title: 'Subscription & Billing',
        description: 'View your licence, payments and invoices.',
        to: '/billing',
        tone: 'rose',
        icon: 'card',
      },
      {
        id: 'affiliates',
        title: 'Affiliate programme',
        description: 'Partner with us, share your link and see who joins through it.',
        to: '/affiliates',
        tone: 'sky',
        icon: 'share',
      },
      {
        id: 'notifications',
        title: 'Notifications',
        description: 'Choose which class and learning alerts you receive.',
        to: '/settings/notifications',
        tone: 'pink',
        icon: 'bell',
      },
      {
        id: 'preferences',
        title: 'Preferences',
        description: 'Sound effects, accessibility options and display settings.',
        to: '/settings/preferences',
        tone: 'sky',
        icon: 'sliders',
      },
    ];
  }

  if (role === 'school_admin') {
    return [
      {
        id: 'account',
        title: 'My Account',
        description: 'Manage your name, email and password.',
        to: '/settings/account',
        tone: 'violet',
        icon: 'person',
      },
      {
        id: 'school',
        title: 'School dashboard',
        description: 'Licences, teachers, classes and reports.',
        to: '/school',
        tone: 'blue',
        icon: 'school',
      },
      {
        id: 'billing',
        title: 'Subscription & Billing',
        description: 'View your plan, manage payments and download invoices.',
        to: '/billing',
        tone: 'rose',
        icon: 'card',
      },
      {
        id: 'affiliates',
        title: 'Affiliate programme',
        description: 'Partner with us, share your link and see who joins through it.',
        to: '/affiliates',
        tone: 'sky',
        icon: 'share',
      },
      {
        id: 'notifications',
        title: 'Notifications',
        description: 'School alerts and weekly summaries.',
        to: '/settings/notifications',
        tone: 'pink',
        icon: 'bell',
      },
    ];
  }

  return [
    {
      id: 'profile',
      title: 'My Profile',
      description: 'View and update your display name, avatar and year group.',
      to: '/profile',
      tone: 'violet',
      icon: 'person',
    },
    {
      id: 'account',
      title: 'Account & Security',
      description: 'Manage your email, username and password.',
      to: '/settings/account',
      tone: 'blue',
      icon: 'lock',
    },
    {
      id: 'friends',
      title: 'Friends & Privacy',
      description: 'Manage your friend code, friend requests and blocked users.',
      to: '/profile',
      tone: 'green',
      icon: 'people',
    },
    {
      id: 'leaderboards',
      title: 'Leaderboards',
      description: 'Choose whether to appear on leaderboards (where available).',
      to: '/leaderboard',
      tone: 'amber',
      icon: 'trophy',
    },
    {
      id: 'billing',
      title: 'Subscription & Billing',
      // A learner on a parent's plan has nothing to manage, but "where does my access come
      // from and when does it end" is a fair question and this is where it is answered (#780).
      description: 'See your plan, what it covers and when it renews.',
      to: '/billing',
      tone: 'rose',
      icon: 'card',
    },
    {
      id: 'affiliates',
      title: 'Affiliate programme',
      // Shown to a learner too: they cannot join, and the page says so — but this is how a
      // parent hears about it (#808).
      description: 'How families, tutors and schools can partner with us.',
      to: '/affiliates',
      tone: 'sky',
      icon: 'share',
    },
    {
      id: 'notifications',
      title: 'Notifications',
      description: 'Set your learning reminders and streak alerts.',
      to: '/settings/notifications',
      tone: 'rose',
      icon: 'bell',
    },
    {
      id: 'preferences',
      title: 'Preferences',
      description: 'Sound effects, accessibility options and display settings.',
      to: '/settings/preferences',
      tone: 'sky',
      icon: 'sliders',
    },
  ];
}

export function settingsHubCopy(role?: string | null): SettingsHubCopy {
  if (role === 'parent') {
    return {
      subtitle: "Manage your account and your children's learning.",
      whoCaption: 'Parent Account',
      whoTo: '/settings/account',
    };
  }
  if (role === 'teacher') {
    return {
      subtitle: 'Manage your account and class preferences.',
      whoCaption: 'Teacher Account',
      whoTo: '/settings/account',
    };
  }
  if (role === 'school_admin') {
    return {
      subtitle: 'Manage your account and school settings.',
      whoCaption: 'School Account',
      whoTo: '/settings/account',
    };
  }
  if (role === 'platform_admin') {
    return {
      subtitle: 'Manage your account and learning preferences.',
      whoCaption: 'Admin Account',
      whoTo: '/settings/account',
    };
  }
  return {
    subtitle: 'Manage your account and learning preferences.',
    whoCaption: learnerYearLabel() || 'Student account',
    whoTo: '/profile',
  };
}
