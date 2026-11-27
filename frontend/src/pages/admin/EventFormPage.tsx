import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, extractErrorMessage } from '../../api/client';
import { PosterUploader } from '../../components/PosterUploader';
import { useAuth } from '../../context/AuthContext';
import type { CustomFieldDef, EventCategory, EventMode, EventStatus } from '../../types';

const CATEGORIES: EventCategory[] = [
  'Hackathon',
  'Technical',
  'Workshop',
  'Cultural',
  'Sports',
  'Seminar',
  'Other',
];

const MODES: EventMode[] = ['Offline', 'Online', 'Hybrid'];

function toLocalDatetimeInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

export const EventFormPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Step 1: Details & Poster
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('Technical');
  const [tags, setTags] = useState('');
  const [description, setDescription] = useState('');
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [existingPosterUrl, setExistingPosterUrl] = useState('');

  // Step 2: Schedule, Venue & Capacity
  const [mode, setMode] = useState<EventMode>('Offline');
  const [venue, setVenue] = useState('');
  const [meetingLink, setMeetingLink] = useState('');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date(Date.now() + 7 * 86400000);
    return toLocalDatetimeInput(d.toISOString());
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date(Date.now() + 7 * 86400000 + 3 * 3600000);
    return toLocalDatetimeInput(d.toISOString());
  });
  const [registrationDeadline, setRegistrationDeadline] = useState(() => {
    const d = new Date(Date.now() + 6 * 86400000);
    return toLocalDatetimeInput(d.toISOString());
  });
  const [capacity, setCapacity] = useState(100);
  const [isPaid, setIsPaid] = useState(false);
  const [fee, setFee] = useState(0);
  const [organizerName, setOrganizerName] = useState(user?.name || '');
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [contactPhone, setContactPhone] = useState(user?.phone || '');

  // Step 3: Custom Fields & Status
  const [customFields, setCustomFields] = useState<CustomFieldDef[]>([]);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<CustomFieldDef['type']>('text');
  const [newFieldRequired, setNewFieldRequired] = useState(true);
  const [newFieldOptions, setNewFieldOptions] = useState('');

  useEffect(() => {
    if (!id) return;
    api
      .get(`/events/${id}`)
      .then((res) => {
        const e = res.data?.data?.event;
        if (!e) return;
        setTitle(e.title);
        setCategory(e.category);
        setTags((e.tags || []).join(', '));
        setDescription(e.description);
        setExistingPosterUrl(e.poster?.url || '');
        setMode(e.mode);
        setVenue(e.venue);
        setMeetingLink(e.meetingLink || '');
        setStartDate(toLocalDatetimeInput(e.startDate));
        setEndDate(toLocalDatetimeInput(e.endDate));
        setRegistrationDeadline(toLocalDatetimeInput(e.registrationDeadline));
        setCapacity(e.capacity);
        setIsPaid(Boolean(e.isPaid));
        setFee(e.fee || 0);
        setOrganizerName(e.organizerName);
        setContactEmail(e.contactEmail);
        setContactPhone(e.contactPhone || '');
        setCustomFields(e.customFields || []);
      })
      .catch((err) => {
        toast.error(extractErrorMessage(err, 'Could not load event.'));
        navigate('/admin/events');
      })
      .finally(() => setLoading(false));
  }, [id, navigate]);

  const addCustomField = () => {
    if (!newFieldLabel.trim()) {
      toast.error('Enter a field label first.');
      return;
    }
    const opts =
      newFieldType === 'select'
        ? newFieldOptions
            .split(',')
            .map((o) => o.trim())
            .filter(Boolean)
        : [];
    if (newFieldType === 'select' && opts.length < 2) {
      toast.error('Add at least two comma-separated dropdown options.');
      return;
    }

    setCustomFields((prev) => [
      ...prev,
      {
        id: `cf_${Date.now()}`,
        label: newFieldLabel.trim(),
        type: newFieldType,
        required: newFieldRequired,
        options: opts,
      },
    ]);
    setNewFieldLabel('');
    setNewFieldOptions('');
  };

  const removeCustomField = (fieldId: string) => {
    setCustomFields((prev) => prev.filter((f) => f.id !== fieldId));
  };

  const validateStep = (targetStep: 1 | 2 | 3) => {
    if (step === 1 && targetStep > 1) {
      if (title.trim().length < 3) {
        toast.error('Event title must be at least 3 characters.');
        return false;
      }
      if (description.trim().length < 15) {
        toast.error('Please write a description of at least 15 characters.');
        return false;
      }
    }
    if (step === 2 && targetStep > 2) {
      if (!venue.trim()) {
        toast.error('Venue or location is required.');
        return false;
      }
      if (!startDate || !endDate || !registrationDeadline) {
        toast.error('Please fill in start date, end date, and registration deadline.');
        return false;
      }
      if (new Date(endDate).getTime() < new Date(startDate).getTime()) {
        toast.error('End date must be on or after the start date.');
        return false;
      }
    }
    return true;
  };

  const submitEvent = async (status: EventStatus) => {
    if (!title.trim() || !description.trim() || !venue.trim()) {
      toast.error('Please complete required event details before saving.');
      return;
    }

    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('category', category);
    formData.append('tags', tags);
    formData.append('description', description.trim());
    formData.append('mode', mode);
    formData.append('venue', venue.trim());
    formData.append('meetingLink', meetingLink.trim());
    formData.append('startDate', new Date(startDate).toISOString());
    formData.append('endDate', new Date(endDate).toISOString());
    formData.append('registrationDeadline', new Date(registrationDeadline).toISOString());
    formData.append('capacity', String(capacity));
    formData.append('isPaid', String(isPaid));
    formData.append('fee', String(isPaid ? fee : 0));
    formData.append('organizerName', organizerName.trim() || user?.name || '');
    formData.append('contactEmail', contactEmail.trim() || user?.email || '');
    formData.append('contactPhone', contactPhone.trim());
    formData.append('status', status);
    formData.append('customFields', JSON.stringify(customFields));
    if (posterFile) {
      formData.append('poster', posterFile);
    }

    setSubmitting(true);
    setUploadProgress(15);
    try {
      const config = {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt: { loaded: number; total?: number }) => {
          if (evt.total) {
            setUploadProgress(Math.min(95, Math.round((evt.loaded / evt.total) * 100)));
          }
        },
      };

      const res = isEdit
        ? await api.put(`/events/${id}`, formData, config)
        : await api.post('/events', formData, config);

      setUploadProgress(100);
      toast.success(
        isEdit
          ? 'Event updated successfully.'
          : status === 'draft'
          ? 'Event saved as draft.'
          : 'Event published! Shareable link is now live.'
      );
      const slug = res.data?.data?.event?.slug;
      navigate(slug && status === 'published' ? `/events/${slug}` : '/admin/events');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not save event.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-slate-500">
        Loading event editor…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-8 pb-24 md:pb-16">
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          {isEdit ? 'Edit Campus Event' : 'Create New Event'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Configure event details, poster artwork, capacity, and custom student registration fields.
        </p>
      </div>

      {/* Stepper */}
      <div className="mb-6 grid grid-cols-3 gap-2">
        {[
          { num: 1 as const, label: '1. Details & Poster' },
          { num: 2 as const, label: '2. Schedule & Seats' },
          { num: 3 as const, label: '3. Registration Fields' },
        ].map((item) => (
          <button
            key={item.num}
            type="button"
            onClick={() => {
              if (validateStep(item.num)) setStep(item.num);
            }}
            className={`rounded-lg px-3 py-2.5 text-xs font-semibold text-left border transition-colors ${
              step === item.num
                ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        {step === 1 && (
          <>
            <div>
              <label htmlFor="evt-title" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Event Title *
              </label>
              <input
                id="evt-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Spring Robotics Showcase 2026"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="evt-cat" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Category *
                </label>
                <select
                  id="evt-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EventCategory)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="evt-tags" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Tags (comma separated)
                </label>
                <input
                  id="evt-tags"
                  type="text"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="ai, robotics, web, design"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label htmlFor="evt-desc" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Full Event Description *
              </label>
              <textarea
                id="evt-desc"
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe eligibility, schedule highlights, prizes, prerequisites, or what students should bring."
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <PosterUploader
              currentUrl={existingPosterUrl}
              onFileSelected={setPosterFile}
              uploadProgress={uploadProgress}
            />
          </>
        )}

        {step === 2 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="evt-mode" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Event Mode
                </label>
                <select
                  id="evt-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as EventMode)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                >
                  {MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="evt-venue" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Venue / Auditorium *
                </label>
                <input
                  id="evt-venue"
                  type="text"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="Central Auditorium, Block A"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {mode !== 'Offline' && (
              <div>
                <label htmlFor="evt-link" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Meeting / Livestream URL
                </label>
                <input
                  id="evt-link"
                  type="url"
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="evt-start" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Start Date & Time *
                </label>
                <input
                  id="evt-start"
                  type="datetime-local"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="evt-end" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  End Date & Time *
                </label>
                <input
                  id="evt-end"
                  type="datetime-local"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="evt-deadline" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Reg. Deadline *
                </label>
                <input
                  id="evt-deadline"
                  type="datetime-local"
                  value={registrationDeadline}
                  onChange={(e) => setRegistrationDeadline(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label htmlFor="evt-cap" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Seat Capacity *
                </label>
                <input
                  id="evt-cap"
                  type="number"
                  min={1}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>

              <div className="pb-2">
                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isPaid}
                    onChange={(e) => setIsPaid(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  Paid Registration
                </label>
              </div>

              {isPaid && (
                <div>
                  <label htmlFor="evt-fee" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Entry Fee (₹)
                  </label>
                  <input
                    id="evt-fee"
                    type="number"
                    min={0}
                    value={fee}
                    onChange={(e) => setFee(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label htmlFor="evt-org" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Organizer Display Name
                </label>
                <input
                  id="evt-org"
                  type="text"
                  value={organizerName}
                  onChange={(e) => setOrganizerName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="evt-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Contact Email
                </label>
                <input
                  id="evt-email"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="evt-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Contact Phone
                </label>
                <input
                  id="evt-phone"
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Custom Registration Questions
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Student name, email, college, department, roll no, and phone are collected
                automatically. Add event-specific questions below.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label htmlFor="cf-label" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Question Label
                  </label>
                  <input
                    id="cf-label"
                    type="text"
                    value={newFieldLabel}
                    onChange={(e) => setNewFieldLabel(e.target.value)}
                    placeholder="e.g., Team Name or T-Shirt Size"
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label htmlFor="cf-type" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Field Type
                  </label>
                  <select
                    id="cf-type"
                    value={newFieldType}
                    onChange={(e) => setNewFieldType(e.target.value as CustomFieldDef['type'])}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="text">Short Text</option>
                    <option value="textarea">Long Text</option>
                    <option value="select">Dropdown</option>
                    <option value="number">Number</option>
                    <option value="checkbox">Checkbox</option>
                  </select>
                </div>

                <div className="sm:col-span-3 flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={newFieldRequired}
                      onChange={(e) => setNewFieldRequired(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                    Required
                  </label>
                </div>
              </div>

              {newFieldType === 'select' && (
                <div>
                  <label htmlFor="cf-opts" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Dropdown Options (comma separated)
                  </label>
                  <input
                    id="cf-opts"
                    type="text"
                    value={newFieldOptions}
                    onChange={(e) => setNewFieldOptions(e.target.value)}
                    placeholder="S, M, L, XL"
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={addCustomField}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Question
              </button>
            </div>

            {customFields.length > 0 && (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {customFields.map((field) => (
                  <li
                    key={field.id}
                    className="px-4 py-3 flex items-center justify-between gap-4 bg-white dark:bg-slate-900"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {field.label}{' '}
                        {field.required && <span className="text-rose-500 text-xs">(Required)</span>}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Type: {field.type}
                        {field.options && field.options.length > 0
                          ? ` · Options: ${field.options.join(', ')}`
                          : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCustomField(field.id)}
                      aria-label={`Remove ${field.label}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {/* Footer Controls */}
        <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => {
                const next = (step + 1) as 2 | 3;
                if (validateStep(next)) setStep(next);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-5 py-2 text-sm font-semibold text-white"
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitEvent('draft')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitEvent('published')}
                className="rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-5 py-2 text-sm font-semibold text-white"
              >
                {submitting ? 'Saving…' : isEdit ? 'Save & Publish' : 'Publish Event'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
