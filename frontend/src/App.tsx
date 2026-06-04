import { useEffect, useRef } from 'react';
import { Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';
import { Shield, Vote, ClipboardList, LogOut, ShieldCheck, Database, Lock as LockIcon } from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

import Login from './components/Login';
import Register from './components/Register';
import VotingPage from './components/VotingPage';
import Audit from './components/Audit';
import LiquidEther from './components/ui/LiquidEther';
import lockImg from './assets/Lock.png';

gsap.registerPlugin(useGSAP);

function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const token = localStorage.getItem('token');
  const mainRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);



  // Page transition effect
  useEffect(() => {
    gsap.fromTo(mainRef.current,
      { opacity: 0, y: 20 },
      { opacity: 1, y: 0, duration: 0.6, ease: 'expo.out' }
    );
  }, [location.pathname]);

  const logout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  const spotlightRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let rafId: number;
    const handleMouseMove = (e: MouseEvent) => {
      if (location.pathname === '/' && spotlightRef.current) {
        const rect = spotlightRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          if (spotlightRef.current) {
            spotlightRef.current.style.setProperty('--mouse-x', `${x}px`);
            spotlightRef.current.style.setProperty('--mouse-y', `${y}px`);
          }
        });
      }
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(rafId);
    };
  }, [location.pathname]);

  return (
    <div className="min-h-screen w-full text-foreground selection:bg-primary/30 relative overflow-x-hidden">
      {(!token || location.pathname === '/') && (
        <div className="fixed inset-0 z-0 pointer-events-none">
          <LiquidEther
            colors={['#0071e3']}
            mouseForce={25}
            cursorSize={100}
            resolution={0.3}
            autoSpeed={0.5}
            autoIntensity={2.0}
            iterationsPoisson={16}
            isBounce={false}
            autoDemo={true}
            isViscous={true}
            viscous={30}
            iterationsViscous={12}
            className="w-full h-full"
          />
        </div>
      )}


      <div className="relative z-10 flex flex-col min-h-screen">
        <nav ref={navRef} className="glass sticky top-6 z-50 px-6 py-2.5 flex justify-between items-center max-w-4xl mx-auto w-[calc(100%-2rem)] rounded-full border-white/5 shadow-2xl transition-all duration-300">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <Shield className="text-primary" size={20} />
            <span className="gradient-text">ZeroTrust Vote</span>
          </Link>
          <div className="flex gap-6 items-center font-medium text-xs">
            {token ? (
              <>
                <Link to="/vote" className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors">
                  <Vote size={15} /> Vote
                </Link>
                <Link to="/audit" className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors">
                  <ClipboardList size={15} /> Audit
                </Link>
                <button
                  onClick={logout}
                  className="bg-destructive/10 hover:bg-destructive/20 text-destructive px-3.5 py-1.5 rounded-full border border-destructive/20 flex items-center gap-1.5 transition-all text-[10px] font-bold apple-button"
                >
                  <LogOut size={12} /> Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="text-muted-foreground hover:text-foreground transition-colors">Sign In</Link>
                <Link to="/register" className="bg-white text-black px-4 py-1.5 rounded-full font-bold transition-all hover:bg-neutral-200 apple-button">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </nav>

        <main ref={mainRef} className="max-w-5xl mx-auto px-6 pt-28 pb-12 w-full">
          <Routes>
            <Route path="/" element={
              <>
                <div className="text-center py-16 relative min-h-[650px] overflow-hidden">
                  {/* The Anchored Spotlight Reveal (Tighter framing) */}
                  <div 
                    ref={spotlightRef}
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      maskImage: 'radial-gradient(circle, black 0%, transparent 60%)',
                      WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 60%)',
                      maskSize: '1000px 1000px',
                      WebkitMaskSize: '1000px 1000px',
                      maskRepeat: 'no-repeat',
                      WebkitMaskRepeat: 'no-repeat',
                      maskPosition: 'calc(var(--mouse-x, 0px) - 500px) calc(var(--mouse-y, 0px) - 500px)',
                      WebkitMaskPosition: 'calc(var(--mouse-x, 0px) - 500px) calc(var(--mouse-y, 0px) - 500px)',
                      willChange: 'mask-position'
                    }}
                  >
                    <div className="absolute inset-0 flex items-center justify-center -z-10">
                      <img 
                        src={lockImg} 
                        alt="Zero Trust Lock" 
                        className="w-[800px] h-[800px] object-contain opacity-80 animate-pulse-slow filter brightness-125 contrast-110"
                        style={{
                          maskImage: 'radial-gradient(circle, black 30%, transparent 70%)',
                          WebkitMaskImage: 'radial-gradient(circle, black 30%, transparent 70%)'
                        }}
                      />
                    </div>
                  </div>

                  <div className="relative z-10 flex flex-col items-center justify-start pt-12 min-h-[400px]">
                    <h1 className="text-7xl font-bold mb-8 tracking-tighter leading-tight">
                      Secure. Anonymous.<br />
                      <span className="text-muted-foreground">Mathematical Integrity.</span>
                    </h1>
                    <p className="text-xl text-muted-foreground max-w-2xl mx-auto mb-12 font-medium">
                      The next generation of e-voting. Powered by RSA Blind Signatures and Hash Chaining for absolute privacy.
                    </p>
                  </div>

                  <div className="flex gap-4 justify-center mt-12">
                    <Link to={token ? "/vote" : "/register"} className="bg-primary text-white px-10 py-4 rounded-full text-lg font-semibold transition-all hover:scale-105 active:scale-95 shadow-2xl shadow-primary/20 apple-button">
                      Join the Election
                    </Link>
                    <Link to="/audit" className="glass-light hover:bg-white/10 px-10 py-4 rounded-full text-lg font-semibold transition-all apple-button">
                      View Ledger
                    </Link>
                  </div>
                </div>

                {/* The Three Pillars Section */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 py-24 px-6 max-w-7xl mx-auto relative z-10">
                  <div className="glass-light border-white/5 p-8 rounded-[32px] space-y-4 hover:border-primary/30 transition-all duration-500 group">
                    <div className="w-14 h-14 bg-primary/20 rounded-2xl flex items-center justify-center text-primary mb-6 group-hover:scale-110 transition-transform">
                      <ShieldCheck size={32} />
                    </div>
                    <h3 className="text-2xl font-bold tracking-tight">Identity Privacy</h3>
                    <p className="text-muted-foreground leading-relaxed">
                      Using RSA Blind Signatures, the Identity Service authorizes your vote without ever seeing who you chose. 
                    </p>
                  </div>

                  <div className="glass-light border-white/5 p-8 rounded-[32px] space-y-4 hover:border-primary/30 transition-all duration-500 group">
                    <div className="w-14 h-14 bg-purple-500/20 rounded-2xl flex items-center justify-center text-purple-400 mb-6 group-hover:scale-110 transition-transform">
                      <Database size={32} />
                    </div>
                    <h3 className="text-2xl font-bold tracking-tight">Public Ledger</h3>
                    <p className="text-muted-foreground leading-relaxed">
                      Every ballot is cryptographically chained to the previous one. A single character change breaks the entire chain.
                    </p>
                  </div>

                  <div className="glass-light border-white/5 p-8 rounded-[32px] space-y-4 hover:border-primary/30 transition-all duration-500 group">
                    <div className="w-14 h-14 bg-emerald-500/20 rounded-2xl flex items-center justify-center text-emerald-400 mb-6 group-hover:scale-110 transition-transform">
                      <LockIcon size={32} />
                    </div>
                    <h3 className="text-2xl font-bold tracking-tight">Zero-Trust Audit</h3>
                    <p className="text-muted-foreground leading-relaxed">
                      Verify the mathematical integrity of the entire election locally in your browser. Trust the math, not the admin.
                    </p>
                  </div>
                </div>

                {/* How it Works / Technology Deep Dive */}
                <div className="py-24 px-6 max-w-7xl mx-auto relative z-10">
                  <div className="glass-light border-white/5 rounded-[40px] overflow-hidden p-12 flex flex-col md:flex-row items-center gap-12 text-left">
                    <div className="flex-1 space-y-6">
                      <div className="inline-block px-4 py-1.5 bg-primary/10 border border-primary/20 rounded-full text-primary text-sm font-bold tracking-wider uppercase">
                        The Cryptographic Engine
                      </div>
                      <h2 className="text-5xl font-bold tracking-tight leading-tight">
                        Mathematical proof of <br/>
                        election integrity.
                      </h2>
                      <p className="text-lg text-muted-foreground">
                        Our system utilizes a sequential SHA-256 hash chain. Every vote effectively secures all votes that came before it, creating an immutable history that can be verified by any citizen with a browser.
                      </p>
                      <div className="space-y-4 pt-4">
                        <div className="flex items-start gap-4">
                          <div className="mt-1 p-1 bg-emerald-500/20 rounded-full text-emerald-400">
                            <ShieldCheck size={16} />
                          </div>
                          <div>
                            <h4 className="font-bold">Collision-Resistant Tokens</h4>
                            <p className="text-sm text-muted-foreground">256-bit high-entropy nonces prevent any two votes from ever overlapping.</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-4">
                          <div className="mt-1 p-1 bg-emerald-500/20 rounded-full text-emerald-400">
                            <ShieldCheck size={16} />
                          </div>
                          <div>
                            <h4 className="font-bold">Decoupled Architecture</h4>
                            <p className="text-sm text-muted-foreground">Separate Identity and Ballot services ensure your persona is never linked to your choice.</p>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex-1 relative group w-full">
                      <div className="absolute inset-0 bg-primary/20 blur-[100px] rounded-full group-hover:bg-primary/30 transition-colors" />
                      <div className="relative glass-light border-white/10 p-8 rounded-3xl font-mono text-sm space-y-4 shadow-2xl">
                        <div className="flex justify-between items-center border-b border-white/5 pb-2">
                          <span className="text-primary font-bold">SHA-256 CHAIN</span>
                          <span className="text-[10px] text-muted-foreground tracking-widest uppercase">VERIFIED</span>
                        </div>
                        <div className="space-y-3 opacity-80">
                          <div className="p-3 bg-white/5 rounded-lg border border-white/5">
                            <div className="text-[10px] text-muted-foreground mb-1">BLOCK_HASH_04</div>
                            <div className="truncate text-primary">5c7f7ab8c68c9a180cbab9c9a64f1311...</div>
                          </div>
                          <div className="p-3 bg-white/5 rounded-lg border border-white/5">
                            <div className="text-[10px] text-muted-foreground mb-1">BLOCK_HASH_05</div>
                            <div className="truncate text-emerald-400">f921e4ee18d412c28f857fe1d6bd438ba...</div>
                          </div>
                          <div className="p-3 bg-white/5 rounded-lg border border-primary/30 shadow-[0_0_20px_rgba(0,113,227,0.2)]">
                            <div className="text-[10px] text-primary mb-1 tracking-widest">MINING_NEXT_BLOCK...</div>
                            <div className="truncate text-primary animate-pulse">0x8a77de41e2caafe3bc301696c8a77...</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            } />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/vote" element={<VotingPage />} />
            <Route path="/audit" element={<Audit />} />
          </Routes>
        </main>

        <footer className="py-20 text-center text-muted-foreground text-sm border-t border-white/5 mx-6">
          <p>© 2026 ZeroTrust E-Voting Platform. All rights reserved.</p>
          <p className="mt-2 opacity-50">Designed for the future of democracy.</p>
        </footer>
      </div>
    </div>
  );
}

export default App;
