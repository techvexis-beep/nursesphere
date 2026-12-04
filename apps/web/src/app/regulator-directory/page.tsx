'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Globe,
  Shield,
  Users,
  UsersRound,
  CheckCircle,
  XMark,
  Map,
  List,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface Regulator {
  id: string;
  name: string;
  country: string;
  region: string;
  licenseType: string;
  website: string;
  isVerified: boolean;
  memberCount: number;
  examRequired: boolean;
  continuingEducation: boolean;
  renewalFee: string;
  renewalPeriod: string;
}

interface RegulatorDirectoryPageState {
  regulators: Regulator[];
  loading: boolean;
  filterCountry: string;
  filterRegion: string;
  searchQuery: string;
}

const MOCK_REGULATORS: Regulator[] = [
  {
    id: 'ncbns',
    name: 'National Council of State Boards of Nursing (NCSBN)',
    country: 'USA',
    region: 'North America',
    licenseType: 'RN License',
    website: 'https://www.ncsbn.org',
    isVerified: true,
    memberCount: 50,
    examRequired: true,
    continuingEducation: true,
    renewalFee: '$100',
    renewalPeriod: '2 years',
  },
  {
    id: 'nmc',
    name: 'Nursing and Midwifery Council',
    country: 'UK',
    region: 'Europe',
    licenseType: 'NMC Registration',
    website: 'https://www.nmc.org.uk',
    isVerified: true,
    memberCount: 30,
    examRequired: true,
    continuingEducation: true,
    renewalFee: '£153',
    renewalPeriod: '3 years',
  },
  {
    id: 'ahpra',
    name: 'Australian Health Practitioner Regulation Agency',
    country: 'Australia',
    region: 'Asia-Pacific',
    licenseType: 'AHPRA Registration',
    website: 'https://www Ahpra.gov.au',
    isVerified: true,
    memberCount: 25,
    examRequired: true,
    continuingEducation: true,
    renewalFee: 'A$150',
    renewalPeriod: '1 year',
  },
  {
    id: 'mohap',
    name: 'Ministry of Health and Prevention (UAE)',
    country: 'UAE',
    region: 'Middle East',
    licenseType: 'Health Professional License',
    website: 'https://www.mohap.gov.ae',
    isVerified: true,
    memberCount: 15,
    examRequired: true,
    continuingEducation: false,
    renewalFee: 'AED 500',
    renewalPeriod: '2 years',
  },
  {
    id: 'cpsm',
    name: 'College of Physicians and Surgeons of Manitoba',
    country: 'Canada',
    region: 'North America',
    licenseType: 'Medical License',
    website: 'https://www.cpsm.mb.ca',
    isVerified: false,
    memberCount: 8,
    examRequired: true,
    continuingEducation: true,
    renewalFee: 'C$200',
    renewalPeriod: '3 years',
  },
  {
    id: 'council',
    name: 'Singapore Nursing Board',
    country: 'Singapore',
    region: 'Asia-Pacific',
    licenseType: 'Nursing Registration',
    website: 'https://www.snb.gov.sg',
    isVerified: false,
    memberCount: 12,
    examRequired: true,
    continuingEducation: true,
    renewalFee: 'S$100',
    renewalPeriod: '2 years',
  },
  {
    id: 'kep',
    name: 'Kenya Nursing Council',
    country: 'Kenya',
    region: 'Africa',
    licenseType: 'Nursing License',
    website: 'https://www.kenyanursingcouncil.org',
    isVerified: false,
    memberCount: 5,
    examRequired: true,
    continuingEducation: true,
    renewalFee: 'KES 5,000',
    renewalPeriod: '3 years',
  },
  {
    id: 'sabc',
    name: 'South African Nursing Council',
    country: 'South Africa',
    region: 'Africa',
    licenseType: 'South African Nursing License',
    website: 'https://www.sanc.co.za',
    isVerified: false,
    memberCount: 18,
    examRequired: true,
    continuingEducation: true,
    renewalFee: 'ZAR 350',
    renewalPeriod: '1 year',
  },
];

