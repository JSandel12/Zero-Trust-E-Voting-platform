import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Vote as VoteIcon, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { blind, unblind, getRandomBigInt } from '@/utils/crypto-utils';

const candidates = [
  { id: '1', name: 'Alice Johnson', party: 'Security Party', bio: 'Expert in cryptographic protocols and privacy.' },
  { id: '2', name: 'Bob Smith', party: 'Privacy Collective', bio: 'Champion of digital rights and anonymity.' },
  { id: '3', name: 'Charlie Davis', party: 'Integrity Alliance', bio: 'Specialist in distributed ledger transparency.' },
];

const VotingPage = () => {
  const [selectedCandidate, setSelectedCandidate] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1); // 1: Choose, 2: Cryptography, 3: Success
  const [error, setError] = useState('');
  const [publicKey, setPublicKey] = useState<{ e: string, n: string } | null>(null);
  const [isClosed, setIsClosed] = useState(false);
  const navigate = useNavigate();
  
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fetchKey = async () => {
      try {
        const res = await axios.get('http://localhost:8000/api/v1/public-key');
        setPublicKey(res.data);
      } catch (err) {
        setError('Could not connect to Identity Service');
      }
    };
    const fetchElectionStatus = async () => {
      try {
        const res = await axios.get('http://localhost:8081/api/v1/election-status');
        setIsClosed(res.data.is_closed);
      } catch (err) {
        console.error('Could not fetch election status');
      }
    };
    fetchKey();
    fetchElectionStatus();
  }, []);

  const handleVote = async () => {
    if (!selectedCandidate || !publicKey) return;
    
    setLoading(true);
    setError('');
    try {
      setStep(2);
      // 1. Generate unique vote token: Candidate + 256-bit Random Nonce
      const nonce = Array.from(window.crypto.getRandomValues(new Uint8Array(32)))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
      
      const voteData = `${selectedCandidate}:${nonce}`;
      // Create a large unique number from the vote data
      const encoder = new TextEncoder();
      const data = encoder.encode(voteData);
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const m = BigInt('0x' + hashArray.map(b => b.toString(16).padStart(2, '0')).join(''));

      const r = getRandomBigInt(BigInt(publicKey.n));
      const e = BigInt(publicKey.e);
      const n = BigInt(publicKey.n);

      // 2. Blind the message: m' = (m * r^e) mod n
      const mPrime = blind(m, r, e, n);

      // 3. Request Signature (s') from Identity Service
      const token = localStorage.getItem('token');
      const sigRes = await axios.post('http://localhost:8000/api/v1/request-signature', {
        blinded_token: mPrime.toString(),
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const sPrime = BigInt(sigRes.data.signature);

      // 4. Unblind the signature: s = (s' * r^-1) mod n
      const s = unblind(sPrime, r, n);

      // 5. Submit to Ballot Box (discarding ID/token session)
      // In a real app, the client would disconnect and reconnect from a new IP/session
      await axios.post('http://localhost:8081/api/v1/submit-vote', {
        token: m.toString(),
        signature: s.toString(),
        candidate: selectedCandidate
      });

      setStep(3);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Voting failed. Have you already voted?');
      setStep(1);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div ref={containerRef} className="max-w-7xl mx-auto space-y-12 px-6">
      {step === 1 && (
        <>
          <div className="text-center space-y-4">
            <h1 className="text-5xl font-bold tracking-tight gradient-text">Cast Your Ballot</h1>
            <p className="text-muted-foreground text-lg font-medium">Select a candidate to proceed with zero-trust encryption.</p>
          </div>

          {error && (
            <div className="bg-destructive/10 border border-destructive/20 text-destructive p-6 rounded-3xl flex items-center gap-4 max-w-2xl mx-auto">
              <AlertTriangle size={24} />
              <p className="font-semibold">{error}</p>
            </div>
          )}

          {isClosed && (
            <div className="bg-destructive/15 border border-destructive/30 text-destructive p-6 rounded-[32px] flex items-center gap-6 max-w-2xl mx-auto animate-pulse shadow-xl shadow-destructive/5">
              <AlertTriangle size={36} className="flex-shrink-0" />
              <div className="text-left">
                <h4 className="font-bold text-lg">Ballot Box Sealed</h4>
                <p className="text-sm opacity-80 leading-relaxed mt-0.5">
                  The Electoral Authority has officially closed and finalized this election. No further ballots can be cast or registered.
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-row flex-nowrap justify-center gap-5 pt-6 px-4 mb-12 w-full overflow-x-auto pb-8 scrollbar-hide">
            {candidates.map((candidate) => (
              <Card 
                key={candidate.id}
                onClick={() => !isClosed && setSelectedCandidate(candidate.name)}
                className={`cursor-pointer transition-all duration-300 relative flex-shrink-0 overflow-hidden rounded-[40px] p-2 w-[280px] border-2 ${
                  selectedCandidate === candidate.name 
                    ? 'bg-primary/20 border-primary shadow-[0_0_40px_rgba(0,113,227,0.3)] scale-[1.03] z-10' 
                    : 'bg-[#1c1c1e] border-white/10 hover:border-primary/50 hover:bg-[#252528] shadow-2xl hover:scale-[1.02]'
                }`}
              >
                <CardHeader className="pb-4">
                  <CardTitle className="text-2xl font-bold tracking-tight">{candidate.name}</CardTitle>
                  <CardDescription className="text-primary font-bold uppercase text-xs tracking-widest">{candidate.party}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="w-full aspect-[4/3] bg-black/40 rounded-3xl flex items-center justify-center text-primary/20 group">
                    <VoteIcon size={80} className="group-hover:scale-110 transition-transform duration-500" />
                  </div>
                  <p className="text-sm text-muted-foreground leading-relaxed font-medium">{candidate.bio}</p>
                </CardContent>
                {selectedCandidate === candidate.name && (
                  <div className="absolute top-8 right-8 text-primary animate-in zoom-in duration-300">
                    <CheckCircle2 size={32} />
                  </div>
                )}
              </Card>
            ))}
          </div>

          <div className="flex justify-center">
            <Button
              disabled={!selectedCandidate || loading || isClosed}
              onClick={handleVote}
              className="bg-white text-black h-16 px-12 rounded-full text-xl font-bold shadow-2xl shadow-white/5 hover:scale-105 active:scale-95 transition-all apple-button disabled:opacity-20"
            >
              {loading ? 'Encrypting...' : 'Review & Cast Vote'}
            </Button>
          </div>
        </>
      )}

      {step === 2 && (
        <div className="max-w-2xl mx-auto text-center space-y-12 py-20">
          <div className="relative inline-block">
            <div className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
            <div className="relative bg-primary/10 p-10 rounded-full">
              <ShieldCheck className="text-primary" size={80} />
            </div>
          </div>
          <div className="space-y-4">
            <h2 className="text-4xl font-bold tracking-tight">Protecting Your Identity</h2>
            <p className="text-muted-foreground text-lg leading-relaxed">
              Generating David Chaum's RSA Blind Signature.<br />
              Your vote is being mathematically disconnected from your identity...
            </p>
          </div>
          <div className="flex justify-center gap-2">
            {[1, 2, 3].map(i => (
              <div key={i} className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="max-w-2xl mx-auto text-center space-y-10 py-20 animate-in fade-in zoom-in duration-700">
          <div className="bg-emerald-500/10 p-10 rounded-full inline-block">
            <CheckCircle2 className="text-emerald-400" size={80} />
          </div>
          <div className="space-y-4">
            <h2 className="text-5xl font-bold tracking-tight">Ballot Submitted</h2>
            <p className="text-muted-foreground text-xl">
              Your vote for <span className="text-white font-bold">{selectedCandidate}</span> has been cast anonymously.<br />
              The integrity of the ledger is now being updated.
            </p>
          </div>
          <div className="pt-8 flex flex-col gap-4 items-center">
            <Button 
              onClick={() => navigate('/audit')}
              className="bg-white text-black h-14 px-10 rounded-full font-bold text-lg apple-button"
            >
              Verify on Public Ledger
            </Button>
            <p className="text-xs text-muted-foreground opacity-50 uppercase tracking-widest">Hash Chain Sequential ID: #9841</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default VotingPage;
