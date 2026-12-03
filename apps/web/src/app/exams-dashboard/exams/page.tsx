'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HeartRate,
  Heart,
  Syringe,
  Microscope,
  Folder,
  FileText,
  Zap,
  Home,
  PlayArrow,
  Loader2,
  Menu,
} from 'lucide-react';
import { Button, Card, CardContent, CardHeader, Tabs, Tab } from '@/components/ui';
import { useUser } from '@/context/UserContext';
import { useRouter } from 'next/navigation';

// ---------------------------------------------------------------------------
// Types
# ---------------------------------------------------------------------------

type EHRTab = 'vitals' | 'notes' | 'labs' | 'orders';

type EHRTabPanel = {
  value: EHRTab;
  label: string;
  icon: React.ReactNode;
};

const EHR_TAB_PANELS: EHRTabPanel[] = [
  { value: 'vitals', label: 'Vitals', icon: <HeartRate className="w-3 h-3" /> },
  { value: 'notes', label: "Nurses' Notes", icon: <Folder className="w-3 h-3" /> },
  { value: 'labs', label: 'Labs', icon: <Microscope className="w-3 h-3" /> },
  { value: 'orders', label: 'Orders', icon: <Syringe className="w-3 h-3" /> },
];

// ---------------------------------------------------------------------------
// NGN Question Types
# ---------------------------------------------------------------------------

type NGNQuestionType = 'sata' | 'matrix' | 'bowtie';

interface QuestionOption {
  text: string;
  correct: boolean;
}

interface SATAQuestion {
  id: string;
  type: 'sata';
  question: string;
  options: QuestionOption[];
}

interface MatrixRow {
  label: string;
  cells: { text: string; correct: boolean }[];
}

interface MatrixQuestion {
  id: string;
  type: 'matrix';
  question: string;
  rows: MatrixRow[];
  column_headers: string[];
}

interface BowtieSegment {
  option_value: string;
  option_label: string;
  is_correct: boolean;
}

interface BowtieQuestion {
  id: string;
  type: 'bowtie';
  question: string;
  segments: BowtieSegment[];
  correct_answer_index: number;
}

// ---------------------------------------------------------------------------
// Exam Dashboard State
# ---------------------------------------------------------------------------

interface ExamDashboardState {
  currentQuestionIndex: number;
  showEHR: boolean;
  selectedEHRTab: EHRTab;
  timerRunning: boolean;
  timeRemaining: number;
  examStarted: boolean;
  // SATA state
  selectedOptions: string[];
  // Matrix state
  selectedMatrixCells: Set<string>;
  // Bowtie state
  selectedBowtieIndex: number | null;
}

// ---------------------------------------------------------------------------
// Main Component
# ---------------------------------------------------------------------------

interface ExamDashboardProps {
  examId?: string;
}

