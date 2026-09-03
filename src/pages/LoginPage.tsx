import { useState } from 'react';
import { ApiError, api, tokens } from '../api/client';
import type { User } from '../api/types';

export default function LoginPage({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  const requestOtp = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ devCode?: string }>('/auth/otp/request', { phone });
      setStep('code');
      if (res.devCode) setHint(`Хөгжүүлэлтийн код: ${res.devCode}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Алдаа гарлаа');
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ accessToken: string; refreshToken: string; user: User }>(
        '/auth/otp/verify',
        { phone, code },
      );

      if (res.user.role !== 'ADMIN') {
        setError('Энэ дугаарт админ эрх байхгүй байна');
        return;
      }

      tokens.save(res.accessToken, res.refreshToken);
      onSignedIn(res.user);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Алдаа гарлаа');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="login-box">
        <h1>🚕 mtaxi админ</h1>
        <p>{step === 'phone' ? 'Утасны дугаараа оруулна уу' : `+976 ${phone} руу илгээсэн кодыг оруулна уу`}</p>

        {step === 'phone' ? (
          <>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder="99112233"
              inputMode="numeric"
              onKeyDown={(e) => e.key === 'Enter' && phone.length === 8 && requestOtp()}
              autoFocus
            />
            <button className="primary" disabled={phone.length !== 8 || busy} onClick={requestOtp}>
              {busy ? 'Илгээж байна...' : 'Код авах'}
            </button>
          </>
        ) : (
          <>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="1234"
              inputMode="numeric"
              onKeyDown={(e) => e.key === 'Enter' && code.length === 4 && verify()}
              autoFocus
            />
            <button className="primary" disabled={code.length !== 4 || busy} onClick={verify}>
              {busy ? 'Шалгаж байна...' : 'Нэвтрэх'}
            </button>
            <button style={{ marginTop: 8 }} onClick={() => { setStep('phone'); setCode(''); setHint(null); }}>
              Дугаар солих
            </button>
          </>
        )}

        {hint && <p className="muted" style={{ marginTop: 14, marginBottom: 0 }}>{hint}</p>}
        {error && <p className="error" style={{ marginTop: 14, marginBottom: 0, fontSize: 14 }}>{error}</p>}
      </div>
    </div>
  );
}
