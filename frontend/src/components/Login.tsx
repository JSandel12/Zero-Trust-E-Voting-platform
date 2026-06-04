import { useState, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { Lock, User } from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

const Login = () => {
  const [nationalId, setNationalId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const cardRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    gsap.from(cardRef.current, {
      y: 40,
      opacity: 0,
      duration: 1,
      ease: 'power4.out',
      delay: 0.2
    });
  }, { scope: cardRef });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await axios.post('http://localhost:8000/api/v1/auth/login', {
        national_id: nationalId,
        password: password,
      });
      localStorage.setItem('token', response.data.access_token);
      navigate('/vote');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Login failed');
      gsap.to(cardRef.current, {
        x: 10,
        repeat: 3,
        yoyo: true,
        duration: 0.05,
        ease: 'power1.inOut',
        onComplete: () => gsap.to(cardRef.current, { x: 0 })
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex justify-center pt-10 px-6 w-full">
      <div
        ref={cardRef}
        className="w-[480px] min-w-[480px] bg-neutral-900/50 backdrop-blur-3xl rounded-[32px] border border-white/10 shadow-2xl overflow-hidden"
      >
        <Card className="bg-transparent border-none shadow-none rounded-none w-full">
          <CardHeader className="space-y-2 text-center pt-10 pb-6">
            <CardTitle className="text-4xl font-bold tracking-tight">Welcome Back</CardTitle>
            <CardDescription className="text-muted-foreground font-medium">
              Authorized personnel only.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-8 pt-0">
            {error && (
              <div className="bg-destructive/10 border border-destructive/20 text-destructive p-4 rounded-2xl mb-6 text-sm font-medium animate-in fade-in zoom-in duration-300">
                {error}
              </div>
            )}
            <form onSubmit={handleLogin} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="national_id" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground ml-1">Identity ID</Label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
                  <Input
                    id="national_id"
                    type="text"
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value)}
                    className="bg-neutral-900/20 border-white/5 pl-12 h-14 rounded-2xl focus-visible:ring-primary transition-all text-base placeholder:text-neutral-700"
                    placeholder="ID-12345678"
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="password" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground ml-1">Access Key</Label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="bg-neutral-900/20 border-white/5 pl-12 h-14 rounded-2xl focus-visible:ring-primary transition-all text-base placeholder:text-neutral-700"
                    placeholder="••••••••"
                    required
                  />
                </div>
              </div>
              <Button
                type="submit"
                disabled={loading}
                className="w-full h-14 bg-white hover:bg-neutral-200 text-black font-bold rounded-2xl transition-all shadow-xl shadow-white/5 active:scale-[0.98] mt-4 apple-button"
              >
                {loading ? 'Verifying...' : 'Sign In'}
              </Button>
            </form>
          </CardContent>
          <CardFooter className="pb-10 text-center text-xs text-muted-foreground flex flex-col gap-1">
            <p>RSA-2048 Secure Session</p>
            <p className="opacity-50">Zero-Link Encryption Active</p>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
};

export default Login;
