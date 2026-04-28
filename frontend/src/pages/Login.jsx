import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useLogin } from '../hooks/useLogin';
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';
import logo from '../photos/dxc-logo.jpg';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { login, error, isLoading } = useLogin();
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) navigate('/dashboard');
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) return;
    await login(email, password);
  };

  const isEmailValid = email === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const isFormValid = email.trim() !== '' && isEmailValid && password.trim() !== '';

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700;800&family=Inter:wght@400;500&display=swap');

        .login-root {
          min-height: 100vh;
          background: #f5f0eb;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          overflow: hidden;
          font-family: 'Inter', sans-serif;
        }

        /* ── Gradient blob shadows ── */
        .blob {
          position: absolute;
          border-radius: 50%;
          filter: blur(80px);
          pointer-events: none;
        }
        .blob-orange {
          width: 520px; height: 340px;
          background: radial-gradient(ellipse, rgba(248,135,90,0.55) 0%, rgba(248,180,130,0.3) 50%, transparent 80%);
          top: -60px; left: -80px;
        }
        .blob-pink {
          width: 400px; height: 260px;
          background: radial-gradient(ellipse, rgba(230,100,100,0.35) 0%, rgba(240,140,120,0.2) 50%, transparent 80%);
          top: -40px; left: 160px;
        }
        .blob-blue {
          width: 480px; height: 300px;
          background: radial-gradient(ellipse, rgba(115,150,223,0.45) 0%, rgba(160,190,240,0.25) 50%, transparent 80%);
          top: -80px; right: -60px;
        }
        .blob-orange-bottom {
          width: 360px; height: 300px;
          background: radial-gradient(ellipse, rgba(248,135,90,0.4) 0%, rgba(248,180,130,0.2) 55%, transparent 80%);
          bottom: -80px; left: -40px;
        }

        /* ── Card ── */
        .login-card {
          position: relative;
          z-index: 10;
          background: rgba(252, 249, 245, 0.82);
          backdrop-filter: blur(24px);
          -webkit-backdrop-filter: blur(24px);
          border: 1px solid rgba(255,255,255,0.75);
          border-radius: 24px;
          padding: 52px 48px;
          width: 100%;
          max-width: 440px;
          box-shadow:
            0 2px 4px rgba(0,0,0,0.04),
            0 8px 24px rgba(0,0,0,0.06),
            0 24px 64px rgba(0,0,0,0.08);
          margin: 24px;
        }

        /* ── Header ── */
        .login-logo {
          display: block;
          height: 28px;
          width: auto;
          margin: 0 auto 20px;
          object-fit: contain;
        }
        .login-title {
          font-family: 'Barlow', sans-serif;
          font-weight: 800;
          font-size: 32px;
          letter-spacing: -0.01em;
          text-transform: uppercase;
          color: #1a1f36;
          text-align: center;
          margin: 0 0 6px;
        }
        .login-subtitle {
          font-size: 14px;
          color: #6b7280;
          text-align: center;
          margin: 0 0 36px;
          font-weight: 400;
        }

        /* ── Divider ── */
        .login-divider {
          height: 1px;
          background: linear-gradient(90deg, transparent, rgba(0,0,0,0.08) 20%, rgba(0,0,0,0.08) 80%, transparent);
          margin: 0 0 28px;
        }

        /* ── Form ── */
        .field-group { margin-bottom: 18px; }
        .field-label {
          display: block;
          font-size: 11px;
          font-weight: 600;
          color: #6b7280;
          text-transform: uppercase;
          letter-spacing: 0.07em;
          margin-bottom: 7px;
        }
        .field-wrap { position: relative; }
        .field-input {
          width: 100%;
          padding: 12px 16px;
          border-radius: 10px;
          border: 1.5px solid rgba(0,0,0,0.1);
          background: rgba(255,255,255,0.7);
          color: #1a1f36;
          font-size: 14px;
          font-family: 'Inter', sans-serif;
          outline: none;
          transition: border-color 0.18s, box-shadow 0.18s;
          box-sizing: border-box;
        }
        .field-input::placeholder { color: #a0aec0; }
        .field-input:focus {
          border-color: #7396DF;
          box-shadow: 0 0 0 3px rgba(115,150,223,0.15);
          background: rgba(255,255,255,0.9);
        }
        .field-input-padded { padding-right: 44px; }
        .eye-btn {
          position: absolute;
          right: 12px;
          top: 50%;
          transform: translateY(-50%);
          background: none;
          border: none;
          cursor: pointer;
          color: #9ca3af;
          display: flex;
          align-items: center;
          padding: 2px;
          transition: color 0.15s;
        }
        .eye-btn:hover { color: #6b7280; }

        /* ── Error ── */
        .login-error {
          margin-bottom: 18px;
          padding: 11px 14px;
          border-radius: 9px;
          background: rgba(239,68,68,0.08);
          border: 1px solid rgba(239,68,68,0.2);
          color: #dc2626;
          font-size: 13px;
          line-height: 1.4;
        }

        /* ── Submit button ── */
        .submit-btn {
          width: 100%;
          padding: 13px;
          border-radius: 10px;
          border: none;
          font-family: 'Barlow', sans-serif;
          font-weight: 700;
          font-size: 15px;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: #fff;
          background: linear-gradient(135deg, #7396DF 0%, #e8826a 100%);
          cursor: pointer;
          transition: opacity 0.2s, transform 0.15s, box-shadow 0.2s;
          box-shadow: 0 4px 16px rgba(115,150,223,0.35);
          margin-top: 4px;
        }
        .submit-btn:hover:not(:disabled) {
          opacity: 0.93;
          transform: translateY(-1px);
          box-shadow: 0 8px 24px rgba(115,150,223,0.45);
        }
        .submit-btn:active:not(:disabled) { transform: translateY(0); }
        .submit-btn:disabled { opacity: 0.5; cursor: not-allowed; }

        .btn-inner {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
        }
        .spinner {
          width: 18px; height: 18px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: #fff;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }

        /* ── Footer link ── */
        .login-footer {
          margin-top: 22px;
          text-align: center;
          font-size: 13px;
          color: #9ca3af;
        }
        .login-footer a {
          color: #7396DF;
          font-weight: 500;
          text-decoration: none;
          transition: color 0.15s;
        }
        .login-footer a:hover { color: #e8826a; }
      `}</style>

      <div className="login-root">
        {/* Gradient blobs */}
        <div className="blob blob-orange" />
        <div className="blob blob-pink" />
        <div className="blob blob-blue" />
        <div className="blob blob-orange-bottom" />

        {/* Card */}
        <div className="login-card">
          <img src={logo} alt="DXC" className="login-logo" />
          <h1 className="login-title">DXC Finance</h1>
          <p className="login-subtitle">Sign in to your account</p>

          <div className="login-divider" />

          <form onSubmit={handleSubmit}>
            <div className="field-group">
              <label className="field-label">Email</label>
              <div className="field-wrap">
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="field-input"
                  required
                />
              </div>
            </div>

            <div className="field-group">
              <label className="field-label">Password</label>
              <div className="field-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="field-input field-input-padded"
                  required
                />
                <button type="button" className="eye-btn" onClick={() => setShowPassword(p => !p)}>
                  {showPassword
                    ? <EyeSlashIcon style={{ width: 18, height: 18 }} />
                    : <EyeIcon style={{ width: 18, height: 18 }} />}
                </button>
              </div>
            </div>

            {error && <div className="login-error">{error}</div>}

            <button type="submit" className="submit-btn" disabled={!isFormValid || isLoading}>
              {isLoading
                ? <div className="btn-inner"><div className="spinner" /><span>Signing in…</span></div>
                : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
};

export default Login;
