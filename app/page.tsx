"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import './Login.css'; // Pastikan file CSS Login ada di folder app/ atau import dari global

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    
    const router = useRouter();

    useEffect(() => {
        const timer = setTimeout(() => {
            setIsLoading(false);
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
            <div className={`preloader-wrapper ${!isLoading ? 'fade-out' : ''}`}>
                <div className="preloader-content">
                    <img src="/dorokdok.png" alt="Dorokdok Logo" className="spinning-logo" />
                    <p className="loading-text">Menyiapkan Sistem...</p>
                </div>
            </div>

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