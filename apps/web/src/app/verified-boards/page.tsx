'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield,
  CheckCircle,
  Users,
  Globe,
  Clock,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

interface VerifiedBoard {
  id: string;
  regulator: string;
  country: string;
  licenseType: string;
  isActive: boolean;
  established: string;
  memberCount: number;
  website: string;
  lastUpdated: string;
  verificationStatus: 'verified' | 'pending' | 'removed';
  notableFeatures: string[];
}

interface VerifiedBoardsPageState {
  boards: VerifiedBoard[];
  loading: boolean;
  filterStatus: string;
  searchQuery: string;
}

const MOCK_VERIFIED_BOARDS: VerifiedBoard[] = [
  {
    id: '1',
    regulator: 'NCSBN',
    country: 'USA',
    licenseType: 'RN License',
    isActive: true,
    established: '1978',
    memberCount: 50,
    website: 'https://www.ncsbn.org',
    lastUpdated: '2026-03-15',
    verificationStatus: 'verified',
    notableFeatures: ['NCLEX-RN', 'NCLEX-PN', 'Nurse Licensure Compact'],
  },
  {
    id: '2',
    regulator: 'NMC',
    country: 'UK',
    licenseType: 'NMC Registration',
    isActive: true,
    established: '2002',
    memberCount: 30,
    website: 'https://www.nmc.org.uk',
    lastUpdated: '2026-03-20',
    verificationStatus: 'verified',
    notableFeatures: ['Test of Competence', 'Registration', 'English Language'],
  },
  {
    id: '3',
    regulator: 'AHPRA',
    country: 'Australia',
    licenseType: 'Registration',
    isActive: true,
    established: '2010',
    memberCount: 25,
    website: 'https://www.aphra.gov.au',
    lastUpdated: '2026-03-10',
    verificationStatus: 'verified',
    notableFeatures: ['Registration Standards', 'Endorsements', 'Continuing Professional Development'],
  },
  {
    id: '4',
    regulator: 'MOHAP',
    country: 'UAE',
    licenseType: 'Health Professional License',
    isActive: true,
    established: '1983',
    memberCount: 15,
    website: 'https://www.mohap.gov.ae',
    lastUpdated: '2026-02-15',
    verificationStatus: 'verified',
    notableFeatures: ['Licensing', 'Prometric Exams', 'Streamlined Pathways'],
  },
  {
    id: '5',
    regulator: 'CPSM',
    country: 'Canada',
    licenseType: 'Medical License',
    isActive: true,
    established: '1918',
    memberCount: 8,
    website: 'https://www.cpsm.mb.ca',
    lastUpdated: '2026-01-15',
    verificationStatus: 'verified',
    notableFeatures: ['Physician Licensure', 'Continuing Medical Education'],
  },
  {
    id: '6',
    regulator: 'SNB',
    country: 'Singapore',
    licenseType: 'Nursing Registration',
    isActive: true,
    established: '1964',
    memberCount: 12,
    website: 'https://www.snb.gov.sg',
    lastUpdated: '2026-02-20',
    verificationStatus: 'verified',
    notableFeatures: ['Basic Nursing', 'Post-Basic Programs', 'Counselling'],
  },
  {
    id: '7',
    regulator: 'KNC',
    country: 'Kenya',
    licenseType: 'Nursing License',
    isActive: false,
    established: '1965',
    memberCount: 5,
    website: 'https://www.kenyanursingcouncil.org',
    lastUpdated: '2025-10-01',
    verificationStatus: 'pending',
    notableFeatures: ['Nursing Education', 'Registration', 'Continuing Education'],
  },
  {
    id: '8',
    regulator: 'SANC',
    country: 'South Africa',
    licenseType: 'South African Nursing License',
    isActive: true,
    established: '1944',
    memberCount: 18,
    website: 'https://www.sanc.co.za',
    lastUpdated: '2026-03-01',
    verificationStatus: 'verified',
    notableFeatures: ['South African Nursing Council Standards', 'Scope of Practice'],
  },
];

export default function VerifiedBoardsPage() {
  const [boards, setBoards] = useState<VerifiedBoard[]>(MOCK_VERIFIED_BOARDS);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'all' | 'verified' | 'pending'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setBoards(MOCK_VERIFIED_BOARDS);
    setLoading(false);
  }, []);

  const filteredBoards = boards.filter((board) => {
    const matchesStatus =
      filterStatus === 'all' || board.verificationStatus === filterStatus;
    const matchesSearch =
      board.regulator.toLowerCase().includes(searchQuery.toLowerCase()) ||
      board.country.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const statusOptions = [
    { label: 'All', value: 'all' },
    { label: 'Verified', value: 'verified' },
    { label: 'Pending', value: 'pending' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50 backdrop-blur-xl py-6 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-foreground">
                Verified Board Accounts
              </h1>
              <p className="text-muted-foreground mt-1">
                Official nursing regulatory bodies with verified status
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={filterStatus}
                onValueChange={(val) => setFilterStatus(val as any)}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm focus:border-primary/50 outline-none"
              >
                <SelectTrigger>
                  <SelectValue placeholder="Filter status" />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="Search regulator/country..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm focus:border-primary/50 outline-none w-64"
              />
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {loading ? (
          <div className="col-span-3 py-8 text-center">
            <div className="animate-pulse rounded-full bg-muted h-8 w-32 mx-auto" />
            <p className="text-muted-foreground mt-2">Loading boards...</p>
          </div>
        ) : filteredBoards.length === 0 ? (
          <div className="col-span-3 py-8 text-center">
            <AlertTriangle className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-foreground">No boards found</h3>
            <p className="text-muted-foreground">
              Try adjusting the filters above.
            </p>
          </div>
        ) : (
          <div className="grid gap-4">
            {filteredBoards.map((board) => (
              <motion.div
                key={board.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="group cursor-pointer"
              >
                <Card className="p-4 hover:border-primary/50 transition-colors">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center flex-shrink-0">
                      {board.verificationStatus === 'verified' ? (
                        <CheckCircle className="text-green-500" />
                      ) : (
                        <AlertTriangle className="text-amber-500" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-foreground text-lg mb-1">
                        {board.regulator}
                      </h3>
                      <p className="text-xs text-muted-foreground mb-1">
                        {board.country}
                      </p>
                      <p className="text-xs text-muted-foreground mb-2">
                        License Type: {board.licenseType}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>Est.: {board.established}</span>
                        <span>•</span>
                        <span>{board.memberCount} members</span>
                      </div>
                    </div>
                    <div className="ml-4 text-right">
                      <span
        className={`px-2 py-1 rounded-md text-xs font-medium ${
          board.verificationStatus === 'verified'
            ? 'bg-green-500/20 text-green-400'
            : 'bg-amber-500/20 text-amber-400'
        }`}
      >
        {board.verificationStatus === 'verified' ? 'Verified' : 'Pending'}
      </span>
                    </div>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
        )}

        {/* Verification Stats */}
        {filteredBoards.length > 0 && (
          <div className="mt-8 pt-8 border-t border-border/50">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <div className="text-2xl font-bold text-green-500">{filteredBoards.filter((b) => b.verificationStatus === 'verified').length}</div>
                <div className="text-xs text-muted-foreground">Verified</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-amber-500">{filteredBoards.filter((b) => b.verificationStatus === 'pending').length}</div>
                <div className="text-xs text-muted-foreground">Pending</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-red-500">{filteredBoards.filter((b) => !b.isActive).length}</div>
                <div className="text-xs text-muted-foreground">Inactive</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}