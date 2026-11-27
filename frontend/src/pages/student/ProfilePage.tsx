import React, { useRef, useState } from 'react';
import { Camera, KeyRound, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, extractErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';

const ALL_INTERESTS = [
  'Hackathon',
  'Technical',
  'Workshop',
  'Cultural',
  'Sports',
  'Seminar',
  'AI',
  'Robotics',
  'Cloud',
  'Cybersecurity',
  'Design',
  'Music',
  'Startup',
  'Photography',
];

export const ProfilePage: React.FC = () => {
  const { user, setUser } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(user?.name || '');
  const [college, setCollege] = useState(user?.college || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [year, setYear] = useState(user?.year || '');
  const [rollNo, setRollNo] = useState(user?.rollNo || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [interests, setInterests] = useState<string[]>(user?.interests || []);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const toggleInterest = (tag: string) => {
    setInterests((prev) =>
      prev.includes(tag) ? prev.filter((i) => i !== tag) : [...prev, tag]
    );
  };

  const handleAvatarUpload = async (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Please upload a JPG, PNG, or WEBP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Avatar must be under 5 MB.');
      return;
    }
    const formData = new FormData();
    formData.append('avatar', file);
    setUploadingAvatar(true);
    try {
      const res = await api.put('/users/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.data?.user) {
        setUser(res.data.data.user);
      }
      toast.success('Profile avatar updated.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Avatar upload failed.'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.put('/users/profile', {
        name,
        college,
        department,
        year,
        rollNo,
        phone,
        interests,
      });
      if (res.data?.data?.user) {
        setUser(res.data.data.user);
      }
      toast.success('Profile saved.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    setSavingPassword(true);
    try {
      await api.put('/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password updated.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to change password.'));
    } finally {
      setSavingPassword(false);
    }
  };

  if (!user) return null;

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Account Profile
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {user.email} · Role: <span className="capitalize font-medium">{user.role}</span>
          {user.role === 'admin' && !user.isApproved ? ' · Pending Super Admin Approval' : ''}
        </p>
      </div>

      {/* Avatar & Details Form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6"
      >
        <div className="flex items-center gap-5">
          <div className="relative h-20 w-20 rounded-full overflow-hidden bg-indigo-100 dark:bg-indigo-950 flex items-center justify-center border border-slate-200 dark:border-slate-700 shrink-0">
            {user.avatar?.url ? (
              <img
                src={user.avatar.url}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="font-display text-2xl font-bold text-indigo-700 dark:text-indigo-300">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
            )}
          </div>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
              className="sr-only"
            />
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              {uploadingAvatar ? 'Uploading…' : 'Upload Avatar'}
            </button>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              JPG, PNG, or WEBP up to 5 MB.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Full / Organization Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="prof-college" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              College / Institution
            </label>
            <input
              id="prof-college"
              type="text"
              required
              value={college}
              onChange={(e) => setCollege(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="prof-dept" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Department
            </label>
            <input
              id="prof-dept"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="prof-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Phone Number
            </label>
            <input
              id="prof-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          {user.role === 'student' && (
            <>
              <div>
                <label htmlFor="prof-year" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Academic Year
                </label>
                <input
                  id="prof-year"
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="prof-roll" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Enrollment / Roll No
                </label>
                <input
                  id="prof-roll"
                  type="text"
                  value={rollNo}
                  onChange={(e) => setRollNo(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </>
          )}
        </div>

        {user.role === 'student' && (
          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
              Interests (powers your AI Event Recommendations)
            </span>
            <div className="flex flex-wrap gap-2">
              {ALL_INTERESTS.map((item) => {
                const selected = interests.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleInterest(item)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {savingProfile ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>

      {/* Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-4"
      >
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          Change Password
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cur-pass" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Current Password
            </label>
            <input
              id="cur-pass"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="new-pass" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              New Password (min 8 chars)
            </label>
            <input
              id="new-pass"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPassword}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {savingPassword ? 'Updating…' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
};
