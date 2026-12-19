"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { Info, Sparkles, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import './Login.css';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    
    // State untuk Popup Informasi
    const [showNotice, setShowNotice] = useState(false);
    
    const router = useRouter();

    useEffect(() => {
        // Preloader 2 detik
        const timer = setTimeout(() => {
            setIsLoading(false);
            // Munculkan popup setelah preloader hilang
            setTimeout(() => setShowNotice(true), 500);
        }, 2000);
        return () => clearTimeout(timer);
    }, []);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        try {
            const response = await api.post('/auth/login', { email, password });
            localStorage.setItem('token', response.data.token);
            localStorage.setItem('role', response.data.role);
            localStorage.setItem('name', response.data.name);
            localStorage.setItem('id', response.data.id);
            localStorage.setItem('photo_url', response.data.photo_url);
            
            setIsLoading(true); 
            setTimeout(() => {
                router.push('/dashboard');
            }, 1000);

        } catch (err: any) {
            setError(err.response?.data?.message || 'Login gagal, cek email/password');
        }
    };

    return (
        <>
            {/* 1. PRELOADER */}
            <div className={`preloader-wrapper ${!isLoading ? 'fade-out' : ''}`}>
                <div className="preloader-content">
                    <img src="/dorokdok.png" alt="Dorokdok Logo" className="spinning-logo" />
                    <p className="loading-text">Menyiapkan Sistem...</p>
                </div>
            </div>

            {/* 2. POPUP INFORMASI MODERN */}
          
            <AnimatePresence>
                {showNotice && !isLoading && (
                    <motion.div 
                        initial={{ opacity: 0 }} 
                        animate={{ opacity: 1 }} 
                        exit={{ opacity: 0 }}
                        className="notice-overlay"
                    >
                        <motion.div 
                            initial={{ scale: 0.9, y: 20 }} 
                            animate={{ scale: 1, y: 0 }} 
                            exit={{ scale: 0.9, y: 20 }}
                            className="notice-card"
                        >
                            <button className="notice-close" onClick={() => setShowNotice(false)}>
                                <X size={20} />
                            </button>
                            
                            <div className="notice-icon">
                                <Sparkles size={32} className="text-orange-500" />
                            </div>
                            
                            <h2>Informasi Penting</h2>
                            
                            <div className="notice-content">
                                <p>
                                    Halo Pengunjung! Selamat datang di <strong>Preview Migrasi Proyek</strong>.
                                </p>

                                <p>
                                    Harap diperhatikan bahwa ini adalah hasil 
                                    <strong> migrasi ke Next.js</strong> yang di-deploy 
                                    melalui Vercel. Ini <strong>bukan source code asli</strong> 
                                    dari proyek tim kami.
                                </p>

                                <p>
                                    Karena batasan lingkungan Vercel (Serverless), 
                                    beberapa fitur seperti <em>Generate Insight Data Science</em> 
                                    mungkin akan mengalami <strong>Timeout (Gagal)</strong>.
                                </p>

                                {/* AKUN DEMO */}
                                <div className="demo-account">
                                    <h3>🔐 Akun Login Demo</h3>

                                    <div className="demo-account-item">
                                        <strong>Administrator</strong>
                                        <p>Email: fajar@dorokdok.com</p>
                                        <p>Password: password123</p>
                                    </div>

                                    <div className="demo-account-item">
                                        <strong>Karyawan</strong>
                                        <p>Email: budi@dorokdok.com</p>
                                        <p>Password: password123</p>
                                    </div>
                                </div>

                                <p className="notice-highlight">
                                    Aplikasi ini disiapkan sebagai <strong>sample UI/UX</strong> 
                                    untuk keperluan penilaian. Untuk pengalaman penuh, 
                                    kami sangat menyarankan Anda menjalankan versi 
                                    <strong> original</strong> proyek tersebut.
                                </p>
                            </div>
                            
                            <button 
                                className="notice-btn" 
                                onClick={() => setShowNotice(false)}
                            >
                                Saya Mengerti
                            </button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>


            {/* 3. HALAMAN LOGIN UTAMA */}
            <div className="login-page">
                <div className="bg-shape shape-1"></div>
                <div className="bg-shape shape-2"></div>
                
                <div className="login-card">
                    <div className="login-header">
                        <img src="/dorokdok.png" alt="Logo" className="small-logo" />
                        <h2>Selamat Datang</h2>
                        <p>Sistem Pembukuan Dorokdok Mega Rasa</p>
                    </div>

                    {error && <div className="error-alert">{error}</div>}
                    
                    <form onSubmit={handleLogin} className="login-form">
                        <div className="input-group">
                            <label>Email Address</label>
                            <input 
                                type="email" 
                                placeholder="nama@dorokdok.com" 
                                value={email}
                                onChange={(e) => setEmail(e.target.value)} 
                                required 
                            />
                        </div>
                        
                        <div className="input-group">
                            <label>Password</label>
                            <input 
                                type="password" 
                                placeholder="••••••••" 
                                value={password}
                                onChange={(e) => setPassword(e.target.value)} 
                                required 
                            />
                        </div>

                        <button type="submit" className="btn-login">
                            Masuk ke Sistem
                        </button>
                    </form>
                </div>
            </div>
        </>
    );
}