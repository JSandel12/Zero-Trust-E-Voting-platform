import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import {
  ShieldCheck, ShieldAlert, Database, RefreshCw, Lock,
  Link as LinkIcon, AlertCircle, Hash, Search, Copy, Check,
  ChevronLeft, ChevronRight
} from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { sha256, buildLocalMerkleTree, verifyConsistencyProof } from '@/utils/crypto-utils';
import { Input } from '@/components/ui/input';

interface VoteRecord {
  id: number;
  token: string;
  candidate: string;
  previous_hash: string;
  current_hash: string;
}

const CopyButton = ({ value }: { value: string }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={handleCopy}
      className="ml-2 p-1 hover:bg-white/10 rounded-md transition-colors group/copy"
      title="Copy full value"
    >
      {copied ? (
        <Check size={12} className="text-emerald-400" />
      ) : (
        <Copy size={12} className="text-muted-foreground group-hover/copy:text-primary transition-colors" />
      )}
    </button>
  );
};

const getPayloadFromToken = (token: string | null) => {
  if (!token) return null;
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));
    return JSON.parse(jsonPayload);
  } catch (e) {
    return null;
  }
};

const Audit = () => {
  const [votes, setVotes] = useState<VoteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [isValid, setIsValid] = useState<boolean | null>(null);
  const [fraudRow, setFraudRow] = useState<number | null>(null);
  const [merkleRoot, setMerkleRoot] = useState<string>('');
  const containerRef = useRef<HTMLDivElement>(null);

  // Pagination & Search state variables
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [searchTerm, setSearchTerm] = useState('');

  // Interactive Merkle Proof state variables
  const [selectedVoteForProof, setSelectedVoteForProof] = useState<VoteRecord | null>(null);
  const [activeVote, setActiveVote] = useState<VoteRecord | null>(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [proofVerificationSteps, setProofVerificationSteps] = useState<{
    level: number;
    hash: string;
    sibling: string;
    direction: 'left' | 'right';
    result: string;
  }[]>([]);
  const [proofVerified, setProofVerified] = useState<boolean | null>(null);
  const [hoveredNode, setHoveredNode] = useState<{ label: string, hash: string } | null>(null);
  const [anchors, setAnchors] = useState<{ id: number, tree_size: number, root_hash: string, created_at: string }[]>([]);
  const [officialRoot, setOfficialRoot] = useState<string>(() => {
    return localStorage.getItem('official_merkle_root') || '';
  });
  const [isCommittee] = useState<boolean>(() => {
    const token = localStorage.getItem('token');
    const payload = getPayloadFromToken(token);
    return payload ? !!payload.is_committee : false;
  });
  const [officialRootSize, setOfficialRootSize] = useState<number>(0);
  const [isConsistent, setIsConsistent] = useState<boolean | null>(null);
  const [timelineConsistent, setTimelineConsistent] = useState<boolean | null>(null);

  useGSAP(() => {
    if (!loading) {
      gsap.from('.audit-row', {
        opacity: 0,
        x: -20,
        stagger: 0.05,
        duration: 0.8,
        ease: 'power3.out'
      });
    }
  }, { scope: containerRef, dependencies: [loading] });

  useGSAP(() => {
    if (selectedVoteForProof) {
      setActiveVote(selectedVoteForProof);
      gsap.killTweensOf('.proof-visualizer-card');
      gsap.fromTo('.proof-visualizer-card', 
        { 
          opacity: 0, 
          y: -50, 
          scale: 0.95,
          filter: 'blur(8px)'
        }, 
        { 
          opacity: 1, 
          y: 0, 
          scale: 1,
          filter: 'blur(0px)',
          duration: 0.9, 
          ease: 'back.out(1.1)' 
        }
      );
    } else if (activeVote) {
      gsap.killTweensOf('.proof-visualizer-card');
      gsap.to('.proof-visualizer-card', {
        opacity: 0,
        y: -30,
        scale: 0.95,
        filter: 'blur(8px)',
        duration: 0.5,
        ease: 'power3.in',
        onComplete: () => {
          setActiveVote(null);
        }
      });
    }
  }, { scope: containerRef, dependencies: [selectedVoteForProof] });


  const fetchVotes = async () => {
    setLoading(true);
    setIsValid(null);
    setFraudRow(null);
    setSelectedVoteForProof(null);
    setProofVerified(null);
    try {
      const res = await axios.get('http://localhost:8081/api/v1/audit');
      const { votes: fetchedVotes, merkle_root } = res.data;
      setVotes(fetchedVotes);
      setMerkleRoot(merkle_root);
      verifyMerkleChain(fetchedVotes, merkle_root);

      // Synchronize election status from backend!
      const statusRes = await axios.get('http://localhost:8081/api/v1/election-status');
      const { official_root, official_root_size } = statusRes.data;
      setOfficialRoot(official_root);
      setOfficialRootSize(official_root_size || 0);
      if (official_root) {
        localStorage.setItem('official_merkle_root', official_root);
      } else {
        localStorage.removeItem('official_merkle_root');
      }

      // Fetch automatic GORM historical anchors
      try {
        const anchorsRes = await axios.get('http://localhost:8081/api/v1/anchors');
        const fetchedAnchors = anchorsRes.data || [];
        setAnchors(fetchedAnchors);

        // Verification of Timeline Consistency against GORM anchors:
        let timelineValid = true;
        for (const anchor of fetchedAnchors) {
          if (fetchedVotes.length >= anchor.tree_size) {
            const historicalLeaves = fetchedVotes.slice(0, anchor.tree_size).map((v: VoteRecord) => v.current_hash);
            const historicalTree = await buildLocalMerkleTree(historicalLeaves);
            const historicalRoot = historicalTree[historicalTree.length - 1][0];
            if (historicalRoot !== anchor.root_hash) {
              timelineValid = false;
              break;
            }
          }
        }
        setTimelineConsistent(timelineValid);
      } catch (anchorsErr) {
        console.error("Failed to fetch historical checkpoints", anchorsErr);
      }

      // If we have an official anchored root, verify consistency:
      if (official_root && official_root_size > 0) {
        if (fetchedVotes.length === official_root_size) {
          setIsConsistent(merkle_root === official_root);
        } else if (fetchedVotes.length > official_root_size) {
          try {
            const proofRes = await axios.get(`http://localhost:8081/api/v1/consistency-proof?old_size=${official_root_size}&new_size=${fetchedVotes.length}`);
            const { proof } = proofRes.data;
            const consistent = await verifyConsistencyProof(
              official_root_size,
              fetchedVotes.length,
              official_root,
              merkle_root,
              proof || []
            );
            setIsConsistent(consistent);
          } catch (proofErr) {
            console.error("Failed to verify consistency proof", proofErr);
            setIsConsistent(false);
          }
        } else {
          // Less votes than official anchored size -> Hacker deleted votes!
          setIsConsistent(false);
        }
      } else {
        setIsConsistent(null);
      }
    } catch (err) {
      console.error('Failed to fetch audit log');
    } finally {
      setLoading(false);
    }
  };

  const verifyMerkleChain = async (records: VoteRecord[], expectedRoot: string) => {
    if (records.length === 0) {
      setIsValid(true);
      return;
    }

    try {
      const localLeaves: string[] = [];

      for (const vote of records) {
        // Calculate leaf hash: SHA256(token + candidate)
        const data = vote.token + vote.candidate;
        const calculatedLeafHash = await sha256(data);

        if (calculatedLeafHash !== vote.current_hash) {
          setIsValid(false);
          setFraudRow(vote.id);
          return;
        }
        localLeaves.push(calculatedLeafHash);
      }

      // Reconstruct local Merkle Tree
      const tree = await buildLocalMerkleTree(localLeaves);
      const calculatedRoot = tree[tree.length - 1][0];

      if (calculatedRoot !== expectedRoot) {
        setIsValid(false);
        setFraudRow(records[records.length - 1].id);
        return;
      }

      setIsValid(true);
    } catch (err) {
      console.error('Failed to verify Merkle Tree', err);
      setIsValid(false);
    }
  };

  const handleVerifyProof = async (vote: VoteRecord) => {
    setActiveVote(vote);
    setSelectedVoteForProof(vote);
    setProofLoading(true);
    setProofVerificationSteps([]);
    setProofVerified(null);

    try {
      const res = await axios.get(`http://localhost:8081/api/v1/merkle-proof?token=${vote.token}`);
      const { proof, index } = res.data;

      const steps: {
        level: number;
        hash: string;
        sibling: string;
        direction: 'left' | 'right';
        result: string;
      }[] = [];
      let currentHash = vote.current_hash;
      let idx = index;

      for (let level = 0; level < proof.length; level++) {
        const sibling = proof[level] as string;
        const direction = idx % 2 === 0 ? 'right' : 'left';
        let combined = "";

        if (direction === 'right') {
          combined = currentHash + sibling;
        } else {
          combined = sibling + currentHash;
        }

        const nextHash = await sha256(combined);

        steps.push({
          level,
          hash: currentHash,
          sibling,
          direction,
          result: nextHash
        });

        currentHash = nextHash;
        idx = Math.floor(idx / 2);
      }

      setProofVerificationSteps(steps);
      setProofVerified(currentHash === merkleRoot);
    } catch (err) {
      console.error("Failed to generate proof", err);
    } finally {
      setProofLoading(false);
    }
  };

  useEffect(() => {
    fetchVotes();
  }, []);

  // Filter & Search Logic
  const filteredVotes = votes.filter(vote =>
    vote.token.toLowerCase().includes(searchTerm.toLowerCase()) ||
    vote.candidate.toLowerCase().includes(searchTerm.toLowerCase()) ||
    vote.id.toString().includes(searchTerm)
  );

  // Pagination math
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentVotes = filteredVotes.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(filteredVotes.length / itemsPerPage);

  const generateTreeData = () => {
    if (!proofVerificationSteps || proofVerificationSteps.length === 0) return null;
    
    const D = proofVerificationSteps.length;
    const W = 500;
    const H = 340;
    
    const nodes: { id: string; x: number; y: number; label: string; hash: string; type: 'target' | 'sibling' | 'intermediate' | 'root' }[] = [];
    const edges: { fromX: number; fromY: number; toX: number; toY: number; isActive: boolean }[] = [];
    
    const activeXCoords = new Array(D + 1);
    activeXCoords[D] = W / 2;
    
    nodes.push({
      id: `level-${D}-root`,
      x: W / 2,
      y: 40,
      label: "Sealed Root",
      hash: proofVerificationSteps[D - 1].result,
      type: 'root'
    });
    
    for (let i = D - 1; i >= 0; i--) {
      const step = proofVerificationSteps[i];
      const isRight = step.direction === 'right';
      const parentX = activeXCoords[i + 1];
      const parentY = 40 + (D - 1 - i) * (H - 80) / D;
      const currentY = 40 + (D - i) * (H - 80) / D;
      
      const offset = 100 * Math.pow(0.65, D - 1 - i);
      
      const activeX = isRight ? parentX - offset : parentX + offset;
      const siblingX = isRight ? parentX + offset : parentX - offset;
      
      activeXCoords[i] = activeX;
      
      const isActiveLeaf = i === 0;
      
      nodes.push({
        id: `level-${i}-active`,
        x: activeX,
        y: currentY,
        label: isActiveLeaf ? "Alice's Vote" : `Level ${i} Hash`,
        hash: step.hash,
        type: isActiveLeaf ? 'target' : 'intermediate'
      });
      
      nodes.push({
        id: `level-${i}-sibling`,
        x: siblingX,
        y: currentY,
        label: `Sibling S_${i + 1}`,
        hash: step.sibling,
        type: 'sibling'
      });
      
      edges.push({
        fromX: activeX,
        fromY: currentY,
        toX: parentX,
        toY: parentY,
        isActive: true
      });
      
      edges.push({
        fromX: siblingX,
        fromY: currentY,
        toX: parentX,
        toY: parentY,
        isActive: false
      });
    }
    
    return { nodes, edges };
  };

  return (
    <div ref={containerRef} className="space-y-12 pb-20">
      {/* Title & Action Section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div className="space-y-2">
          <h1 className="text-5xl font-bold tracking-tight gradient-text">Public Audit Ledger</h1>
          <p className="text-muted-foreground text-lg font-medium">Verify the mathematical integrity of every cast ballot using a Merkle Tree.</p>
        </div>
        <Button
          onClick={fetchVotes}
          disabled={loading}
          className="bg-primary text-white rounded-full px-8 h-12 font-bold apple-button"
        >
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Ledger
        </Button>
      </div>

      {/* Hero Alerts & Proof Interactive Visualizer Area (On Top of Table) */}
      <div className="space-y-6">
        {/* 1. Database Leaf Hash Tampering Alert Card */}
        {isValid === false && (
          <div className="bg-destructive/10 border border-destructive/20 text-destructive p-6 rounded-3xl flex items-center gap-6 animate-bounce">
            <AlertCircle size={40} className="flex-shrink-0 text-destructive animate-pulse" />
            <div>
              <h3 className="text-xl font-bold">Critical Security Alert: Fraud Detected</h3>
              <p className="font-medium opacity-80">The leaf hash mismatch has been detected at ballot record ID #{fraudRow}. This indicates database tampering.</p>
            </div>
          </div>
        )}

        {/* 2. Timeline Checkpoints Corruption Red Alert Card */}
        {timelineConsistent === false && (
          <div className="bg-destructive/10 border border-destructive/20 text-destructive p-6 rounded-[32px] flex items-center gap-6 animate-bounce">
            <AlertCircle size={40} className="flex-shrink-0 text-destructive animate-pulse" />
            <div>
              <h3 className="text-xl font-bold">🚨 Cryptographic Timeline Corruption Detected!</h3>
              <p className="font-medium opacity-80 mt-1">
                The current database records are mathematically inconsistent with the previously saved GORM historical checkpoints!
                This proves that a hacker has modified, added, or corrupted historical ballots AFTER they were officially recorded and sealed by the system.
              </p>
            </div>
          </div>
        )}

        {/* 3. Post-Election Tampering Red Alert Card */}
        {officialRoot && merkleRoot !== officialRoot && (
          <div className="bg-destructive/10 border border-destructive/20 text-destructive p-6 rounded-3xl flex items-center gap-6 animate-bounce">
            <AlertCircle size={40} className="flex-shrink-0 text-destructive animate-pulse" />
            <div>
              <h3 className="text-xl font-bold">🚨 Electoral Fraud Alert: Post-Election Corruption</h3>
              <p className="font-medium opacity-80 mt-1">
                The current Merkle Root has deviated from the official root signed by the Electoral Commission at election close. 
                This mathematically proves that database records have been modified post-election!
              </p>
              <p className="text-xs opacity-60 font-mono mt-2 break-all">
                Expected Official Anchor: {officialRoot}
              </p>
            </div>
          </div>
        )}

        {/* 4. Consistency Proof Red Alert Card */}
        {officialRoot && isConsistent === false && (
          <div className="bg-destructive/10 border border-destructive/20 text-destructive p-6 rounded-3xl flex items-center gap-6 animate-bounce">
            <AlertCircle size={40} className="flex-shrink-0 text-destructive animate-pulse" />
            <div>
              <h3 className="text-xl font-bold">🚨 Cryptographic Consistency Failure!</h3>
              <p className="font-medium opacity-80 mt-1">
                The Merkle Consistency Proof verification failed! The current state of the database is not a valid append-only extension of the official election records.
                This proves that historical votes have been altered, added, or deleted!
              </p>
            </div>
          </div>
        )}

        {/* 5. Interactive Verification Proof Steps Panel */}
        {activeVote && (
          <Card className="proof-visualizer-card glass border-white/5 p-6 rounded-[32px] overflow-hidden shadow-2xl relative opacity-0">
            <div className="flex justify-between items-start mb-6">
              <div className="space-y-1">
                <h3 className="text-lg font-bold">Interactive Merkle Proof Visualizer</h3>
                <p className="text-xs text-muted-foreground">Verifying Ballot Token inclusion for candidate: <span className="text-white font-bold">{activeVote.candidate}</span></p>
              </div>
              <button
                onClick={() => setSelectedVoteForProof(null)}
                className="text-xs font-bold bg-white/10 hover:bg-white/20 text-white rounded-full px-3 py-1 transition-all"
              >
                Close
              </button>
            </div>

            {proofLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2">
                <Database className="animate-spin text-primary" size={32} />
                <p className="text-sm font-medium text-muted-foreground">Generating proof path from Go backend...</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                {/* Left Column: Neon SVG Merkle Tree Diagram (col-span-7) */}
                <div className="lg:col-span-7 bg-black/45 border border-white/5 rounded-3xl p-6 flex flex-col justify-between relative overflow-hidden min-h-[440px]">
                  <div className="flex justify-between items-center mb-4 z-10">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                      Interactive Path Schematic
                    </span>
                    <span className="text-[9px] bg-primary/20 text-primary border border-primary/20 px-2.5 py-0.5 rounded-full font-bold">
                      HOVER NODES TO EXAMINE HASHES
                    </span>
                  </div>

                  {/* HUD Tooltip overlay */}
                  <div className="absolute top-14 left-6 right-6 bg-neutral-900/90 border border-white/10 p-3.5 rounded-2xl shadow-xl z-20 backdrop-blur-xl transition-all duration-200 min-h-[85px] flex flex-col justify-center">
                    {hoveredNode ? (
                      <div className="animate-in fade-in slide-in-from-top-2 duration-200">
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] uppercase tracking-wider font-bold text-primary">{hoveredNode.label}</span>
                          <button 
                            onClick={() => navigator.clipboard.writeText(hoveredNode.hash)}
                            className="text-[9px] uppercase font-bold text-muted-foreground hover:text-white flex items-center gap-1 transition-all"
                          >
                            Copy Hash
                          </button>
                        </div>
                        <p className="text-[10px] font-mono text-white mt-1 break-all select-all">{hoveredNode.hash}</p>
                      </div>
                    ) : (
                      <div className="text-center text-xs text-muted-foreground py-2 font-medium">
                        ✨ Hover over any node in the Merkle Tree below to examine its cryptographic SHA-256 state and copy it!
                      </div>
                    )}
                  </div>

                  {/* SVG Tree Canvas */}
                  <div className="w-full flex items-center justify-center mt-14">
                    {(() => {
                      const treeData = generateTreeData();
                      if (!treeData) return null;
                      
                      return (
                        <svg className="w-full max-w-[500px] h-[340px]" viewBox="0 0 500 340">
                          <defs>
                            {/* Neon Glow Filters */}
                            <filter id="neon-glow-primary" x="-20%" y="-20%" width="140%" height="140%">
                              <feGaussianBlur stdDeviation="6" result="blur" />
                              <feComposite in="SourceGraphic" in2="blur" operator="over" />
                            </filter>
                            <filter id="neon-glow-emerald" x="-20%" y="-20%" width="140%" height="140%">
                              <feGaussianBlur stdDeviation="6" result="blur" />
                              <feComposite in="SourceGraphic" in2="blur" operator="over" />
                            </filter>
                          </defs>

                          {/* Connections / Edges */}
                          {treeData.edges.map((edge, idx) => (
                            <path
                              key={`edge-${idx}`}
                              d={`M ${edge.fromX} ${edge.fromY} C ${edge.fromX} ${(edge.fromY + edge.toY) / 2}, ${edge.toX} ${(edge.fromY + edge.toY) / 2}, ${edge.toX} ${edge.toY}`}
                              fill="none"
                              stroke={edge.isActive ? "url(#active-line-gradient)" : "rgba(96, 165, 250, 0.35)"}
                              strokeWidth={edge.isActive ? 3 : 1.5}
                              strokeDasharray={edge.isActive ? "none" : "4 4"}
                              className={edge.isActive ? "stroke-emerald-500/50" : "stroke-blue-400/30"}
                              style={edge.isActive ? { filter: 'drop-shadow(0 0 4px rgba(52, 211, 153, 0.4))' } : {}}
                            />
                          ))}

                          {/* Linear Gradients */}
                          <defs>
                            <linearGradient id="active-line-gradient" x1="0%" y1="100%" x2="0%" y2="0%">
                              <stop offset="0%" stopColor="#10B981" stopOpacity="0.8" />
                              <stop offset="100%" stopColor="#6366F1" stopOpacity="0.8" />
                            </linearGradient>
                          </defs>

                          {/* Nodes */}
                          {treeData.nodes.map((node) => {
                            let strokeColor = "rgba(255,255,255,0.15)";
                            let fillColor = "#171717";
                            let radius = 13;

                            if (node.type === 'target') {
                              strokeColor = "#34D399";
                              fillColor = "rgba(16, 185, 129, 0.2)";
                              radius = 16;
                            } else if (node.type === 'sibling') {
                              strokeColor = "#60A5FA";
                              fillColor = "rgba(59, 130, 246, 0.15)";
                              radius = 13;
                            } else if (node.type === 'intermediate') {
                              strokeColor = "#818CF8";
                              fillColor = "rgba(99, 102, 241, 0.15)";
                              radius = 13;
                            } else if (node.type === 'root') {
                              strokeColor = "#FBBF24";
                              fillColor = "rgba(245, 158, 11, 0.25)";
                              radius = 18;
                            }

                            const isActiveHovered = hoveredNode?.hash === node.hash;

                            return (
                              <g 
                                key={node.id}
                                className="cursor-pointer group select-none"
                                onMouseEnter={() => setHoveredNode({ label: node.label, hash: node.hash })}
                                onMouseLeave={() => setHoveredNode(null)}
                              >
                                {/* Glowing halo when hovered */}
                                <circle
                                  cx={node.x}
                                  cy={node.y}
                                  r={radius + (isActiveHovered ? 6 : 4)}
                                  className="transition-all duration-300 opacity-0 group-hover:opacity-100"
                                  fill="none"
                                  stroke={strokeColor}
                                  strokeWidth={1}
                                  strokeDasharray="2 2"
                                />

                                {/* Main Node Circle */}
                                <circle
                                  cx={node.x}
                                  cy={node.y}
                                  r={radius}
                                  fill={fillColor}
                                  stroke={isActiveHovered ? "#FFFFFF" : strokeColor}
                                  strokeWidth={isActiveHovered ? 2.5 : 2}
                                  style={node.type === 'root' ? { filter: 'drop-shadow(0 0 6px rgba(245, 158, 11, 0.5))' } : node.type === 'target' ? { filter: 'drop-shadow(0 0 6px rgba(52, 211, 153, 0.5))' } : {}}
                                  className="transition-all duration-200"
                                />

                                {/* Internal Node dot for emphasis */}
                                <circle
                                  cx={node.x}
                                  cy={node.y}
                                  r={4}
                                  fill={isActiveHovered ? "#FFFFFF" : strokeColor}
                                  className="transition-all duration-200"
                                />

                                {/* Floating Label below Node */}
                                <text
                                  x={node.x}
                                  y={node.y + radius + 15}
                                  textAnchor="middle"
                                  fill={isActiveHovered ? "#FFFFFF" : "rgba(255,255,255,0.4)"}
                                  className="text-[9px] font-sans font-bold tracking-wider select-none uppercase pointer-events-none transition-all duration-200"
                                >
                                  {node.type === 'target' ? "YOUR VOTE" : node.type === 'root' ? "ROOT" : node.label.replace("Hash", "").replace("Sibling ", "")}
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                      );
                    })()}
                  </div>
                </div>

                {/* Right Column: Path Checklist & Verification Details (col-span-5) */}
                <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                      <div className="flex justify-between items-center text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                        <span>Ballot Data Source</span>
                        <span className="text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full text-[9px]">
                          Target Leaf
                        </span>
                      </div>
                      <p className="text-xs font-mono text-white break-all bg-black/30 p-2.5 rounded-xl border border-white/5">
                        {activeVote.current_hash}
                      </p>
                    </div>

                    <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                      Cryptographic Addition Proof Path
                    </p>

                    {/* Steps list */}
                    <div className="space-y-3 max-h-64 overflow-y-auto pr-1 scrollbar-thin">
                      {proofVerificationSteps.map((step, idx) => (
                        <div key={idx} className="flex gap-3 items-start relative">
                          <div className="w-6 h-6 rounded-full bg-primary/20 border border-primary/40 flex items-center justify-center text-[10px] font-bold text-primary flex-shrink-0">
                            {step.level}
                          </div>
                          <div className="flex-1 space-y-1.5 bg-neutral-900/60 p-3 rounded-2xl border border-white/5 text-[11px]">
                            <div className="flex justify-between text-[10px] text-muted-foreground font-semibold">
                              <span>Level {step.level} Math Node</span>
                              <span className="text-[8px] bg-primary/10 text-primary px-1.5 py-0.5 rounded uppercase font-bold">
                                Sibling {step.direction}
                              </span>
                            </div>
                            <div className="font-mono text-[9px] break-all opacity-80 space-y-0.5">
                              <p className="text-white truncate" title={step.hash}>
                                <span className="text-primary font-bold">L: </span>{step.hash.substring(0, 16)}...
                              </p>
                              <p className="text-muted-foreground truncate" title={step.sibling}>
                                <span className="text-muted-foreground font-bold">R: </span>{step.sibling.substring(0, 16)}...
                              </p>
                            </div>
                            <div className="pt-1.5 border-t border-white/5 font-mono text-[9px] break-all text-emerald-400 truncate" title={step.result}>
                              <span className="font-bold">Result: </span> {step.result.substring(0, 16)}...
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Proof verification status */}
                  {proofVerified !== null && (
                    <div className={`p-4 rounded-2xl flex items-center gap-3 border ${proofVerified
                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                        : 'bg-destructive/10 border-destructive/20 text-destructive'
                      }`}>
                      {proofVerified ? <ShieldCheck size={24} className="flex-shrink-0" /> : <ShieldAlert size={24} className="flex-shrink-0" />}
                      <div>
                        <h4 className="font-bold text-xs">
                          {proofVerified ? 'Mathematical Inclusion Proven!' : 'Verification Mismatch!'}
                        </h4>
                        <p className="text-[10px] opacity-80 leading-relaxed mt-0.5">
                          {proofVerified
                            ? `Computed root perfectly matches the public Merkle Root! Vote exists inside the ledger.`
                            : 'The computed root hash does not match. This indicates manipulation.'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>
        )}
      </div>

      {/* Ballot Explorer Table Section (Hero Element) */}
      <div className="glass-light border-white/5 rounded-[32px] overflow-hidden shadow-2xl">
        <div className="p-6 bg-white/5 border-b border-white/5 flex items-center gap-4">
          <Hash size={20} className="text-muted-foreground" />
          <h3 className="font-bold text-lg">Ballot Explorer</h3>
          <div className="ml-auto relative w-64 hidden md:block">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
            <Input
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-neutral-900 border-white/5 pl-10 rounded-full h-9 text-xs"
              placeholder="Filter by token or candidate..."
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-white/5">
              <TableRow className="border-white/5 hover:bg-transparent">
                <TableHead className="w-[100px] font-bold text-xs uppercase tracking-widest text-muted-foreground py-6">Index</TableHead>
                <TableHead className="font-bold text-xs uppercase tracking-widest text-muted-foreground py-6">Vote Token</TableHead>
                <TableHead className="font-bold text-xs uppercase tracking-widest text-muted-foreground py-6">Candidate</TableHead>
                <TableHead className="font-bold text-xs uppercase tracking-widest text-muted-foreground py-6">Merkle Leaf Hash</TableHead>
                <TableHead className="font-bold text-xs uppercase tracking-widest text-muted-foreground py-6 text-right">Audit Path</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {currentVotes.map((vote) => (
                <TableRow
                  key={vote.id}
                  className={`audit-row border-white/5 transition-colors hover:bg-white/5 ${vote.id === fraudRow ? 'bg-destructive/20 hover:bg-destructive/30' : ''}`}
                >
                  <TableCell className="font-mono font-bold text-primary">#{vote.id}</TableCell>
                  <TableCell className="font-mono text-xs opacity-80">
                    <div className="flex items-center">
                      {vote.token.substring(0, 16)}...
                      <CopyButton value={vote.token} />
                    </div>
                  </TableCell>
                  <TableCell className="font-bold">{vote.candidate}</TableCell>
                  <TableCell className="font-mono text-[10px] text-primary">
                    <div className="flex items-center">
                      {vote.current_hash.substring(0, 16)}...
                      <CopyButton value={vote.current_hash} />
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      onClick={() => handleVerifyProof(vote)}
                      variant="ghost"
                      className="h-8 px-4 text-[10px] font-bold uppercase tracking-wider rounded-full border border-primary/20 text-primary hover:bg-primary/10 hover:text-primary transition-all apple-button"
                    >
                      Verify Proof
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {filteredVotes.length === 0 && !loading && (
                <TableRow>
                  <TableCell colSpan={5} className="h-48 text-center text-muted-foreground font-medium">
                    No matching ballots found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* Dynamic Glassmorphism Paginator */}
        {totalPages > 1 && (
          <div className="p-6 bg-white/5 border-t border-white/5 flex items-center justify-between">
            <div className="text-xs text-muted-foreground font-medium">
              Showing <span className="text-white font-bold">{indexOfFirstItem + 1}</span> to <span className="text-white font-bold">{Math.min(indexOfLastItem, filteredVotes.length)}</span> of <span className="text-white font-bold">{filteredVotes.length}</span> ballots
            </div>
            <div className="flex gap-4 items-center">
              <Button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                variant="ghost"
                className="h-9 px-3 rounded-full border border-white/5 hover:bg-white/10 text-xs font-semibold text-muted-foreground hover:text-white transition-all disabled:opacity-30 apple-button"
              >
                <ChevronLeft size={14} className="mr-1 inline-block" /> Prev
              </Button>

              <div className="text-xs font-mono text-muted-foreground">
                Page <span className="text-primary font-bold">{currentPage}</span> of {totalPages}
              </div>

              <Button
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages}
                variant="ghost"
                className="h-9 px-3 rounded-full border border-white/5 hover:bg-white/10 text-xs font-semibold text-muted-foreground hover:text-white transition-all disabled:opacity-30 apple-button"
              >
                Next <ChevronRight size={14} className="ml-1 inline-block" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Stats Cards Section (Moved Below Table) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="glass-light border-white/5 p-4 rounded-3xl">
          <CardHeader className="pb-2">
            <CardDescription className="uppercase tracking-widest text-[10px] font-bold">Integrity Status</CardDescription>
            <CardTitle className="text-2xl flex items-center gap-2">
              {isValid === null || timelineConsistent === null ? (
                <div className="flex items-center gap-2 text-muted-foreground"><Database className="animate-pulse" /> Scanning...</div>
              ) : (isValid && timelineConsistent !== false) ? (
                <div className="flex items-center gap-2 text-emerald-400"><ShieldCheck /> Tree Valid</div>
              ) : (
                <div className="flex items-center gap-2 text-destructive"><ShieldAlert /> Tampering Detected</div>
              )}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="glass-light border-white/5 p-4 rounded-3xl">
          <CardHeader className="pb-2">
            <CardDescription className="uppercase tracking-widest text-[10px] font-bold">Total Ballots</CardDescription>
            <CardTitle className="text-2xl flex items-center gap-2 text-primary">
              <LinkIcon size={20} /> {votes.length} Votes
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="glass-light border-white/5 p-4 rounded-3xl">
          <CardHeader className="pb-2">
            <CardDescription className="uppercase tracking-widest text-[10px] font-bold">Encryption Type</CardDescription>
            <CardTitle className="text-2xl flex items-center gap-2">
              <Lock size={20} className="text-muted-foreground" /> Merkle Tree
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Merkle Ledger & Consistency Details (Moved to Bottom) */}
      {merkleRoot && (
        <div className="space-y-6">
          <Card className="glass-light border-white/5 p-6 rounded-[32px] overflow-hidden shadow-2xl relative">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="space-y-1">
                <CardDescription className="uppercase tracking-widest text-[10px] font-bold">Global Merkle Root Hash</CardDescription>
                <CardTitle className="text-base md:text-lg font-mono tracking-tight text-primary flex items-center gap-2 break-all">
                  <Hash size={18} className="flex-shrink-0" /> {merkleRoot}
                </CardTitle>
              </div>
              <CopyButton value={merkleRoot} />
            </div>
          </Card>

          {/* Electoral Commission Anchor & Signing Panel */}
          <Card className="glass border-white/5 p-6 rounded-[32px] overflow-hidden shadow-2xl">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div className="space-y-2">
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <ShieldCheck className="text-primary animate-pulse" /> Electoral Authority Anchor
                </h3>
                <p className="text-xs text-muted-foreground max-w-xl">
                  {officialRoot 
                    ? "The election is officially CLOSED and results have been signed by the Electoral Commission. Any post-election modification to the ledger will be instantly flagged." 
                    : "The election is currently ACTIVE. Once all votes are cast, the Electoral Authority signs and publishes the official Merkle Root to lock down the results."
                  }
                </p>
              </div>
              <div className="flex-shrink-0">
                {isCommittee ? (
                  // Committee View (Actionable Controls)
                  !officialRoot ? (
                    <Button 
                      onClick={async () => {
                        try {
                          const token = localStorage.getItem('token');
                          await axios.post('http://localhost:8081/api/v1/election-status', {
                            is_closed: true,
                            official_root: merkleRoot,
                            official_root_size: votes.length
                          }, {
                            headers: { Authorization: `Bearer ${token}` }
                          });
                          localStorage.setItem('official_merkle_root', merkleRoot);
                          setOfficialRoot(merkleRoot);
                        } catch (e) {
                          console.error("Failed to close election backend", e);
                        }
                      }}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-6 font-bold text-xs h-10 apple-button"
                    >
                      Close Election & Sign Root
                    </Button>
                  ) : (
                    <div className="flex items-center gap-4">
                      {merkleRoot === officialRoot ? (
                        <span className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold px-4 py-2 rounded-full flex items-center gap-2">
                          <ShieldCheck size={14} /> Election Closed & Verified
                        </span>
                      ) : (
                        <span className="bg-destructive/10 border border-destructive/30 text-destructive text-xs font-bold px-4 py-2 rounded-full flex items-center gap-2 animate-pulse">
                          <ShieldAlert size={14} /> Alert: Post-Election Tampering!
                        </span>
                      )}
                      <button 
                        onClick={async () => {
                          try {
                            const token = localStorage.getItem('token');
                            await axios.post('http://localhost:8081/api/v1/election-status', {
                              is_closed: false,
                              official_root: "",
                              official_root_size: 0
                            }, {
                              headers: { Authorization: `Bearer ${token}` }
                            });
                            localStorage.removeItem('official_merkle_root');
                            setOfficialRoot('');
                          } catch (e) {
                            console.error("Failed to reopen election backend", e);
                          }
                        }}
                        className="text-[10px] uppercase font-bold text-muted-foreground hover:text-white transition-all underline"
                      >
                        Re-open Election
                      </button>
                    </div>
                  )
                ) : (
                  // Voter View (Read-Only Status Badge)
                  !officialRoot ? (
                    <span className="bg-primary/10 border border-primary/30 text-primary text-xs font-bold px-4 py-2 rounded-full flex items-center gap-2">
                      <RefreshCw size={14} className="animate-spin" /> Election Active (Voting Open)
                    </span>
                  ) : (
                    <div className="flex items-center gap-4">
                      {merkleRoot === officialRoot ? (
                        <span className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold px-4 py-2 rounded-full flex items-center gap-2">
                          <ShieldCheck size={14} /> Official Results Signed & Sealed
                        </span>
                      ) : (
                        <span className="bg-destructive/10 border border-destructive/30 text-destructive text-xs font-bold px-4 py-2 rounded-full flex items-center gap-2 animate-pulse">
                          <ShieldAlert size={14} /> Alert: Integrity Compromised!
                        </span>
                      )}
                    </div>
                  )
                )}
              </div>
            </div>
          </Card>

          {/* Consistency Proof Green Alert Card */}
          {officialRoot && isConsistent === true && (
            <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-6 rounded-3xl flex items-center gap-6 shadow-lg shadow-emerald-500/5">
              <ShieldCheck size={40} className="flex-shrink-0 animate-pulse text-emerald-400" />
              <div>
                <h3 className="text-xl font-bold">🛡️ Append-Only Consistency Verified</h3>
                <p className="font-medium opacity-80 mt-1">
                  The local browser has cryptographically verified the Merkle Consistency Proof!
                  It is mathematically proven that this ledger is a secure, untampered extension of the official election records of size <span className="underline font-bold font-mono">{officialRootSize}</span>.
                </p>
              </div>
            </div>
          )}

          {/* Historical Anchors Log Checkpoints Panel */}
          {anchors.length > 0 && (
            <Card className="glass border-white/5 p-6 rounded-[32px] overflow-hidden shadow-2xl">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <ShieldCheck className="text-primary animate-pulse" />
                  <h3 className="text-lg font-bold">Historical Ledger Checkpoints</h3>
                </div>
                <p className="text-xs text-muted-foreground">
                  The Go backend automatically anchors a cryptographically sealed checkpoint for every single vote submitted. Below is the live ledger timeline proof:
                </p>
                <div className="space-y-3 max-h-60 overflow-y-auto pr-2 scrollbar-thin">
                  {anchors.map((anchor) => (
                    <div 
                      key={anchor.id} 
                      className="flex items-center justify-between p-3.5 bg-white/5 border border-white/5 rounded-2xl hover:bg-white/10 transition-all text-xs font-mono"
                    >
                      <div className="flex items-center gap-3">
                        <span className="bg-primary/20 text-primary font-bold px-2 py-0.5 rounded-full text-[10px]">
                          SIZE {anchor.tree_size}
                        </span>
                        <span className="text-muted-foreground truncate max-w-[120px] sm:max-w-xs" title={anchor.root_hash}>
                          Root: {anchor.root_hash.substring(0, 16)}...
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] text-muted-foreground hidden sm:inline">
                          {new Date(anchor.created_at).toLocaleTimeString()}
                        </span>
                        <span className="text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full text-[10px] flex items-center gap-1">
                          <ShieldCheck size={10} /> Anchored
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
};

export default Audit;
