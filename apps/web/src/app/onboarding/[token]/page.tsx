'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface TokenData {
  valid: boolean;
  reason?: string;
  student?: {
    id: string;
    name: string;
    phone: string;
    grade: string;
    schoolName: string;
    city: string;
    preferredStudyTime: string;
  };
  parent?: {
    name: string;
    email: string;
    phone: string;
  };
}

export default function ParentOnboardingPage() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [studentGrade, setStudentGrade] = useState('Grade 10');
  const [preferredStudyTime, setPreferredStudyTime] = useState('Evening (6 PM - 9 PM)');
  const [schoolName, setSchoolName] = useState('');
  const [city, setCity] = useState('');

  useEffect(() => {
    apiFetch<TokenData>(`/api/parent/onboarding/${token}`)
      .then((res) => {
        if (res.student && res.parent) {
          setParentName(res.parent.name);
          setParentPhone(res.parent.phone);
          setParentEmail(res.parent.email);
          setStudentName(res.student.name);
          setStudentPhone(res.student.phone);
          if (res.student.grade) setStudentGrade(res.student.grade);
          if (res.student.preferredStudyTime) setPreferredStudyTime(res.student.preferredStudyTime);
          setSchoolName(res.student.schoolName);
          setCity(res.student.city);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Invalid or expired onboarding link');
      })
      .finally(() => setLoading(false));
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/parent/onboarding/${token}`, {
        method: 'POST',
        body: JSON.stringify({
          parentName,
          parentPhone,
          parentEmail,
          studentName,
          studentPhone,
          studentGrade,
          preferredStudyTime,
          schoolName,
          city,
        }),
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f9f7] flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white border border-[#e2e6e1] rounded-lg p-8 shadow-xs">
        <div className="flex items-center gap-2.5 mb-6">
          <div className="w-8 h-8 rounded-md bg-[#1b4332] text-white flex items-center justify-center font-bold text-sm">
            A
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#1a1f1c]">Alcovia Parent Onboarding</h1>
            <p className="text-xs text-[#5c6660]">
              Teen Mentorship &amp; Ambition Program (Grades 6–12) • Single-use link
            </p>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-[#5c6660]">Verifying secure onboarding link...</p>
        ) : submitted ? (
          <div className="text-center py-6 space-y-3">
            <CheckCircle2 className="w-10 h-10 text-[#1b4332] mx-auto" />
            <h2 className="text-base font-semibold text-[#1a1f1c]">Registration Completed!</h2>
            <p className="text-sm text-[#5c6660]">
              We have sent the Alcovia Student App (APK) download link to your phone. Once{' '}
              <strong>{studentName}</strong> logs in, their adaptive onboarding will begin.
            </p>
          </div>
        ) : error ? (
          <div className="p-4 rounded-md bg-red-50 border border-red-200 text-sm text-[#dc2626]">
            This onboarding link is invalid, expired, or has already been used. ({error})
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Parent Name *</label>
                <input
                  required
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Parent Phone *</label>
                <input
                  required
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Parent Email *</label>
              <input
                type="email"
                required
                value={parentEmail}
                onChange={(e) => setParentEmail(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Student Name *</label>
                <input
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Student Phone (optional)</label>
                <input
                  value={studentPhone}
                  onChange={(e) => setStudentPhone(e.target.value)}
                  placeholder="+9198..."
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Grade (6–12) *</label>
                <select
                  required
                  value={studentGrade}
                  onChange={(e) => setStudentGrade(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md bg-white"
                >
                  {['Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'].map(
                    (g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Preferred Deep-Work Window</label>
                <select
                  value={preferredStudyTime}
                  onChange={(e) => setPreferredStudyTime(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md bg-white"
                >
                  <option value="Morning (6 AM - 8 AM)">Morning (6 AM – 8 AM)</option>
                  <option value="Afternoon (4 PM - 6 PM)">Afternoon (4 PM – 6 PM)</option>
                  <option value="Evening (6 PM - 9 PM)">Evening (6 PM – 9 PM)</option>
                  <option value="Night (9 PM - 11 PM)">Night (9 PM – 11 PM)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">School Name *</label>
                <input
                  required
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="DPS / NPS / Modern School"
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">City *</label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Gurugram / Bengaluru"
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-[#1b4332] hover:bg-[#143325] text-white text-sm font-medium rounded-md disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Complete Parent Onboarding'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
