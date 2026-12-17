import { useMemo, useState } from 'react';
import {
  IoPeopleOutline,
  IoCopyOutline,
  IoLogoWhatsapp,
  IoShareSocialOutline,
  IoCheckmarkOutline,
} from 'react-icons/io5';
import {
  buildInviteLink,
  copyText,
  getCustomFriendCount,
  getInviteShareText,
  openWhatsAppShare,
  shareInvite,
} from '../utils/friends.js';

export default function InviteFriendsCard({ userId = '', userName = '' }) {
  const [notice, setNotice] = useState('');
  const inviteLink = useMemo(() => {
    if (!userId) return '';
    return buildInviteLink({ id: userId, name: userName || 'Your friend' });
  }, [userId, userName]);
  const shareText = useMemo(
    () => getInviteShareText(userName || 'Your friend', inviteLink),
    [userName, inviteLink],
  );
  const friendCount = getCustomFriendCount();

  const flash = (msg) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 2800);
  };

  const onCopy = async () => {
    if (!inviteLink) return;
    const ok = await copyText(inviteLink);
    flash(ok ? 'Invite link copied!' : 'Could not copy — select and copy the link manually.');
  };

  const onWhatsApp = () => {
    if (!inviteLink) return;
    openWhatsAppShare(shareText);
  };

  const onInstagram = async () => {
    if (!inviteLink) return;
    const ok = await copyText(inviteLink);
    flash(ok
      ? 'Link copied — paste it in an Instagram DM or story.'
      : 'Copy the link below, then paste it in Instagram.');
    window.setTimeout(() => {
      window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
    }, 400);
  };

  const onNativeShare = async () => {
    if (!inviteLink) return;
    const result = await shareInvite({
      title: 'Join me on Resourceful Learning',
      text: shareText,
      url: inviteLink,
    });
    if (result === 'copied') flash('Invite link copied!');
    if (result === 'failed') flash('Sharing unavailable — copy the link instead.');
  };

  if (!userId) {
    return (
      <div className="relative overflow-hidden rounded-3xl bg-white border border-slate-100 shadow-xl shadow-indigo-100/40 p-6">
        <p className="text-sm text-slate-500">Sign in to generate your friend invite link.</p>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-3xl bg-white border border-slate-100 shadow-xl shadow-indigo-100/40 p-6">
      <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-violet-100/70 blur-2xl" />
      <div className="relative">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-md shadow-violet-200 shrink-0">
            <IoPeopleOutline className="text-white text-xl" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-800">Invite friends</h2>
            <p className="text-sm text-slate-400">
              Share your link so friends can join your leaderboard.
              {friendCount > 0 ? ` ${friendCount} friend${friendCount === 1 ? '' : 's'} added.` : ''}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3 mb-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">Your invite link</p>
          <p className="text-xs text-slate-600 break-all font-medium leading-relaxed">{inviteLink}</p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 transition-colors"
          >
            <IoCopyOutline className="text-sm" />
            Copy link
          </button>
          <button
            type="button"
            onClick={onNativeShare}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors"
          >
            <IoShareSocialOutline className="text-sm" />
            Share
          </button>
          <button
            type="button"
            onClick={onWhatsApp}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#25D366] text-white text-xs font-bold hover:brightness-95 transition"
          >
            <IoLogoWhatsapp className="text-base" />
            WhatsApp
          </button>
          <button
            type="button"
            onClick={onInstagram}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white text-xs font-bold hover:brightness-95 transition"
          >
            <IoShareSocialOutline className="text-sm" />
            Instagram
          </button>
        </div>

        {notice ? (
          <p className="mt-3 text-center text-xs font-semibold text-emerald-600 inline-flex items-center justify-center gap-1 w-full">
            <IoCheckmarkOutline /> {notice}
          </p>
        ) : (
          <p className="mt-3 text-center text-[11px] text-slate-400">
            Instagram copies your link so you can paste it in a DM or story.
          </p>
        )}
      </div>
    </div>
  );
}
