import { useState } from 'react';
import { ApiError, api, tokens } from '../api/client';
import type { User } from '../api/types';
import { APP_NAME } from '../brand';

/**
 * Админ самбарын нэвтрэлт — нэр, нууц үгээр.
 *
 * Зорчигч, жолоочийн апп OTP-ээр нэвтэрдэг. Админ самбар нь компьютерээс
 * ажилладаг тул SMS хүлээх шаардлагагүй, нууц үг илүү шуурхай.
 */
export default function LoginPage({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = username.trim().length >= 3 && password.length > 0;

  const signIn = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ accessToken: string; refreshToken: string; user: User }>(
        '/auth/admin/login',
        { username, password },
      );
      tokens.save(res.accessToken, res.refreshToken);
      onSignedIn(res.user);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Алдаа гарлаа');
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <form
        className="login-box"
        onSubmit={(e) => {
          e.preventDefault();
          signIn();
        }}
      >
        <img className="login-logo" src="/logo.png" alt="" /><h1>{APP_NAME} админ</h1>
        <p>Нэвтрэх нэр, нууц үгээ оруулна уу</p>

        <label className="field-label" htmlFor="username">Нэвтрэх нэр</label>
        <input
          id="username"
          name="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
        />

        <label className="field-label" htmlFor="password">Нууц үг</label>
        <div className="password-row">
          <input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
          <button
            type="button"
            className="ghost"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Нууц үгийг нуух' : 'Нууц үгийг харах'}
            tabIndex={-1}
          >
            {showPassword ? 'Нуух' : 'Харах'}
          </button>
        </div>

        <button className="primary" type="submit" disabled={!ready || busy}>
          {busy ? 'Шалгаж байна...' : 'Нэвтрэх'}
        </button>

        {error && (
          <p className="error" role="alert" style={{ marginTop: 14, marginBottom: 0, fontSize: 14 }}>
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
