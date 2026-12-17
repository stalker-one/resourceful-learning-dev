import { AdminPage } from '../../../ui/layout/AdminPage';
import { REWARD_TYPE_LABELS, REWARD_TYPES } from '../catalogue';
import { useAdminRewards } from '../hooks/useAdminRewards';
import type { RewardDefinition, RewardType } from '../types';

export default function AdminRewardsPage() {
  const vm = useAdminRewards();
  const editing = vm.editing;

  return (
    <AdminPage
      title="Rewards management"
      description="Configure milestone rewards, XP thresholds, eligibility, expiry and claim rules. Saves go to the rewards API."
      width="wide"
    >
      {vm.notice && <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{vm.notice}</p>}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Reward</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">XP</th>
              <th className="px-3 py-2">Discount</th>
              <th className="px-3 py-2">Expiry days</th>
              <th className="px-3 py-2">Daily limit</th>
              <th className="px-3 py-2">Enabled</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {vm.rewards.map((reward) => (
              <tr key={reward.id} className="border-t border-slate-100">
                <td className="px-3 py-2 font-semibold text-slate-800">{reward.title}</td>
                <td className="px-3 py-2 text-slate-500">{REWARD_TYPE_LABELS[reward.type]}</td>
                <td className="px-3 py-2">{reward.requiredXp.toLocaleString()}</td>
                <td className="px-3 py-2">{reward.discountPercent ? `${reward.discountPercent}%` : '—'}</td>
                <td className="px-3 py-2">{reward.expiryDays ?? '—'}</td>
                <td className="px-3 py-2">{reward.dailyLimit ?? '—'}</td>
                <td className="px-3 py-2">{reward.enabled ? 'On' : 'Off'}</td>
                <td className="px-3 py-2 text-right">
                  <button type="button" onClick={() => vm.startEdit(reward)} className="text-sm font-bold text-violet-600">
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <form
          className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            vm.save();
          }}
        >
          <label className="text-sm font-semibold text-slate-600">
            Title
            <input className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" value={editing.title} onChange={(e) => patch(vm, { title: e.target.value })} />
          </label>
          <label className="text-sm font-semibold text-slate-600">
            Required XP
            <input type="number" min={0} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" value={editing.requiredXp} onChange={(e) => patch(vm, { requiredXp: Number(e.target.value) })} />
          </label>
          <label className="text-sm font-semibold text-slate-600">
            Type
            <select className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" value={editing.type} onChange={(e) => patch(vm, { type: e.target.value as RewardType })}>
              {REWARD_TYPES.map((type) => (
                <option key={type} value={type}>{REWARD_TYPE_LABELS[type]}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-600">
            Discount %
            <input type="number" min={0} max={100} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" value={editing.discountPercent || 0} onChange={(e) => patch(vm, { discountPercent: Number(e.target.value) })} />
          </label>
          <label className="text-sm font-semibold text-slate-600">
            Expiry days
            <input type="number" min={0} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" value={editing.expiryDays || 0} onChange={(e) => patch(vm, { expiryDays: Number(e.target.value) || undefined })} />
          </label>
          <label className="text-sm font-semibold text-slate-600">
            Daily limit
            <input type="number" min={0} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" value={editing.dailyLimit || 0} onChange={(e) => patch(vm, { dailyLimit: Number(e.target.value) || undefined })} />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
            <input type="checkbox" checked={editing.enabled} onChange={(e) => patch(vm, { enabled: e.target.checked })} />
            Enabled
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
            <input type="checkbox" checked={Boolean(editing.eligibility.stackable)} onChange={(e) => patch(vm, { eligibility: { ...editing.eligibility, stackable: e.target.checked } })} />
            Can combine with other offers
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => vm.setEditing(null)} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-bold">Cancel</button>
            <button type="submit" disabled={vm.saving} className="rounded-full bg-violet-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{vm.saving ? 'Saving…' : 'Save reward'}</button>
          </div>
        </form>
      )}

      <h2 className="mt-8 text-lg font-bold text-slate-800">Audit log</h2>
      <p className="mb-2 text-sm text-slate-500">Every unlock, claim, redemption, expiry and admin change must be stored with timestamp, student ID and reward ID.</p>
      <ul className="space-y-2">
        {vm.audit.map((event) => (
          <li key={event.id} className="rounded-xl border border-slate-100 bg-white px-3 py-2 text-xs text-slate-600">
            <span className="font-bold text-slate-800">{event.action}</span> · {event.rewardId} · {event.studentId || event.adminId} · {new Date(event.at).toLocaleString('en-GB')}
          </li>
        ))}
      </ul>

      <h2 className="mt-8 text-lg font-bold text-slate-800">Example unlock payload</h2>
      <pre className="overflow-x-auto rounded-2xl bg-slate-900 p-4 text-xs text-slate-100">{JSON.stringify(vm.unlockExample, null, 2)}</pre>
    </AdminPage>
  );
}

function patch(vm: ReturnType<typeof useAdminRewards>, next: Partial<RewardDefinition>) {
  if (!vm.editing) return;
  vm.setEditing({ ...vm.editing, ...next });
}
