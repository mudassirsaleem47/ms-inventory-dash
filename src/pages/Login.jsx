import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { AuthLayout, Checkbox, Field, Notice, SubmitButton } from '../components/AuthLayout.jsx';
import { play } from '../lib/sound.js';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '', remember: true });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [serverError, setServerError] = useState('');

  const update = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((er) => ({ ...er, [k]: undefined }));
    setServerError('');
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!form.email.trim()) er.email = 'Enter your email';
    if (!form.password) er.password = 'Enter your password';
    setErrors(er);
    if (Object.keys(er).length) return;

    setLoading(true);
    try {
      await login(form.email.trim(), form.password, form.remember);
      play('success');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      play('error');
      setServerError(err.message);
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Sign in to MS Printers" subtitle="Use the email and password the shop owner gave you">
      <Notice>{notice}</Notice>
      {serverError && (
        <div role="alert" className="mb-4 animate-rise rounded-2xl bg-neg/10 px-4 py-3 text-sm text-neg">{serverError}</div>
      )}
      <form onSubmit={onSubmit} noValidate className="stagger">
        <Field id="email" label="Email" type="email" placeholder="you@msprinters.pk" autoComplete="email"
          value={form.email} onChange={update('email')} error={errors.email} />
        <Field id="password" label="Password" type="password" placeholder="Password" autoComplete="current-password"
          value={form.password} onChange={update('password')} error={errors.password}
          right={
            <button type="button" onClick={() => setNotice('Ask the shop owner to reset your password from Settings → Staff')}
              className="text-xs text-fg-2 transition-colors duration-150 hover:text-fg">
              Forgot password?
            </button>
          } />
        <div className="mb-6">
          <Checkbox checked={form.remember} onChange={update('remember')}>Keep me signed in on this computer</Checkbox>
        </div>
        <SubmitButton loading={loading}>Sign in</SubmitButton>
      </form>
    </AuthLayout>
  );
}
