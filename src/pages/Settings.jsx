import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { Avatar, Button, Card, PageHeader, Segmented, Switch } from '../components/ui.jsx';
import { ErrorState, Input, Loading, Select } from '../components/forms.jsx';
import { api, useApi } from '../lib/api.js';
import { ROLE_LABEL } from '../lib/shop.js';
import { onSoundsChange, play, setSoundsOn, soundsOn } from '../lib/sound.js';
import { toast } from '../lib/toast.js';

function Section({ title, description, children }) {
  return (
    <Card className="grid gap-6 md:grid-cols-[240px_1fr]">
      <div>
        <h2 className="text-base font-medium">{title}</h2>
        <p className="mt-1 text-sm text-fg-2">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </Card>
  );
}

function PasswordForm() {
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrors({}); };
  const save = async (e) => {
    e.preventDefault();
    if (f.newPassword.length < 8) { setErrors({ newPassword: 'Use at least 8 characters' }); play('error'); return; }
    if (f.newPassword !== f.confirm) { setErrors({ confirm: 'Passwords do not match' }); play('error'); return; }
    setSaving(true);
    try {
      await api('/auth/change-password', { method: 'POST', body: { currentPassword: f.currentPassword, newPassword: f.newPassword } });
      toast('Password changed');
      setF({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      setErrors({ currentPassword: err.message });
      play('error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-3">
      <Input id="pw-cur" type="password" label="Current password" autoComplete="current-password" value={f.currentPassword} onChange={set('currentPassword')} error={errors.currentPassword} />
      <Input id="pw-new" type="password" label="New password" autoComplete="new-password" value={f.newPassword} onChange={set('newPassword')} error={errors.newPassword} />
      <Input id="pw-conf" type="password" label="Repeat new password" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} error={errors.confirm} />
      <div className="sm:col-span-3"><Button type="submit" disabled={saving} data-sound="none">{saving ? 'Saving…' : 'Change password'}</Button></div>
    </form>
  );
}

function Staff() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi('/users');
  const [f, setF] = useState(null);
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrors({}); };

  const add = async (e) => {
    e.preventDefault();
    try {
      await api('/users', { method: 'POST', body: f });
      toast(`${f.name} can now sign in`);
      setF(null);
      reload();
    } catch (err) {
      setErrors({ ...err.fieldErrors, form: err.message });
      play('error');
    }
  };
  const toggle = async (u) => {
    try {
      await api(`/users/${u.id}`, { method: 'PATCH', body: { active: !u.active } });
      toast(u.active ? `${u.name} can no longer sign in` : `${u.name} can sign in again`);
      reload();
    } catch (err) { toast(err.message, { tone: 'error' }); }
  };

  if (loading && !data) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <ul className="divide-y divide-line">
        {data.users.map((u) => (
          <li key={u.id} className="flex items-center gap-3 py-3 first:pt-0">
            <Avatar name={u.name} className="size-9" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{u.name} {!u.active && <span className="text-xs font-normal text-neg">· disabled</span>}</p>
              <p className="truncate font-mono text-xs text-fg-3">{u.email} · {ROLE_LABEL[u.role]}</p>
            </div>
            {u.id !== user.id && <Switch checked={u.active} onChange={() => toggle(u)} label={`Allow ${u.name} to sign in`} />}
          </li>
        ))}
      </ul>
      {f ? (
        <form onSubmit={add} noValidate className="mt-4 grid gap-4 rounded-2xl bg-raised/60 p-4 sm:grid-cols-2">
          {errors.form && <p className="text-sm text-neg sm:col-span-2">{errors.form}</p>}
          <Input id="st-name" label="Name" value={f.name} onChange={set('name')} error={errors.name} autoFocus />
          <Input id="st-email" label="Email" type="email" value={f.email} onChange={set('email')} error={errors.email} />
          <Select id="st-role" label="Role" options={[['staff', 'Staff: orders, customers, stock'], ['manager', 'Manager: also expenses and reports'], ['owner', 'Owner: everything']]} value={f.role} onChange={set('role')} />
          <Input id="st-pass" label="Password" type="password" autoComplete="new-password" hint="at least 8 characters" value={f.password} onChange={set('password')} error={errors.password} />
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" variant="primary" data-sound="none">Add staff member</Button>
            <Button variant="ghost" onClick={() => setF(null)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <Button className="mt-4" icon={UserPlus} onClick={() => setF({ name: '', email: '', role: 'staff', password: '' })}>Add staff member</Button>
      )}
    </>
  );
}

export default function Settings() {
  const { user, logout, can } = useAuth();
  const { mode, setMode } = useTheme();
  const navigate = useNavigate();
  const [sounds, setSounds] = useState(soundsOn);
  useEffect(() => onSoundsChange(setSounds), []);

  return (
    <>
      <PageHeader title="Settings" meta="Your account, staff and how the app looks" />

      <Section title="Your account" description="Signed in on this computer">
        <div className="flex items-center gap-3">
          <Avatar name={user.name} className="size-10" />
          <div>
            <p className="font-medium">{user.name}</p>
            <p className="font-mono text-xs text-fg-3">{user.email} · {ROLE_LABEL[user.role]}</p>
          </div>
        </div>
        <div className="mt-6"><PasswordForm /></div>
      </Section>

      {can('owner') && (
        <Section title="Staff" description="People who can sign in. Staff can't see expenses or reports.">
          <Staff />
        </Section>
      )}

      <Section title="Appearance" description="Applies right away on this computer">
        <p className="mb-2 text-sm font-medium">Theme</p>
        <Segmented label="Theme" value={mode} onChange={setMode} options={[['light', 'Light'], ['dark', 'Dark'], ['system', 'Match system']]} />
        <div className="mt-6 flex items-center justify-between gap-4 border-t border-line pt-4">
          <div>
            <label htmlFor="sounds" className="text-sm font-medium">Interface sounds</label>
            <p className="text-sm text-fg-2">A soft tap on clicks, and short tones when panels open, close or save</p>
          </div>
          <Switch id="sounds" checked={sounds} onChange={setSoundsOn} />
        </div>
      </Section>

      <Section title="Sign out" description="Next time you'll need your email and password">
        <Button variant="danger" icon={LogOut} onClick={() => { logout(); navigate('/login', { replace: true }); }}>Sign out</Button>
      </Section>
    </>
  );
}
