import React, { useState } from 'react';
import { CheckCircle2, Save, UserCircle2 } from 'lucide-react';
import { NumericInput } from '../../components/NumericInput';
import { parseNumericField } from '../../lib/numericInput';
import { useAuth } from '../../context/AuthContext';
import { ROLE_PORTALS, type AuthSessionUser } from '../../lib/authTypes';

export function ProfileModule() {
  const { user, token, setUpdatedUser } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');

  // Patient fields
  const [dateOfBirth, setDateOfBirth] = useState(user?.patientProfile?.dateOfBirth ?? '');
  const [phone, setPhone] = useState(user?.patientProfile?.phone ?? user?.professionalDetails?.phone ?? '');
  const [bloodGroup, setBloodGroup] = useState(user?.patientProfile?.bloodGroup ?? '');
  const [heightCm, setHeightCm] = useState<string>(user?.patientProfile?.heightCm ? String(user.patientProfile.heightCm) : '');
  const [weightKg, setWeightKg] = useState<string>(user?.patientProfile?.weightKg ? String(user.patientProfile.weightKg) : '');
  const [allergies, setAllergies] = useState(user?.patientProfile?.allergies ?? '');
  const [chronicConditions, setChronicConditions] = useState(user?.patientProfile?.chronicConditions ?? '');
  const [emergencyContactName, setEmergencyContactName] = useState(user?.patientProfile?.emergencyContactName ?? '');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(user?.patientProfile?.emergencyContactPhone ?? '');

  // Professional fields
  const [licenseNumber, setLicenseNumber] = useState(user?.professionalDetails?.licenseNumber ?? '');
  const [specialty, setSpecialty] = useState(user?.professionalDetails?.specialty ?? '');
  const [institution, setInstitution] = useState(user?.professionalDetails?.institution ?? '');
  const [yearsExperience, setYearsExperience] = useState<string>(
    user?.professionalDetails?.yearsExperience !== undefined ? String(user.professionalDetails.yearsExperience) : '',
  );

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const h = heightCm.trim() ? Number(heightCm) : NaN;
  const w = weightKg.trim() ? Number(weightKg) : NaN;
  const bmi =
    Number.isFinite(h) && Number.isFinite(w) && h >= 40 && w >= 2
      ? (w / ((h / 100) * (h / 100))).toFixed(1)
      : null;

  const isProfessional = user?.role === 'HEALTHCARE_PROFESSIONAL';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setNotice(null);

    let parsedExp: number | undefined;
    let parsedHeight: number | undefined;
    let parsedWeight: number | undefined;

    if (isProfessional) {
      const expRes = parseNumericField(yearsExperience, {
        label: 'Years of Experience',
        min: 0,
        max: 70,
        integer: true,
        required: false,
      });
      if (!expRes.ok) {
        setNotice({ kind: 'err', text: expRes.error });
        return;
      }
      parsedExp = expRes.value;
    } else {
      const heightRes = parseNumericField(heightCm, {
        label: 'Height (cm)',
        min: 40,
        max: 260,
        required: false,
      });
      if (!heightRes.ok) {
        setNotice({ kind: 'err', text: heightRes.error });
        return;
      }
      const weightRes = parseNumericField(weightKg, {
        label: 'Weight (kg)',
        min: 2,
        max: 350,
        required: false,
      });
      if (!weightRes.ok) {
        setNotice({ kind: 'err', text: weightRes.error });
        return;
      }
      parsedHeight = heightRes.value;
      parsedWeight = weightRes.value;
    }

    setSaving(true);
    try {
      const payload = isProfessional
        ? {
            displayName: displayName.trim(),
            professionalDetails: {
              licenseNumber: licenseNumber.trim() || undefined,
              specialty: specialty.trim() || undefined,
              institution: institution.trim() || undefined,
              yearsExperience: parsedExp,
              phone: phone.trim() || undefined,
            },
          }
        : {
            displayName: displayName.trim(),
            patientProfile: {
              dateOfBirth: dateOfBirth || undefined,
              phone: phone.trim() || undefined,
              bloodGroup: bloodGroup || undefined,
              heightCm: parsedHeight,
              weightKg: parsedWeight,
              allergies: allergies.trim() || undefined,
              chronicConditions: chronicConditions.trim() || undefined,
              emergencyContactName: emergencyContactName.trim() || undefined,
              emergencyContactPhone: emergencyContactPhone.trim() || undefined,
            },
          };

      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { user?: AuthSessionUser; error?: string };
      if (!res.ok || !data.user) {
        setNotice({ kind: 'err', text: data.error || 'Could not update profile.' });
        return;
      }
      setUpdatedUser(data.user);
      setNotice({ kind: 'ok', text: 'Your profile has been saved.' });
    } catch {
      setNotice({ kind: 'err', text: 'Unable to reach profile service.' });
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3.5 py-2.5 text-[14px] text-[#1f2c27] focus:border-[#285a4b] focus:outline-none';
  const labelCls = 'mb-1 block text-[12px] font-semibold text-[#42514c]';

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-6">
        <div className="flex items-center gap-3.5">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e3efe8] text-[#285a4b]">
            <UserCircle2 className="h-7 w-7" />
          </div>
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-[20px] font-bold text-[#1f2c27]">
              {user?.displayName ?? 'Profile'}
            </h2>
            <p className="text-[13px] text-[#53625d]">
              {user?.email} · {user ? ROLE_PORTALS[user.role].shortTitle : ''}
            </p>
          </div>
        </div>
        {bmi && !isProfessional && (
          <div className="rounded-xl border border-[#c6dace] bg-[#e3efe8] px-4 py-2 text-right">
            <div className="text-[11px] font-semibold uppercase text-[#285a4b]">Calculated BMI</div>
            <div className="font-['Plus_Jakarta_Sans'] text-[20px] font-bold text-[#1d4639]">
              {bmi} kg/m²
            </div>
          </div>
        )}
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-[14px] ${
            notice.kind === 'ok'
              ? 'border-[#b9d6c6] bg-[#e2efe7] text-[#215243]'
              : 'border-[#e4bfb3] bg-[#f6e5df] text-[#7e3b25]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-6 space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Full Name</label>
            <input type="text" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Contact Phone</label>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 (555) 000-0000" className={inputCls} />
          </div>
        </div>

        {isProfessional ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>License / Registration Number</label>
              <input type="text" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Specialty</label>
              <input type="text" value={specialty} onChange={(e) => setSpecialty(e.target.value)} placeholder="e.g., Family Medicine" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Institution / Clinic</label>
              <input type="text" value={institution} onChange={(e) => setInstitution(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Years of Experience</label>
              <NumericInput value={yearsExperience} onValueChange={setYearsExperience} placeholder="0-70" className={inputCls} />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className={labelCls}>Date of Birth</label>
                <input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Blood Group</label>
                <select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className={inputCls}>
                  <option value="">Select</option>
                  {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Height (cm)</label>
                <NumericInput allowDecimal value={heightCm} onValueChange={setHeightCm} placeholder="40-260" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Weight (kg)</label>
                <NumericInput allowDecimal value={weightKg} onValueChange={setWeightKg} placeholder="2-350" className={inputCls} />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Known Allergies</label>
                <input type="text" value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="e.g., Penicillin, peanuts, none" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Chronic Conditions</label>
                <input type="text" value={chronicConditions} onChange={(e) => setChronicConditions(e.target.value)} placeholder="Optional medical notes" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Emergency Contact Name</label>
                <input type="text" value={emergencyContactName} onChange={(e) => setEmergencyContactName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Emergency Contact Phone</label>
                <input type="tel" value={emergencyContactPhone} onChange={(e) => setEmergencyContactPhone(e.target.value)} className={inputCls} />
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#285a4b] px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-[#1e463a] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </div>
    </form>
  );
}
