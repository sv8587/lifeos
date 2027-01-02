import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import { GitHubIntegration } from '../components/projects/GitHubIntegration';
import { formatDate } from '../lib/dateTimeFormat';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

interface Project {
  id: string;
  name: string;
  description: string;
  techStack: string[];
  status: string;
  deadline: string | null;
  repoUrl: string;
  deploymentUrl: string;
  progressPercent: number;
}
interface JobApp {
  id: string;
  company: string;
  role: string;
  status: string;
  applicationDate: string | null;
  interviewDate: string | null;
  resumeVersion: string;
}
interface Client {
  id: string;
  name: string;
  contact: string;
  stage: string;
  servicesOffered: string;
  deliveryDeadline: string | null;
}
interface Payment {
  id: string;
  clientId: string;
  amount: string;
  currency: string;
  status: string;
  paidDate: string | null;
  description: string;
}
interface Venture {
  id: string;
  name: string;
  problem: string;
  targetAudience: string;
  stage: string;
  nextStep: string;
}

export const ProjectsView: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const hydrate = useAppStore((s) => s.hydrate);
  const [tab, setTab] = useState<'projects' | 'github' | 'internships' | 'freelancing' | 'ventures'>('projects');
  const rootRef = useRef<HTMLDivElement>(null);
  useSectionMotion(rootRef, [tab]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [jobs, setJobs] = useState<JobApp[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [ventures, setVentures] = useState<Venture[]>([]);

  const [pName, setPName] = useState('');
  const [pStack, setPStack] = useState('');
  const [pRepo, setPRepo] = useState('');
  const [pStatus, setPStatus] = useState('in_progress');

  const [jCompany, setJCompany] = useState('');
  const [jRole, setJRole] = useState('');
  const [jResume, setJResume] = useState('');

  const [cName, setCName] = useState('');
  const [cService, setCService] = useState('');
  const [payClient, setPayClient] = useState('');
  const [payAmt, setPayAmt] = useState('');

  const [vName, setVName] = useState('');
  const [vProblem, setVProblem] = useState('');
  const [vNext, setVNext] = useState('');

  const load = async () => {
    const res = await authFetch('/api/workspace');
    if (!res.ok) return;
    const data = await res.json();
    setProjects(data.projects || []);
    setJobs(data.jobApplications || []);
    setClients(data.clients || []);
    setPayments(data.payments || []);
    setVentures(data.ventures || []);
    if (!payClient && data.clients?.[0]?.id) setPayClient(data.clients[0].id);
  };

  useEffect(() => {
    load();
  }, []);

  const totalRevenue = payments
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + Number(p.amount), 0);

  return (
    <div ref={rootRef} className="space-y-6">
      <div data-gsap-header>
        <h1 className="life-title text-[var(--text-primary)]">Projects & Freelancing</h1>
        <p className="life-subtitle mt-1.5">
          Manage software projects, internship applications, client revenue, and independent venture ideas.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1 w-fit">
        {([
          ['projects', 'Projects'],
          ['github', 'GitHub'],
          ['internships', 'Internships'],
          ['freelancing', 'Freelancing'],
          ['ventures', 'Ventures'],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === id ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm' : 'text-stone-500'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'github' && <GitHubIntegration />}

      {tab === 'projects' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await authFetch('/api/projects', {
                method: 'POST',
                body: JSON.stringify({
                  name: pName.trim(),
                  techStack: pStack.split(',').map((s) => s.trim()).filter(Boolean),
                  repoUrl: pRepo.trim(),
                  status: pStatus,
                }),
              });
              if (res.ok) {
                setPName(''); setPStack(''); setPRepo('');
                pushToast('Project saved.', 'success');
                await load();
                await hydrate();
              } else {
                pushToast('Enter a project name and valid http(s) repository link.', 'error');
              }
            }}
            className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
          >
            <input required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Project name" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <input value={pStack} onChange={(e) => setPStack(e.target.value)} placeholder="Stack (React, Node, SQL)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <input value={pRepo} onChange={(e) => setPRepo(e.target.value)} placeholder="Repo URL (optional)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <select value={pStatus} onChange={(e) => setPStatus(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs">
              <option value="idea">Idea</option>
              <option value="planning">Planning</option>
              <option value="in_progress">In progress</option>
              <option value="on_hold">On hold</option>
              <option value="completed">Completed</option>
              <option value="launched">Launched</option>
            </select>
            <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">Add project</button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.length === 0 ? (
              <p className="text-sm text-stone-500 col-span-full py-6">No projects tracked yet.</p>
            ) : projects.map((p) => (
              <div key={p.id} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">{p.name}</h3>
                    <p className="text-xs text-stone-500 capitalize">{p.status.replace('_', ' ')}</p>
                  </div>
                  <button type="button" onClick={async () => { await authFetch(`/api/projects/${p.id}`, { method: 'DELETE' }); load(); }} className="text-stone-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                {p.techStack.length > 0 && <p className="text-xs text-stone-600 dark:text-stone-400">{p.techStack.join(' · ')}</p>}
                {p.repoUrl && <a href={p.repoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-brand hover:underline">Repository <ExternalLink className="h-3 w-3" /></a>}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'internships' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await authFetch('/api/jobs', {
                method: 'POST',
                body: JSON.stringify({ company: jCompany.trim(), role: jRole.trim(), resumeVersion: jResume.trim(), status: 'applied' }),
              });
              if (res.ok) {
                setJCompany(''); setJRole(''); setJResume('');
                pushToast('Application logged.', 'success');
                load();
              }
            }}
            className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5"
          >
            <input required value={jCompany} onChange={(e) => setJCompany(e.target.value)} placeholder="Company" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <input required value={jRole} onChange={(e) => setJRole(e.target.value)} placeholder="Role (e.g. SWE Intern)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <input value={jResume} onChange={(e) => setJResume(e.target.value)} placeholder="Resume version" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">Log application</button>
          </form>
          <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-x-auto">
            {jobs.length === 0 ? <p className="p-8 text-center text-sm text-stone-500">No applications logged yet.</p> : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 dark:border-stone-800 text-stone-500">
                  <tr><th className="p-3">Company</th><th className="p-3">Role</th><th className="p-3">Status</th><th className="p-3">Resume</th><th className="p-3 text-right">Applied</th><th className="p-3 w-10"></th></tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {jobs.map((j) => (
                    <tr key={j.id}>
                      <td className="p-3 font-medium">{j.company}</td>
                      <td className="p-3">{j.role}</td>
                      <td className="p-3">
                        <select value={j.status} onChange={async (e) => { await authFetch(`/api/jobs/${j.id}`, { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) }); load(); }} className="rounded border border-stone-200 dark:border-stone-700 bg-transparent px-2 py-1 text-xs">
                          <option value="wishlist">Wishlist</option><option value="applied">Applied</option><option value="assessment">Assessment</option><option value="interview">Interview</option><option value="offer">Offer</option><option value="rejected">Rejected</option>
                        </select>
                      </td>
                      <td className="p-3 text-stone-500">{j.resumeVersion || '—'}</td>
                      <td className="p-3 text-right font-mono-num text-stone-500">{j.applicationDate ? formatDate(j.applicationDate) : '—'}</td>
                      <td className="p-3 text-right"><button type="button" onClick={async () => { await authFetch(`/api/jobs/${j.id}`, { method: 'DELETE' }); load(); }} className="text-stone-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'freelancing' && (
        <div className="space-y-4">
          <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 flex items-center justify-between">
            <div>
              <p className="text-xs text-stone-500">Total paid revenue</p>
              <p className="font-mono-num text-2xl font-semibold mt-0.5">₹{totalRevenue.toLocaleString('en-IN')}</p>
            </div>
            <p className="text-xs text-stone-500">{clients.length} client(s) / lead(s)</p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await authFetch('/api/freelance/clients', { method: 'POST', body: JSON.stringify({ name: cName.trim(), servicesOffered: cService.trim() }) });
                if (res.ok) { setCName(''); setCService(''); pushToast('Client added.', 'success'); load(); }
              }}
              className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5"
            >
              <h3 className="text-sm font-semibold">Add lead or client</h3>
              <input required value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Client or business name" className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
              <input value={cService} onChange={(e) => setCService(e.target.value)} placeholder="Service (e.g. Landing page, Full-stack MVP)" className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
              <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">Save client</button>
            </form>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!payClient) return;
                const res = await authFetch('/api/freelance/payments', { method: 'POST', body: JSON.stringify({ clientId: payClient, amount: Number(payAmt), status: 'paid' }) });
                if (res.ok) { setPayAmt(''); pushToast('Payment recorded.', 'success'); load(); }
              }}
              className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5"
            >
              <h3 className="text-sm font-semibold">Record payment</h3>
              <select value={payClient} onChange={(e) => setPayClient(e.target.value)} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs">
                <option value="">Select client</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input required type="number" min="1" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} placeholder="Amount (INR)" className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
              <button type="submit" disabled={!payClient} className="rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-4 py-2 text-xs font-medium disabled:opacity-50">Log payment</button>
            </form>
          </div>
        </div>
      )}

      {tab === 'ventures' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await authFetch('/api/ventures', { method: 'POST', body: JSON.stringify({ name: vName.trim(), problem: vProblem.trim(), nextStep: vNext.trim() }) });
              if (res.ok) { setVName(''); setVProblem(''); setVNext(''); pushToast('Venture idea saved.', 'success'); load(); }
            }}
            className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5"
          >
            <input required value={vName} onChange={(e) => setVName(e.target.value)} placeholder="Business / product idea name" className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm" />
            <input value={vProblem} onChange={(e) => setVProblem(e.target.value)} placeholder="Problem being solved" className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <div className="flex gap-2">
              <input value={vNext} onChange={(e) => setVNext(e.target.value)} placeholder="Smallest validation step" className="flex-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
              <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white whitespace-nowrap">Save idea</button>
            </div>
          </form>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ventures.map((v) => (
              <div key={v.id} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-1.5">
                <div className="flex justify-between">
                  <h3 className="text-sm font-semibold">{v.name}</h3>
                  <button type="button" onClick={async () => { await authFetch(`/api/ventures/${v.id}`, { method: 'DELETE' }); load(); }} className="text-stone-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                {v.problem && <p className="text-xs text-stone-600 dark:text-stone-400">{v.problem}</p>}
                {v.nextStep && <p className="text-xs text-brand">Next step: {v.nextStep}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
