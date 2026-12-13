"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    LayoutDashboard, ArrowLeftRight, Bot, Users, MessagesSquare,
    UserCircle, LogOut, Moon, Sun, Menu, X
} from 'lucide-react';
import './Layout.css'; 

// 1. UBAH BASE URL KE PORT 3000
const API_BASE = 'http://localhost:3000';

const NAV = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/transactions', label: 'Transaksi', icon: ArrowLeftRight },
    { to: '/ai-assistant', label: 'AI Assistant', icon: Bot, adminOnly: true },
    { to: '/users', label: 'Kelola Karyawan', icon: Users, adminOnly: true },
    { to: '/community', label: 'Komunitas', icon: MessagesSquare },
    { to: '/profile', label: 'Profil Saya', icon: UserCircle },
];

export default function Layout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    
    const [role, setRole] = useState<string | null>(null);
    const [name, setName] = useState('Pengguna');
    const [currentUserPhoto, setCurrentUserPhoto] = useState<string | null>(null);
    const [imgError, setImgError] = useState(false);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [theme, setTheme] = useState('light');
    
    // 2. TAMBAHKAN STATE UNTUK TANGGAL
    const [todayLabel, setTodayLabel] = useState('');

    useEffect(() => {
        const savedRole = localStorage.getItem('role');
        const savedName = localStorage.getItem('name') || 'Pengguna';
        const savedPhoto = localStorage.getItem('photo_url');
        const savedTheme = localStorage.getItem('theme') || 'light';

        setRole(savedRole);
        setName(savedName);
        setTheme(savedTheme);

        if (savedPhoto && savedPhoto !== 'undefined' && savedPhoto !== 'null') {
            setCurrentUserPhoto(`${API_BASE}${savedPhoto}`);
        }

        // 3. PINDAHKAN NEW DATE KE DALAM SINI AGAR TIDAK ERROR
        setTodayLabel(new Date().toLocaleDateString('id-ID', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
        }));
    }, []);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    const toggleTheme = () => setTheme(theme === 'light' ? 'dark' : 'light');

    useEffect(() => {
        setIsSidebarOpen(false);
    }, [pathname]);

    const handleLogout = () => {
        localStorage.clear();
        router.push('/');
    };

    const items = NAV.filter(n => !n.adminOnly || role === 'admin');
    const current = NAV.find(n => pathname === n.to || pathname.startsWith(n.to + '/'));
    const pageTitle = current ? current.label : 'Dorokdok App';
    
    // BARIS new Date() YANG LAMA SUDAH DIHAPUS DARI SINI

    const initials = name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

    return (
        <div className="layout-container">
            {isSidebarOpen && (
                <div className="sidebar-overlay" onClick={() => setIsSidebarOpen(false)} />
            )}

            <aside className={`sidebar ${isSidebarOpen ? 'open' : ''}`}>
                <div className="sidebar-bg" aria-hidden="true">
                    <span className="sb-orb sb-orb-1" />
                    <span className="sb-orb sb-orb-2" />
                    <span className="sb-orb sb-orb-3" />
                    <span className="sb-grid" />
                </div>

                <div className="sidebar-inner">
                    <div className="brand">
                        <img src="/dorokdok.png" alt="Dorokdok" className="brand-img" />
                        <div className="brand-text">
                            <h2>Dorokdok<span>App</span></h2>
                            <small>Pembukuan UMKM</small>
                        </div>
                        <button className="mobile-close-btn" onClick={() => setIsSidebarOpen(false)}>
                            <X size={20} />
                        </button>
                    </div>

                    <nav>
                        {items.map(({ to, label, icon: Icon }) => {
                            const isActive = pathname === to || pathname.startsWith(to + '/');
                            return (
                                <Link key={to} href={to} title={label} className={isActive ? 'active' : ''}>
                                    <Icon size={19} strokeWidth={2} />
                                    <span>{label}</span>
                                </Link>
                            );
                        })}
                    </nav>

                    <button onClick={handleLogout} className="btn-logout" title="Logout">
                        <LogOut size={18} />
                        <span>Logout</span>
                    </button>
                </div>
            </aside>

            <div className="main-wrapper">
                <header className="topbar">
                    <div className="topbar-left">
                        <button className="mobile-menu-btn" onClick={() => setIsSidebarOpen(true)}>
                            <Menu size={24} />
                        </button>
                        <div className="topbar-title">
                            <h3>{pageTitle}</h3>
                            <p>{todayLabel}</p>
                        </div>
                    </div>

                    <div className="user-profile">
                        <button onClick={toggleTheme} className="theme-toggle" title="Ubah Tema">
                            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
                        </button>
                        <span className="topbar-divider" />
                        <Link href="/profile" className="profile-chip" title="Profil Saya">
                            <div className="profile-info">
                                <span className="profile-name">{name}</span>
                                <span className="badge">{role}</span>
                            </div>
                            <div className="avatar">
                                {currentUserPhoto && !imgError ? (
                                    <img src={currentUserPhoto} alt={name} onError={() => setImgError(true)} />
                                ) : (
                                    <span>{initials}</span>
                                )}
                                <i className="avatar-dot" />
                            </div>
                        </Link>
                    </div>
                </header>

                <main className="content-area">
                    {children}
                </main>
            </div>
        </div>
    );
}