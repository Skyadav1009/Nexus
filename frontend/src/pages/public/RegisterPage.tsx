import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { extractErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { getHomePathForRole } from '../../routes/Guards';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Valid email address is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  college: z.string().trim().min(2, 'College or organization name is required'),
  department: z.string().trim().min(2, 'Department is required'),
  year: z.string().optional(),
  rollNo: z.string().optional(),
  phone: z.string().optional(),
  adminInviteCode: z.string().optional(),
});

type RegisterForm = z.infer<typeof registerSchema>;

const INTEREST_OPTIONS = [
  'Hackathon',
  'Technical',
  'Workshop',
  'Cultural',
  'Sports',
  'Seminar',
  'AI',
  'Robotics',
  'Cloud',
  'Design',
  'Music',
  'Startup',
];

export const RegisterPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [role, setRole] = useState<'student' | 'admin'>(
    searchParams.get('role') === 'admin' ? 'admin' : 'student'
  );
  const [interests, setInterests] = useState<string[]>(['Hackathon', 'Technical']);
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      college: 'Nexus Institute of Technology',
      department: 'Computer Science',
      year: '2nd Year',
    },
  });

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
    );
  };

  const onSubmit = async (values: RegisterForm) => {
    try {
      const { user, message } = await registerUser({
        ...values,
        role,
        interests: role === 'student' ? interests : [],
      });
      toast.success(message);
      navigate(getHomePathForRole(user.role), { replace: true });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Registration failed.'));
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-12 pb-24">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Create your Nexus Events account
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Choose whether you are registering as a student or as a college event organizer.
        </p>

        {/* Role Segmented Switch */}
        <div
          role="tablist"
          aria-label="Account role"
          className="mt-6 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={role === 'student'}
            onClick={() => setRole('student')}
            className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
              role === 'student'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Student
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={role === 'admin'}
            onClick={() => setRole('admin')}
            className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
              role === 'admin'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            College / Organizer
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                {role === 'admin' ? 'Club / Organizer Name' : 'Full Name'}
              </label>
              <input
                id="reg-name"
                type="text"
                {...register('name')}
                placeholder={role === 'admin' ? 'Robotics Society' : 'Riya Sharma'}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
              {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                {...register('email')}
                placeholder="you@college.edu"
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
              {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Password (min 8 chars)
              </label>
              <input
                id="reg-password"
                type="password"
                {...register('password')}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
              {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Phone Number
              </label>
              <input
                id="reg-phone"
                type="tel"
                {...register('phone')}
                placeholder="+91 98000 00000"
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-college" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                College / Institution
              </label>
              <input
                id="reg-college"
                type="text"
                {...register('college')}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
              {errors.college && <p className="mt-1 text-xs text-rose-600">{errors.college.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-dept" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Department
              </label>
              <select
                id="reg-dept"
                {...register('department')}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                <option value="Computer Science">Computer Science</option>
                <option value="Electronics">Electronics</option>
                <option value="Mechanical">Mechanical</option>
                <option value="Design">Design</option>
                <option value="Business">Business</option>
                <option value="General">General / Student Affairs</option>
              </select>
            </div>
          </div>

          {role === 'student' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-year" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Academic Year
                  </label>
                  <select
                    id="reg-year"
                    {...register('year')}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                    <option value="Postgraduate">Postgraduate</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="reg-roll" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Enrollment / Roll No
                  </label>
                  <input
                    id="reg-roll"
                    type="text"
                    {...register('rollNo')}
                    placeholder="CS24B109"
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
                  Select Your Interests (for personalized event picks)
                </span>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_OPTIONS.map((item) => {
                    const active = interests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleInterest(item)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                          active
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
            </>
          ) : (
            <div>
              <label htmlFor="reg-invite" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Admin Invite Code (Optional)
              </label>
              <input
                id="reg-invite"
                type="text"
                {...register('adminInviteCode')}
                placeholder="Leave blank to request Super Admin approval"
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Organizer accounts without a valid invite code require Super Admin approval before publishing events.
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 py-2.5 px-4 text-sm font-semibold text-white transition-colors"
          >
            {isSubmitting ? 'Creating account…' : role === 'admin' ? 'Request Organizer Account' : 'Create Student Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
