import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSignup } from '../hooks/useSignup';
import logo from '../photos/dxc-logo.jpg';
import {
  EnvelopeIcon,
  LockClosedIcon,
  UserIcon,
  ExclamationCircleIcon,
  BuildingOfficeIcon,
  GlobeAltIcon,
  PhoneIcon,
  MapPinIcon,
  EyeIcon,
  EyeSlashIcon,
  ChevronDownIcon,
  ChevronUpIcon,
} from '@heroicons/react/24/outline';

const Signup = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isFirstUser] = useState(false);
  const [orgOpen, setOrgOpen] = useState(true);

  const [orgName, setOrgName] = useState('');
  const [orgDescription, setOrgDescription] = useState('');
  const [orgWebsite, setOrgWebsite] = useState('');
  const [orgPhone, setOrgPhone] = useState('');
  const [orgAddress, setOrgAddress] = useState('');

  const { signup, error, isLoading } = useSignup();

  const handleSubmit = async (e) => {
    e.preventDefault();
    const userData = { email, password, name };
    const orgData = isFirstUser ? null : {
      name: orgName,
      description: orgDescription,
      website: orgWebsite,
      phone: orgPhone,
      address: orgAddress,
    };
    await signup(userData, orgData);
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700;800&family=Inter:wght@400;500&display=swap');

        .su-root {
          min-height: 100vh;
          background: #f5f0eb;
          display: flex;
          align-items: flex-start;
          justify-content: center;
          position: relative;
          overflow: hidden;
          font-family: 'Inter', sans-serif;
          padding: 40px 24px 60px;
        }

        /* ── Blobs ── */
        .blob { position: absolute; border-radius: 50%; filter: blur(80px); pointer-events: none; }
        .blob-orange  { width:520px;height:340px; background:radial-gradient(ellipse,rgba(248,135,90,.55) 0%,rgba(248,180,130,.3) 50%,transparent 80%); top:-60px;left:-80px; }
        .blob-pink    { width:400px;height:260px; background:radial-gradient(ellipse,rgba(230,100,100,.35) 0%,rgba(240,140,120,.2) 50%,transparent 80%); top:-40px;left:160px; }
        .blob-blue    { width:480px;height:300px; background:radial-gradient(ellipse,rgba(115,150,223,.45) 0%,rgba(160,190,240,.25) 50%,transparent 80%); top:-80px;right:-60px; }
        .blob-bot     { width:360px;height:300px; background:radial-gradient(ellipse,rgba(248,135,90,.4) 0%,rgba(248,180,130,.2) 55%,transparent 80%); bottom:-80px;left:-40px; }

        /* ── Card ── */
        .su-card {
          position: relative;
          z-index: 10;
          background: rgba(252,249,245,0.82);
          backdrop-filter: blur(24px);
          -webkit-backdrop-filter: blur(24px);
          border: 1px solid rgba(255,255,255,0.75);
          border-radius: 24px;
          padding: 48px 44px;
          width: 100%;
          max-width: 520px;
          box-shadow: 0 2px 4px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.06), 0 24px 64px rgba(0,0,0,.08);
        }

        /* ── Header ── */
        .su-logo   { display:block;height:28px;width:auto;margin:0 auto 18px;object-fit:contain; }
        .su-title  { font-family:'Barlow',sans-serif;font-weight:800;font-size:30px;letter-spacing:-.01em;text-transform:uppercase;color:#1a1f36;text-align:center;margin:0 0 5px; }
        .su-sub    { font-size:13.5px;color:#6b7280;text-align:center;margin:0 0 30px; }
        .su-divider{ height:1px;background:linear-gradient(90deg,transparent,rgba(0,0,0,.08) 20%,rgba(0,0,0,.08) 80%,transparent);margin:0 0 26px; }

        /* ── Info banner ── */
        .su-info {
          display:flex;align-items:flex-start;gap:10px;
          padding:11px 14px;border-radius:10px;
          background:rgba(115,150,223,.1);border:1px solid rgba(115,150,223,.25);
          color:#4a6bb5;font-size:12.5px;line-height:1.5;margin-bottom:24px;
        }
        .su-info svg { flex-shrink:0;margin-top:1px; }

        /* ── Section header ── */
        .section-hdr {
          display:flex;align-items:center;justify-content:space-between;
          margin:0 0 16px;cursor:pointer;user-select:none;
        }
        .section-title {
          font-family:'Barlow',sans-serif;font-weight:700;font-size:13px;
          text-transform:uppercase;letter-spacing:.07em;color:#1a1f36;
          display:flex;align-items:center;gap:7px;
        }
        .section-title svg { color:#7396DF; }
        .section-toggle { color:#9ca3af;transition:color .15s; }
        .section-toggle:hover { color:#6b7280; }

        .su-section-divider { height:1px;background:linear-gradient(90deg,transparent,rgba(0,0,0,.08) 20%,rgba(0,0,0,.08) 80%,transparent);margin:22px 0; }

        /* ── Fields ── */
        .field-group  { margin-bottom:16px; }
        .field-grid   { display:grid;grid-template-columns:1fr 1fr;gap:14px; }
        .field-label  { display:block;font-size:11px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:.07em;margin-bottom:6px; }
        .field-wrap   { position:relative; }

        .field-icon { position:absolute;left:12px;top:50%;transform:translateY(-50%);width:16px;height:16px;color:#9ca3af;pointer-events:none; }

        .field-input {
          width:100%;padding:11px 14px;border-radius:10px;
          border:1.5px solid rgba(0,0,0,.1);
          background:rgba(255,255,255,.7);
          color:#1a1f36;font-size:13.5px;font-family:'Inter',sans-serif;
          outline:none;transition:border-color .18s,box-shadow .18s;
          box-sizing:border-box;
        }
        .field-input::placeholder { color:#a0aec0; }
        .field-input:focus { border-color:#7396DF;box-shadow:0 0 0 3px rgba(115,150,223,.15);background:rgba(255,255,255,.9); }
        .field-input-icon  { padding-left:36px; }
        .field-input-pr    { padding-right:40px; }

        .field-textarea {
          width:100%;padding:11px 14px;border-radius:10px;
          border:1.5px solid rgba(0,0,0,.1);
          background:rgba(255,255,255,.7);
          color:#1a1f36;font-size:13.5px;font-family:'Inter',sans-serif;
          outline:none;resize:vertical;min-height:72px;
          transition:border-color .18s,box-shadow .18s;box-sizing:border-box;
        }
        .field-textarea::placeholder { color:#a0aec0; }
        .field-textarea:focus { border-color:#7396DF;box-shadow:0 0 0 3px rgba(115,150,223,.15);background:rgba(255,255,255,.9); }

        .eye-btn { position:absolute;right:11px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;color:#9ca3af;display:flex;align-items:center;padding:2px;transition:color .15s; }
        .eye-btn:hover { color:#6b7280; }

        .pw-hint { margin:5px 0 0;font-size:11.5px;color:#9ca3af; }

        /* ── Error ── */
        .su-error { margin-bottom:16px;padding:11px 14px;border-radius:9px;background:rgba(239,68,68,.08);border:1px solid rgba(239,68,68,.2);color:#dc2626;font-size:13px;line-height:1.4;display:flex;align-items:flex-start;gap:8px; }
        .su-error svg { flex-shrink:0;margin-top:1px; }

        /* ── Submit ── */
        .submit-btn {
          width:100%;padding:13px;border-radius:10px;border:none;
          font-family:'Barlow',sans-serif;font-weight:700;font-size:15px;
          letter-spacing:.04em;text-transform:uppercase;color:#fff;
          background:linear-gradient(135deg,#7396DF 0%,#e8826a 100%);
          cursor:pointer;transition:opacity .2s,transform .15s,box-shadow .2s;
          box-shadow:0 4px 16px rgba(115,150,223,.35);margin-top:6px;
        }
        .submit-btn:hover:not(:disabled) { opacity:.93;transform:translateY(-1px);box-shadow:0 8px 24px rgba(115,150,223,.45); }
        .submit-btn:active:not(:disabled) { transform:translateY(0); }
        .submit-btn:disabled { opacity:.5;cursor:not-allowed; }
        .btn-inner { display:flex;align-items:center;justify-content:center;gap:8px; }
        .spinner { width:18px;height:18px;border:2px solid rgba(255,255,255,.3);border-top-color:#fff;border-radius:50%;animation:spin .7s linear infinite; }
        @keyframes spin { to { transform:rotate(360deg); } }

        /* ── Footer ── */
        .su-footer { margin-top:20px;text-align:center;font-size:13px;color:#9ca3af; }
        .su-footer a { color:#7396DF;font-weight:500;text-decoration:none;transition:color .15s; }
        .su-footer a:hover { color:#e8826a; }

        @media (max-width: 520px) {
          .su-card { padding: 36px 24px; }
          .field-grid { grid-template-columns: 1fr; }
        }
      `}</style>

      <div className="su-root">
        {/* Blobs */}
        <div className="blob blob-orange" />
        <div className="blob blob-pink" />
        <div className="blob blob-blue" />
        <div className="blob blob-bot" />

        <div className="su-card">
          {/* Header */}
          <img src={logo} alt="DXC" className="su-logo" />
          <h1 className="su-title">Create Account</h1>
          <p className="su-sub">Set up your organization and get started</p>
          <div className="su-divider" />

          {/* Info banner */}
          <div className="su-info">
            <BuildingOfficeIcon style={{ width: 16, height: 16 }} />
            <span>
              Signing up creates a new organization and makes you its administrator.
              You can add team members after registration.
            </span>
          </div>

          <form onSubmit={handleSubmit}>

            {/* ── Your Information ── */}
            <div className="section-hdr">
              <span className="section-title">
                <UserIcon style={{ width: 14, height: 14 }} />
                Your Information
              </span>
            </div>

            <div className="field-group">
              <label className="field-label">Full Name</label>
              <div className="field-wrap">
                <UserIcon className="field-icon" />
                <input type="text" value={name} onChange={e => setName(e.target.value)}
                  required placeholder="John Doe"
                  className="field-input field-input-icon" />
              </div>
            </div>

            <div className="field-group">
              <label className="field-label">Email Address</label>
              <div className="field-wrap">
                <EnvelopeIcon className="field-icon" />
                <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                  required placeholder="you@company.com"
                  className="field-input field-input-icon" />
              </div>
            </div>

            <div className="field-group">
              <label className="field-label">Password</label>
              <div className="field-wrap">
                <LockClosedIcon className="field-icon" />
                <input type={showPassword ? 'text' : 'password'}
                  value={password} onChange={e => setPassword(e.target.value)}
                  required placeholder="••••••••"
                  className="field-input field-input-icon field-input-pr" />
                <button type="button" className="eye-btn" onClick={() => setShowPassword(p => !p)}>
                  {showPassword
                    ? <EyeSlashIcon style={{ width: 17, height: 17 }} />
                    : <EyeIcon style={{ width: 17, height: 17 }} />}
                </button>
              </div>
              <p className="pw-hint">Min 8 characters with uppercase, lowercase, number &amp; symbol.</p>
            </div>

            {/* ── Organization ── */}
            {!isFirstUser && (
              <>
                <div className="su-section-divider" />

                <div className="section-hdr" onClick={() => setOrgOpen(o => !o)}>
                  <span className="section-title">
                    <BuildingOfficeIcon style={{ width: 14, height: 14 }} />
                    Organization Details
                  </span>
                  <span className="section-toggle">
                    {orgOpen
                      ? <ChevronUpIcon style={{ width: 16, height: 16 }} />
                      : <ChevronDownIcon style={{ width: 16, height: 16 }} />}
                  </span>
                </div>

                {orgOpen && (
                  <>
                    <div className="field-group">
                      <label className="field-label">Organization Name</label>
                      <div className="field-wrap">
                        <BuildingOfficeIcon className="field-icon" />
                        <input type="text" value={orgName} onChange={e => setOrgName(e.target.value)}
                          required placeholder="Acme Corporation"
                          className="field-input field-input-icon" />
                      </div>
                    </div>

                    <div className="field-group">
                      <label className="field-label">Description</label>
                      <textarea value={orgDescription} onChange={e => setOrgDescription(e.target.value)}
                        placeholder="Brief description of your organization…"
                        className="field-textarea" />
                    </div>

                    <div className="field-grid">
                      <div className="field-group">
                        <label className="field-label">Website</label>
                        <div className="field-wrap">
                          <GlobeAltIcon className="field-icon" />
                          <input type="url" value={orgWebsite} onChange={e => setOrgWebsite(e.target.value)}
                            placeholder="https://example.com"
                            className="field-input field-input-icon" />
                        </div>
                      </div>
                      <div className="field-group">
                        <label className="field-label">Phone</label>
                        <div className="field-wrap">
                          <PhoneIcon className="field-icon" />
                          <input type="tel" value={orgPhone} onChange={e => setOrgPhone(e.target.value)}
                            placeholder="+1 234 567 890"
                            className="field-input field-input-icon" />
                        </div>
                      </div>
                    </div>

                    <div className="field-group">
                      <label className="field-label">Address</label>
                      <div className="field-wrap">
                        <MapPinIcon className="field-icon" />
                        <input type="text" value={orgAddress} onChange={e => setOrgAddress(e.target.value)}
                          placeholder="123 Business St, City, Country"
                          className="field-input field-input-icon" />
                      </div>
                    </div>
                  </>
                )}
              </>
            )}

            {/* Error */}
            {error && (
              <div className="su-error">
                <ExclamationCircleIcon style={{ width: 16, height: 16 }} />
                <span>{error}</span>
              </div>
            )}

            {/* Submit */}
            <button type="submit" className="submit-btn" disabled={isLoading}>
              {isLoading
                ? <div className="btn-inner"><div className="spinner" /><span>Creating account…</span></div>
                : 'Create Account'}
            </button>
          </form>

          <p className="su-footer">
            Already have an account?{' '}
            <Link to="/login">Sign in</Link>
          </p>
        </div>
      </div>
    </>
  );
};

export default Signup;
