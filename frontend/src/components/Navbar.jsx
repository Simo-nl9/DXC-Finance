import { Link, useLocation } from 'react-router-dom'
import { useLogout } from '../hooks/useLogout'
import { useAuthContext } from '../hooks/useAuthContext'
import { useState, useEffect, useRef } from 'react'
import logo from '../photos/dxc-logo.jpg'
import {
  HomeIcon,
  ChartBarIcon,
  UsersIcon,
  CloudArrowUpIcon,
  BuildingOfficeIcon,
  ArrowRightOnRectangleIcon,
  ChevronDownIcon,
  Bars3Icon,
  XMarkIcon,
} from '@heroicons/react/24/outline'

const Navbar = () => {
  const { logout } = useLogout()
  const { user } = useAuthContext()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const userMenuRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogout = async () => {
    await logout()
    setMobileMenuOpen(false)
    setUserMenuOpen(false)
  }

  const canAccessUsersPage = () => ['superadmin', 'admin'].includes(user?.role)
  const canUpload = () => user?.role !== 'viewer' && user?.role !== 'superadmin'
  const canAccessStatistics = () => ['accountant', 'admin'].includes(user?.role)

  const navItems = [
    { name: 'Dashboard',  path: '/',           icon: HomeIcon,          show: true },
    { name: 'Upload',     path: '/upload',      icon: CloudArrowUpIcon,  show: canUpload() },
  ].filter(i => i.show)

  const isActive = (path) =>
    location.pathname === path || (path !== '/' && location.pathname.startsWith(path))

  const getUserInitials = () => {
    if (user?.name)  return user.name.charAt(0).toUpperCase()
    if (user?.email) return user.email.charAt(0).toUpperCase()
    return 'U'
  }

  const getOrgIconUrl = () => {
    if (user?.organization?.iconPath) {
      return `${import.meta.env.VITE_API_URL || ''}/${user.organization.iconPath}`
    }
    return null
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Barlow:wght@600;700;800&family=Inter:wght@400;500&display=swap');

        .nav-root {
          position: sticky;
          top: 0;
          z-index: 100;
          background: rgba(245,240,235,0.82);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border-bottom: 1px solid rgba(255,255,255,0.7);
          box-shadow:
            0 1px 3px rgba(0,0,0,0.04),
            0 4px 16px rgba(0,0,0,0.06);
          font-family: 'Inter', sans-serif;
          overflow: visible;
        }

        /* subtle blob accents inside the navbar itself */
        .nav-blob {
          position: absolute;
          border-radius: 50%;
          filter: blur(40px);
          pointer-events: none;
          z-index: 0;
        }
        .nav-blob-left  { width:280px;height:80px; background:radial-gradient(ellipse,rgba(248,135,90,.35) 0%,transparent 70%); top:-20px;left:-40px; }
        .nav-blob-right { width:280px;height:80px; background:radial-gradient(ellipse,rgba(115,150,223,.35) 0%,transparent 70%); top:-20px;right:-40px; }

        .nav-inner {
          position: relative;
          z-index: 1;
          max-width: 1200px;
          margin: 0 auto;
          padding: 0 24px;
          height: 64px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
        }

        /* ── Logo ── */
        .nav-logo {
          display: flex;
          align-items: center;
          gap: 10px;
          text-decoration: none;
          flex-shrink: 0;
        }
        .nav-logo img { height: 26px; width: auto; object-fit: contain; }
        .nav-logo-text {
          font-family: 'Barlow', sans-serif;
          font-weight: 700;
          font-size: 15px;
          color: #1a1f36;
          letter-spacing: 0.01em;
        }

        /* ── Nav pills ── */
        .nav-pills {
          display: flex;
          align-items: center;
          gap: 2px;
          background: rgba(255,255,255,0.55);
          border: 1px solid rgba(255,255,255,0.8);
          border-radius: 14px;
          padding: 4px;
          box-shadow: 0 1px 4px rgba(0,0,0,0.06);
        }
        .nav-pill {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 7px 14px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 500;
          color: #6b7280;
          text-decoration: none;
          transition: all 0.18s;
          white-space: nowrap;
        }
        .nav-pill svg { width: 15px; height: 15px; }
        .nav-pill:hover {
          background: rgba(255,255,255,0.9);
          color: #1a1f36;
        }
        .nav-pill-active {
          background: #fff;
          color: #4a6bb5;
          font-weight: 600;
          box-shadow: 0 1px 4px rgba(0,0,0,0.08);
        }
        .nav-pill-active svg { color: #7396DF; }

        /* ── Right zone ── */
        .nav-right { display:flex; align-items:center; gap:12px; flex-shrink:0; }

        /* org badge */
        .org-badge {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 5px 12px 5px 8px;
          border-radius: 20px;
          background: rgba(255,255,255,0.65);
          border: 1px solid rgba(255,255,255,0.85);
          box-shadow: 0 1px 4px rgba(0,0,0,0.06);
          font-size: 12.5px;
          font-weight: 500;
          color: #374151;
        }
        .org-badge img { width: 20px; height: 20px; border-radius: 50%; object-fit: cover; }
        .org-icon-placeholder {
          width: 20px; height: 20px; border-radius: 50%;
          background: linear-gradient(135deg, rgba(115,150,223,.25), rgba(248,135,90,.25));
          display: flex; align-items: center; justify-content: center;
        }
        .org-icon-placeholder svg { width: 11px; height: 11px; color: #7396DF; }

        /* avatar button */
        .avatar-btn {
          display: flex;
          align-items: center;
          gap: 6px;
          background: none;
          border: none;
          cursor: pointer;
          padding: 2px;
        }
        .avatar-circle {
          width: 36px; height: 36px; border-radius: 50%;
          background: linear-gradient(135deg, #7396DF, #e8826a);
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 2px 8px rgba(115,150,223,0.35);
          font-family: 'Barlow', sans-serif;
          font-weight: 700; font-size: 14px; color: #fff;
          flex-shrink: 0;
        }
        .avatar-chevron {
          width: 14px; height: 14px; color: #9ca3af;
          transition: transform 0.18s;
        }
        .avatar-chevron.open { transform: rotate(180deg); }

        /* dropdown */
        .user-dropdown {
          position: absolute;
          top: calc(100% + 10px);
          right: 0;
          width: 220px;
          background: rgba(252,249,245,0.96);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid rgba(255,255,255,0.85);
          border-radius: 16px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.08), 0 16px 40px rgba(0,0,0,0.1);
          overflow: hidden;
          z-index: 200;
        }
        .dropdown-info { padding: 14px 16px; border-bottom: 1px solid rgba(0,0,0,0.06); }
        .dropdown-info-label { font-size: 10px; font-weight: 600; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.07em; margin: 0 0 3px; }
        .dropdown-info-email { font-size: 13px; font-weight: 500; color: #1a1f36; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .dropdown-logout {
          display: flex; align-items: center; gap: 10px;
          width: 100%; padding: 12px 16px;
          background: none; border: none; cursor: pointer;
          font-size: 13.5px; font-weight: 500; color: #dc2626;
          font-family: 'Inter', sans-serif;
          transition: background 0.15s;
        }
        .dropdown-logout:hover { background: rgba(220,38,38,0.06); }
        .dropdown-logout svg { width: 16px; height: 16px; color: #dc2626; }

        /* auth buttons */
        .btn-login {
          padding: 8px 16px; border-radius: 9px;
          font-size: 13px; font-weight: 500; font-family: 'Inter', sans-serif;
          color: #4a6bb5; text-decoration: none;
          border: 1.5px solid rgba(115,150,223,0.4);
          background: rgba(115,150,223,0.07);
          transition: all 0.18s;
        }
        .btn-login:hover { background: rgba(115,150,223,0.14); border-color: rgba(115,150,223,0.6); }

        .btn-signup {
          padding: 8px 18px; border-radius: 9px;
          font-family: 'Barlow', sans-serif; font-weight: 700;
          font-size: 13px; text-transform: uppercase; letter-spacing: 0.04em;
          color: #fff; text-decoration: none;
          background: linear-gradient(135deg, #7396DF, #e8826a);
          box-shadow: 0 3px 10px rgba(115,150,223,0.3);
          transition: all 0.18s;
        }
        .btn-signup:hover { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(115,150,223,0.4); }

        /* mobile hamburger */
        .mobile-btn {
          display: none;
          background: rgba(255,255,255,0.6);
          border: 1px solid rgba(255,255,255,0.85);
          border-radius: 9px;
          padding: 7px;
          cursor: pointer;
          color: #6b7280;
        }
        .mobile-btn svg { width: 20px; height: 20px; display: block; }

        /* mobile drawer */
        .mobile-drawer {
          border-top: 1px solid rgba(0,0,0,0.06);
          background: rgba(250,247,243,0.95);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          padding: 12px 16px 16px;
        }
        .mobile-pill {
          display: flex; align-items: center; gap: 10px;
          padding: 11px 14px; border-radius: 11px;
          font-size: 14px; font-weight: 500; color: #6b7280;
          text-decoration: none; transition: all 0.15s; margin-bottom: 2px;
        }
        .mobile-pill svg { width: 17px; height: 17px; }
        .mobile-pill:hover { background: rgba(255,255,255,0.8); color: #1a1f36; }
        .mobile-pill-active { background: rgba(115,150,223,0.1); color: #4a6bb5; font-weight: 600; }
        .mobile-pill-active svg { color: #7396DF; }

        .mobile-org {
          display: flex; align-items: center; gap: 8px;
          padding: 11px 14px; margin-top: 6px;
          border-top: 1px solid rgba(0,0,0,0.06);
          font-size: 13px; color: #9ca3af;
        }
        .mobile-org svg { width: 16px; height: 16px; }

        .mobile-logout {
          display: flex; align-items: center; gap: 10px;
          width: 100%; padding: 11px 14px; border-radius: 11px;
          background: none; border: none; cursor: pointer;
          font-size: 14px; font-weight: 500; color: #dc2626;
          font-family: 'Inter', sans-serif; margin-top: 4px;
          transition: background 0.15s;
        }
        .mobile-logout:hover { background: rgba(220,38,38,0.06); }
        .mobile-logout svg { width: 17px; height: 17px; }

        @media (max-width: 768px) {
          .nav-pills  { display: none; }
          .org-badge  { display: none; }
          .mobile-btn { display: flex; }
          .avatar-btn .avatar-chevron { display: none; }
        }
      `}</style>

      <header className="nav-root">
        {/* Subtle blob tints inside navbar */}
        <div className="nav-blob nav-blob-left" />
        <div className="nav-blob nav-blob-right" />

        <div className="nav-inner">

          {/* ── Logo ── */}
          <Link to="/" className="nav-logo">
            <img src={logo} alt="DXC Technologies" />
            <span className="nav-logo-text">Technologies</span>
          </Link>

          {/* ── Nav pills (desktop) ── */}
          {user && (
            <nav className="nav-pills">
              {navItems.map(item => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`nav-pill${isActive(item.path) ? ' nav-pill-active' : ''}`}
                >
                  <item.icon />
                  {item.name}
                </Link>
              ))}
            </nav>
          )}

          {/* ── Right zone ── */}
          <div className="nav-right">
            {user ? (
              <>
                {/* Org badge */}
                {user.organization && (
                  <div className="org-badge">
                    {getOrgIconUrl() ? (
                      <img src={getOrgIconUrl()} alt={user.organization.name} />
                    ) : (
                      <div className="org-icon-placeholder">
                        <BuildingOfficeIcon />
                      </div>
                    )}
                    {user.organization.name}
                  </div>
                )}

                {/* Avatar + dropdown */}
                <div style={{ position: 'relative' }} ref={userMenuRef}>
                  <button
                    className="avatar-btn"
                    onClick={() => setUserMenuOpen(o => !o)}
                  >
                    <div className="avatar-circle">{getUserInitials()}</div>
                    <ChevronDownIcon className={`avatar-chevron${userMenuOpen ? ' open' : ''}`} />
                  </button>

                  {userMenuOpen && (
                    <div className="user-dropdown">
                      <div className="dropdown-info">
                        <p className="dropdown-info-label">Signed in as</p>
                        <p className="dropdown-info-email">{user.email}</p>
                      </div>
                      <button className="dropdown-logout" onClick={handleLogout}>
                        <ArrowRightOnRectangleIcon />
                        Log out
                      </button>
                    </div>
                  )}
                </div>

                {/* Mobile hamburger */}
                <button className="mobile-btn" onClick={() => setMobileMenuOpen(o => !o)}>
                  {mobileMenuOpen ? <XMarkIcon /> : <Bars3Icon />}
                </button>
              </>
            ) : (
              <>
              </>
            )}
          </div>
        </div>

        {/* ── Mobile drawer ── */}
        {mobileMenuOpen && user && (
          <div className="mobile-drawer">
            {navItems.map(item => (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setMobileMenuOpen(false)}
                className={`mobile-pill${isActive(item.path) ? ' mobile-pill-active' : ''}`}
              >
                <item.icon />
                {item.name}
              </Link>
            ))}

            {user.organization && (
              <div className="mobile-org">
                {getOrgIconUrl()
                  ? <img src={getOrgIconUrl()} alt="" style={{ width: 16, height: 16, borderRadius: '50%', objectFit: 'cover' }} />
                  : <BuildingOfficeIcon />}
                {user.organization.name}
              </div>
            )}

            <button className="mobile-logout" onClick={handleLogout}>
              <ArrowRightOnRectangleIcon />
              Log out
            </button>
          </div>
        )}
      </header>
    </>
  )
}

export default Navbar
