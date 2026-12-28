import { useCanOpenFitness } from '../hooks/useCanOpenFitness';
import { openFitnessPage } from '../services/fitness/fitnessAddress';
import { fitnessTrainingService } from '../services/fitness/fitnessTrainingService';
import { progressOf, type FinishedTraining } from '../services/fitness/myFitness';
import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Dumbbell, Mic, Settings, ShoppingBag } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { educationService } from '../services/educationService';
import { fetchCustomerShopOrders } from '../services/shop/shopProductsService';
import { formatShopDate, formatUGX, shopPaymentShortLabel } from '../services/shop/shopFormat';
import { accountRoleLabel } from '../components/common/AccountMenuParts';
import type { Enrolment, ShopOrder } from '../types';

/**
 * "My account" hub (task 7.3): one place that shows a person's courses, Shop orders
 * and Podcast access, whichever service they came from. Read-only; it only uses
 * data the person can already read about themselves.
 */

interface MyAccountPageProps {
  onOpenCourses: () => void;
  onFindCourses: () => void;
  onOpenOrders: () => void;
  onOpenShop: () => void;
  onOpenPodcast: () => void;
  onOpenSettings: () => void;
}

const ENROLMENT_STATUS: Record<Enrolment['status'], string> = {
  active: 'Studying',
  completed: 'Completed',
  pending_payment: 'Awaiting payment confirmation',
  cancelled: 'Cancelled',
};