export const ExamDashboard: React.FC<ExamDashboardProps> = ({
  examId,
}) => {
  const { user } = useUser();
  const router = useRouter();

  // Initialize state
  const initialState: ExamDashboardState = {
    currentQuestionIndex: 0,
    showEHR: true,
    selectedEHRTab: 'vitals',
    timerRunning: false,
    timeRemaining: 1800, // 30 minutes
    examStarted: false,
    selectedOptions: [],
    selectedMatrixCells: new Set(),
    selectedBowtieIndex: null,
  };

  const [state, setState] = useState<ExamDashboardState>(initialState);
  const timerRef = useRef<number | null>(null);

  // Toggle timer
  const toggleTimer = useCallback(() => {
    setState((prev) => {
      const newRunning = !prev.timerRunning;
      if (newRunning && prev.timeRemaining > 0) {
        timerRef.current = window.setInterval(() => {
          setState((s) => ({
            ...s,
            timeRemaining: Math.max(0, s.timeRemaining - 1),
          }));
          if (s.timeRemaining <= 1) {
            clearInterval(timerRef.current!);
            setState((s) => ({ ...s, timerRunning: false, timeRemaining: 0 }));
            router.push('/exams/results');
          }
        }, 1000);
      } else if (!newRunning) {
        clearInterval(timerRef.current!);
        timerRef.current = null;
      }
      return { ...prev, timerRunning: newRunning };
    });
  }, [router]);

  // Reset timer
  const resetTimer = useCallback(() => {
    setState((s) => ({
      ...s,
      timeRemaining: 1800,
      timerRunning: false,
    }));
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Skip question
  const skipQuestion = useCallback(() => {
    setState((s) => ({
      ...s,
      currentQuestionIndex: Math.min(s.currentQuestionIndex + 1, 9),
    }));
  }, []);

  // Complete exam
  const completeExam = useCallback(() => {
    setState((s) => ({ ...s, examStarted: false, showEHR: true }));
    router.push('/exams/results');
  }, [router]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // -------------------------------------------------------------------
  // Mock Exam Data (in production, this would come from API)
  // -------------------------------------------------------------------

  const mockQuestions = [
    {
      id: "q1",
      type: "sata",
      question: "A patient with heart failure is prescribed a low-sodium diet. Which of the following food choices are appropriate? (Select ALL that apply)",
      options: [
        { text: "Grilled chicken breast", correct: true },
        { text: "Canned soup", correct: false },
        { text: "Fresh vegetables", correct: true },
        { text: "Processed deli meats", correct: false },
        { text: "White rice", correct: true },
      ],
    },
    {
      id: "q2",
      type: "matrix",
      question: "A patient post-op day 2. Which findings indicate possible infection? (Check all clinically indicated cells)",
      rows: [
        {
          label: "Fever >38°C",
          cells: [
            { text: "Wound erythema", correct: true },
            { text: "Bruising", correct: false },
          ],
        },
        {
          label: "Chills",
          cells: [
            { text: "Wound drainage", correct: true },
            { text: "Increased pain", correct: true },
          ],
        },
      ],
      column_headers: ["Infection Sign", "Clinical Significance"],
    },
    {
      id: "q3",
      type: "bowtie",
      question: "The patient reports {option} as their primary symptom.",
      segments: [
        { option_value: "headache", option_label: "headache", is_correct: false },
        { option_value: "shortness of breath", option_label: "shortness of breath", is_correct: true },
        { option_value: "nausea", option_label: "nausea", is_correct: false },
      ],
      correct_answer_index: 1,
    },
  ];

  const currentQuestion = mockQuestions[state.currentQuestionIndex];

  // Mock EHR data
  const mockEHR = {
    vital_signs: {
      temperature: 37.2,
      heart_rate: 88,
      blood_pressure: "118/76",
      oxygen_saturation: 97,
      respiratory_rate: 16,
      pain_scale: 3,
    },
    nurses_notes: {
      notes: "Patient admitted post-op day 2 after abdominal hysterectomy. Compliant with ambulation orders. Dressing dry and intact. No signs of bleeding noted.",
      authored_by: "RN Smith",
    },
    labs: {
      hb: 9.8,
      wbc: 11.2,
      plt: 185000,
      creatinine: 0.9,
      bun: 18,
      icu_lab_flag: false,
    },
    orders: {
      orders: ["Monitor vital signs q4h", "Ambulate q4h", "Diet: low sodium"],
      nurse_notes_pending: false,
    },
    patient_id: "patient_001",
    mrn: "1234567-8",
    diagnosis_code: "O9A.0 (Postpartum hemorrhage, delivered)",
  };

  // -------------------------------------------------------------------
  // Render SATA Question
  // -------------------------------------------------------------------
  const renderSATA = () => {
    const options = currentQuestion.options || [];
    return (
      <Card className="p-6">
        <CardHeader>
          <h4 className="font-medium">Select All That Apply</h4>
        </CardHeader>
        <CardContent className="space-y-3">
          {options.map((opt, idx) => (
            <div
              key={idx}
              className={`
                flex items-center gap-3 rounded-md border px-4 py-2 text-sm font-medium
                transition-colors focus-visible:outline-none focus-visible:ring-2
                ${state.selectedOptions.includes(opt.text)
                  ? 'bg-primary/10 text-primary'
                  : 'bg-slate-900/50 text-slate-300 hover:bg-slate-700/60'
                  } focus-visible:ring-primary'
              `}
              onClick={() => {
                const newSelection = state.selectedOptions
                  .includes(opt.text)
                    ? state.selectedOptions.filter((s) => s !== opt.text)
                    : [...state.selectedOptions, opt.text];
                setState((s) => ({ ...s, selectedOptions: newSelection }));
              }}
            >
              <span
                className={`
                  w-4 h-4 flex-shrink-0 rounded border
                  ${state.selectedOptions.includes(opt.text)
                    ? 'bg-primary fill-primary'
                    : 'border-slate-500'
                }`}
              />
              {opt.text}
            </div>
          ))
        </CardContent>

        <div className="mt-4 pt-4 border-t border-border/50 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">
            {state.selectedOptions?.length || 0} of {currentQuestion.options?.length || 0} selected
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setState((s) =>
                Math.min(s.currentQuestionIndex + 1, mockQuestions.length - 1)
              )
            }
          >
            Next →
          </Button>
        </div>
      </Card>
    );
  };

  // -------------------------------------------------------------------
  // Render Matrix Question
  // -------------------------------------------------------------------
  const renderMatrix = () => {
    const rows = currentQuestion.rows || [];
    return (
      <Card className="p-6">
        <CardHeader>
          <h4 className="font-medium">Matrix Grid</h4>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            {currentQuestion.question}
          </p>
          <div className="grid grid-cols-2 gap-3">
            {rows.map((row, rowIdx) => (
              <div
                key={rowIdx}
                className="rounded-md border-border/50 p-3 bg-slate-900/50"
              >
                <p className="font-medium text-sm font-bold">{row.label}</p>
                <div className="grid grid-cols-2 gap-1">
                  {row.cells.map((cell, cellIdx) => (
                    <div
                      key={cellIdx}
                      className={`
                        rounded-md border px-2 py-1 text-xs font-medium transition-colors
                        ${state.selectedMatrixCells.has(`${row.label}-${cell.text}`)
                          ? 'bg-primary/20 text-primary'
                          : 'text-slate-400 hover:bg-slate-800/60'
                        `}
                        onClick={() => {
                          const newCell = `${row.label}-${cell.text}`;
                          setState((s) => {
                            const newSet = new Set(state.selectedMatrixCells);
                            if (newSet.has(newCell)) {
                              newSet.delete(newCell);
                            } else {
                              newSet.add(newCell);
                            }
                            return { ...s, selectedMatrixCells: newSet };
                          });
                        }}
                      >
                        <span
                          className="rounded-full border px-2 py-1 text-[xx-small]"
                        >
                          {cell.text}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            ))
          </div>
          <div className="mt-4 pt-4 border-t border-border/50 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              {state.selectedMatrixCells.size || 0} cells selected
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setState((s) =>
                  Math.min(s.currentQuestionIndex + 1, mockQuestions.length - 1)
                )
              }
            >
              Next →
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  };

  // -------------------------------------------------------------------
  // Render Bowtie (Cloze) Question
  // -------------------------------------------------------------------
  const renderBowtie = () => {
    const segments = currentQuestion.segments || [];
    return (
      <Card className="p-6">
        <CardHeader>
          <h4 className="font-medium">Cloze (Bowtie)</h4>
        </CardHeader>
        <CardContent>
          <p className="text-lg font-medium mb-4">
            {currentQuestion.question.replace(
              "{option}",
              segments[state.selectedBowtieIndex ?? 0].option_label
            )}
          </p>
          <div className="space-y-3">
            {segments.map((seg, idx) => (
              <div
                key={idx}
                className={`
                  rounded-md border px-4 py-3 text-sm font-medium transition-colors cursor-pointer
                  ${state.selectedBowtieIndex === idx
                    ? 'bg-primary/20 text-primary'
                    : 'bg-slate-900/50 text-slate-300 hover:bg-slate-700/60'}
                  focus-visible:ring-primary'
                `}
                onClick={() => setState((s) => ({ ...s, selectedBowtieIndex: idx }))}
              >
                <span
                  className={`
                    rounded-full border w-8 h-8 flex items-center justify-center mr-3 text-sm
                    ${state.selectedBowtieIndex === idx
                      ? 'bg-primary fill-primary text-white'
                      : 'text-slate-400'}
                  >
                    {idx + 1}
                  </span>
                  <span>{seg.option_label}</span>
                </div>
              ))
          </div>
          <div className="mt-4 pt-4 border-t border-border/50 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              Segment {(
                state.selectedBowtieIndex ?? 0
              ) + 1} of {segments.length}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setState((s) =>
                  Math.min(s.currentQuestionIndex + 1, mockQuestions.length - 1)
                )
              }
            >
              Next →
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  };

  // -------------------------------------------------------------------
  // Render View
  // -------------------------------------------------------------------

  return (
    <main className="min-h-screen bg-background">
      {/* Top Bar */}
      <header className="border-b border-border/50 backdrop-blur-xl py-4">
        <div className="max-w-7xl mx-auto px-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 text-primary">
              <Home className="w-5 h-5" />
              <span className="font-medium">NurseSphere</span>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTimer}
              className="hidden md:block"
            >
              {state.timerRunning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <PlayArrow className="w-4 h-4" />
              )}
            </Button>
          </div>

          <div className="hidden md:block">
            <nav className="hidden md:flex items-center gap-8">
              <Link href="/dashboard" className="text-muted-foreground hover:text-foreground transition-colors">
                Dashboard
              </Link>
              <Link href="/exams" className="text-primary font-medium">Exams</Link>
              <Link href="/tutor" className="text-muted-foreground hover:text-foreground transition-colors">AI Tutor</Link>
            </nav>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={() =>
              setState((s) =>
                setState((prev) => ({ ...prev, showMobileNav: !prev.showMobileNav }))
              )}
            className="md:hidden"
          >
            <Menu className="w-5 h-5" />
          </Button>
        </div>
      </header>

      <div className="p-4 md:p-6 lg:p-8">

        {/* EHR Split-Screen */}
        {state.showEHR && (
          <div className="grid md:grid-cols-3 gap-6 mb-8">
            {/* Left: EHR Tabs */}
            <div className="md:col-span-1 space-y-2">
              <div className="rounded-2xl bg-slate-900/50 border border-slate-700/50 p-4">
                <h4 className="font-medium text-sm text-foreground mb-4">
                  Electronic Health Record
                </h4>
                <Tabs
                  defaultValue="vitals"
                  onValueChange={(val) =>
                    setState((s) => ({ ...s, selectedEHRTab: val as EHRTab }))
                  }
                  className="w-full"
                >
                  {EHR_TAB_PANELS.map((panel) => (
                    <Tab
                      key={panel.value}
                      value={panel.value}
                      className="rounded-md border-border/50 text-sm text-muted-foreground hover:bg-slate-800/60"
                    >
                      <div className="flex items-center gap-2">
                        <panel.icon className="w-3 h-3" />
                        <span className="font-medium">{panel.label}</span>
                      </div>
                    </Tab>
                  ))}
                </Tabs>
              </div>

              {/* EHR Tab Panels */}
              {EHR_TAB_PANELS.map((panel) => (
                <TabPanel
                  value={panel.value}
                  key={panel.value}
                >
                  <div className="space-y-4">
                    {panel.value === 'vitals' && (
                      <Card className="p-4">
                        <CardHeader>
                          <h5 className="font-medium">Vital Signs</h5>
                        </CardHeader>
                        <CardContent>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <span className="text-sm text-muted-foreground">
                                Temperature
                              </span>
                              <p className="font-medium">
                                {mockEHR.vital_signs.temperature}°C
                              </p>
                            </div>
                            <div>
                              <span className="text-sm text-muted-foreground">
                                Heart Rate
                              </span>
                              <p className="font-medium">
                                {mockEHR.vital_signs.heart_rate}
                              </p>
                            </div>
                            <div>
                              <span className="text-sm text-muted-foreground">
                                Blood Pressure
                              </span>
                              <p className="font-medium">
                                {mockEHR.vital_signs.blood_pressure}
                              </p>
                            </div>
                            <div>
                              <span className="text-sm text-muted-foreground">
                                O2 Saturation
                              </span>
                              <p className="font-medium">
                                {mockEHR.vital_signs.oxygen_saturation}%
                              </p>
                            </div>
                          </div>
                          <div className="mt-4 pt-4 border-t border-border/50">
                            <span className="text-sm text-muted-foreground">
                              Pain Scale
                            </span>
                            <p className="font-medium text-primary">
                              {mockEHR.vital_signs.pain_scale}/10
                            </p>
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {panel.value === 'notes' && (
                      <Card className="p-4">
                        <CardHeader>
                          <h5 className="font-medium">Nurses' Notes</h5>
                        </CardHeader>
                        <CardContent>
                          <p className="text-muted-italic">
                            {mockEHR.nurses_notes.notes}
                          </p>
                          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                            <span>{mockEHR.nurses_notes.authored_by}</span>
                            <span>
                              {new Date(
                                mockEHR.nurses_notes.timestamp
                              ).toLocaleTimeString()}
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {panel.value === 'labs' && (
                      <Card className="p-4">
                        <CardHeader>
                          <h5 className="font-medium">Laboratory Results</h5>
                        </CardHeader>
                        <CardContent>
                          <div className="grid grid-cols-3 gap-3">
                            <div>
                              <span className="text-xs text-muted-foreground">
                                Hemoglobin
                              </span>
                              <p className="font-medium text-primary">
                                {mockEHR.labs.hb} g/dL
                              </p>
                            </div>
                            <div>
                              <span className="text-xs text-muted-foreground">
                                WBC
                              </span>
                              <p className="font-medium text-primary">
                                {mockEHR.labs.wbc} K/µL
                              </p>
                            </div>
                            <div>
                              <span className="text-xs text-muted-foreground">
                                Platelets
                              </span>
                              <p className="font-medium text-primary">
                                {mockEHR.labs.plt}
                              </p>
                            </div>
                            <div>
                              <span className="text-xs text-muted-foreground">
                                Creatinine
                              </span>
                              <p className="font-medium text-primary">
                                {mockEHR.labs.creatinine} mg/dL
                              </p>
                            </div>
                            <div>
                              <span className="text-xs text-muted-foreground">
                                BUN
                              </span>
                              <p className="font-medium text-primary">
                                {mockEHR.labs.bun} mg/dL
                              </p>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {panel.value === 'orders' && (
                      <Card className="p-4">
                        <CardHeader>
                          <h5 className="font-medium">Active Orders</h5>
                        </CardHeader>
                        <CardContent>
                          <ul className="space-y-2 text-sm">
                            {mockEHR.orders.orders.map((order, idx) => (
                              <li key={idx} className="flex items-center gap-2">
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span>{order}</span>
                              </li>
                            ))}
                          </ul>
                          {mockEHR.orders.nurse_notes_pending && (
                            <div className="mt-3 pt-2 border-t border-border/50">
                              <span className="text-xs text-slate-500">
                                Pending: {mockEHR.orders.pending_reason || 'Nurse notes review'}
                              </span>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    )}
                  </div>
                </TabPanel>
              ))}
            </div>

            {/* Right: Question Interface */}
            <div className="md:col-span-2 space-y-6">

              {/* Question Header */}
              <Card className="p-5">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg">
                        {currentQuestion?.question || 'Exam Question'}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        Question{
                          state.currentQuestionIndex + 1
                        } of {mockQuestions.length}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {state.timerRunning && (
                        <span className="text-sm text-primary">
                          {state.timeRemaining}s
                        </span>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={skipQuestion}
                        className="hidden sm:inline-block"
                      >
                        Skip
                      </Button>
                    </div>
                  </CardHeader>
                </Card>
              </Card>

              {/* Question Renderer Based on Type */}
              {currentQuestion?.type === "sata" && renderSATA()}
              {currentQuestion?.type === "matrix" && renderMatrix()}
              {currentQuestion?.type === "bowtie" && renderBowtie()}

              {/* Fallback */}
              {!currentQuestion && (
                <Card className="p-8 text-center">
                  <h3 className="text-2xl font-bold text-foreground mb-4">
                    Exam Interface
                  </h3>
                  <p className="text-muted-foreground mb-6">
                    Select an exam to begin.
                  </p>
                  <Link
                    href="/dashboard"
                    className="inline-block px-4 py-2 bg-primary text-white rounded"
                  >
                    Go to Dashboard
                  </Link>
                </Card>
              )}
            </div>
          </div>
        )}

        {/* Fallback when EHR hidden */}
        {!state.showEHR || !currentQuestion ? (
          <Card className="p-8 text-center">
            <h3 className="text-2xl font-bold text-foreground mb-4">
              Exam Interface
            </h3>
            <p className="text-muted-foreground mb-6">
              Select an exam from the dashboard to begin.
            </p>
            <Link
              href="/dashboard"
              className="inline-block px-4 py-2 bg-primary text-white rounded"
            >
              Go to Dashboard
            </Link>
          </Card>
        ) : null}
      </div>
    </main>
  );
};