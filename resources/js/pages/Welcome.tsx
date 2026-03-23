import { useForm, Head } from '@inertiajs/react';
import { FormEventHandler, useState, useEffect } from 'react';
import { Shield, Target, Zap, ChevronRight, Fingerprint, Radio } from 'lucide-react';

interface WelcomeProps {
    newRoomId: string;
}

export default function Welcome({ newRoomId }: WelcomeProps) {
    const [mode, setMode] = useState<'JOIN' | 'CREATE'>('JOIN');
    const [mounted, setMounted] = useState(false);
    
    useEffect(() => setMounted(true), []);

    const { data, setData, post, processing, errors, clearErrors } = useForm({
        nickname: '',
        room_id: '',
    });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post('/join'); 
    };

    const handleModeSwitch = (newMode: 'JOIN' | 'CREATE') => {
        setMode(newMode);
        clearErrors();
        setData('room_id', newMode === 'CREATE' ? newRoomId : '');
    };

    return (
        <div className="relative min-h-screen flex items-center justify-center p-6 bg-[#050505] text-white selection:bg-emerald-500/40 overflow-hidden font-sans">
            <Head title="INTRIK // Access Point" />

            {/* --- CINEMATIC BACKGROUND --- */}
            <div className="absolute inset-0 z-0">
                {/* Noise Texture Overlay */}
                <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[url('https://grainy-gradients.vercel.app/noise.svg')]"></div>
                
                {/* Animated Gradient Glow */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-emerald-500/10 rounded-full blur-[120px] animate-pulse"></div>
                
                {/* Background Image with Parallax-like scale */}
                <img 
                    src="/images/bg.png" 
                    alt="" 
                    className="w-full h-full object-cover opacity-20 scale-110 transition-transform duration-[20s] ease-linear"
                    style={{ transform: mounted ? 'scale(1)' : 'scale(1.1)' }}
                />
                
                {/* Grid System */}
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:64px_64px]"></div>
            </div>

            <div className={`w-full max-w-[440px] relative z-10 transition-all duration-1000 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-12'}`}>
                
                {/* LOGO SECTION */}
                <div className="mb-10 text-center">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 mb-6 shadow-[0_0_30px_rgba(16,185,129,0.3)] rotate-3 hover:rotate-0 transition-transform duration-500">
                        <Shield size={32} strokeWidth={2.5} className="text-black" />
                    </div>
                    <h1 className="text-6xl font-black tracking-tighter italic">
                        INTRIK<span className="text-emerald-500">.</span>
                    </h1>
                    <p className="text-zinc-500 text-xs font-bold tracking-[0.3em] uppercase mt-2">Neural Link Established</p>
                </div>

                {/* MAIN CARD */}
                <div className="bg-zinc-900/50 backdrop-blur-xl border border-white/10 rounded-[2.5rem] p-2 shadow-2xl">
                    <div className="bg-black/40 rounded-[2.2rem] p-6 border border-white/5">
                        
                        {/* SELECTOR */}
                        <div className="flex p-1 bg-zinc-800/50 rounded-2xl mb-8 border border-white/5">
                            {(['JOIN', 'CREATE'] as const).map((m) => (
                                <button
                                    key={m}
                                    onClick={() => handleModeSwitch(m)}
                                    className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-bold tracking-wider transition-all duration-300 ${
                                        mode === m ? 'bg-emerald-500 text-black shadow-lg' : 'text-zinc-400 hover:text-white'
                                    }`}
                                >
                                    {m === 'JOIN' ? <Radio size={14} /> : <Zap size={14} />}
                                    {m} MISSION
                                </button>
                            ))}
                        </div>

                        <form onSubmit={submit} className="space-y-6">
                            {/* NICKNAME INPUT */}
                            <div className="space-y-2">
                                <label className="flex items-center gap-2 px-1 text-[10px] font-black uppercase text-zinc-500 tracking-widest">
                                    <Fingerprint size={12} className="text-emerald-500" />
                                    Agent Codename
                                </label>
                                <input
                                    type="text"
                                    value={data.nickname}
                                    onChange={e => setData('nickname', e.target.value)}
                                    placeholder="Enter Alias..."
                                    className="w-full bg-zinc-800/30 border border-white/5 text-white px-5 py-4 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500/50 transition-all placeholder:text-zinc-700 text-lg font-medium"
                                />
                            </div>

                            {/* ROOM ID INPUT */}
                            <div className="space-y-2">
                                <label className="flex items-center gap-2 px-1 text-[10px] font-black uppercase text-zinc-500 tracking-widest">
                                    <Target size={12} className="text-emerald-500" />
                                    {mode === 'CREATE' ? 'Assigned Frequency' : 'Target Frequency'}
                                </label>
                                <div className="relative group">
                                    <input
                                        type="text"
                                        value={data.room_id}
                                        onChange={e => setData('room_id', e.target.value.toUpperCase())}
                                        readOnly={mode === 'CREATE'}
                                        placeholder="0000"
                                        className={`w-full px-5 py-4 rounded-2xl text-2xl font-mono font-black tracking-[0.5em] text-center border transition-all outline-none ${
                                            mode === 'CREATE' 
                                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' 
                                            : 'bg-zinc-800/30 border-white/5 text-white focus:border-emerald-500/50'
                                        }`}
                                    />
                                    {mode === 'CREATE' && (
                                        <div className="absolute right-4 top-1/2 -translate-y-1/2 flex h-2 w-2">
                                            <span className="animate-ping absolute h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                            <span className="relative rounded-full h-2 w-2 bg-emerald-500"></span>
                                        </div>
                                    )}
                                </div>
                                {errors.nickname && <p className="text-red-400 text-[10px] font-bold mt-2 animate-bounce">! {errors.nickname}</p>}
                            </div>

                            {/* SUBMIT */}
                            <button
                                type="submit"
                                disabled={processing}
                                className="group relative w-full h-16 bg-white hover:bg-emerald-400 disabled:bg-zinc-700 text-black rounded-2xl font-black uppercase tracking-[0.2em] transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] overflow-hidden"
                            >
                                <div className="relative z-10 flex items-center justify-center gap-2">
                                    {processing ? 'Connecting...' : 'Initialize'}
                                    <ChevronRight size={18} className="group-hover:translate-x-1 transition-transform" />
                                </div>
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:animate-[shimmer_1.5s_infinite]"></div>
                            </button>
                        </form>
                    </div>
                </div>

                {/* SYSTEM STATUS */}
                <div className="mt-8 flex items-center justify-between px-6">
                    <div className="flex items-center gap-4">
                        <div className="flex flex-col">
                            <span className="text-[8px] text-zinc-600 uppercase font-black tracking-tighter">Latency</span>
                            <span className="text-[10px] text-emerald-500/80 font-mono">24ms</span>
                        </div>
                        <div className="w-[1px] h-4 bg-zinc-800"></div>
                        <div className="flex flex-col">
                            <span className="text-[8px] text-zinc-600 uppercase font-black tracking-tighter">Encryption</span>
                            <span className="text-[10px] text-zinc-400 font-mono">AES-256</span>
                        </div>
                    </div>
                    <span className="text-[10px] font-black text-zinc-700 tracking-widest uppercase">Intrik OS v2.6.0</span>
                </div>
            </div>

            <style dangerouslySetInnerHTML={{ __html: `
                @keyframes shimmer {
                    100% { transform: translateX(100%); }
                }
            `}} />
        </div>
    );
}