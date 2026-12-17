import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { IoPeopleOutline, IoCheckmarkCircle, IoRocketOutline } from 'react-icons/io5';
import { authMe } from '../utils/api.js';
import {
  acceptInvite,
  decodeInvitePayload,
  savePendingInvite,
} from '../utils/friends.js';

export default function InvitePage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const invite = useMemo(() => decodeInvitePayload(code), [code]);
  const [status, setStatus] = useState('loading'); // loading | ready | accepted | invalid | self
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (!invite) {
      setStatus('invalid');
      return;
    }
    savePendingInvite(invite);
    let cancelled = false;
    authMe()
      .then((me) => {
        if (cancelled) return;
        if (me?.loggedIn) {
          const myId = me.user?.id || me.user?._id || '';
          setUser(me.user || null);
          if (myId && String(myId) === String(invite.id)) {
            setStatus('self');
            return;
          }
          acceptInvite(invite, myId);
          setStatus('accepted');
        } else {
          setStatus('ready');
        }
      })
      .catch(() => {
        if (!cancelled) setStatus('ready');
      });
    return () => { cancelled = true; };
  }, [invite]);

  if (status === 'loading') {
    return (
      <section className="min-h-screen pt-28 pb-16 px-4 bg-gradient-to-br from-violet-50 via-indigo-50 to-sky-50">
        <div className="max-w-md mx-auto rounded-3xl bg-white border border-slate-100 shadow-xl p-8 text-center text-slate-500">
          Opening invite…
        </div>
      </section>
    );
  }

  if (status === 'invalid') {
    return (
      <section className="min-h-screen pt-28 pb-16 px-4 bg-gradient-to-br from-violet-50 via-indigo-50 to-sky-50">
        <div className="max-w-md mx-auto rounded-3xl bg-white border border-slate-100 shadow-xl p-8 text-center">
          <h1 className="text-xl font-bold text-slate-800">Invite link not valid</h1>
          <p className="mt-2 text-sm text-slate-500">Ask your friend to send a new invite from their profile.</p>
          <Link to="/" className="mt-6 inline-flex px-4 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-bold">
            Go home
          </Link>
        </div>
      </section>
    );
  }

  if (status === 'self') {
    return (
      <section className="min-h-screen pt-28 pb-16 px-4 bg-gradient-to-br from-violet-50 via-indigo-50 to-sky-50">
        <div className="max-w-md mx-auto rounded-3xl bg-white border border-slate-100 shadow-xl p-8 text-center">
          <h1 className="text-xl font-bold text-slate-800">That&apos;s your own invite</h1>
          <p className="mt-2 text-sm text-slate-500">Share this link with a friend so they can join your leaderboard.</p>
          <button
            type="button"
            onClick={() => navigate('/profile')}
            className="mt-6 inline-flex px-4 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-bold"
          >
            Back to profile
          </button>
        </div>
      </section>
    );
  }

  if (status === 'accepted') {
    return (
      <section className="min-h-screen pt-28 pb-16 px-4 bg-gradient-to-br from-violet-50 via-indigo-50 to-sky-50">
        <div className="max-w-md mx-auto rounded-3xl bg-white border border-slate-100 shadow-xl p-8 text-center">
          <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mb-4">
            <IoCheckmarkCircle className="text-emerald-500 text-4xl" />
          </div>
          <h1 className="text-xl font-bold text-slate-800">You&apos;re friends!</h1>
          <p className="mt-2 text-sm text-slate-500">
            <span className="font-semibold text-slate-700">{invite.name}</span> was added to your friends leaderboard
            {user?.name ? `, ${user.name.split(' ')[0]}` : ''}.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Link to="/leaderboard" className="inline-flex justify-center px-4 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-bold">
              View leaderboard
            </Link>
            <Link to="/profile" className="inline-flex justify-center px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold">
              Go to profile
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const next = `/invite/${encodeURIComponent(code || '')}`;

  return (
    <section className="min-h-screen pt-28 pb-16 px-4 bg-gradient-to-br from-violet-50 via-indigo-50 to-sky-50">
      <div className="max-w-md mx-auto rounded-3xl bg-white border border-slate-100 shadow-xl p-8 text-center">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center mb-4 shadow-lg shadow-violet-200">
          <IoPeopleOutline className="text-white text-3xl" />
        </div>
        <h1 className="text-2xl font-bold text-slate-800">
          {invite.name} invited you
        </h1>
        <p className="mt-2 text-sm text-slate-500 leading-relaxed">
          Join Resourceful Learning, connect as friends, and climb the leaderboard together.
        </p>
        <div className="mt-6 rounded-2xl bg-violet-50 border border-violet-100 p-4 text-left text-sm text-violet-800">
          <div className="flex items-start gap-2">
            <IoRocketOutline className="text-violet-500 text-lg shrink-0 mt-0.5" />
            <p>Create a free account or sign in to accept this invite and appear on each other&apos;s friends board.</p>
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-2">
          <Link
            to={`/signup?next=${encodeURIComponent(next)}`}
            className="inline-flex justify-center px-4 py-3 rounded-xl bg-violet-600 text-white text-sm font-bold hover:bg-violet-700"
          >
            Sign up &amp; accept
          </Link>
          <Link
            to={`/login?next=${encodeURIComponent(next)}`}
            className="inline-flex justify-center px-4 py-3 rounded-xl border border-slate-200 text-slate-700 text-sm font-bold hover:bg-slate-50"
          >
            I already have an account
          </Link>
        </div>
      </div>
    </section>
  );
}