export default function RegulatorDirectoryPage() {
  const [regulators, setRegulators] = useState<Regulator[]>(MOCK_REGULATORS);
  const [loading, setLoading] = useState(true);
  const [filterCountry, setFilterCountry] = useState('all');
  const [filterRegion, setFilterRegion] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setRegulators(MOCK_REGULATORS);
    setLoading(false);
  }, []);

  const filteredRegulators = regulators.filter((reg) => {
    const matchesCountry =
      filterCountry === 'all' || reg.country === filterCountry;
    const matchesRegion =
      filterRegion === 'all' || reg.region === filterRegion;
    const matchesSearch =
      reg.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      reg.website.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCountry && matchesRegion && matchesSearch;
  });

  const countryOptions = ['all', ...new Set(regulators.map((r) => r.country))];
  const regionOptions = ['all', ...new Set(regulators.map((r) => r.region))];

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50 backdrop-blur-xl py-6 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-foreground">
                Regulator Directory
              </h1>
              <p className="text-muted-foreground mt-1">
                Find nursing regulatory bodies and licensing authorities worldwide
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Input
                placeholder="Search regulators..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm focus:border-primary/50 outline-none w-64"
              />
              <Select
                value={filterCountry}
                onValueChange={(val) => setFilterCountry(val as string)}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm focus:border-primary/50 outline-none ml-2"
              >
                <SelectTrigger>
                  <SelectValue placeholder="Country" />
                </SelectTrigger>
                <SelectContent>
                  {countryOptions.map((country) => (
                    <SelectItem key={country} value={country}>
                      {country === 'all' ? 'All Countries' : country}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={filterRegion}
                onValueChange={(val) => setFilterRegion(val as string)}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm ml-2 focus:border-primary/50 outline-none"
              >
                <SelectTrigger>
                  <SelectValue placeholder="Region" />
                </SelectTrigger>
                <SelectContent>
                  {regionOptions.map((region) => (
                    <SelectItem key={region} value={region}>
                      {region === 'all' ? 'All Regions' : region}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {loading ? (
          <div className="col-span-3 py-8 text-center">
            <div className="animate-pulse rounded-full bg-muted h-8 w-32 mx-auto" />
            <p className="text-muted-foreground mt-2">Loading regulators...</p>
          </div>
        ) : filteredRegulators.length === 0 ? (
          <div className="col-span-3 py-8 text-center">
            <Globe className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-foreground">No regulators found</h3>
            <p className="text-muted-foreground">
              Try adjusting your filters above.
            </p>
          </div>
        ) : (
          <div className="grid gap-4">
            {regulators.map((reg) => (
              <motion.div
                key={reg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="group cursor-pointer"
              >
                <Card className="p-4 hover:border-primary/50 transition-colors">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center flex-shrink-0">
                      {reg.isVerified ? (
                        <CheckCircle className="text-primary" />
                      ) : (
                        <XMark className="text-red-500" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-foreground text-lg mb-1">
                        {reg.name}
                      </h3>
                      <p className="text-xs text-muted-foreground mb-1">
                        {reg.country} • {reg.region}
                      </p>
                      <p className="text-xs text-muted-foreground mb-2">
                        License: {reg.licenseType}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{reg.memberCount} members</span>
                      </div>
                    </div>
                    <div className="ml-4 text-right">
                      {reg.isVerified ? (
                        <CheckCircle className="w-4 h-4 text-green-500" />
                      ) : null}
                      <a
                        href={reg.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`text-primary text-sm hover:underline ${
                          reg.isVerified ? 'font-medium' : 'font-normal'
                        }`}
                      >
                        {reg.website}
                      </a>
                    </div>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
        )}

        {/* Summary Stats */}
        <div className="mt-8 pt-8 border-t border-border/50">
          <div className="grid grid-cols-4 gap-4">
            <div>
              <div className="text-2xl font-bold text-primary">{regulators.length}</div>
              <div className="text-xs text-muted-foreground">Total Regulators</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-green-500">{regulators.filter((r) => r.isVerified).length}</div>
              <div className="text-xs text-muted-foreground">Verified</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-blue-500">{regulators.length}</div>
              <div className="text-xs text-muted-foreground">Active</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-orange-500">8</div>
              <div className="text-xs text-muted-foreigning">Pending Verification</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}