const ORDER_STATUS: Record<string, string> = {
  pending: 'Waiting',
  confirmed: 'Confirmed',
  processing: 'Being prepared',
  dispatched: 'On its way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const Card: React.FC<{
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  action: { label: string; onClick: () => void };
}> = ({ icon, title, children, action }) => (
  <section className="flex flex-col p-5 bg-white border border-stone-200 rounded-2xl shadow-2xs">
    <div className="flex items-center gap-2 mb-3">
      <span className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-[#245BFF]">{icon}</span>
      <h2 className="text-base font-bold text-[#111111]">{title}</h2>
    </div>
    <div className="flex-1 text-sm text-slate-700">{children}</div>
    <button type="button" onClick={action.onClick} className="btn-secondary mt-4 inline-flex items-center justify-center gap-2 text-xs">
      {action.label}
      <ArrowRight className="w-4 h-4" />
    </button>
  </section>
);

export const MyAccountPage: React.FC<MyAccountPageProps> = ({
  onOpenCourses,
  onFindCourses,
  onOpenOrders,
  onOpenShop,
  onOpenPodcast,
  onOpenSettings,
}) => {
  const { user, profile, isAdmin, isSuperAdmin, isEducator } = useAuth();
  const [enrolments, setEnrolments] = useState<Enrolment[] | null>(null);
  const [orders, setOrders] = useState<ShopOrder[] | null>(null);
  const uid = user?.uid;
  const canOpenFitness = useCanOpenFitness();
  const [trainings, setTrainings] = useState<FinishedTraining[] | null>(null);
  useEffect(() => {
    if (!uid || !canOpenFitness) return;
    let alive = true;
    fitnessTrainingService.history().then((list) => alive && setTrainings(list)).catch(() => alive && setTrainings([]));
    return () => {
      alive = false;
    };
  }, [uid, canOpenFitness]);
  const fitness = trainings && progressOf(trainings, new Date());

  useEffect(() => {
    if (!uid) return;
    let alive = true;
    educationService
      .getUserEnrolments(uid)
      .then((list) => alive && setEnrolments(list.filter((e) => e.status !== 'cancelled')))
      .catch(() => alive && setEnrolments([]));
    fetchCustomerShopOrders(uid)
      .then((list) => alive && setOrders(list))
      .catch(() => alive && setOrders([]));
    return () => {
      alive = false;
    };
  }, [uid]);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center text-slate-600">Please sign in to see your account.</div>
    );
  }

  const name = profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Member';
  const latestOrders = [...(orders || [])]
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 3);
  const podcastMember =
    (profile?.registeredPlatforms || []).includes('sportech-podcast') || isEducator || isAdmin;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-28 pb-12 sm:pb-16">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">My account</p>
          <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">Hello, {name.split(' ')[0]}</h1>
          <p className="text-sm text-slate-600 mt-1">
            {accountRoleLabel({ isSuperAdmin, isAdmin, isEducator })} · {user.email}
          </p>
        </div>
        <button type="button" onClick={onOpenSettings} className="btn-secondary inline-flex items-center gap-2 text-xs self-start">
          <Settings className="w-4 h-4" />
          Profile and settings
        </button>
      </div>

      <div className={`grid gap-4 ${canOpenFitness ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
        <Card
          icon={<BookOpen className="w-4 h-4" />}
          title="My courses"
          action={
            enrolments && enrolments.length
              ? { label: 'Go to my courses', onClick: onOpenCourses }
              : { label: 'Find a course', onClick: onFindCourses }
          }
        >
          {enrolments === null ? (
            <p className="text-slate-500">Loading…</p>
          ) : enrolments.length === 0 ? (
            <p className="text-slate-500">You have not joined a course yet.</p>
          ) : (
            <ul className="space-y-2" aria-label="My courses">
              {enrolments.slice(0, 4).map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3">
                  <span className="font-medium text-[#111111]">{e.courseTitle || 'Course'}</span>
                  <span className="text-xs text-slate-500 shrink-0">{ENROLMENT_STATUS[e.status] || e.status}</span>
                </li>
              ))}
              {enrolments.length > 4 && <li className="text-xs text-slate-500">and {enrolments.length - 4} more</li>}
            </ul>
          )}
        </Card>

        <Card
          icon={<ShoppingBag className="w-4 h-4" />}
          title="My Shop orders"
          action={
            orders && orders.length
              ? { label: 'See all my orders', onClick: onOpenOrders }
              : { label: 'Visit the Shop', onClick: onOpenShop }
          }
        >
          {orders === null ? (
            <p className="text-slate-500">Loading…</p>
          ) : orders.length === 0 ? (
            <p className="text-slate-500">You have not placed an order yet.</p>
          ) : (
            <ul className="space-y-2" aria-label="My Shop orders">
              {latestOrders.map((o) => (
                <li key={o.id} className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block font-medium text-[#111111]">{o.orderNumber}</span>
                    <span className="block text-xs text-slate-500">
                      {formatShopDate(o.createdAt)} · {ORDER_STATUS[o.orderStatus] || o.orderStatus} ·{' '}
                      {shopPaymentShortLabel(o)}
                    </span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums shrink-0">{formatUGX(o.totalAmount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          icon={<Mic className="w-4 h-4" />}
          title="Sportech Podcast"
          action={{ label: podcastMember ? 'Listen to episodes' : 'Start listening', onClick: onOpenPodcast }}
        >
          <p className="text-slate-500">
            {podcastMember
              ? 'Listen to the latest sports and tech episodes with your Sportech account.'
              : 'Your Sportech account also works on the Podcast: open it to start listening.'}
          </p>
        </Card>

        {canOpenFitness && (
          <Card
            icon={<Dumbbell className="w-4 h-4" />}
            title="My fitness"
            action={
              fitness?.total
                ? { label: 'Go to My fitness', onClick: () => openFitnessPage({ kind: 'my' }) }
                : { label: 'Find a programme', onClick: () => openFitnessPage() }
            }
          >
            {!fitness ? (
              <p className="text-slate-500">Loading…</p>
            ) : fitness.total === 0 ? (
              <p className="text-slate-500">You have not finished a training yet.</p>
            ) : (
              <p>
                <strong className="text-[#111111]">{fitness.thisWeek}</strong> {fitness.thisWeek === 1 ? 'training' : 'trainings'} this week,{' '}
                <strong className="text-[#111111]">{fitness.total}</strong> in total.
              </p>
            )}
          </Card>
        )}
      </div>
    </div>
  );
};

export default MyAccountPage;
