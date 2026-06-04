import { useState, useRef } from 'react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, UserPlus } from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

const Register = () => {
  const [nationalId, setNationalId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const cardRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    gsap.from(cardRef.current, {
      y: 40,
      opacity: 0,
      duration: 1,
      ease: 'power4.out',
      delay: 0.1
    });
  }, { scope: cardRef });

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      await axios.post('http://localhost:8000/api/v1/auth/register', {
        national_id: nationalId,
        password: password,
      });
      setSuccess('Registration successful! Redirecting...');
      gsap.to(cardRef.current, {
        scale: 0.95,
        opacity: 0,
        duration: 0.5,
        delay: 1.5,
        ease: 'power2.inOut',
        onComplete: () => navigate('/login')
      });
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Registration failed');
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
            <CardTitle className="text-4xl font-bold tracking-tight">Create Identity</CardTitle>
            <CardDescription className="text-muted-foreground font-medium">
              Join the secure e-voting network.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-8 pt-0">
            {error && (
              <div className="bg-destructive/10 border border-destructive/20 text-destructive p-4 rounded-2xl mb-6 text-sm font-medium">
                {error}
              </div>
            )}
            {success && (
              <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-4 rounded-2xl mb-6 text-sm font-medium">
                {success}
              </div>
            )}
            <form onSubmit={handleRegister} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="national_id" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground ml-1">Voter ID</Label>
                <div className="relative">
                  <UserPlus className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
                  <Input
                    id="national_id"
                    type="text"
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value)}
                    className="bg-neutral-900/20 border-white/5 pl-12 h-14 rounded-2xl focus-visible:ring-primary transition-all text-base"
                    placeholder="ID-12345678"
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="password" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground ml-1">New Access Key</Label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="bg-neutral-900/20 border-white/5 pl-12 h-14 rounded-2xl focus-visible:ring-primary transition-all text-base"
                    placeholder="Create a strong key"
                    required
                  />
                </div>
              </div>
              <Button
                type="submit"
                disabled={loading}
                className="w-full h-14 bg-primary text-white font-bold rounded-2xl transition-all shadow-xl shadow-primary/10 active:scale-[0.98] mt-4 apple-button"
              >
                {loading ? 'Initializing...' : 'Register'}
              </Button>
            </form>
          </CardContent>
          <CardFooter className="pb-10 text-center text-xs text-muted-foreground flex flex-col gap-4">
            <p>By registering, you agree to the cryptographic protocol standards.</p>
            <Link to="/login" className="text-primary hover:underline font-semibold">Already have an ID? Sign in</Link>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
};

export default Register;
